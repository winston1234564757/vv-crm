import { careForItems, careSelections } from "./care-request";
import { z } from "zod";
import type { ShopOrderInput } from "./validation/shop-order";

const money = z.number().int().min(0).max(2147483647);
const confirmation = z.object({
  requestId: z.string().uuid(),
  reservation: z.enum(["pickup", "delivery", "extended"]),
  prices: z.array(money),
  care: careSelections.optional(),
  shippingFree: z.boolean().optional(),
  expected: z.object({
    subtotal: money,
    bundle: money,
    promo: money,
    total: money,
  }),
});

export function parseConfirmation(input: unknown, order: ShopOrderInput) {
  const parsed = confirmation.safeParse(input);
  if (!parsed.success) return null;
  const { prices, expected, reservation, care } = parsed.data;
  if (care && careForItems(care, order.items).length !== care.length) return null;
  if ((reservation === "delivery") !== (order.delivery_method !== "pickup"))
    return null;
  if ((reservation === "delivery") !== (parsed.data.shippingFree !== undefined))
    return null;
  if (
    reservation === "extended" &&
    (expected.total < 1000 ||
      !order.items.some((item) => item.item_type === "device"))
  )
    return null;
  if (
    order.items.some((item) => item.item_type === "service") ||
    prices.length !== order.items.length
  )
    return null;
  if (
    order.items.reduce((sum, item, i) => sum + prices[i] * item.quantity, 0) !==
      expected.subtotal ||
    expected.total !== expected.subtotal - expected.bundle - expected.promo
  )
    return null;
  return parsed.data;
}

// Retain only a digest and an unpredictable key for a lost response in this tab.
export async function checkoutKey(
  scope: string,
  payload: unknown,
  previous?: { digest: string; id: string },
) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  ).join("-");
  if (previous?.digest === digest) return previous;
  const key = "mm_shop_draft_v1:" + scope + ":confirmation";
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      saved?.digest === digest &&
      z.string().uuid().safeParse(saved.id).success
    )
      return { digest, id: saved.id as string };
  } catch {
    /* A private tab can disable storage. */
  }
  const attempt = { digest, id: crypto.randomUUID() };
  try {
    sessionStorage.setItem(key, JSON.stringify(attempt));
  } catch {
    /* Caller also keeps an in-memory copy. */
  }
  return attempt;
}
