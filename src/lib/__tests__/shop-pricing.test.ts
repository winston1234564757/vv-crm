import { describe, expect, it } from "vitest";
import {
  computeBundleDiscounts,
  computeCartPricingBreakdown,
  computeDiscountPercent,
  computeFreeShippingProgress,
  computePromoDiscount,
  isWithinScheduleWindow,
} from "@/lib/shop-pricing";
import type { CartItem } from "@/lib/shop-cart";
import type { PublicShopBundleRule, ValidatedPromoOffer } from "@/types/shop";

function makeDeviceItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    item_type: "device",
    item_id: "dev-1",
    title: "Apple iPhone 15 Pro",
    subtitle: "256GB",
    price: 35000,
    quantity: 1,
    max_quantity: 1,
    photo_url: null,
    category_type: "phone",
    old_price: null,
    ...overrides,
  };
}

function makeAccessoryItem(overrides: Partial<CartItem> = {}): CartItem {
  return {
    item_type: "accessory",
    item_id: "acc-1",
    title: "Захисне скло 3D",
    subtitle: "iPhone 15 Pro",
    price: 500,
    quantity: 1,
    max_quantity: 10,
    photo_url: null,
    category_type: "screen_protector",
    old_price: null,
    ...overrides,
  };
}

function makeBundleRule(overrides: Partial<PublicShopBundleRule> = {}): PublicShopBundleRule {
  return {
    id: "bundle-1",
    title: "Скло -15% до смартфона",
    trigger_item_type: "device",
    trigger_device_type: "phone",
    target_accessory_type: "screen_protector",
    discount_type: "percent",
    discount_value: 15,
    priority: 100,
    starts_at: null,
    ends_at: null,
    ...overrides,
  };
}

function makePromo(overrides: Partial<ValidatedPromoOffer> = {}): ValidatedPromoOffer {
  return {
    code: "SPRING10",
    source: "promotion",
    title: "Весняна знижка 10%",
    discountType: "percent",
    discountValue: 10,
    minOrderAmount: 0,
    maxDiscountAmount: null,
    appliesTo: "all",
    startsAt: null,
    endsAt: null,
    ...overrides,
  };
}

