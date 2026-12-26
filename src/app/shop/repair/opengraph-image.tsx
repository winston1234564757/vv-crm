import { OG_IMAGE_SIZE, renderShopOgCard } from "@/lib/og-card";

export const alt = "Ремонт смартфонів, ноутбуків і планшетів у МобіМаркет";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default function RepairOpenGraphImage() {
  return renderShopOgCard({
    badge: "Майстерня",
    title: "Ремонт смартфонів і ноутбуків із чесною ціною",
    subtitle:
      "Онлайн-калькулятор вартості за моделлю, безкоштовна діагностика у власній майстерні та статус ремонту.",
    pills: ["Калькулятор ціни", "Онлайн-запис", "Гарантія на роботу"],
    urlPath: "mobimarket / shop / repair",
  });
}
