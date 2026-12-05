import { OG_IMAGE_SIZE, renderShopOgCard } from "@/lib/og-card";

export const alt = "Каталог техніки МобіМаркет — перевірені смартфони й ноутбуки";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default function CatalogOpenGraphImage() {
  return renderShopOgCard({
    badge: "Каталог техніки",
    title: "Перевірені смартфони, ноутбуки та планшети",
    subtitle:
      "Реальні фото, чесний відсоток батареї та перевірка 13 апаратних вузлів перед продажем.",
    pills: ["13 тестів", "Без блокувань і MDM", "monobank · 6 платежів"],
    urlPath: "mobimarket / shop / catalog",
  });
}