describe("shop-pricing pure helpers", () => {
  describe("computeDiscountPercent", () => {
    it("returns integer rounded percent when oldPrice > price, else 0", () => {
      expect(computeDiscountPercent(850, 1000)).toBe(15);
      expect(computeDiscountPercent(333, 500)).toBe(33);
      expect(computeDiscountPercent(334, 500)).toBe(33);
      expect(computeDiscountPercent(1000, 1000)).toBe(0);
      expect(computeDiscountPercent(1200, 1000)).toBe(0);
      expect(computeDiscountPercent(500, null)).toBe(0);
      expect(computeDiscountPercent(500, undefined)).toBe(0);
      expect(computeDiscountPercent(500, 0)).toBe(0);
      expect(computeDiscountPercent(-10, 500)).toBe(0);
    });
  });

  describe("isWithinScheduleWindow", () => {
    it("evaluates starts_at <= now < ends_at cleanly", () => {
      const now = new Date("2026-11-15T12:00:00Z");
      expect(isWithinScheduleWindow(null, null, now)).toBe(true);
      expect(
        isWithinScheduleWindow("2026-11-15T12:00:00Z", "2026-11-16T00:00:00Z", now),
      ).toBe(true);
      expect(isWithinScheduleWindow("2026-11-15T12:00:01Z", null, now)).toBe(false);
      expect(isWithinScheduleWindow(null, "2026-11-15T12:00:00Z", now)).toBe(false);
      expect(isWithinScheduleWindow(null, "2026-11-15T11:59:59Z", now)).toBe(false);
    });
  });

  describe("computeBundleDiscounts", () => {
    it("applies 15% bundle to 1 phone + 1 screen_protector @ 500", () => {
      const items = [makeDeviceItem(), makeAccessoryItem()];
      const bundles = [makeBundleRule()];

      const res = computeBundleDiscounts(items, bundles);

      expect(res.bundleDiscount).toBe(75);
      expect(res.accessoriesNetTotal).toBe(425);
      expect(res.subtotalAfterBundle).toBe(35425);
      expect(res.lineDiscounts).toEqual([
        {
          item_id: "acc-1",
          discountedQty: 1,
          totalDiscount: 75,
          ruleTitle: "Скло -15% до смартфона",
        },
      ]);
    });

    it("caps at strictly max 1 discounted unit per device in cart (1 device + 3 matching accessories)", () => {
      const items = [
        makeDeviceItem(),
        makeAccessoryItem({ quantity: 3 }),
      ];
      const bundles = [makeBundleRule()];

      const res = computeBundleDiscounts(items, bundles);

      expect(res.bundleDiscount).toBe(75);
      expect(res.accessoriesSubtotal).toBe(1500);
      expect(res.accessoriesNetTotal).toBe(1425);
      expect(res.lineDiscounts).toEqual([
        {
          item_id: "acc-1",
          discountedQty: 1,
          totalDiscount: 75,
          ruleTitle: "Скло -15% до смартфона",
        },
      ]);
    });

    it("discounts 2 units when cart has 2 devices + 2 matching accessories", () => {
      const items = [
        makeDeviceItem({ item_id: "dev-1" }),
        makeDeviceItem({ item_id: "dev-2" }),
        makeAccessoryItem({ quantity: 2 }),
      ];
      const bundles = [makeBundleRule()];

      const res = computeBundleDiscounts(items, bundles);

      expect(res.bundleDiscount).toBe(150);
      expect(res.accessoriesNetTotal).toBe(850);
      expect(res.lineDiscounts).toEqual([
        {
          item_id: "acc-1",
          discountedQty: 2,
          totalDiscount: 150,
          ruleTitle: "Скло -15% до смартфона",
        },
      ]);
    });

    it("respects trigger_device_type specificity vs null (any device)", () => {
      const laptopOnly = [
        makeDeviceItem({ item_id: "dev-laptop", category_type: "laptop" }),
        makeAccessoryItem(),
      ];

      const phoneOnlyRule = makeBundleRule({ trigger_device_type: "phone" });
      expect(computeBundleDiscounts(laptopOnly, [phoneOnlyRule]).bundleDiscount).toBe(0);

      const anyDeviceRule = makeBundleRule({
        id: "bundle-any",
        title: "Скло -15% до будь-якого пристрою",
        trigger_device_type: null,
      });
      expect(computeBundleDiscounts(laptopOnly, [anyDeviceRule]).bundleDiscount).toBe(75);
    });

    it("picks the rule giving the largest discount when multiple active rules target the same accessory type", () => {
      const items = [makeDeviceItem(), makeAccessoryItem({ price: 500 })];
      const smallPercent = makeBundleRule({
        id: "r-small",
        title: "10% знижка",
        discount_type: "percent",
        discount_value: 10,
        priority: 10,
      });
      const bigFixed = makeBundleRule({
        id: "r-big",
        title: "-120 грн на скло",
        discount_type: "fixed",
        discount_value: 120,
        priority: 20,
      });

      const res = computeBundleDiscounts(items, [smallPercent, bigFixed]);

      expect(res.bundleDiscount).toBe(120);
      expect(res.accessoriesNetTotal).toBe(380);
      expect(res.lineDiscounts[0]).toEqual({
        item_id: "acc-1",
        discountedQty: 1,
        totalDiscount: 120,
        ruleTitle: "-120 грн на скло",
      });
    });

    it("uses categoryLookup fallback when legacy CartItem lacks category_type", () => {
      const items = [
        makeDeviceItem({ item_id: "dev-legacy", category_type: undefined }),
        makeAccessoryItem({ item_id: "acc-legacy", category_type: undefined }),
      ];
      const bundles = [makeBundleRule()];

      const res = computeBundleDiscounts(items, bundles, {
        categoryLookup: {
          "dev-legacy": "phone",
          "acc-legacy": "screen_protector",
        },
      });

      expect(res.bundleDiscount).toBe(75);
    });
  });

  describe("computePromoDiscount", () => {
    const now = new Date("2026-11-15T12:00:00Z");

    it("respects max_discount_amount cap for percent promo", () => {
      const items = [makeDeviceItem({ price: 30000 })];
      const bundleBreakdown = computeBundleDiscounts(items, [], { now });
      const promo = makePromo({
        discountType: "percent",
        discountValue: 10,
        maxDiscountAmount: 1000,
      });

      const res = computePromoDiscount({ items, bundleBreakdown, promo, now });

      expect(res.promoEligible).toBe(true);
      expect(res.promoDiscount).toBe(1000);
      expect(res.finalTotal).toBe(29000);
    });

    it("clamps fixed promo larger than eligible total so finalTotal >= 0", () => {
      const items = [makeAccessoryItem({ price: 400 })];
      const bundleBreakdown = computeBundleDiscounts(items, [], { now });
      const promo = makePromo({
        discountType: "fixed",
        discountValue: 1000,
      });

      const res = computePromoDiscount({ items, bundleBreakdown, promo, now });

      expect(res.promoEligible).toBe(true);
      expect(res.promoDiscount).toBe(400);
      expect(res.finalTotal).toBe(0);
    });

    it("evaluates min_order_amount on subtotalAfterBundle and rejects when below threshold", () => {
      const items = [makeDeviceItem({ price: 1000 }), makeAccessoryItem({ price: 500 })];
      const bundleBreakdown = computeBundleDiscounts(items, [makeBundleRule()], { now });
      // subtotal = 1500, bundleDiscount = 75 -> subtotalAfterBundle = 1425
      expect(bundleBreakdown.subtotalAfterBundle).toBe(1425);

      const promo = makePromo({ minOrderAmount: 1450 });
      const res = computePromoDiscount({ items, bundleBreakdown, promo, now });

      expect(res.promoEligible).toBe(false);
      expect(res.promoDiscount).toBe(0);
      expect(res.reason).toBeTruthy();
      expect(res.finalTotal).toBe(1425);
    });

    it("scopes applies_to = 'accessories' to net accessory total and 'devices' to devices only", () => {
      const items = [
        makeDeviceItem({ price: 10000 }),
        makeAccessoryItem({ price: 500 }),
      ];
      const bundleBreakdown = computeBundleDiscounts(items, [makeBundleRule()], { now });
      // accessoriesNetTotal = 425, devicesSubtotal = 10000

      const accPromo = makePromo({
        appliesTo: "accessories",
        discountType: "percent",
        discountValue: 20,
      });
      const accRes = computePromoDiscount({ items, bundleBreakdown, promo: accPromo, now });
      expect(accRes.promoEligible).toBe(true);
      expect(accRes.promoDiscount).toBe(85); // 20% of 425
      expect(accRes.finalTotal).toBe(10340);

      const devPromo = makePromo({
        appliesTo: "devices",
        discountType: "percent",
        discountValue: 10,
      });
      const devRes = computePromoDiscount({ items, bundleBreakdown, promo: devPromo, now });
      expect(devRes.promoEligible).toBe(true);
      expect(devRes.promoDiscount).toBe(1000); // 10% of 10000
      expect(devRes.finalTotal).toBe(9425);
    });

    it("rejects expired (ends_at <= now) or not-yet-started (starts_at > now) promo", () => {
      const items = [makeDeviceItem({ price: 5000 })];
      const bundleBreakdown = computeBundleDiscounts(items, [], { now });

      const futurePromo = makePromo({ startsAt: "2026-11-15T13:00:00Z" });
      const futureRes = computePromoDiscount({ items, bundleBreakdown, promo: futurePromo, now });
      expect(futureRes.promoEligible).toBe(false);
      expect(futureRes.promoDiscount).toBe(0);
      expect(futureRes.reason).toBeTruthy();

      const expiredExact = makePromo({ endsAt: "2026-11-15T12:00:00Z" });
      const expiredRes = computePromoDiscount({ items, bundleBreakdown, promo: expiredExact, now });
      expect(expiredRes.promoEligible).toBe(false);
      expect(expiredRes.promoDiscount).toBe(0);
      expect(expiredRes.reason).toBeTruthy();
    });

    it("computes full CartPricingBreakdown via computeCartPricingBreakdown", () => {
      const items = [makeDeviceItem({ price: 10000 }), makeAccessoryItem({ price: 500 })];
      const breakdown = computeCartPricingBreakdown({
        items,
        bundles: [makeBundleRule()],
        promo: makePromo({ discountType: "fixed", discountValue: 200 }),
        now,
      });

      expect(breakdown.subtotal).toBe(10500);
      expect(breakdown.bundleDiscount).toBe(75);
      expect(breakdown.subtotalAfterBundle).toBe(10425);
      expect(breakdown.promoDiscount).toBe(200);
      expect(breakdown.totalDiscount).toBe(275);
      expect(breakdown.finalTotal).toBe(10225);
      expect(breakdown.promoEligible).toBe(true);
    });
  });

  describe("computeFreeShippingProgress", () => {
    it("disables progress when threshold <= 0 or null", () => {
      expect(computeFreeShippingProgress(1500, 0)).toEqual({
        enabled: false,
        threshold: 0,
        remaining: 0,
        unlocked: false,
        percent: 0,
      });
      expect(computeFreeShippingProgress(1500, null)).toEqual({
        enabled: false,
        threshold: 0,
        remaining: 0,
        unlocked: false,
        percent: 0,
      });
    });

    it("computes remaining and rounded percent when below threshold", () => {
      expect(computeFreeShippingProgress(2200, 3000)).toEqual({
        enabled: true,
        threshold: 3000,
        remaining: 800,
        unlocked: false,
        percent: 73,
      });
    });

    it("unlocks and caps percent at 100 when >= threshold", () => {
      expect(computeFreeShippingProgress(3500, 3000)).toEqual({
        enabled: true,
        threshold: 3000,
        remaining: 0,
        unlocked: true,
        percent: 100,
      });
    });
  });
});
