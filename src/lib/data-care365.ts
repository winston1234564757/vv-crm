import {createAdminClient} from "@/lib/supabase/admin";
import {offerSchema,publicCarePrices,type CarePrice} from "@/lib/care365";

export async function readCareOffers(id:string|null,history=false) {
 const {data,error}=await createAdminClient().rpc("shop_care_prices",{p_device:id,p_history:history});
 if(error)throw new Error("Не вдалося звірити захист.");
 return offerSchema.array().parse(data);
}
export async function readCarePrices(id:string):Promise<CarePrice[]>{
 try{return publicCarePrices(await readCareOffers(id))}
 catch{return []}
}
