import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  SHOP_HERO_PRESETS,
  resolveShopHeroBanners,
} from "@/lib/shop-hero-presets";
import { shopBannerSchema } from "@/lib/validation/storefront-promo";

describe("storefront hero campaigns", () => {
  it("ships three valid editable campaigns with existing artwork", () => {
    expect(SHOP_HERO_PRESETS).toHaveLength(3);
    for (const banner of SHOP_HERO_PRESETS) {
      expect(
        shopBannerSchema.safeParse({ ...banner, is_active: true }).success,
      ).toBe(true);
      expect(existsSync(join(process.cwd(), "public", banner.image_url!))).toBe(
        true,
      );
      expect(
        existsSync(join(process.cwd(), "public", banner.mobile_image_url!)),
      ).toBe(true);
    }
  });

  it("does not duplicate installed presets when standard slides are enabled", () => {
    const edited = { ...SHOP_HERO_PRESETS[0], title: "Змінено з адмінки" };
    const slides = resolveShopHeroBanners(
      [edited, ...SHOP_HERO_PRESETS.slice(1)],
      true,
    );
    expect(slides).toHaveLength(3);
    expect(slides[0].title).toBe("Змінено з адмінки");
  });

  it("keeps disabled or scheduled-out campaigns hidden with defaults off", () => {
    expect(
      resolveShopHeroBanners(SHOP_HERO_PRESETS.slice(0, 1), false),
    ).toHaveLength(1);
    expect(resolveShopHeroBanners([], false)).toEqual([]);
  });

  it("orders admin campaigns by priority and ignores other slots", () => {
    const slides = resolveShopHeroBanners(
      [
        { ...SHOP_HERO_PRESETS[0], priority: 30 },
        { ...SHOP_HERO_PRESETS[1], priority: 10 },
        { ...SHOP_HERO_PRESETS[2], slot: "cart_nudge" },
      ],
      false,
    );
    expect(slides.map((slide) => slide.priority)).toEqual([10, 30]);
  });

  it("provides the three starting campaigns when fallback is explicitly enabled", () => {
    expect(resolveShopHeroBanners([], true)).toEqual(SHOP_HERO_PRESETS);
  });
});
