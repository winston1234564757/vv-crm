import { OG_IMAGE_SIZE, renderShopOgCard } from "@/lib/og-card";

export const alt = "Викуп та обмін техніки Trade-In у МобіМаркет";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default function TradeInOpenGraphImage() {
  return renderShopOgCard({
    badge: "Trade-In",
    title: "Викуп та обмін вашого пристрою",
    subtitle:
      "Оцінка онлайн за моделлю й станом. Виплата одразу на місці або доплата за іншу модель.",
    pills: ["Оцінка 15–30 хв", "Перевірка при вас", "Виплата в магазині"],
    urlPath: "mobimarket / shop / trade-in",
  });
}
