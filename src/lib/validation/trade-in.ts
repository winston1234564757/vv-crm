import { intakePath } from "../intake-photo";
import { assessmentSchema } from "../trade-assessment";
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

export const TRADE_IN_MAX_PHOTOS = 4;

function isSafeHttpUrl(raw: string): boolean {
  if (intakePath(raw, "trade")) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const tradeInSchema = z.object({
  operation: z.enum(["buyout", "exchange"]).optional(),
  assessment: assessmentSchema.optional(),
  expected_price: z.number().int().min(0).max(2147483647).nullable().optional(),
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
  photo_urls: z
    .array(
      z
        .string()
        .trim()
        .max(1000, "Посилання на фото занадто довге")
        .refine(isSafeHttpUrl, "Некоректне посилання на фото"),
    )
    .max(
      TRADE_IN_MAX_PHOTOS,
      `Можна додати максимум ${TRADE_IN_MAX_PHOTOS} фото`,
    )
    .optional()
    .default([]),
  website: honeypotWebsiteSchema,
}).superRefine((data, ctx) => {
  if (data.operation && !data.assessment) {
    ctx.addIssue({ code: "custom", path: ["assessment"], message: "Заповніть дані про стан пристрою" });
  }
  if (data.operation === "buyout" && (data.desired_device_id || data.assessment?.target)) {
    ctx.addIssue({ code: "custom", path: ["desired_device_id"], message: "Для викупу не потрібен інший товар" });
  }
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
