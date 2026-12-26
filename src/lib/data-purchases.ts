import { createClient } from "./supabase/server";

export async function getPurchases() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("purchases")
    .select("*, purchase_items(*), suppliers(name)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}


export async function getTradeDrafts() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("trade_in_requests")
    .select("id,draft_id,operation,review_version,review_history,assessment,customer_name,customer_phone,device_model,storage")
    .not("draft_id","is",null).is("purchase_id",null).order("updated_at",{ascending:false});
  if (error?.code === "42703" || error?.code === "PGRST204") return [];
  if (error) throw error;
  return data ?? [];
}

export type TradeDraft = Awaited<ReturnType<typeof getTradeDrafts>>[number];
