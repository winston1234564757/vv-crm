import { OG_IMAGE_SIZE, renderShopOgCard } from "@/lib/og-card";

export const alt = "Викуп та обмін техніки Trade-In у МобіМаркет";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default function TradeInOpenGraphImage() {
  return renderShopOgCard({
    badge: "Trade-In",
    title: "Викуп та обмін вашого пристрою за 15 хвилин",
    subtitle:
      "Оцінка онлайн за моделлю й станом. Виплата одразу на місці або доплата за іншу модель.",
    pills: ["Оцінка 15 хв", "Перевірка при вас", "Без ризиків барахолок"],
    urlPath: "mobimarket / shop / trade-in",
  });
}
