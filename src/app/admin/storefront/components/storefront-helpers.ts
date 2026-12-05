import { format } from "date-fns";
import { uk } from "date-fns/locale";
import type { BadgeTone } from "@/components/ui/Badge";
import type {
  BannerSlot,
  BannerTargetCategory,
  BannerTheme,
  BundleDiscountType,
  PromoAppliesTo,
} from "@/types/shop";

export const BANNER_SLOT_LABELS: Record<BannerSlot, string> = {
  top_bar: "Верхня смужка",
  hero: "Hero-карусель",
  catalog_inline: "У каталозі",
  cart_nudge: "У кошику",
};

export const BANNER_SLOT_ORDER: Record<BannerSlot, number> = {
  top_bar: 0,
  hero: 1,
  catalog_inline: 2,
  cart_nudge: 3,
};

export const BANNER_THEME_LABELS: Record<BannerTheme, string> = {
  inverse: "Темна (Inverse)",
  accent: "Бірюзова (Accent)",
  surface: "Світла (Surface)",
  warning: "Тепла акцентна (Warning)",
};

export const BANNER_CATEGORY_LABELS: Record<BannerTargetCategory, string> = {
  all: "Усі розділи",
  devices: "Техніка",
  accessories: "Аксесуари",
  services: "Послуги",
};

export const PROMO_APPLIES_TO_LABELS: Record<PromoAppliesTo, string> = {
  all: "Усі товари",
  devices: "Лише техніка",
  accessories: "Лише аксесуари",
};

export const BUNDLE_DEVICE_TYPE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Усі типи пристроїв" },
  { value: "phone", label: "Смартфон" },
  { value: "laptop", label: "Ноутбук" },
  { value: "tablet", label: "Планшет" },
  { value: "watch", label: "Годинник" },
  { value: "other", label: "Інше" },
];

export const BUNDLE_DEVICE_TYPE_LABELS: Record<string, string> = {
  phone: "Смартфон",
  laptop: "Ноутбук",
  tablet: "Планшет",
  watch: "Годинник",
  other: "Інше",
};

export type TradeInStatus = "new" | "reviewed" | "completed" | "rejected";

export const TRADE_IN_STATUS_META: Record<
  TradeInStatus,
  { label: string; tone: BadgeTone }
> = {
  new: { label: "Нова", tone: "info" },
  reviewed: { label: "Розглянуто", tone: "warning" },
  completed: { label: "Завершено", tone: "success" },
  rejected: { label: "Відхилено", tone: "danger" },
};

export const TRADE_IN_MESSENGER_LABELS: Record<string, string> = {
  telegram: "Telegram",
  viber: "Viber",
  whatsapp: "WhatsApp",
  call: "Дзвінок",
};

export function formatUkDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, "d MMM yyyy, HH:mm", { locale: uk });
}

/**
 * Конвертує ISO-рядок з БД у локальний формат `YYYY-MM-DDTHH:mm` для `<input type="datetime-local">`.
 */
export function toDateTimeLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Конвертує значення `<input type="datetime-local">` у UTC ISO-рядок або `null`.
 */
export function fromDateTimeLocalInput(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export interface BundleSamplePreview {
  samplePrice: number;
  discount: number;
  finalPrice: number;
  valid: boolean;
}

export function computeBundleSamplePreview(
  discountType: BundleDiscountType,
  rawDiscountValue: number,
  samplePrice = 500,
): BundleSamplePreview {
  const val = Number.isFinite(rawDiscountValue) ? Math.round(rawDiscountValue) : 0;
  if (val <= 0) {
    return { samplePrice, discount: 0, finalPrice: samplePrice, valid: false };
  }

  if (discountType === "percent") {
    const clampedPct = Math.min(100, val);
    const discount = Math.round((samplePrice * clampedPct) / 100);
    return {
      samplePrice,
      discount,
      finalPrice: Math.max(0, samplePrice - discount),
      valid: val <= 100,
    };
  }

  const discount = Math.min(samplePrice, val);
  return {
    samplePrice,
    discount,
    finalPrice: Math.max(0, samplePrice - discount),
    valid: true,
  };
}

export function buildTelegramHref(
  messenger: string | null | undefined,
  contact: string | null | undefined,
): string | null {
  if (messenger !== "telegram" || !contact) return null;
  const trimmed = contact.trim();
  if (!trimmed) return null;

  if (/^https?:\/\/t\.me\/[a-zA-Z0-9_]{3,32}/i.test(trimmed)) {
    return trimmed.replace(/^http:\/\//i, "https://");
  }

  const cleanHandle = trimmed.replace(/^@/, "");
  if (/^[a-zA-Z0-9_]{3,32}$/.test(cleanHandle)) {
    return `https://t.me/${cleanHandle}`;
  }

  return null;
}

export function buildTelHref(phone: string): string {
  const clean = phone.replace(/[^\d+]/g, "");
  return `tel:${clean || phone}`;
}
