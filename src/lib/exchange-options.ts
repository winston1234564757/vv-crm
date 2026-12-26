import { createAdminClient } from "./supabase/admin";
import { readShopHolds, isHeld } from "./shop-holds";
import type { ExchangeOption } from "./trade-review";

export async function availableForExchange(): Promise<ExchangeOption[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("devices")
    .select("id,brand,model,storage,color,price")
    .eq("trade_in_enabled", true)
    .eq("is_visible", true)
    .eq("status", "in_stock")
    .gt("price", 0)
    .order("model");
  if (error?.code === "42703" || error?.code === "PGRST204") return [];
  if (error) throw error;
  if (!data?.length) return [];
  const holds = await readShopHolds(supabase);
  return data
    .filter((d) => !isHeld(d.id, holds))
    .map((d) => ({
      id: d.id,
      price: d.price,
      label: [d.brand, d.model, d.storage, d.color].filter(Boolean).join(" "),
    }));
}
