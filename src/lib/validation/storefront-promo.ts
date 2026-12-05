import { z } from "zod";
import { ACCESSORY_TYPES } from "@/lib/domain-labels";
import {
  formatZodParseResult,
  optionalTrimmedNullableString,
  shopOrderItemSchema,
  type ParsedValidationResult,
} from "@/lib/validation/shop-common";

const STOREFRONT_PROMO_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

export const BANNER_SLOTS = [
  "top_bar",
  "hero",
  "catalog_inline",
  "cart_nudge",
] as const;

export const BANNER_THEMES = [
  "inverse",
  "accent",
  "surface",
  "warning",
] as const;

export const BANNER_TARGET_CATEGORIES = [
  "all",
  "devices",
  "accessories",
  "services",
] as const;

export const PROMO_DISCOUNT_TYPES = ["percent", "fixed"] as const;
export const PROMO_APPLIES_TO_VALUES = ["all", "devices", "accessories"] as const;
export const BUNDLE_TRIGGER_DEVICE_TYPES = [
  "phone",
  "tablet",
  "laptop",
  "watch",
  "other",
] as const;
export const TRADE_IN_ALLOWED_STATUSES = [
  "new",
  "reviewed",
  "completed",
  "rejected",
] as const;

function blankToNull(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

function isSafeStorefrontHref(value: string): boolean {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  if (value.startsWith("#")) return true;
  return /^https?:\/\//i.test(value);
}

function optionalSafeHrefSchema(maxLength: number, fieldLabel: string) {
  return z.preprocess(
    blankToNull,
    z
      .string()
      .trim()
      .max(maxLength, `${fieldLabel} не може перевищувати ${maxLength} символів`)
      .refine(isSafeStorefrontHref, {
        message: `${fieldLabel} має починатися з "/", "#" або "https://"`,
      })
      .nullable()
      .default(null),
  );
}

const optionalIsoDatetimeSchema = z.preprocess(
  blankToNull,
  z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      message: "Некоректний формат дати та часу",
    })
    .transform((value) => new Date(value).toISOString())
    .nullable()
    .default(null),
);

function optionalPositiveIntSchema(fieldLabel: string) {
  return z.preprocess(
    (value) => {
      const normalized = blankToNull(value);
      if (typeof normalized === "boolean") return Number.NaN;
      return normalized;
    },
    z.union([
      z.null(),
      z.coerce
        .number({ message: `${fieldLabel} має бути цілим числом` })
        .int(`${fieldLabel} має бути цілим числом`)
        .min(1, `${fieldLabel} має бути більшим за 0`),
    ]),
  );
}

function optionalNonNegativeIntSchema(fieldLabel: string) {
  return z.preprocess(
    (value) => {
      const normalized = blankToNull(value);
      if (typeof normalized === "boolean") return Number.NaN;
      return normalized;
    },
    z.union([
      z.null(),
      z.coerce
        .number({ message: `${fieldLabel} має бути цілим числом` })
        .int(`${fieldLabel} має бути цілим числом`)
        .min(0, `${fieldLabel} не може бути від'ємним`),
    ]),
  );
}

const optionalPromoCodeFieldSchema = z.preprocess(
  blankToNull,
  z
    .string()
    .trim()
    .transform((value) => value.toUpperCase())
    .superRefine((code, ctx) => {
      const error = validateStorefrontPromoCodeFormat(code);
      if (error) {
        ctx.addIssue({
          code: "custom",
          message: error,
        });
      }
    })
    .nullable()
    .default(null),
);

const accessoryTypeEnum = z.enum(ACCESSORY_TYPES, {
  message: "Оберіть тип аксесуара",
});

/**
 * Перевіряє формат промокоду вітрини (як маркетингові `SPRING15`, `IPHONE_500`,
 * так і партнерські `VVC-2026`). Повертає `null`, якщо значення порожнє (опціональне)
 * або валідне; інакше повертає дружнє українське повідомлення про помилку.
 */
