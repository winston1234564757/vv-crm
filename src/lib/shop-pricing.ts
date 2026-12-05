import type { CartItem } from "@/lib/shop-cart";
import type {
  BundleDiscountType,
  CartBundleLineDiscount,
  CartPricingBreakdown,
  FreeShippingProgress,
  PromoDiscountType,
  PublicShopBundleRule,
  ValidatedPromoOffer,
} from "@/types/shop";

export interface BundleDiscountBreakdown {
  devicesSubtotal: number;
  accessoriesSubtotal: number;
  accessoriesNetTotal: number;
  subtotal: number;
  bundleDiscount: number;
  subtotalAfterBundle: number;
  lineDiscounts: CartBundleLineDiscount[];
}

export interface BundleComputationOptions {
  now?: Date;
  categoryLookup?: Record<string, string>;
}

export interface PromoComputationParams {
  items: ReadonlyArray<CartItem>;
  bundleBreakdown: BundleDiscountBreakdown;
  promo: ValidatedPromoOffer | null | undefined;
  now?: Date;
}

export interface PromoDiscountResult {
  promoDiscount: number;
  promoEligible: boolean;
  reason: string | null;
  eligibleAmount: number;
  finalTotal: number;
}

export interface CartPricingParams {
  items: ReadonlyArray<CartItem>;
  bundles: ReadonlyArray<PublicShopBundleRule>;
  promo?: ValidatedPromoOffer | null;
  now?: Date;
  categoryLookup?: Record<string, string>;
}

interface DeviceUnit {
  deviceType: string | null;
}

interface AccessoryUnit {
  item_id: string;
  price: number;
  accessoryType: string | null;
}

interface BundleMatchCandidate {
  accUnitIdx: number;
  deviceUnitIdx: number;
  unitDiscount: number;
  priority: number;
  ruleTitle: string;
}

/**
 * Checks whether `now` falls inside the `[startsAt, endsAt)` schedule window.
 * Null bounds are treated as open-ended; invalid ISO dates fail closed.
 */
export function isWithinScheduleWindow(
  startsAt: string | null | undefined,
  endsAt: string | null | undefined,
  now: Date = new Date(),
): boolean {
  const nowMs = now.getTime();
  if (!Number.isFinite(nowMs)) return false;

  if (startsAt) {
    const startMs = Date.parse(startsAt);
    if (Number.isNaN(startMs) || nowMs < startMs) {
      return false;
    }
  }

  if (endsAt) {
    const endMs = Date.parse(endsAt);
    if (Number.isNaN(endMs) || nowMs >= endMs) {
      return false;
    }
  }

  return true;
}

/**
 * Computes integer rounded discount percent when `oldPrice > price`, otherwise `0`.
 */
export function computeDiscountPercent(
  price: number,
  oldPrice: number | null | undefined,
): number {
  if (
    typeof price !== "number" ||
    typeof oldPrice !== "number" ||
    !Number.isFinite(price) ||
    !Number.isFinite(oldPrice) ||
    price < 0 ||
    oldPrice <= 0 ||
    oldPrice <= price
  ) {
    return 0;
  }

  return Math.round(((oldPrice - price) / oldPrice) * 100);
}

/**
 * Calculates a clamped integer discount amount for a given base amount and rule.
 */
export function calculateRuleDiscountAmount(
  baseAmount: number,
  discountType: PromoDiscountType | BundleDiscountType,
  discountValue: number,
  maxDiscountAmount: number | null = null,
): number {
  if (
    !Number.isFinite(baseAmount) ||
    !Number.isFinite(discountValue) ||
    baseAmount <= 0 ||
    discountValue <= 0
  ) {
    return 0;
  }

  const safeBase = Math.max(0, Math.round(baseAmount));
  let rawDiscount =
    discountType === "percent"
      ? Math.round((safeBase * Math.min(100, discountValue)) / 100)
      : Math.round(discountValue);

  if (
    discountType === "percent" &&
    typeof maxDiscountAmount === "number" &&
    Number.isFinite(maxDiscountAmount) &&
    maxDiscountAmount > 0
  ) {
    rawDiscount = Math.min(rawDiscount, Math.round(maxDiscountAmount));
  }

  return Math.max(0, Math.min(safeBase, rawDiscount));
}

