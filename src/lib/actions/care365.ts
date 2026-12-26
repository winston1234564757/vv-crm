"use server";
import {z} from "zod";
import {revalidatePath} from "next/cache";
import {requireRole} from "@/lib/utils/rbac";
import {createAdminClient} from "@/lib/supabase/admin";
import {readCareOffers} from "@/lib/data-care365";
import {kindSchema,tierSchema,priceSchema,type CareWorkspace} from "@/lib/care365";
import {careEstimate} from "@/lib/care365-pricing";
import {repairEntries,workshopModels} from "@/lib/data-repair-models";
import {repairEntry,modelKey} from "@/lib/repair-supplement";
import {REPAIR_MODELS} from "@/lib/repair-price-engine";

const id=z.string().uuid();
const spec=z.object({category:z.enum(["phone","tablet","laptop"]),model:z.string().min(1).max(100),kind:kindSchema,tier:tierSchema});

export async function loadCareWorkspace():Promise<CareWorkspace> {
 const {role}=await requireRole(["owner","manager"]);
 const [items,offers,entries]=await Promise.all([

 createAdminClient().from("devices").select("id,brand,model,type,color,storage,price").eq("is_visible",true).eq("status","in_stock").gt("price",0).in("type",["phone","tablet","laptop"]).order("model"),
 readCareOffers(null).catch(()=>null),repairEntries()]);
 return {
 devices:items.data??[],offers:offers??[],ready:!items.error && offers!==null,owner:role==="owner",
 models:[...entries.map(entry=>({id:entry.id!,brand:entry.brand,label:entry.label,category:entry.category,entry:role==="owner"?entry:undefined})),
 ...REPAIR_MODELS.map(({id,label,brand,aliases,deviceCategory})=>({id,label,brand,aliases,category:deviceCategory}))],
 };
}
export async function saveRepairEntry(input:unknown) {
 const {user}=await requireRole(["owner"]);
 const parsed=repairEntry.safeParse(input);
 if(!parsed.success)return {error:"Вкажіть бренд, назву моделі й хоча б одну цілу ціну від 1 до 9 999 999 грн."};
 const row=parsed.data;
 if(!modelKey(row.label) || !modelKey(row.brand))return {error:"Перевірте назву моделі та бренд."};
 const models=await workshopModels();
 if(models.some(m=>m.id!==row.id && m.deviceCategory===row.category &&
    [m.label,...(m.aliases??[])].some(name=>modelKey(name)===modelKey(row.label))))
    return {error:"Ця модель вже є у прайсі. Знайдіть її за назвою або кодом."};
 const {data,error}=await createAdminClient().rpc("save_shop_repair_model",{
  p_actor:user.id,p_revision:row.revision,p_id:row.id,p_category:row.category,p_label:row.label,p_brand:row.brand,p_costs:row.costs,
 });
 if(error || !data)return {error:error?.code==="23505"?"Модель уже є у прайсі.":"Не збережено. Оновіть прайс і перевірте дані."};
 revalidatePath("/shop/repair");
 revalidatePath("/shop/repair/booking");
 revalidatePath("/admin/storefront");
 return {id:data};
}

export async function loadCareHistory(device:string){
 await requireRole(["owner","manager"]);
 return readCareOffers(id.parse(device),true);
}
export async function estimateCare(input:unknown){
 await requireRole(["owner","manager"]);
 const {category,model,kind,tier}=spec.parse(input);
 return careEstimate(category,model,kind,tier,id.safeParse(model).success ? await workshopModels() : REPAIR_MODELS);
}
const approval=z.object({
 device:z.object({id,type:z.string(),brand:z.string().nullable(),model:z.string().nullable(),storage:z.string().nullable(),color:z.string().nullable(),price:priceSchema}),
 kind:kindSchema,revision:z.number().int().nonnegative(),
 approval:spec.extend({price:priceSchema,confirmed:z.literal(true)}).nullable()
});
export async function changeCarePrice(input:unknown){
 const {user}=await requireRole(["owner"]);
 const parsed=approval.safeParse(input);
 if(!parsed.success)return {error:"Перевірте модель, клас, суму та підтвердження."};
 const {device,kind,revision,approval:a}=parsed.data;
 const models=a && id.safeParse(a.model).success ? await workshopModels() : REPAIR_MODELS;
 const reference=a && models.find(row=>row.id===a.model && row.deviceCategory===device.type);
 if(a && (!reference || a.category!==device.type || a.kind!==kind || !careEstimate(a.category,a.model,kind,a.tier,models)))return {error:"Для цього варіанта немає точного розрахунку."};
 const {error}=await createAdminClient().rpc("set_shop_care_price",{
 p_actor:user.id,p_device:device.id,p_kind:kind,p_revision:revision,
 p_offer:a && reference?{device,model_id:reference.id,model_label:reference.label,category:reference.deviceCategory,tier:a.tier,price:a.price}:null,
 });
 if(error)return {error:error.code==="MM004"?"Картка змінилася або пристрій зарезервовано. Оновіть дані.":"Ціну не змінено. Перевірте права доступу й наявність пристрою."};
 revalidatePath("/shop/device/"+device.id);
 revalidatePath("/admin/storefront");
 return {error:null};
}

export async function confirmCareDelivery(saleId:string,day:string) {
  const {user}=await requireRole(["owner","manager"]);
  if (!id.safeParse(saleId).success || !z.iso.date().safeParse(day).success)
    return {error:"Вкажіть дату отримання."};
  const {error}=await createAdminClient().rpc("issue_shop_care",{
    p_actor:user.id,p_sale:saleId,p_day:day,
  });
  if (error) return {error:"Перевірте дату отримання й оновіть чек. Змінити зафіксовану дату не можна."};
  revalidatePath("/admin/sales");
  revalidatePath("/admin/sales/"+saleId);
  return {error:null};
}
