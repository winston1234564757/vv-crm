import type { PublicShopBanner } from "@/types/shop";

/** Editable launch campaigns. Stable IDs prevent duplicate installation. */
export const SHOP_HERO_PRESETS: ReadonlyArray<PublicShopBanner> = [
  {
    id: "77f12321-17a0-4d9d-94bc-012b5bd00001",
    slot: "hero",
    title: "Обери свій Android",
    subtitle: "Стан, пам’ять і строк гарантії",
    badge_text: null,
    cta_label: "Смартфони",
    cta_href: "/shop/catalog?deviceType=phone",
    secondary_cta_label: null,
    secondary_cta_href: null,
    image_url: "/images/shop/redmi.webp",
    mobile_image_url: "/images/shop/redmi.webp",
    theme: "surface",
    promo_code: null,
    target_category: "devices",
    priority: 10,
    starts_at: null,
    ends_at: null
  },
  {
    id: "77f12321-17a0-4d9d-94bc-012b5bd00002",
    slot: "hero",
    title: "Перевірена техніка",
    subtitle: "Гарантія на пристрій. 14 днів на обмін",
    badge_text: null,
    cta_label: "До каталогу",
    cta_href: "/shop/catalog",
    secondary_cta_label: null,
    secondary_cta_href: null,
    image_url: "/images/shop/galaxy.webp",
    mobile_image_url: "/images/shop/galaxy.webp",
    theme: "accent",
    promo_code: null,
    target_category: "devices",
    priority: 20,
    starts_at: null,
    ends_at: null
  },
];

export function resolveShopHeroBanners(
  banners: ReadonlyArray<PublicShopBanner>,
  keepDefaults: boolean,
): PublicShopBanner[] {
  const custom = banners
    .filter((banner) => banner.slot === "hero")
    .slice()
    .sort((a, b) => a.priority - b.priority);
  if (!keepDefaults) return custom.slice(0, 6);
  const configuredIds = new Set(custom.map((banner) => banner.id));
  return [
    ...custom,
    ...SHOP_HERO_PRESETS.filter((banner) => !configuredIds.has(banner.id)),
  ].slice(0, 6);
}
