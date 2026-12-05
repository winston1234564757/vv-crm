import type { PublicShopBanner } from "@/types/shop";

/** Editable launch campaigns. Stable IDs prevent duplicate installation. */
export const SHOP_HERO_PRESETS: ReadonlyArray<PublicShopBanner> = [
  {
    id: "77f12321-17a0-4d9d-94bc-012b5bd00001",
    slot: "hero",
    title: "Техніка, яку перевірили.",
    subtitle:
      "Смартфони й ноутбуки з гарантією від 3 місяців. Обирайте свій — з оплатою частинами monobank.",
    badge_text: "Техніка з гарантією",
    cta_label: "Обрати техніку",
    cta_href: "/shop/catalog",
    secondary_cta_label: "Підібрати аксесуари",
    secondary_cta_href: "/shop/accessories",
    image_url: "/images/shop/bento-devices.jpg",
    mobile_image_url: "/images/shop/bento-devices.jpg",
    theme: "surface",
    promo_code: null,
    target_category: "devices",
    priority: 10,
    starts_at: null,
    ends_at: null,
  },
  {
    id: "77f12321-17a0-4d9d-94bc-012b5bd00002",
    slot: "hero",
    title: "Повернемо ваш ґаджет до життя.",
    subtitle:
      "Дисплей, акумулятор чи роз’єм — відремонтуємо у власній майстерні. Статус готовності можна перевірити онлайн.",
    badge_text: "Власна майстерня",
    cta_label: "Записатися на ремонт",
    cta_href: "/shop/repair",
    secondary_cta_label: "Перевірити статус",
    secondary_cta_href: "/track",
    image_url: "/images/shop/bento-repair.jpg",
    mobile_image_url: "/images/shop/bento-repair.jpg",
    theme: "inverse",
    promo_code: null,
    target_category: "services",
    priority: 20,
    starts_at: null,
    ends_at: null,
  },
  {
    id: "77f12321-17a0-4d9d-94bc-012b5bd00003",
    slot: "hero",
    title: "Час на новий смартфон.",
    subtitle:
      "Ваш старий пристрій — частина оплати нового. Отримайте попередню оцінку та оберіть модель із каталогу.",
    badge_text: "Викуп та Trade-In",
    cta_label: "Оцінити мій пристрій",
    cta_href: "/shop/trade-in",
    secondary_cta_label: "Обрати модель",
    secondary_cta_href: "/shop/catalog",
    image_url: "/images/shop/bento-tradein.jpg",
    mobile_image_url: "/images/shop/bento-tradein.jpg",
    theme: "accent",
    promo_code: null,
    target_category: "devices",
    priority: 30,
    starts_at: null,
    ends_at: null,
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
