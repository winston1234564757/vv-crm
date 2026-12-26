import { REPAIR_MODELS,repairPartCosts,getWorkTypeSpec } from "./repair-price-engine";
import type { CarePart,CareTier } from "./care365";

export function careEstimate(category:string,modelId:string,kind:CarePart,tier:CareTier,models=REPAIR_MODELS) {
  const exact=models.find(row=>row.id===modelId && row.deviceCategory===category);
  if(!exact || !getWorkTypeSpec(kind).deviceCategories.includes(exact.deviceCategory))return null;
  const costs=repairPartCosts(exact,kind,tier);
  if(!costs)return null;
  return {...costs,recommended:costs.part+Math.round(costs.work/5)};
}
