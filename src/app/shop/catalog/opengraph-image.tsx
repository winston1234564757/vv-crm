import { OG_IMAGE_SIZE, renderShopOgCard } from "@/lib/og-card";

export const alt = "Каталог техніки МобіМаркет — перевірені смартфони й ноутбуки";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default function CatalogOpenGraphImage() {
  return renderShopOgCard({
    badge: "Каталог техніки",
    title: "Перевірені смартфони, ноутбуки та планшети",
    subtitle:
      "Порівнюйте характеристики, стан і строк гарантії для кожного пристрою.",
    pills: ["Діагностика", "Без блокувань і MDM", "14 днів на обмін"],
    urlPath: "mobimarket / shop / catalog",
  });
}
