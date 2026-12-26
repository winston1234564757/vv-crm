import type { ClientOrder } from "@/types/orders";

export const extendedTerms = "До оплати менеджер погодить із вами строк, умови скасування й повернення внеску. Якщо не встигнете забрати товар, менеджер зв’яжеться з вами перед зняттям резерву.";

export const pickupTerms = "Після підтвердження менеджером тримаємо товар 24 години без передоплати. Для деяких пристроїв можна обрати бронь до 7 днів. Вона починається після підтвердження внеску 1 000 ₴, який повністю зарахуємо в ціну покупки. " + extendedTerms;

export function reservationLabel(
  order: Pick<
    ClientOrder,
    "shop_reservation" | "shop_hold_until" | "status" | "deposit"
  >,
  now: number,
) {
  const { shop_reservation: type, shop_hold_until: until } = order;
  if (!type || order.status === "cancelled" || order.status === "completed")
    return null;
  if (type === "delivery") return "Відкладено для відправлення";
  if (type === "extended" && order.deposit < 1000)
    return "Запит до 7 днів · очікуємо внесок 1 000 грн";
  if (!until)
    return (
      "Підтвердьте бронь · " + (type === "extended" ? "до 7 днів" : "24 год")
    );
  const date = new Date(until);
  const label = date.toLocaleString("uk-UA", {
    timeZone: "Europe/Kyiv",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return date.getTime() <= now
    ? "Строк минув " + label + " · зателефонуйте клієнту. Резерв збережено"
    : "Бронь до " + label;
}

export function customerReservation(
  order: Pick<
    ClientOrder,
    "shop_reservation" | "shop_hold_until" | "status" | "agreed_price"
  > & { deposit?: number },
  now: number,
) {
  if (order.status === "completed" || order.status === "cancelled") return null;
  const deposit = order.deposit || 0;
  let message = "";
  if (
    order.shop_reservation === "pickup" ||
    order.shop_reservation === "extended"
  ) {
    const extended = order.shop_reservation === "extended";
    if (extended && deposit < 1000)
      message =
        "Бронь до 7 днів почнеться після підтвердження менеджером і внеску 1 000 ₴.";
    else if (!order.shop_hold_until)
      message = "Очікуємо підтвердження броні менеджером.";
    else {
      const end = new Date(order.shop_hold_until);
      const date = end.toLocaleString("uk-UA", {
        timeZone: "Europe/Kyiv",
        day: "numeric",
        month: "long",
        hour: "2-digit",
        minute: "2-digit",
      });
      message =
        end.getTime() <= now
          ? "Строк броні минув. Менеджер зв’яжеться з вами перед зняттям резерву."
          : "Бронь до " + date + " за Києвом.";
    }
  }
  if (!message && !deposit) return null;
  return {
    message,
    deposit,
    balance: Math.max(0, order.agreed_price - deposit),
  };
}
