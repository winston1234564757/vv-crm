import { labelOf, repairStatusPublic } from "@/lib/domain-labels";

const TELEGRAM_API_URL = "https://api.telegram.org";

/**
 * Escapes HTML characters in user-supplied strings to prevent XSS/injection in Telegram HTML parse mode.
 */
export function escHtml(str: string): string {
  if (!str) return "";
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Sends a telegram message with HTML parse_mode enabled.
 */
export async function sendTelegramMessage(
  chatId: string,
  text: string,
  replyMarkup?: unknown
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.warn("TELEGRAM_BOT_TOKEN не налаштовано в оточенні.");
    return false;
  }

  try {
    const response = await fetch(`${TELEGRAM_API_URL}/bot${token}/sendMessage`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        reply_markup: replyMarkup,
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error(`Telegram API error: ${response.status} - ${err}`);
      return false;
    }

    return true;
  } catch (error) {
    console.error("Помилка відправки Telegram повідомлення:", error);
    return false;
  }
}

/**
 * Sends a status update notification to the customer.
 */
export async function notifyCustomerRepairUpdate(
  telegramId: string,
  publicToken: string,
  deviceName: string,
  status: string,
  price: number
): Promise<boolean> {
  const statusLabel = labelOf(repairStatusPublic, status).label;
  // Без фолбеку на чужий домен: якщо NEXT_PUBLIC_APP_URL не задано —
  // не додаємо трекінг-посилання взагалі (краще без нього, ніж на чужий застосунок).
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  const trackingUrl = appUrl ? `${appUrl}/track/${publicToken}` : null;

  const text = [
    `<b>Оновлення статусу вашого ремонту 🛠</b>\n`,
    `<b>Пристрій:</b> ${escHtml(deviceName)}`,
    `<b>Новий статус:</b> <code>${escHtml(statusLabel)}</code>`,
    price > 0 ? `<b>Вартість:</b> <code>${price.toLocaleString()} грн</code>` : "",
    trackingUrl ? `\nВи можете переглянути детальну історію за посиланням нижче:` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const replyMarkup = trackingUrl
    ? { inline_keyboard: [[{ text: "🔗 Відстежити статус ремонту", url: trackingUrl }]] }
    : undefined;

  return sendTelegramMessage(telegramId, text, replyMarkup);
}

/**
 * Sends a notification to the internal staff chat about a new repair order.
 */
export async function notifyStaffNewRepair(
  repairId: string,
  deviceName: string,
  issue: string,
  customerName: string
): Promise<boolean> {
  const staffChatId = process.env.TELEGRAM_STAFF_CHAT_ID;
  if (!staffChatId) return false;

  const text = [
    `<b>🆕 Нова заявка на ремонт!</b>\n`,
    `<b>Код:</b> <code>${escHtml(repairId.substring(0, 8))}</code>`,
    `<b>Пристрій:</b> ${escHtml(deviceName)}`,
    `<b>Несправність:</b> ${escHtml(issue)}`,
    `<b>Клієнт:</b> ${escHtml(customerName)}`,
  ].join("\n");

  return sendTelegramMessage(staffChatId, text);
}

/**
 * Sends a notification to the internal staff chat about low parts stock.
 */
export async function notifyStaffLowStock(
  itemName: string,
  currentStock: number,
  isUrgent: boolean
): Promise<boolean> {
  const staffChatId = process.env.TELEGRAM_STAFF_CHAT_ID;
  if (!staffChatId) return false;

  const text = [
    isUrgent ? `<b>🚨 КРИТИЧНИЙ ЗАПАС ДЕТАЛЕЙ! 🚨</b>` : `<b>⚠️ Низький запас деталей</b>`,
    `\n<b>Позиція:</b> <code>${escHtml(itemName)}</code>`,
    `<b>Залишилось на складі:</b> <code style="color: red;">${currentStock} шт</code>`,
  ].join("\n");

  return sendTelegramMessage(staffChatId, text);
}

const MESSENGER_LABELS: Record<string, string> = {
  telegram: "Telegram",
  viber: "Viber",
  whatsapp: "WhatsApp",
  call: "Дзвінок",
};

function formatEscapedContactDetails(
  preferredMessenger: string | null,
  messengerContact: string | null,
): string {
  const messengerLabel = preferredMessenger
    ? (MESSENGER_LABELS[preferredMessenger] ?? preferredMessenger)
    : null;

  return [
    messengerLabel ? escHtml(messengerLabel) : "",
    messengerContact ? escHtml(messengerContact) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function buildAdminLinkMarkup(label: string, relativePath: string) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  if (!appUrl) return undefined;
  return {
    inline_keyboard: [[{ text: label, url: `${appUrl}${relativePath}` }]],
  };
}

export interface StorefrontOrderNotificationParams {
  orderNo: string;
  customerName: string;
  customerPhone: string;
  deliveryMethod: "pickup" | "nova_poshta" | "berezivka";
  courierPayment?: "courier_cash" | "manager_link";
  deliveryAddress: string | null;
  shippingFree?: boolean;
  preferredMessenger: string | null;
  messengerContact: string | null;
  promoCode: string | null;
  notes: string | null;
  total: number;
  items: Array<{ name: string; quantity: number }>;
}

/**
 * Sends a notification to the internal staff chat about a new public storefront order.
 */
export async function notifyStaffNewStorefrontOrder(
  params: StorefrontOrderNotificationParams
): Promise<boolean> {
  const staffChatId = process.env.TELEGRAM_STAFF_CHAT_ID;
  if (!staffChatId) return false;

  const contactDetails = formatEscapedContactDetails(
    params.preferredMessenger,
    params.messengerContact,
  );

  const deliveryLines =
    params.deliveryMethod === "berezivka"
      ? [
          "<b>Доставка по Березівці</b> · " + (params.shippingFree ? "0 грн" : "100 грн"),
          params.courierPayment === "manager_link" ? "Надішліть платіжне посилання. Перевірте оплату перед відправленням." : "Готівка кур’єру",
          params.deliveryAddress ? "<b>Адреса:</b> " + escHtml(params.deliveryAddress) : "",
        ]
      : params.deliveryMethod === "nova_poshta"
      ? [
          `<b>Доставка / Оплата:</b> Накладений платіж (Нова Пошта)`,
          params.shippingFree === undefined ? "" : params.shippingFree ? "Пересилання оплачує магазин" : "Пересилання оплачує клієнт",
          params.deliveryAddress ? `<b>Адреса:</b> ${escHtml(params.deliveryAddress)}` : "",
          contactDetails ? `<b>Зв'язок:</b> ${contactDetails}` : "",
        ]
      : [
          `<b>Доставка / Оплата:</b> Бронь / Самовивіз`,
          contactDetails ? `<b>Зв'язок:</b> ${contactDetails}` : "",
        ];

  const itemsText = params.items
    .map((item) => `• ${escHtml(item.name)} × ${item.quantity}`)
    .join("\n");

  const text = [
    `<b>🛒 Нове замовлення з вітрини #${escHtml(params.orderNo)}</b>\n`,
    `<b>Клієнт:</b> ${escHtml(params.customerName)}`,
    `<b>Телефон:</b> <code>${escHtml(params.customerPhone)}</code>`,
    ...deliveryLines,
    params.promoCode ? `<b>Промокод:</b> <code>${escHtml(params.promoCode)}</code>` : "",
    params.notes ? `<b>Коментар:</b> ${escHtml(params.notes)}` : "",
    `\n<b>Позиції:</b>\n${itemsText}`,
    `\n<b>Разом:</b> <code>${params.total.toLocaleString("uk-UA")} грн</code>`,
  ]
    .filter(Boolean)
    .join("\n");

  const replyMarkup = buildAdminLinkMarkup("📦 Переглянути в адмінці", "/admin/orders");

  return sendTelegramMessage(staffChatId, text, replyMarkup);
}

export interface TradeInNotificationParams {
  requestId: string;
  customerName: string;
  customerPhone: string;
  deviceModel: string;
  storage: string | null;
  batteryHealth: number | null;
  conditionNote: string | null;
  desiredDeviceLabel: string | null;
  preferredMessenger: string | null;
  messengerContact: string | null;
}

/**
 * Sends a notification to the internal staff chat about a new public Trade-In request.
 */
export async function notifyStaffNewTradeInRequest(
  params: TradeInNotificationParams
): Promise<boolean> {
  const staffChatId = process.env.TELEGRAM_STAFF_CHAT_ID;
  if (!staffChatId) return false;

  const contactDetails = formatEscapedContactDetails(
    params.preferredMessenger,
    params.messengerContact,
  );

  const text = [
    `<b>♻️ Нова заявка на Trade-In</b>\n`,
    `<b>Код:</b> <code>${escHtml(params.requestId.substring(0, 8))}</code>`,
    `<b>Клієнт:</b> ${escHtml(params.customerName)}`,
    `<b>Телефон:</b> <code>${escHtml(params.customerPhone)}</code>`,
    contactDetails ? `<b>Зв'язок:</b> ${contactDetails}` : "",
    `<b>Пристрій клієнта:</b> ${escHtml(params.deviceModel)}`,
    params.storage ? `<b>Пам'ять:</b> ${escHtml(params.storage)}` : "",
    params.batteryHealth !== null ? `<b>АКБ:</b> ${params.batteryHealth}%` : "",
    params.desiredDeviceLabel
      ? `<b>Бажаний пристрій:</b> ${escHtml(params.desiredDeviceLabel)}`
      : "",
    params.conditionNote ? `<b>Стан / коментар:</b> ${escHtml(params.conditionNote)}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const replyMarkup = buildAdminLinkMarkup(
    "♻️ Переглянути Trade-In в адмінці",
    "/admin/storefront?tab=trade-in",
  );

  return sendTelegramMessage(staffChatId, text, replyMarkup);
}
