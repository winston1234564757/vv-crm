import { describe,it,expect } from "vitest";
import { additionalModel,findReferences,publicModel,repairEntry,suggestModel } from "../repair-supplement";
import { calculateBooking } from "../repair-booking";
import { careEstimate } from "../care365-pricing";
import { searchRepairModels } from "../repair-price-engine";

const entry=repairEntry.parse({id:crypto.randomUUID(),revision:1,category:"phone",brand:"Redmi",
  label:"Redmi Note 98 Pro",costs:{battery_optimal:817,display_original:4501}});
const model=additionalModel(entry);
const rows=[{...model,category:model.deviceCategory,aliases:["RN-98P"]}];

describe("manual models",()=>{
 it("matches exactly once and supports model codes and partial names",()=>{
   const device={brand:"Redmi",model:"Note 98 Pro"};
   expect(suggestModel(device,rows)).toBe(model.id);
   expect(suggestModel(device,rows.concat(rows))).toBe("");
   expect(suggestModel({...device,model:"Note 98"},rows)).toBe("");
   expect(findReferences("rn98p",rows)).toHaveLength(1);
   expect(findReferences("98 note",rows)).toHaveLength(1);
   expect(findReferences("Note 98",[{...rows[0],brand:"Samsung",label:"Galaxy Note 20",aliases:["SM-N980"]}])).toHaveLength(0);
   expect(searchRepairModels("Redmi Note 98 Pro","phone",[publicModel(entry)])[0].id).toBe(model.id);
 });
 it("never invents a price on missing tiers",()=>{
   expect(careEstimate("phone",model.id,"battery","optimal",[model])).toEqual({part:817,work:700,recommended:957});
   expect(careEstimate("phone",model.id,"display","original",[model])?.recommended).toBe(4791);
   expect(careEstimate("phone",model.id,"battery","original",[model])).toBeNull();
   expect(careEstimate("tablet",model.id,"display","original",[model])).toBeNull();
 });
 it("uses the same ranges on the server and in the calculator without sending additional costs",()=>{
   const visible=publicModel(entry);
   expect(JSON.stringify(visible)).not.toMatch(/817|4501|manual/);
   for(const quality of ["standard","optimal","original"] as const) {
     const selection={category:"phone" as const,quality,works:["display","battery"],modelId:model.id};
     const internal=calculateBooking(model.label,selection,[model]);
     expect(calculateBooking(model.label,selection,[visible])).toEqual(internal);
     expect(internal.lines[0].isFallbackEstimate).toBe(quality!=="original");
   }
 });
 it("rejects invalid prices, unexpected fields, missing prices and unsupported laptop displays",()=>{
   for(const costs of [{},{display_standard:0},{battery_optimal:1.1},{price:1}]){
     expect(repairEntry.safeParse({...entry,costs}).success).toBe(false);
   }
   expect(repairEntry.safeParse({...entry,category:"laptop"}).success).toBe(false);
 });
});
