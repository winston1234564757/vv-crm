import { formatCapacity } from "./shop-filters";
import { formatMarketingAccessoryName } from "./accessories-specs";
import { isDiagnosticExport } from "./shop-media";
import { shopConditionLabel } from "./shop-condition-label";
import type {
  PromoAppliesTo,
  PromoDiscountType,
  PromoSource,
  PublicShopAccessory,
  PublicShopDevice,
  ValidatedPromoOffer,
} from "@/types/shop";

export const CART_STORAGE_KEY = "vv_shop_cart_v1";
export const PROMO_STORAGE_KEY = "vv_shop_promo_v1";

export type ShopOverlayId =
  | "cart"
  | "checkout"
  | "service"
  | "trade-in"
  | "search"
  | "menu"
  | "filters"
  | "wishlist"
  | "lightbox";

const SHOP_OVERLAY_IDS: readonly ShopOverlayId[] = [
  "cart",
  "checkout",
  "service",
  "trade-in",
  "search",
  "menu",
  "filters",
  "wishlist",
  "lightbox",
];

export type CartItemType = "device" | "accessory";

export interface CartItem {
  item_type: CartItemType;
  item_id: string;
  title: string;
  subtitle: string | null;
  price: number;
  quantity: number;
  max_quantity: number;
  photo_url: string | null;
  category_type?: string | null;
  old_price?: number | null;
}

export type CartItemCandidate = Omit<CartItem, "quantity">;

export interface CartTotals {
  totalItems: number;
  subtotal: number;
}

function isSameCartItem(
  item: Pick<CartItem, "item_type" | "item_id">,
  itemType: CartItemType,
  itemId: string,
): boolean {
  return item.item_type === itemType && item.item_id === itemId;
}

function normalizeWholePositive(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.floor(value);
}

/**
 * Adds an item to the cart while enforcing stock and uniqueness invariants:
 * - `device` is always capped at quantity 1 (1-of-1 serialized stock).
 * - `accessory` is capped at `candidate.max_quantity` and ignored when `max_quantity <= 0`.
 */
export function addItemToCart(
  items: CartItem[],
  candidate: CartItemCandidate,
  qty = 1,
): CartItem[] {
  const requestedQty = normalizeWholePositive(qty);
  if (requestedQty <= 0) return items;

  const normalizedMax =
    candidate.item_type === "device"
      ? candidate.max_quantity <= 0
        ? 0
        : 1
      : normalizeWholePositive(candidate.max_quantity);

  if (normalizedMax <= 0) return items;

  const existingIndex = items.findIndex((item) =>
    isSameCartItem(item, candidate.item_type, candidate.item_id),
  );

  if (existingIndex === -1) {
    const initialQty =
      candidate.item_type === "device" ? 1 : Math.min(requestedQty, normalizedMax);

    return [
      ...items,
      {
        ...candidate,
        max_quantity: normalizedMax,
        quantity: initialQty,
      },
    ];
  }

  const existing = items[existingIndex];

  // Serialized devices are 1-of-1: never increment or duplicate beyond 1.
  if (candidate.item_type === "device") {
    if (existing.quantity === 1 && existing.max_quantity === 1) {
      return items;
    }
    return items.map((item, idx) =>
      idx === existingIndex ? { ...item, max_quantity: 1, quantity: 1 } : item,
    );
  }

  const nextQty = Math.min(existing.quantity + requestedQty, normalizedMax);
  if (nextQty === existing.quantity && existing.max_quantity === normalizedMax) {
    return items;
  }

  return items.map((item, idx) =>
    idx === existingIndex
      ? {
          ...item,
          title: candidate.title,
          subtitle: candidate.subtitle,
          price: candidate.price,
          photo_url: candidate.photo_url,
          ...(candidate.category_type !== undefined
            ? { category_type: candidate.category_type }
            : {}),
          ...(candidate.old_price !== undefined ? { old_price: candidate.old_price } : {}),
          max_quantity: normalizedMax,
          quantity: nextQty,
        }
      : item,
  );
}

/**
 * Updates quantity for an item in the cart.
 * Removes the item if `nextQty <= 0`, and clamps to `max_quantity` (`1` for devices).
 */
export function updateCartItemQty(
  items: CartItem[],
  itemType: CartItemType,
  itemId: string,
  nextQty: number,
): CartItem[] {
  if (!Number.isFinite(nextQty)) return items;

  const normalizedQty = Math.floor(nextQty);
  if (normalizedQty <= 0) {
    return removeCartItem(items, itemType, itemId);
  }

  let changed = false;
  const nextItems: CartItem[] = [];

  for (const item of items) {
    if (!isSameCartItem(item, itemType, itemId)) {
      nextItems.push(item);
      continue;
    }

    const effectiveMax =
      item.item_type === "device" ? 1 : normalizeWholePositive(item.max_quantity);

    if (effectiveMax <= 0) {
      changed = true;
      continue;
    }

    const clampedQty = Math.min(normalizedQty, effectiveMax);
    if (clampedQty !== item.quantity) {
      changed = true;
      nextItems.push({ ...item, quantity: clampedQty });
    } else {
      nextItems.push(item);
    }
  }

  return changed ? nextItems : items;
}