export function validateStorefrontPromoCodeFormat(promo: string): string | null {
  const clean = promo.trim().toUpperCase();
  if (!clean) return null;

  if (!STOREFRONT_PROMO_CODE_REGEX.test(clean)) {
    return "Промокод має містити 3–32 символи (латинські літери, цифри, «-» або «_»)";
  }

  return null;
}

/**
 * Гарантує відповідність БД-обмеженню `old_price IS NULL OR old_price > price`.
 * Якщо стара ціна не задана або менша/дорівнює новій ціні (або ціна <= 0) — повертає `null`.
 */
export function normalizeOldPriceForPrice(
  oldPrice: number | null | undefined,
  price: number,
): number | null {
  if (
    oldPrice === null ||
    oldPrice === undefined ||
    !Number.isFinite(oldPrice) ||
    !Number.isFinite(price)
  ) {
    return null;
  }

  const roundedOld = Math.round(oldPrice);
  const roundedPrice = Math.round(price);
  if (roundedPrice < 0 || roundedOld <= 0 || roundedOld <= roundedPrice) {
    return null;
  }

  return roundedOld;
}

export const optionalOldPriceFormSchema = z.preprocess(
  (value) => {
    const normalized = blankToNull(value);
    if (typeof normalized === "boolean") return Number.NaN;
    return normalized;
  },
  z
    .union([
      z.null(),
      z.coerce
        .number({ message: "Стара ціна має бути числом" })
        .finite("Некоректна стара ціна")
        .min(0, "Стара ціна не може бути від'ємною")
        .transform((value) => (value > 0 ? Math.round(value) : null)),
    ])
    .optional()
    .default(null),
);

export const optionalPromoBadgeFormSchema = z.preprocess(
  blankToNull,
  optionalTrimmedNullableString(
    24,
    "Акційний бейдж не може перевищувати 24 символи",
  ).default(null),
);

export const promoVerificationSchema = z.object({
  code: z
    .string({ message: "Введіть промокод" })
    .trim()
    .transform((value) => value.toUpperCase())
    .refine((value) => value.length > 0, {
      message: "Введіть промокод",
    })
    .superRefine((code, ctx) => {
      if (!code) return;
      const error = validateStorefrontPromoCodeFormat(code);
      if (error) {
        ctx.addIssue({
          code: "custom",
          message: error,
        });
      }
    }),
  items: z
    .array(shopOrderItemSchema)
    .max(50, "Забагато позицій у кошику для перевірки промокоду")
    .optional(),
});

export type PromoVerificationInput = z.infer<typeof promoVerificationSchema>;
export type PromoVerificationFieldErrors = Partial<
  Record<keyof PromoVerificationInput, string>
>;
export type ParsedPromoVerificationResult =
  ParsedValidationResult<PromoVerificationInput>;

/**
 * Валідує та нормалізує запит на перевірку промокоду з вітрини `/shop`.
 */
export function parsePromoVerificationInput(
  raw: unknown,
): ParsedPromoVerificationResult {
  return formatZodParseResult(promoVerificationSchema, raw);
}

