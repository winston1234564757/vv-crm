import "server-only";
import {createAdminClient} from "./supabase/admin";
import {REPAIR_MODELS} from "./repair-price-engine";
import {additionalModel, publicModel, repairEntry} from "./repair-supplement";

export async function repairEntries() {
  const {data,error}=await createAdminClient().rpc("shop_repair_models",{});
  if(error)throw new Error("Прайс ремонту недоступний");
  return repairEntry.array().parse(data);
}
export async function workshopModels() {
  return [...REPAIR_MODELS,...(await repairEntries()).map(additionalModel)];
}
export async function publicRepairModels() {
  try {return (await repairEntries()).map(publicModel);}
  catch {console.error("Не вдалося прочитати додаткові моделі ремонту"); return [];}
}
