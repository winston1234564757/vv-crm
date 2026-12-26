import { z } from "zod";
import {
  formatZodParseResult,
  honeypotWebsiteSchema,
  optionalTrimmedNullableString,
  preferredMessengerSchema,
  shopOrderItemSchema,
  ukrainianPhoneSchema,
  type ParsedValidationResult,
  type ShopOrderItemInput,
} from "@/lib/validation/shop-common";
import { validateStorefrontPromoCodeFormat } from "@/lib/validation/storefront-promo";

export { shopOrderItemSchema, type ShopOrderItemInput };

export const shopOrderSchema = z
  .object({
    customer_name: z
      .string()
      .trim()
      .min(2, "Ім'я має містити мінімум 2 символи")
      .max(100, "Ім'я не може перевищувати 100 символів"),
    customer_phone: ukrainianPhoneSchema,
    courier_payment: z.enum(["courier_cash", "manager_link"]).optional(),
    delivery_method: z.enum(["pickup", "nova_poshta", "berezivka"], {
      message: "Оберіть спосіб доставки",
    }),
    delivery_address: optionalTrimmedNullableString(
      300,
      "Адреса доставки не може перевищувати 300 символів",
    ),
    preferred_messenger: preferredMessengerSchema,
    messenger_contact: optionalTrimmedNullableString(
      100,
      "Контакт для зв'язку не може перевищувати 100 символів",
    ),
    promo_code: z
      .string()
      .nullable()
      .optional()
      .transform((value) => {
        const clean = (value ?? "").trim().toUpperCase();
        return clean.length > 0 ? clean : null;
      })
      .superRefine((promo, ctx) => {
        if (!promo) return;
        const error = validateStorefrontPromoCodeFormat(promo);
        if (error) {
          ctx.addIssue({
            code: "custom",
            message: error,
          });
        }
      }),
    notes: optionalTrimmedNullableString(
      500,
      "Коментар не може перевищувати 500 символів",
    ),
    website: honeypotWebsiteSchema,
    items: z
      .array(shopOrderItemSchema)
      .min(1, "Кошик порожній — додайте хоча б один товар"),
  })
  .superRefine((data, ctx) => {
    if (data.delivery_method === "berezivka") {
      if (!data.courier_payment)
        ctx.addIssue({
          code: "custom",
          path: ["courier_payment"],
          message: "Оберіть оплату за замовлення.",
        });
      if (
        !data.delivery_address ||
        data.delivery_address.length < 5 ||
        !/\d/.test(data.delivery_address)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["delivery_address"],
          message: "Вкажіть вулицю та номер будинку в Березівці.",
        });
      }
      if (data.items.some((item) => item.item_type === "service"))
        ctx.addIssue({
          code: "custom",
          path: ["delivery_method"],
          message: "Доставка по місту доступна для товарів.",
        });
    } else if (data.courier_payment) {
      ctx.addIssue({
        code: "custom",
        path: ["courier_payment"],
        message: "Оберіть відповідний спосіб оплати.",
      });
    }
    if (data.delivery_method === "nova_poshta") {
      if (!data.delivery_address || data.delivery_address.length < 5) {
        ctx.addIssue({
          code: "custom",
          path: ["delivery_address"],
          message:
            "Вкажіть місто та відділення або поштомат Нової Пошти (мінімум 5 символів)",
        });
      }
    }

    if (data.delivery_method === "pickup" && !data.preferred_messenger) {
      ctx.addIssue({
        code: "custom",
        path: ["preferred_messenger"],
        message: "Оберіть зручний спосіб зв'язку для підтвердження броні",
      });
    }
  });

export type ShopOrderInput = z.infer<typeof shopOrderSchema>;
export type ShopOrderFieldErrors = Partial<
  Record<keyof ShopOrderInput, string>
>;
export type ParsedShopOrderResult = ParsedValidationResult<ShopOrderInput>;

/**
 * Чиста функція валідації вхідних даних замовлення з публічної вітрини.
 * Повертає нормалізовані дані або мапу помилок за полями й загальне повідомлення.
 */
export function parseShopOrderInput(input: unknown): ParsedShopOrderResult {
  return formatZodParseResult(shopOrderSchema, input);
}
