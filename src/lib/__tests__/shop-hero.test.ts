import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {
  SHOP_HERO_PRESETS,
  resolveShopHeroBanners,
} from "@/lib/shop-hero-presets";
import { LEGACY_CAMPAIGNS, upgradeLaunchCampaigns } from "@/lib/shop-legacy-campaigns";
import { shopBannerSchema } from "@/lib/validation/storefront-promo";

describe("storefront hero campaigns", () => {
  it("ships two valid editable campaigns with existing artwork", () => {
    expect(SHOP_HERO_PRESETS).toHaveLength(2);
    for (const banner of SHOP_HERO_PRESETS) {
      expect(banner.subtitle).not.toMatch(/частинами|monobank/i);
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
    expect(slides).toHaveLength(2);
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
        { ...SHOP_HERO_PRESETS[0], slot: "cart_nudge" },
      ],
      false,
    );
    expect(slides.map((slide) => slide.priority)).toEqual([10, 30]);
  });

  it("provides the two starting campaigns when fallback is explicitly enabled", () => {
    expect(resolveShopHeroBanners([], true)).toEqual(SHOP_HERO_PRESETS);
  });
});

describe("installed launch campaigns", () => {
  it("displays the approved artwork without changing the CRM records", () => {
    const before = structuredClone(LEGACY_CAMPAIGNS);
    expect(upgradeLaunchCampaigns(LEGACY_CAMPAIGNS)).toEqual(SHOP_HERO_PRESETS);
    expect(LEGACY_CAMPAIGNS).toEqual(before);
  });

  it("keeps custom campaigns and preserves edits, scheduling and priority", () => {
    const edited = { ...LEGACY_CAMPAIGNS[1], subtitle: "Акція тижня" };
    const promo = { ...LEGACY_CAMPAIGNS[2], promo_code: "SALE" };
    const scheduled = { ...LEGACY_CAMPAIGNS[0], priority: 1, ends_at: "2027-01-01T00:00:00Z" };
    expect(upgradeLaunchCampaigns([edited, promo, scheduled])).toEqual([
      edited, promo, { ...SHOP_HERO_PRESETS[0], priority: 1, ends_at: scheduled.ends_at },
    ]);
  });
});