export const shopBannerSchema = z
  .object({
    id: z.string().uuid("Некоректний ідентифікатор банера").optional(),
    slot: z.enum(BANNER_SLOTS, { message: "Оберіть слот банера" }),
    title: z
      .string({ message: "Вкажіть заголовок банера" })
      .trim()
      .min(1, "Заголовок банера обов'язковий")
      .max(160, "Заголовок банера не може перевищувати 160 символів"),
    subtitle: z.preprocess(
      blankToNull,
      optionalTrimmedNullableString(
        300,
        "Підзаголовок не може перевищувати 300 символів",
      ).default(null),
    ),
    badge_text: z.preprocess(
      blankToNull,
      optionalTrimmedNullableString(
        60,
        "Текст бейджа не може перевищувати 60 символів",
      ).default(null),
    ),
    cta_label: z.preprocess(
      blankToNull,
      optionalTrimmedNullableString(
        60,
        "Текст кнопки не може перевищувати 60 символів",
      ).default(null),
    ),
    cta_href: optionalSafeHrefSchema(500, "Посилання кнопки"),
    secondary_cta_label: z.preprocess(
      blankToNull,
      optionalTrimmedNullableString(
        60,
        "Текст додаткової кнопки не може перевищувати 60 символів",
      ).default(null),
    ),
    secondary_cta_href: optionalSafeHrefSchema(
      500,
      "Посилання додаткової кнопки",
    ),
    image_url: optionalSafeHrefSchema(1000, "Зображення банера"),
    mobile_image_url: optionalSafeHrefSchema(1000, "Мобільне зображення"),
    theme: z
      .enum(BANNER_THEMES, { message: "Оберіть тему банера" })
      .default("inverse"),
    promo_code: optionalPromoCodeFieldSchema,
    target_category: z
      .enum(BANNER_TARGET_CATEGORIES, {
        message: "Оберіть цільову категорію",
      })
      .default("all"),
    priority: z.coerce
      .number({ message: "Пріоритет має бути цілим числом" })
      .int("Пріоритет має бути цілим числом")
      .min(0, "Пріоритет не може бути від'ємним")
      .max(10000, "Пріоритет не може перевищувати 10000")
      .default(100),
    is_active: z.boolean().default(true),
    starts_at: optionalIsoDatetimeSchema,
    ends_at: optionalIsoDatetimeSchema,
  })
  .superRefine((data, ctx) => {
    if (
      data.starts_at &&
      data.ends_at &&
      new Date(data.ends_at) <= new Date(data.starts_at)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["ends_at"],
        message: "Дата завершення має бути пізнішою за дату початку",
      });
    }
  });

export type ShopBannerUpsertInput = z.input<typeof shopBannerSchema>;
export type ShopBannerParsedInput = z.infer<typeof shopBannerSchema>;

export const shopPromotionSchema = z
  .object({
    id: z.string().uuid("Некоректний ідентифікатор акції").optional(),
    code: z
      .string({ message: "Вкажіть промокод" })
      .trim()
      .transform((value) => value.toUpperCase())
      .refine((value) => value.length > 0, {
        message: "Вкажіть промокод",
      })
      .superRefine((code, ctx) => {
        if (!code) return;
        const error = validateStorefrontPromoCodeFormat(code);
        if (error) {
          ctx.addIssue({
            code: "custom",
            message: error,
          });
        }
      }),
    title: z
      .string({ message: "Вкажіть назву акції" })
      .trim()
      .min(1, "Назва акції обов'язкова")
      .max(120, "Назва акції не може перевищувати 120 символів"),
    description: z.preprocess(
      blankToNull,
      optionalTrimmedNullableString(
        500,
        "Опис акції не може перевищувати 500 символів",
      ).default(null),
    ),
    discount_type: z.enum(PROMO_DISCOUNT_TYPES, {
      message: "Оберіть тип знижки",
    }),
    discount_value: z.coerce
      .number({ message: "Значення знижки має бути цілим числом" })
      .int("Значення знижки має бути цілим числом")
      .min(1, "Знижка має бути більшою за 0"),
    min_order_amount: z.coerce
      .number({ message: "Мінімальна сума має бути цілим числом" })
      .int("Мінімальна сума має бути цілим числом")
      .min(0, "Мінімальна сума не може бути від'ємною")
      .default(0),
    max_discount_amount: optionalPositiveIntSchema("Максимальна знижка").default(
      null,
    ),
    applies_to: z
      .enum(PROMO_APPLIES_TO_VALUES, {
        message: "Оберіть категорію застосування",
      })
      .default("all"),
    usage_limit: optionalPositiveIntSchema("Ліміт використань").default(null),
    is_public: z.boolean().default(false),
    is_active: z.boolean().default(true),
    starts_at: optionalIsoDatetimeSchema,
    ends_at: optionalIsoDatetimeSchema,
  })
  .superRefine((data, ctx) => {
    if (data.discount_type === "percent" && data.discount_value > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["discount_value"],
        message: "Відсоткова знижка не може перевищувати 100%",
      });
    }
    if (
      data.starts_at &&
      data.ends_at &&
      new Date(data.ends_at) <= new Date(data.starts_at)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["ends_at"],
        message: "Дата завершення має бути пізнішою за дату початку",
      });
    }
  });