function resolveCategoryType(
  item: CartItem,
  categoryLookup?: Record<string, string>,
): string | null {
  if (typeof item.category_type === "string" && item.category_type.trim().length > 0) {
    return item.category_type.trim();
  }
  const lookedUp = categoryLookup?.[item.item_id];
  if (typeof lookedUp === "string" && lookedUp.trim().length > 0) {
    return lookedUp.trim();
  }
  return null;
}

function normalizeWholeQty(quantity: number): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  return Math.floor(quantity);
}

function buildEmptyBundleBreakdown(
  devicesSubtotal: number,
  accessoriesSubtotal: number,
): BundleDiscountBreakdown {
  const subtotal = devicesSubtotal + accessoriesSubtotal;
  return {
    devicesSubtotal,
    accessoriesSubtotal,
    accessoriesNetTotal: accessoriesSubtotal,
    subtotal,
    bundleDiscount: 0,
    subtotalAfterBundle: subtotal,
    lineDiscounts: [],
  };
}

/**
 * Computes cart bundle discounts enforcing strictly max 1 discounted accessory unit
 * per device in the cart and picking the largest discount per unit across active rules.
 */
export function computeBundleDiscounts(
  items: ReadonlyArray<CartItem>,
  bundles: ReadonlyArray<PublicShopBundleRule>,
  options: BundleComputationOptions = {},
): BundleDiscountBreakdown {
  const now = options.now ?? new Date();
  const categoryLookup = options.categoryLookup;

  let devicesSubtotal = 0;
  let accessoriesSubtotal = 0;
  const deviceUnits: DeviceUnit[] = [];
  const accessoryItems: Array<{ item: CartItem; qty: number; type: string | null }> = [];

  for (const item of items) {
    const qty = normalizeWholeQty(item.quantity);
    if (qty <= 0) continue;

    const unitPrice = Number.isFinite(item.price) && item.price > 0 ? Math.round(item.price) : 0;
    const lineTotal = unitPrice * qty;

    if (item.item_type === "device") {
      devicesSubtotal += lineTotal;
      const deviceType = resolveCategoryType(item, categoryLookup);
      for (let i = 0; i < qty; i += 1) {
        deviceUnits.push({ deviceType });
      }
    } else if (item.item_type === "accessory") {
      accessoriesSubtotal += lineTotal;
      accessoryItems.push({
        item,
        qty,
        type: resolveCategoryType(item, categoryLookup),
      });
    }
  }

  if (deviceUnits.length === 0 || accessoryItems.length === 0 || bundles.length === 0) {
    return buildEmptyBundleBreakdown(devicesSubtotal, accessoriesSubtotal);
  }

  const activeRules = bundles.filter((rule) =>
    isWithinScheduleWindow(rule.starts_at, rule.ends_at, now),
  );
  if (activeRules.length === 0) {
    return buildEmptyBundleBreakdown(devicesSubtotal, accessoriesSubtotal);
  }

  const accUnits: AccessoryUnit[] = [];
  for (const entry of accessoryItems) {
    if (!entry.type) continue;
    const cappedQty = Math.min(entry.qty, deviceUnits.length);
    const unitPrice =
      Number.isFinite(entry.item.price) && entry.item.price > 0
        ? Math.round(entry.item.price)
        : 0;
    for (let i = 0; i < cappedQty; i += 1) {
      accUnits.push({
        item_id: entry.item.item_id,
        price: unitPrice,
        accessoryType: entry.type,
      });
    }
  }

  if (accUnits.length === 0) {
    return buildEmptyBundleBreakdown(devicesSubtotal, accessoriesSubtotal);
  }

  const candidates: BundleMatchCandidate[] = [];

  for (let accIdx = 0; accIdx < accUnits.length; accIdx += 1) {
    const accUnit = accUnits[accIdx];
    for (let devIdx = 0; devIdx < deviceUnits.length; devIdx += 1) {
      const devUnit = deviceUnits[devIdx];
      let bestCandidate: BundleMatchCandidate | null = null;

      for (const rule of activeRules) {
        if (rule.target_accessory_type !== accUnit.accessoryType) continue;
        if (
          rule.trigger_device_type !== null &&
          rule.trigger_device_type !== devUnit.deviceType
        ) {
          continue;
        }

        const unitDiscount = calculateRuleDiscountAmount(
          accUnit.price,
          rule.discount_type,
          rule.discount_value,
          null,
        );
        if (unitDiscount <= 0) continue;

        if (
          bestCandidate === null ||
          unitDiscount > bestCandidate.unitDiscount ||
          (unitDiscount === bestCandidate.unitDiscount &&
            rule.priority < bestCandidate.priority)
        ) {
          bestCandidate = {
            accUnitIdx: accIdx,
            deviceUnitIdx: devIdx,
            unitDiscount,
            priority: rule.priority,
            ruleTitle: rule.title,
          };
        }
      }

      if (bestCandidate !== null) {
        candidates.push(bestCandidate);
      }
    }
  }

  if (candidates.length === 0) {
    return buildEmptyBundleBreakdown(devicesSubtotal, accessoriesSubtotal);
  }

  candidates.sort((a, b) => {
    if (b.unitDiscount !== a.unitDiscount) return b.unitDiscount - a.unitDiscount;
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.accUnitIdx !== b.accUnitIdx) return a.accUnitIdx - b.accUnitIdx;
    return a.deviceUnitIdx - b.deviceUnitIdx;
  });

  const usedDevices = new Set<number>();
  const usedAccUnits = new Set<number>();
  const lineDiscountMap = new Map<string, CartBundleLineDiscount>();
  let bundleDiscount = 0;

  for (const candidate of candidates) {
    if (usedDevices.has(candidate.deviceUnitIdx) || usedAccUnits.has(candidate.accUnitIdx)) {
      continue;
    }
    usedDevices.add(candidate.deviceUnitIdx);
    usedAccUnits.add(candidate.accUnitIdx);

    const itemId = accUnits[candidate.accUnitIdx].item_id;
    bundleDiscount += candidate.unitDiscount;

    const existing = lineDiscountMap.get(itemId);
    if (existing) {
      existing.discountedQty += 1;
      existing.totalDiscount += candidate.unitDiscount;
    } else {
      lineDiscountMap.set(itemId, {
        item_id: itemId,
        discountedQty: 1,
        totalDiscount: candidate.unitDiscount,
        ruleTitle: candidate.ruleTitle,
      });
    }
  }

  const subtotal = devicesSubtotal + accessoriesSubtotal;
  const clampedBundleDiscount = Math.min(bundleDiscount, accessoriesSubtotal);
  const accessoriesNetTotal = Math.max(0, accessoriesSubtotal - clampedBundleDiscount);
  const subtotalAfterBundle = Math.max(0, subtotal - clampedBundleDiscount);

  return {
    devicesSubtotal,
    accessoriesSubtotal,
    accessoriesNetTotal,
    subtotal,
    bundleDiscount: clampedBundleDiscount,
    subtotalAfterBundle,
    lineDiscounts: Array.from(lineDiscountMap.values()),
  };
}

