import type { createAdminClient } from "./supabase/admin";

type HoldMap = Record<string, number>;

// The service role sees counts only. No customer or order references cross into the catalog.
export async function readShopHolds(client: ReturnType<typeof createAdminClient>): Promise<HoldMap> {
  const rpc = client as unknown as {
    rpc: (name: "shop_held_quantities") => Promise<{ data: HoldMap | null; error: { code?: string } | null }>;
  };
  const { data, error } = await rpc.rpc("shop_held_quantities");
  // The pre-migration catalog has no reservations. New orders still require the checkout RPC.
  if (error?.code === "PGRST202") return {};
  if (error || !data) throw new Error("Не вдалося перевірити резерви товарів");
  return data;
}

export function availableAccessory<T extends { id: string; stock: number }>(item: T, holds: HoldMap): T {
  const reserved = holds["accessory:" + item.id] ?? 0;
  return reserved ? { ...item, stock: Math.max(0, item.stock - reserved) } : item;
}

export function isHeld(id: string, holds: HoldMap) {
  return (holds["device:" + id] ?? 0) > 0;
}