/** Removes a matching item from the cart. */
export function removeCartItem(
  items: CartItem[],
  itemType: CartItemType,
  itemId: string,
): CartItem[] {
  const filtered = items.filter((item) => !isSameCartItem(item, itemType, itemId));
  return filtered.length === items.length ? items : filtered;
}

/** Computes total unit count and monetary subtotal for the cart. */
export function getCartTotals(items: CartItem[]): CartTotals {
  let totalItems = 0;
  let subtotal = 0;

  for (const item of items) {
    totalItems += item.quantity;
    subtotal += item.price * item.quantity;
  }

  return { totalItems, subtotal };
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function toValidCartItem(raw: unknown): CartItem | null {
  if (!isPlainRecord(raw)) return null;

  const {
    item_type,
    item_id,
    title,
    subtitle,
    price,
    quantity,
    max_quantity,
    photo_url,
    category_type,
    old_price,
  } = raw;

  if (item_type !== "device" && item_type !== "accessory") return null;
  if (typeof item_id !== "string" || item_id.trim().length === 0) return null;
  if (typeof title !== "string" || title.trim().length === 0) return null;
  if (subtitle !== undefined && subtitle !== null && typeof subtitle !== "string") return null;
  if (photo_url !== undefined && photo_url !== null && typeof photo_url !== "string") return null;
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) return null;
  if (typeof quantity !== "number" || !Number.isFinite(quantity)) return null;
  if (typeof max_quantity !== "number" || !Number.isFinite(max_quantity)) return null;

  const safeMax = item_type === "device" ? 1 : Math.floor(max_quantity);
  if (safeMax <= 0) return null;

  const safeQty = Math.min(Math.floor(quantity), safeMax);
  if (safeQty <= 0) return null;

  const result: CartItem = {
    item_type,
    item_id,
    title,
    subtitle: subtitle ?? null,
    price,
    quantity: safeQty,
    max_quantity: safeMax,
    photo_url: isDiagnosticExport(photo_url) ? null : photo_url ?? null,
  };

  if (typeof category_type === "string" && category_type.trim().length > 0) {
    result.category_type = category_type.trim();
  } else if (category_type === null) {
    result.category_type = null;
  }

  if (typeof old_price === "number" && Number.isFinite(old_price) && old_price >= 0) {
    result.old_price = old_price;
  } else if (old_price === null) {
    result.old_price = null;
  }

  return result;
}

/**
 * Safely parses and validates a serialized cart JSON string from `localStorage`.
 * Never throws and discards malformed or corrupt entries.
 */
export function parseStoredCart(raw: string | null): CartItem[] {
  if (!raw || raw.trim().length === 0) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const seen = new Set<string>();
  const result: CartItem[] = [];

  for (const entry of parsed) {
    const valid = toValidCartItem(entry);
    if (!valid) continue;

    const key = `${valid.item_type}:${valid.item_id}`;
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(valid);
  }

  return result;
}

function isPromoSource(value: unknown): value is PromoSource {
  return value === "partner" || value === "promotion";
}

function isPromoDiscountType(value: unknown): value is PromoDiscountType {
  return value === "percent" || value === "fixed";
}

function isPromoAppliesTo(value: unknown): value is PromoAppliesTo {
  return value === "all" || value === "devices" || value === "accessories";
}

function parseNullableIsoTimestamp(value: unknown): string | null | undefined {
  if (value === null) return null;
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || Number.isNaN(Date.parse(trimmed))) return undefined;
  return trimmed;
}

/**
 * Safely parses and validates a serialized `ValidatedPromoOffer` JSON string from `localStorage`.
 * Never throws and returns `null` for corrupt, incomplete, or invalid promo entries.
 */
