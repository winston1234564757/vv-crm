import { ZodError } from "zod";
import {
  isStaleDeploymentError,
  STALE_DEPLOYMENT_FORM_MESSAGE,
} from "./deployment-skew";

function handleForeignKeyError(message: string, code?: string): string | null {
  const isFk = code === "23503" || message.includes("violates foreign key constraint");
  if (!isFk) return null;

  if (message.includes("repair_parts_part_id_fkey")) {
    return "Неможливо видалити деталь, оскільки вона вже використана у виконаних чи поточних ремонтах. Спробуйте оновити її кількість або змінити назву.";
  }
  if (message.includes("repairs_customer_id_fkey")) {
    return "Неможливо видалити клієнта, оскільки він має пов'язані ремонти. Спочатку видаліть або перепризначте ремонти цього клієнта.";
  }
  if (message.includes("expenses_category_id_fkey")) {
    return "Неможливо видалити категорію витрат, оскільки вона містить записані витрати. Переведіть витрати на іншу категорію перед видаленням.";
  }
  if (message.includes("expenses_paid_from_safe_id_fkey")) {
    return "Неможливо видалити цей сейф, оскільки з нього здійснювалися витрати. Спершу видаліть або перепризначте пов'язані витрати.";
  }
  return "Неможливо видалити цей запис, оскільки він пов'язаний з іншими даними в системі.";
}

/**
 * Порушення унікальності (23505). Без цього користувач бачив сирий текст
 * Postgres — `duplicate key value violates unique constraint "..."` — і не мав
 * жодної підказки, що робити далі.
 */
function handleUniqueError(message: string, code?: string): string | null {
  const isUnique =
    code === "23505" || message.includes("duplicate key value violates unique constraint");
  if (!isUnique) return null;

  if (message.includes("customers_phone_key")) {
    return "Клієнт із таким номером телефону вже є в базі. Знайдіть його у списку клієнтів замість створення нового.";
  }
  if (message.includes("customers_email_key")) {
    return "Клієнт із таким email вже є в базі.";
  }
  if (message.includes("repairs_tracking_token_key")) {
    return "Номер талона вже зайнятий. Спробуйте зберегти ще раз.";
  }
  if (message.includes("shop_promotions_code_unique")) {
    return "Такий промокод уже існує в акціях вітрини.";
  }
  if (message.includes("partners_promo_code_unique")) {
    return "Такий партнерський промокод уже існує.";
  }
  return "Запис із такими даними вже існує.";
}

function handleCheckAndTriggerError(message: string, code?: string): string | null {
  const isCheck =
    code === "23514" || message.includes("violates check constraint");

  if (
    isCheck &&
    (message.includes("devices_old_price_gt_price") ||
      message.includes("accessories_old_price_gt_price"))
  ) {
    return "Стара ціна має бути більшою за поточну ціну.";
  }

  if (
    isCheck &&
    (message.includes("shop_banners_dates_valid") ||
      message.includes("shop_promotions_dates_valid") ||
      message.includes("shop_bundles_dates_valid") ||
      message.includes("_dates_valid"))
  ) {
    return "Дата завершення має бути пізнішою за дату початку.";
  }

  if (message.includes("Промокод уже використовується")) {
    return message;
  }

  return null;
}

export function parseError(error: unknown): string {
  if (isStaleDeploymentError(error)) {
    return STALE_DEPLOYMENT_FORM_MESSAGE;
  }

  if (typeof error === "string") return error;
  
  if (error instanceof ZodError) {
    return error.issues.map(e => e.message).join("; ");
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "issues" in error
  ) {
    const errObj = error as Record<string, unknown>;
    if (Array.isArray(errObj.issues)) {
      return errObj.issues.map((e: unknown) => {
        if (typeof e === "object" && e !== null && "message" in e && typeof (e as Record<string, unknown>).message === "string") {
          return (e as Record<string, unknown>).message;
        }
        return "Невідома помилка валідації";
      }).join("; ");
    }
  }
  
  if (error instanceof Error) {
    const msg = error.message;
    
    // Check for DB constraint violations first
    const fkMsg = handleForeignKeyError(msg);
    if (fkMsg) return fkMsg;

    const uniqueMsg = handleUniqueError(msg);
    if (uniqueMsg) return uniqueMsg;

    const checkMsg = handleCheckAndTriggerError(msg);
    if (checkMsg) return checkMsg;

    // Map known Supabase Auth errors to Ukrainian
    if (msg === "Invalid login credentials") return "Невірний email або пароль";
    if (msg === "Email rate limit exceeded") return "Забагато спроб. Зачекайте хвилину";
    if (msg.includes("User already registered")) return "Користувач з таким email вже існує";
    return msg;
  }
  
  if (typeof error === "object" && error !== null) {
    const errObj = error as Record<string, unknown>;
    const msg = typeof errObj.message === "string" ? errObj.message : "";
    const code = typeof errObj.code === "string" ? errObj.code : undefined;
    
    if (msg) {
      const fkMsg = handleForeignKeyError(msg, code);
      if (fkMsg) return fkMsg;

      const uniqueMsg = handleUniqueError(msg, code);
      if (uniqueMsg) return uniqueMsg;

      const checkMsg = handleCheckAndTriggerError(msg, code);
      if (checkMsg) return checkMsg;

      return msg;
    }
  }

  return "Сталася невідома помилка. Спробуйте пізніше.";
}
