import { z } from "zod";
import {
  formatZodParseResult,
  honeypotWebsiteSchema,
  optionalTrimmedNullableString,
  preferredMessengerSchema,
  ukrainianPhoneSchema,
  type ParsedValidationResult,
} from "@/lib/validation/shop-common";

function preprocessBlankToNull(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

export const tradeInSchema = z.object({
  customer_name: z
    .string({ message: "Вкажіть ваше ім'я" })
    .trim()
    .min(2, "Ім'я має містити мінімум 2 символи")
    .max(100, "Ім'я не може перевищувати 100 символів"),
  customer_phone: ukrainianPhoneSchema,
  device_model: z
    .string({ message: "Вкажіть модель пристрою" })
    .trim()
    .min(2, "Модель пристрою має містити мінімум 2 символи")
    .max(120, "Назва моделі не може перевищувати 120 символів"),
  storage: optionalTrimmedNullableString(
    50,
    "Обсяг пам'яті не може перевищувати 50 символів",
  ),
  condition_note: optionalTrimmedNullableString(
    500,
    "Опис стану не може перевищувати 500 символів",
  ),
  battery_health: z.preprocess(
    (value) => {
      const normalized = preprocessBlankToNull(value);
      if (typeof normalized === "boolean") return Number.NaN;
      return normalized;
    },
    z.union([
      z.null(),
      z.coerce
        .number({ message: "Стан батареї має бути цілим числом від 1 до 100" })
        .int("Стан батареї має бути цілим числом")
        .min(1, "Стан батареї має бути від 1% до 100%")
        .max(100, "Стан батареї має бути від 1% до 100%"),
    ]),
  ),
  desired_device_id: z.preprocess(
    (value) => {
      const normalized = preprocessBlankToNull(value);
      return typeof normalized === "string" ? normalized.trim() : normalized;
    },
    z.string().uuid("Некоректний ідентифікатор бажаного пристрою").nullable(),
  ),
  preferred_messenger: preferredMessengerSchema,
  messenger_contact: optionalTrimmedNullableString(
    100,
    "Контакт для зв'язку не може перевищувати 100 символів",
  ),
  website: honeypotWebsiteSchema,
});

export type TradeInInput = z.infer<typeof tradeInSchema>;
export type TradeInFieldErrors = Partial<Record<keyof TradeInInput, string>>;
export type ParsedTradeInResult = ParsedValidationResult<TradeInInput>;

/**
 * Валідує та нормалізує заявку на Trade-In з публічної вітрини `/shop`.
 */
export function parseTradeInInput(raw: unknown): ParsedTradeInResult {
  return formatZodParseResult(tradeInSchema, raw);
}
