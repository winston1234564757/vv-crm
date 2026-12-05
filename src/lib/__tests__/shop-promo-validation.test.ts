import { describe, it, expect } from "vitest";
import {
  normalizeOldPriceForPrice,
  optionalOldPriceFormSchema,
  optionalPromoBadgeFormSchema,
  parsePromoVerificationInput,
  shopBannerSchema,
  shopBundleSchema,
  shopPromotionSchema,
  storefrontSettingsSchema,
  tradeInStatusUpdateSchema,
  validateStorefrontPromoCodeFormat,
} from "@/lib/validation/storefront-promo";

const SAMPLE_DEVICE_ID = "11111111-1111-4111-8111-111111111111";

describe("Storefront promo validation", () => {
  describe("validateStorefrontPromoCodeFormat", () => {
    it("returns null for empty string when optional", () => {
      expect(validateStorefrontPromoCodeFormat("")).toBeNull();
      expect(validateStorefrontPromoCodeFormat("   ")).toBeNull();
    });

    it("accepts marketing codes and partner codes regardless of case/whitespace", () => {
      expect(validateStorefrontPromoCodeFormat(" spring15 ")).toBeNull();
      expect(validateStorefrontPromoCodeFormat("SPRING15")).toBeNull();
      expect(validateStorefrontPromoCodeFormat("IPHONE_500")).toBeNull();
      expect(validateStorefrontPromoCodeFormat("VVC-2026")).toBeNull();
      expect(validateStorefrontPromoCodeFormat("vvc-abcd")).toBeNull();
    });

    it("rejects codes shorter than 3 characters, longer than 32, or with unsafe characters", () => {
      expect(validateStorefrontPromoCodeFormat("AB")).toBeTruthy();
      expect(validateStorefrontPromoCodeFormat("A".repeat(33))).toBeTruthy();
      expect(validateStorefrontPromoCodeFormat("A B")).toBeTruthy();
      expect(validateStorefrontPromoCodeFormat("CODE<script>")).toBeTruthy();
      expect(validateStorefrontPromoCodeFormat("-SPRING")).toBeTruthy();
      expect(validateStorefrontPromoCodeFormat("_SPRING")).toBeTruthy();
    });
  });

  describe("parsePromoVerificationInput", () => {
    it("trims and uppercases promo code", () => {
      const result = parsePromoVerificationInput({ code: " spring15 " });

      expect(result.success).toBe(true);
      if (!result.success) return;

      expect(result.data.code).toBe("SPRING15");
      expect(result.data.items).toBeUndefined();
    });

    it("accepts both marketing codes and partner codes with valid items", () => {
      const marketing = parsePromoVerificationInput({
        code: "iphone_500",
        items: [{ item_type: "device", item_id: SAMPLE_DEVICE_ID, quantity: 1 }],
      });
      expect(marketing.success).toBe(true);
      if (marketing.success) {
        expect(marketing.data.code).toBe("IPHONE_500");
        expect(marketing.data.items).toHaveLength(1);
      }

      const partner = parsePromoVerificationInput({ code: "vvc-2026" });
      expect(partner.success).toBe(true);
      if (partner.success) {
        expect(partner.data.code).toBe("VVC-2026");
      }
    });

    it("rejects empty strings, <3 chars, >32 chars, or unsafe characters/spaces", () => {
      const empty = parsePromoVerificationInput({ code: "" });
      expect(empty.success).toBe(false);
      if (!empty.success) {
        expect(empty.fieldErrors.code).toBeDefined();
      }

      const blank = parsePromoVerificationInput({ code: "   " });
      expect(blank.success).toBe(false);

      const tooShort = parsePromoVerificationInput({ code: "AB" });
      expect(tooShort.success).toBe(false);

      const tooLong = parsePromoVerificationInput({ code: "A".repeat(33) });
      expect(tooLong.success).toBe(false);

      const withSpace = parsePromoVerificationInput({ code: "A B" });
      expect(withSpace.success).toBe(false);

      const withXss = parsePromoVerificationInput({ code: "CODE<script>" });
      expect(withXss.success).toBe(false);
    });

    it("rejects oversized items arrays (> 50)", () => {
      const oversizedItems = Array.from({ length: 51 }, () => ({
        item_type: "device" as const,
        item_id: SAMPLE_DEVICE_ID,
        quantity: 1,
      }));

      const result = parsePromoVerificationInput({
        code: "SPRING15",
        items: oversizedItems,
      });

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.fieldErrors.items).toBeDefined();
      }
    });
  });

  describe("normalizeOldPriceForPrice & promo form helpers", () => {
    it("keeps old_price only when strictly greater than price", () => {
      expect(normalizeOldPriceForPrice(12000, 10000)).toBe(12000);
      expect(normalizeOldPriceForPrice(10000, 10000)).toBeNull();
      expect(normalizeOldPriceForPrice(9000, 10000)).toBeNull();
      expect(normalizeOldPriceForPrice(0, 10000)).toBeNull();
      expect(normalizeOldPriceForPrice(null, 10000)).toBeNull();
      expect(normalizeOldPriceForPrice(5000, 0)).toBe(5000);
    });

    it("parses optional old_price and promo_badge from form values", () => {
      expect(optionalOldPriceFormSchema.parse("")).toBeNull();
      expect(optionalOldPriceFormSchema.parse(null)).toBeNull();
      expect(optionalOldPriceFormSchema.parse("0")).toBeNull();
      expect(optionalOldPriceFormSchema.parse("14500")).toBe(14500);
      expect(optionalOldPriceFormSchema.safeParse("-10").success).toBe(false);

      expect(optionalPromoBadgeFormSchema.parse("  ХІТ ПРОДАЖУ  ")).toBe(
        "ХІТ ПРОДАЖУ",
      );
      expect(optionalPromoBadgeFormSchema.parse("   ")).toBeNull();
      expect(
        optionalPromoBadgeFormSchema.safeParse("A".repeat(25)).success,
      ).toBe(false);
    });
  });

  describe("Admin storefront schemas", () => {
    it("validates shopBannerSchema and rejects unsafe href or inverted dates", () => {
      const valid = shopBannerSchema.safeParse({
        slot: "hero",
        title: "Весняний розпродаж",
        cta_href: "/shop?tab=devices",
        image_url: "https://example.com/banner.webp",
        promo_code: " spring15 ",
        priority: "10",
        is_active: true,
        starts_at: "2026-04-01T10:00:00Z",
        ends_at: "2026-04-10T10:00:00Z",
      });
      expect(valid.success).toBe(true);
      if (valid.success) {
        expect(valid.data.promo_code).toBe("SPRING15");
        expect(valid.data.priority).toBe(10);
      }

      const xssHref = shopBannerSchema.safeParse({
        slot: "top_bar",
        title: "Test",
        cta_href: "javascript:alert(1)",
      });
      expect(xssHref.success).toBe(false);

      const badDates = shopBannerSchema.safeParse({
        slot: "hero",
        title: "Test",
        starts_at: "2026-04-10T10:00:00Z",
        ends_at: "2026-04-01T10:00:00Z",
      });
      expect(badDates.success).toBe(false);
    });

    it("validates shopPromotionSchema percent cap and uppercases code", () => {
      const ok = shopPromotionSchema.safeParse({
        code: " spring_20 ",
        title: "Весна -20%",
        discount_type: "percent",
        discount_value: 20,
        min_order_amount: 1000,
        applies_to: "all",
      });
      expect(ok.success).toBe(true);
      if (ok.success) {
        expect(ok.data.code).toBe("SPRING_20");
      }

      const over100 = shopPromotionSchema.safeParse({
        code: "OVER100",
        title: "Too much",
        discount_type: "percent",
        discount_value: 105,
      });
      expect(over100.success).toBe(false);
    });

    it("validates shopBundleSchema and storefrontSettingsSchema", () => {
      const bundleOk = shopBundleSchema.safeParse({
        title: "Телефон + Чохол -15%",
        trigger_device_type: "phone",
        target_accessory_type: "case",
        discount_type: "percent",
        discount_value: 15,
      });
      expect(bundleOk.success).toBe(true);

      const settingsOk = storefrontSettingsSchema.safeParse({
        free_shipping_threshold: "5000",
      });
      expect(settingsOk.success).toBe(true);
      if (settingsOk.success) {
        expect(settingsOk.data.free_shipping_threshold).toBe(5000);
      }

      expect(
        storefrontSettingsSchema.safeParse({ free_shipping_threshold: -1 })
          .success,
      ).toBe(false);
    });

    it("validates tradeInStatusUpdateSchema against DB statuses", () => {
      const ok = tradeInStatusUpdateSchema.safeParse({
        id: SAMPLE_DEVICE_ID,
        status: "reviewed",
        estimated_price: "12500",
        manager_note: "  Гарний стан, без подряпин ",
      });
      expect(ok.success).toBe(true);
      if (ok.success) {
        expect(ok.data.estimated_price).toBe(12500);
        expect(ok.data.manager_note).toBe("Гарний стан, без подряпин");
      }

      const invalid = tradeInStatusUpdateSchema.safeParse({
        id: SAMPLE_DEVICE_ID,
        status: "unknown_status",
      });
      expect(invalid.success).toBe(false);
    });
  });
});
