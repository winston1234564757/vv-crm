import { z } from "zod";
import type { CareDevice, CareReference } from "./care365";
import { normalizeRepairQuery, estimateRepairWorkPrice, repairPartCosts, type RepairExactModel } from "./repair-price-engine";

const part = z.number().int().min(1).max(9999999).optional();
export const repairEntry = z.object({
  id:z.string().uuid().nullable(), revision:z.number().int().nonnegative(),
  category:z.enum(["phone","tablet","laptop"]),
  brand:z.string().trim().min(1).max(50), label:z.string().trim().min(2).max(120),
  costs:z.strictObject({
    display_standard:part, display_optimal:part, display_original:part,
    battery_standard:part, battery_optimal:part, battery_original:part,
  }),
}).refine(row=>Object.values(row.costs).some(Boolean)
  && (row.category!=="laptop" || !Object.keys(row.costs).some(k=>k.startsWith("display")))
  && (row.id ? row.revision>0 : row.revision===0));
export type RepairEntry = z.infer<typeof repairEntry>;
export type PartKey = keyof RepairEntry["costs"];

export function additionalModel(row: RepairEntry): RepairExactModel {
  if (!row.id) throw new Error("Немає ідентифікатора моделі");
  return {id:row.id,label:row.label,brand:row.brand,deviceCategory:row.category,series:"Інші моделі",
    displayPartCost:[0,0,0],batteryPartCost:[0,0],chargingBaseTotal:0,softwareBaseTotal:0,
    manual:row.costs};
}

// The public page only needs final ranges. Raw workshop prices stay in CRM.
export function publicModel(row: RepairEntry): RepairExactModel {
  const model=additionalModel(row);
  const ranges: NonNullable<RepairExactModel["ranges"]> = {};
  for(const kind of ["battery","display"] as const) {
    for(const quality of ["standard","optimal","original"] as const) {
      if (!repairPartCosts(model,kind,quality)) continue;
      const {minPrice,maxPrice}=estimateRepairWorkPrice(kind,{
        models:[model],modelId:model.id,deviceCategory:model.deviceCategory,partQuality:quality,
      });
      ranges[`${kind}_${quality}`]={minPrice,maxPrice};
    }
  }
  delete model.manual;
  return {...model, ranges};
}

export const modelKey = (s:string) => normalizeRepairQuery(s).replace(/[\s-]+/g,"");
export function suggestModel(device: Pick<CareDevice,"brand"|"model">, rows:CareReference[]) {
  const brand=modelKey(device.brand??"");
  const name=modelKey(device.model??"");
  if(!name) return "";
  const matches=rows.filter(row=>{
    const names=[row.label,...(row.aliases??[])].map(modelKey);
    return names.includes(brand+name) || (names.includes(name) &&
      (!brand || name.startsWith(brand) || modelKey(row.brand).includes(brand)));
  });
  return matches.length===1 ? matches[0].id : "";
}

export function findReferences(query:string,rows:CareReference[]) {
  const tokens=normalizeRepairQuery(query).split(/\s+/).map(modelKey);
  const key=modelKey(query);
  if(!key) return rows;
  return rows.flatMap(row=>{
    // All words must match a single name or code, never a mixture of unrelated aliases.
    const names=[row.label,...(row.aliases??[])].map(modelKey);
    const brand=modelKey(row.brand);
    const match=names.some(name=>tokens.every(t=>name.includes(t)||brand.includes(t)));
    if(!match)return [];
    const rank=names.includes(key)?0:names[0].startsWith(key)?1:names[0].includes(key)?2:3;
    return [{row,rank}];
  }).sort((a,b)=>a.rank-b.rank).map(({row})=>row);
}