/**
 * Evaluates a validated promo offer against the post-bundle cart breakdown.
 */
export function computePromoDiscount({
  items,
  bundleBreakdown,
  promo,
  now = new Date(),
}: PromoComputationParams): PromoDiscountResult {
  const baseTotal = bundleBreakdown.subtotalAfterBundle;

  if (!promo) {
    return {
      promoDiscount: 0,
      promoEligible: false,
      reason: null,
      eligibleAmount: 0,
      finalTotal: baseTotal,
    };
  }

  if (items.length === 0 || baseTotal <= 0) {
    return {
      promoDiscount: 0,
      promoEligible: false,
      reason: "Кошик порожній — додайте товари для застосування промокоду.",
      eligibleAmount: 0,
      finalTotal: baseTotal,
    };
  }

  if (!isWithinScheduleWindow(promo.startsAt, promo.endsAt, now)) {
    const startsInFuture =
      promo.startsAt !== null && Date.parse(promo.startsAt) > now.getTime();
    return {
      promoDiscount: 0,
      promoEligible: false,
      reason: startsInFuture
        ? "Акція за цим промокодом ще не розпочалася."
        : "Термін дії цього промокоду вже закінчився.",
      eligibleAmount: 0,
      finalTotal: baseTotal,
    };
  }

  if (baseTotal < promo.minOrderAmount) {
    return {
      promoDiscount: 0,
      promoEligible: false,
      reason: `Мінімальна сума замовлення для цього промокоду — ${promo.minOrderAmount} грн.`,
      eligibleAmount: 0,
      finalTotal: baseTotal,
    };
  }

  let eligibleAmount = baseTotal;
  if (promo.appliesTo === "devices") {
    eligibleAmount = bundleBreakdown.devicesSubtotal;
  } else if (promo.appliesTo === "accessories") {
    eligibleAmount = bundleBreakdown.accessoriesNetTotal;
  }

  if (eligibleAmount <= 0) {
    return {
      promoDiscount: 0,
      promoEligible: false,
      reason:
        promo.appliesTo === "devices"
          ? "Цей промокод діє лише на пристрої."
          : "Цей промокод діє лише на аксесуари.",
      eligibleAmount: 0,
      finalTotal: baseTotal,
    };
  }

  const rawPromoDiscount = calculateRuleDiscountAmount(
    eligibleAmount,
    promo.discountType,
    promo.discountValue,
    promo.maxDiscountAmount,
  );
  const promoDiscount = Math.min(rawPromoDiscount, baseTotal);
  const finalTotal = Math.max(0, baseTotal - promoDiscount);

  return {
    promoDiscount,
    promoEligible: promoDiscount > 0,
    reason: null,
    eligibleAmount,
    finalTotal,
  };
}

