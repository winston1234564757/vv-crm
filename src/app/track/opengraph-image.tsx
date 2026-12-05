import { OG_IMAGE_SIZE, renderShopOgCard } from "@/lib/og-card";

export const alt = "Статус ремонту або замовлення — МобіМаркет";
export const size = OG_IMAGE_SIZE;
export const contentType = "image/png";

export default function TrackOpenGraphImage() {
  return renderShopOgCard({
    badge: "Трекер статусу",
    title: "Перевірте статус ремонту або замовлення",
    subtitle:
      "Актуальний етап готовності, фото при прийманні, коментарі майстра та ТТН Нової Пошти.",
    pills: ["За квитанцією", "За номером телефону", "Живий статус онлайн"],
    urlPath: "mobimarket / track",
  });
}