export function parseStoredPromo(raw: string | null): ValidatedPromoOffer | null {
  if (!raw || raw.trim().length === 0) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isPlainRecord(parsed)) return null;

  const {
    code,
    source,
    title,
    discountType,
    discountValue,
    minOrderAmount,
    maxDiscountAmount,
    appliesTo,
    startsAt,
    endsAt,
  } = parsed;

  if (typeof code !== "string" || code.trim().length === 0) return null;
  if (!isPromoSource(source)) return null;
  if (typeof title !== "string" || title.trim().length === 0) return null;
  if (!isPromoDiscountType(discountType)) return null;
  if (typeof discountValue !== "number" || !Number.isFinite(discountValue) || discountValue <= 0) {
    return null;
  }
  if (
    typeof minOrderAmount !== "number" ||
    !Number.isFinite(minOrderAmount) ||
    minOrderAmount < 0
  ) {
    return null;
  }
  if (
    maxDiscountAmount !== null &&
    (typeof maxDiscountAmount !== "number" ||
      !Number.isFinite(maxDiscountAmount) ||
      maxDiscountAmount < 0)
  ) {
    return null;
  }
  if (!isPromoAppliesTo(appliesTo)) return null;

  const safeStartsAt = parseNullableIsoTimestamp(startsAt);
  if (safeStartsAt === undefined) return null;

  const safeEndsAt = parseNullableIsoTimestamp(endsAt);
  if (safeEndsAt === undefined) return null;

  return {
    code: code.trim().toUpperCase(),
    source,
    title: title.trim(),
    discountType,
    discountValue,
    minOrderAmount,
    maxDiscountAmount,
    appliesTo,
    startsAt: safeStartsAt,
    endsAt: safeEndsAt,
  };
}

/**
 * Returns `true` if any storefront overlay (`cart`, `checkout`, `service`, `trade-in`, `search`, `menu`) is active.
 */
export function hasAnyActiveOverlay(
  activeSet: ReadonlySet<ShopOverlayId> | Record<ShopOverlayId, boolean>,
): boolean {
  if (activeSet instanceof Set || ("has" in activeSet && typeof activeSet.has === "function")) {
    const set = activeSet as ReadonlySet<ShopOverlayId>;
    return SHOP_OVERLAY_IDS.some((id) => set.has(id));
  }

  const record = activeSet as Record<ShopOverlayId, boolean>;
  return SHOP_OVERLAY_IDS.some((id) => Boolean(record[id]));
}

/** Maps a public device DTO into a cart candidate. */
export function deviceToCartCandidate(device: PublicShopDevice): CartItemCandidate {
  const title = [device.brand, device.model].filter(Boolean).join(" ").trim() || "Пристрій";
  const conditionLabel = shopConditionLabel(device.condition_grade);
  const subtitle =
    [formatCapacity(device.storage), device.ram && formatCapacity(device.ram) + " RAM", device.color, conditionLabel].filter(Boolean).join(" · ") || null;

  return {
    item_type: "device",
    item_id: device.id,
    title,
    subtitle,
    price: device.price,
    max_quantity: 1,
    photo_url: device.photo_urls[0] ?? null,
    category_type: device.type,
    old_price: device.old_price ?? null,
  };
}

/** Maps a public accessory DTO into a cart candidate. */
export function accessoryToCartCandidate(acc: PublicShopAccessory): CartItemCandidate {
  const name = formatMarketingAccessoryName(acc);
  const [title, model] = acc.type === "screen_protector" ? name.split(/ для (.+)/) : [name];
  const subtitle =
    [model || (acc.compatible_model && !name.includes(acc.compatible_model) ? acc.compatible_model : null), acc.power_watts ? `${acc.power_watts} Вт` : null]
      .filter(Boolean)
      .join(" · ") || null;

  return {
    item_type: "accessory",
    item_id: acc.id,
    title,
    subtitle,
    price: acc.price,
    max_quantity: acc.stock,
    photo_url: acc.photo_urls[0] ?? null,
    category_type: acc.type,
    old_price: acc.old_price ?? null,
  };
}

// Only subtract the confirmed lines. Another tab may have modified the cart in flight.
export function subtractPurchasedItems(current: CartItem[], purchased: CartItem[]): CartItem[] {
  return purchased.reduce((items, purchase) => {
    const item = items.find(row => row.item_type === purchase.item_type && row.item_id === purchase.item_id);
    if (!item) return items;
    return updateCartItemQty(items, item.item_type, item.item_id, item.quantity - purchase.quantity);
  }, current);
}

export function quickBuyHref(type: CartItemType, id: string, quantity = 1, extras: CartItem[] = []) {
  const params = new URLSearchParams({ buy: type, id, qty: String(quantity) });
  for (const extra of extras) params.append("extra", extra.item_id + ":" + extra.quantity);
  return "/shop/checkout?" + params;
}

export type StockSnapshot = { price: number; available: number };

// Missing lines remain visible until the buyer removes them. Never silently change a quantity.
export function reviewCart(items: CartItem[], stock: Map<string, StockSnapshot>) {
  const conflicts: string[] = [];
  const priceChanges: string[] = [];
  const revised = items.map(item => {
    const current = stock.get(item.item_type + ":" + item.item_id);
    if (!current || current.available < item.quantity) {
      conflicts.push(item.title + (current?.available ? " · доступно " + current.available + " шт." : " · немає в наявності"));
    }
    if (!current) return item;
    if (item.price !== current.price) {
      priceChanges.push(item.title + " · " + item.price + " → " + current.price + " грн");
    }
    return { ...item, price: current.price, max_quantity: current.available };
  });
  return { conflicts, priceChanges, revised };
}