/**
 * Computes the complete cart pricing breakdown combining bundle discounts and promo code.
 */
export function computeCartPricingBreakdown({
  items,
  bundles,
  promo = null,
  now = new Date(),
  categoryLookup,
}: CartPricingParams): CartPricingBreakdown {
  const bundleBreakdown = computeBundleDiscounts(items, bundles, { now, categoryLookup });
  const promoResult = computePromoDiscount({ items, bundleBreakdown, promo, now });

  return {
    devicesSubtotal: bundleBreakdown.devicesSubtotal,
    accessoriesSubtotal: bundleBreakdown.accessoriesSubtotal,
    accessoriesNetTotal: bundleBreakdown.accessoriesNetTotal,
    subtotal: bundleBreakdown.subtotal,
    bundleDiscount: bundleBreakdown.bundleDiscount,
    subtotalAfterBundle: bundleBreakdown.subtotalAfterBundle,
    bundleLineDiscounts: bundleBreakdown.lineDiscounts,
    promoDiscount: promoResult.promoDiscount,
    promoEligible: promoResult.promoEligible,
    promoReason: promoResult.reason,
    totalDiscount: bundleBreakdown.bundleDiscount + promoResult.promoDiscount,
    finalTotal: promoResult.finalTotal,
  };
}

/**
 * Picks the highest-value bundle rule from a list, preferring percent rules over fixed
 * and breaking ties by highest value then lowest priority number.
 */
export function pickBestBundleRule(
  rules: ReadonlyArray<PublicShopBundleRule>,
): PublicShopBundleRule | null {
  if (rules.length === 0) return null;
  return [...rules].sort((a, b) => {
    if (a.discount_type !== b.discount_type) {
      return a.discount_type === "percent" ? -1 : 1;
    }
    if (b.discount_value !== a.discount_value) {
      return b.discount_value - a.discount_value;
    }
    return a.priority - b.priority;
  })[0];
}

/**
 * Computes progress toward the free-shipping threshold.
 */
export function computeFreeShippingProgress(
  finalTotal: number,
  threshold: number | null | undefined,
): FreeShippingProgress {
  if (
    typeof threshold !== "number" ||
    !Number.isFinite(threshold) ||
    threshold <= 0
  ) {
    return {
      enabled: false,
      threshold: 0,
      remaining: 0,
      unlocked: false,
      percent: 0,
    };
  }

  const safeThreshold = Math.round(threshold);
  const safeTotal = Number.isFinite(finalTotal) ? Math.max(0, Math.round(finalTotal)) : 0;
  const remaining = Math.max(0, safeThreshold - safeTotal);
  const unlocked = remaining === 0;
  const percent = unlocked
    ? 100
    : Math.min(100, Math.max(0, Math.round((safeTotal / safeThreshold) * 100)));

  return {
    enabled: true,
    threshold: safeThreshold,
    remaining,
    unlocked,
    percent,
  };
}
