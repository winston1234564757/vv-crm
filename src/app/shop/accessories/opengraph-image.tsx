import { OG_IMAGE_SIZE, renderShopOgCard } from "@/lib/og-card";

export const alt = "Аксесуари для смартфонів у МобіМаркет";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default function AccessoriesOpenGraphImage() {
  return renderShopOgCard({
    badge: "Аксесуари",
    title: "Зарядки GaN, кабелі, чохли та захисне скло",
    subtitle:
      "Точний підбір за моделлю смартфона та потужністю. Комплект-знижка при купівлі з технікою.",
    pills: ["GaN 20W–140W", "5D-скло під модель", "Знижка на комплект"],
    urlPath: "mobimarket / shop / accessories",
  });
}
