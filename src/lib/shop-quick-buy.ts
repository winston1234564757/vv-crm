import { shopOrderItemSchema } from "./validation/shop-common";
import { accessoryToCartCandidate, deviceToCartCandidate, type CartItem } from "./shop-cart";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

type Params = Record<string, string | string[] | undefined>;
type Lookup = {
  device: (id: string) => Promise<PublicShopDevice | null>;
  accessory: (id: string) => Promise<PublicShopAccessory | null>;
};

export type CheckoutSelection =
  | { mode: "cart" }
  | { mode: "unavailable" }
  | { mode: "quick"; item: CartItem; extras?: CartItem[] };

// Never substitute a stored cart for a broken or expired direct purchase.
export async function resolveCheckout(params: Params, lookup: Lookup): Promise<CheckoutSelection> {
  const { buy, id, qty, extra } = params;
  if (buy === undefined && id === undefined && qty === undefined && extra === undefined) return { mode: "cart" };
  const unavailable = { mode: "unavailable" } as const;
  if (typeof qty !== "string" || !/^[1-9]\d*$/.test(qty)) return unavailable;
  const parsed = shopOrderItemSchema.safeParse({ item_type: buy, item_id: id, quantity: qty });
  if (!parsed.success || parsed.data.item_type === "service") return unavailable;
  const { item_id, item_type, quantity } = parsed.data;
  if (item_type === "device") {
    if (quantity !== 1) return unavailable;
    const tokens = extra === undefined ? [] : Array.isArray(extra) ? extra : [extra];
    if (tokens.length > 4) return unavailable;
    const requested = new Map<string, number>();
    for (const token of tokens) {
      const match = /^([^:]+):([1-9]\d*)$/.exec(token);
      if (!match) return unavailable;
      const key = match[1].toLowerCase();
      const line = shopOrderItemSchema.safeParse({ item_type: "accessory", item_id: key, quantity: match[2] });
      if (!line.success || requested.has(key)) return unavailable;
      requested.set(key, line.data.quantity);
    }
    const [device, records] = await Promise.all([
      lookup.device(item_id),
      Promise.all(Array.from(requested.keys(), key => lookup.accessory(key))),
    ]);
    const extras: CartItem[] = [];
    for (const accessory of records) {
      if (!accessory) return unavailable;
      const count = requested.get(accessory.id.toLowerCase());
      if (!count || accessory.stock < count) return unavailable;
      extras.push({ ...accessoryToCartCandidate(accessory), quantity: count });
    }
    if (!device || device.status !== "in_stock") return unavailable;
    return { mode: "quick", item: { ...deviceToCartCandidate(device), quantity }, ...(extras.length ? { extras } : {}) };
  }
  if (extra !== undefined) return unavailable;
  const accessory = await lookup.accessory(item_id);
  if (!accessory || accessory.stock < quantity) return unavailable;
  return { mode: "quick", item: { ...accessoryToCartCandidate(accessory), quantity } };
}
