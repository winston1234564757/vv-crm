import { describe, expect, it } from "vitest";
import { computePosTotals, extractOrderOnlineDiscount } from "@/lib/pos-pricing";

describe("pos-pricing helpers", () => {
  describe("computePosTotals", () => {
    it("applies fixedDiscount without percentDiscount and computes rounded effectiveDiscountPercent", () => {
      expect(
        computePosTotals({ subtotal: 10000, percentDiscount: 0, fixedDiscount: 650 }),
      ).toEqual({
        percentDiscountAmount: 0,
        fixedDiscountAmount: 650,
        totalDiscountAmount: 650,
        effectiveDiscountPercent: 7,
        finalTotal: 9350,
      });
    });

    it("combines percentDiscount and fixedDiscount cleanly", () => {
      expect(
        computePosTotals({ subtotal: 10000, percentDiscount: 10, fixedDiscount: 500 }),
      ).toEqual({
        percentDiscountAmount: 1000,
        fixedDiscountAmount: 500,
        totalDiscountAmount: 1500,
        effectiveDiscountPercent: 15,
        finalTotal: 8500,
      });
    });

    it("clamps fixedDiscount above subtotal so finalTotal is 0 and effectiveDiscountPercent is 100", () => {
      expect(
        computePosTotals({ subtotal: 500, percentDiscount: 0, fixedDiscount: 900 }),
      ).toMatchObject({
        percentDiscountAmount: 0,
        fixedDiscountAmount: 500,
        totalDiscountAmount: 500,
        effectiveDiscountPercent: 100,
        finalTotal: 0,
      });
    });

    it("handles zero subtotal safely without division by zero", () => {
      expect(
        computePosTotals({ subtotal: 0, percentDiscount: 10, fixedDiscount: 100 }),
      ).toEqual({
        percentDiscountAmount: 0,
        fixedDiscountAmount: 0,
        totalDiscountAmount: 0,
        effectiveDiscountPercent: 0,
        finalTotal: 0,
      });
    });
  });

  describe("extractOrderOnlineDiscount", () => {
    it("sums bundle_discount_amount and discount_amount and preserves promo_code and partner_id", () => {
      expect(
        extractOrderOnlineDiscount({
          bundle_discount_amount: 150,
          discount_amount: 500,
          promo_code: "SPRING15",
          partner_id: "uuid-1",
        }),
      ).toEqual({
        fixedDiscount: 650,
        promoCode: "SPRING15",
        partnerId: "uuid-1",
        hasOnlineDiscount: true,
      });
    });

    it("returns zeroed defaults when order is null", () => {
      expect(extractOrderOnlineDiscount(null)).toEqual({
        fixedDiscount: 0,
        promoCode: null,
        partnerId: null,
        hasOnlineDiscount: false,
      });
    });

    it("treats blank promo_code as null and detects zero discount", () => {
      expect(
        extractOrderOnlineDiscount({
          bundle_discount_amount: 0,
          discount_amount: 0,
          promo_code: "   ",
          partner_id: null,
        }),
      ).toEqual({
        fixedDiscount: 0,
        promoCode: null,
        partnerId: null,
        hasOnlineDiscount: false,
      });
    });
  });
});
