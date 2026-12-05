import { z } from "zod";
import { validatePhone } from "@/lib/validation/validation";

export const shopOrderItemSchema = z.object({
  item_type: z.enum(["device", "accessory", "service"], {
    message: "Некоректний тип товару",
  }),
  item_id: z.string().uuid("Некоректний ідентифікатор товару"),
  quantity: z.coerce
    .number()
    .int("Кількість має бути цілим числом")
    .min(1, "Кількість має бути не менше 1"),
});

export type ShopOrderItemInput = z.infer<typeof shopOrderItemSchema>;

export const preferredMessengerSchema = z.preprocess(
  (value) => (value === "" ? null : value),
  z
    .enum(["telegram", "viber", "whatsapp", "call"], {
      message: "Оберіть коректний спосіб зв'язку",
    })
    .nullable()
    .optional()
    .transform((value) => value ?? null),
);

export const ukrainianPhoneSchema = z
  .string({ message: "Вкажіть номер телефону" })
  .trim()
  .superRefine((phone, ctx) => {
    const error = validatePhone(phone);
    if (error) {
      ctx.addIssue({
        code: "custom",
        message: error,
      });
    }
  });

export const honeypotWebsiteSchema = z
  .string()
  .optional()
  .refine((value) => value === undefined || value === "", {
    message: "Некоректний запит",
  });

/**
 * Створює опціональну рядкову схему з обрізанням пробілів і перетворенням порожнього значення на `null`.
 */
export function optionalTrimmedNullableString(
  maxLength: number,
  maxLengthMessage: string,
) {
  return z
    .string()
    .trim()
    .max(maxLength, maxLengthMessage)
    .nullable()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));
}

export type ParsedValidationResult<TInput extends Record<string, unknown>> =
  | {
      success: true;
      data: TInput;
    }
  | {
      success: false;
      error: string;
      fieldErrors: Partial<Record<keyof TInput, string>>;
    };

/**
 * Уніфікований розбір Zod-результату у нормалізовані дані або мапу перших помилок за полями.
 */
export function formatZodParseResult<TInput extends Record<string, unknown>>(
  schema: z.ZodType<TInput>,
  input: unknown,
): ParsedValidationResult<TInput> {
  const result = schema.safeParse(input);
  if (result.success) {
    return {
      success: true,
      data: result.data,
    };
  }

  const fieldErrors: Partial<Record<keyof TInput, string>> = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in fieldErrors)) {
      fieldErrors[key as keyof TInput] = issue.message;
    }
  }

  return {
    success: false,
    error: result.error.issues.map((issue) => issue.message).join("; "),
    fieldErrors,
  };
}