export type ShopPromotionUpsertInput = z.input<typeof shopPromotionSchema>;
export type ShopPromotionParsedInput = z.infer<typeof shopPromotionSchema>;

export const shopBundleSchema = z
  .object({
    id: z.string().uuid("Некоректний ідентифікатор комплекту").optional(),
    title: z
      .string({ message: "Вкажіть назву комплекту" })
      .trim()
      .min(1, "Назва комплекту обов'язкова")
      .max(120, "Назва комплекту не може перевищувати 120 символів"),
    trigger_item_type: z.literal("device").default("device"),
    trigger_device_type: z.preprocess(
      blankToNull,
      z
        .enum(BUNDLE_TRIGGER_DEVICE_TYPES, {
          message: "Оберіть тип основного пристрою",
        })
        .nullable()
        .default(null),
    ),
    target_accessory_type: accessoryTypeEnum,
    discount_type: z.enum(PROMO_DISCOUNT_TYPES, {
      message: "Оберіть тип знижки",
    }),
    discount_value: z.coerce
      .number({ message: "Значення знижки має бути цілим числом" })
      .int("Значення знижки має бути цілим числом")
      .min(1, "Знижка має бути більшою за 0"),
    priority: z.coerce
      .number({ message: "Пріоритет має бути цілим числом" })
      .int("Пріоритет має бути цілим числом")
      .min(0, "Пріоритет не може бути від'ємним")
      .max(10000, "Пріоритет не може перевищувати 10000")
      .default(100),
    is_active: z.boolean().default(true),
    starts_at: optionalIsoDatetimeSchema,
    ends_at: optionalIsoDatetimeSchema,
  })
  .superRefine((data, ctx) => {
    if (data.discount_type === "percent" && data.discount_value > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["discount_value"],
        message: "Відсоткова знижка не може перевищувати 100%",
      });
    }
    if (
      data.starts_at &&
      data.ends_at &&
      new Date(data.ends_at) <= new Date(data.starts_at)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["ends_at"],
        message: "Дата завершення має бути пізнішою за дату початку",
      });
    }
  });

export type ShopBundleUpsertInput = z.input<typeof shopBundleSchema>;
export type ShopBundleParsedInput = z.infer<typeof shopBundleSchema>;

export const storefrontSettingsSchema = z.object({
  free_shipping_threshold: z.coerce
    .number({ message: "Вкажіть поріг безкоштовної доставки" })
    .finite("Некоректна сума порогу")
    .min(0, "Поріг безкоштовної доставки не може бути від'ємним")
    .max(1000000, "Сума порогу занадто велика")
    .transform((value) => Math.round(value)),
  keep_default_hero_slides: z.boolean().default(true),
});

export type StorefrontSettingsInput = z.input<typeof storefrontSettingsSchema>;
export type StorefrontSettingsParsedInput = z.infer<
  typeof storefrontSettingsSchema
>;

export const tradeInStatusUpdateSchema = z.object({
  id: z.string().uuid("Некоректний ідентифікатор заявки"),
  status: z.enum(TRADE_IN_ALLOWED_STATUSES, {
    message: "Оберіть коректний статус заявки Trade-In",
  }),
  estimated_price: optionalNonNegativeIntSchema("Оціночна вартість").default(
    null,
  ),
  manager_note: z.preprocess(
    blankToNull,
    optionalTrimmedNullableString(
      1000,
      "Примітка менеджера не може перевищувати 1000 символів",
    ).default(null),
  ),
});

export type TradeInStatusUpdateInput = z.input<
  typeof tradeInStatusUpdateSchema
>;
export type TradeInStatusUpdateParsedInput = z.infer<
  typeof tradeInStatusUpdateSchema
>;
