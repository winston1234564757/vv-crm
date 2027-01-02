"use server";
import { requireRole } from "@/lib/utils/rbac";
import { canDeleteManualMovement } from "@/lib/finance-movements";
import { MONEY_ROLES } from "@/lib/roles";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import type { ActionState } from "./types";
import { isLifeEmailAllowed } from "@/lib/life/config";

const transferSchema = z.object({
  // Сейф має дві половини; каса — ні. Для переказу між касами значення просто
  // не використовується, тож замовчування безпечне.
  payment_method: z.enum(["cash", "cashless"]).optional().default("cash"),
  from_type: z.enum(["cash_register", "safe"]),
  from_id: z.string().uuid("Оберіть джерело відправлення"),
  to_type: z.enum(["cash_register", "safe"]),
  to_id: z.string().uuid("Оберіть одержувача коштів"),
  amount: z.coerce.number().min(1, "Сума переказу має бути більше 0"),
  description: z.string().optional(),
});

export async function createTransfer(prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const data = {
      from_type: formData.get("from_type"),
      from_id: formData.get("from_id"),
      to_type: formData.get("to_type"),
      to_id: formData.get("to_id"),
      amount: formData.get("amount"),
      description: formData.get("description") || "",
      payment_method: formData.get("payment_method") || "cash",
    };

    const parsed = transferSchema.parse(data);

    if (parsed.from_id === parsed.to_id && parsed.from_type === parsed.to_type) {
      throw new Error("Джерело та одержувач не можуть бути однаковими");
    }

    // Гроші рухає лише owner/manager. Сторінка вже під `MONEY_ROLES`, але
    // Server Action — це POST-ендпоінт: гард сторінки його не прикриває.
    const { user } = await requireRole(MONEY_ROLES);
    const supabase = await createClient();
    const userId = user.id;

    // 1. Call RPC function transfer_funds to process atomic updates and write transaction history
    const { error: rpcError } = await supabase.rpc("transfer_funds", {
      from_id: parsed.from_id,
      from_type: parsed.from_type,
      to_id: parsed.to_id,
      to_type: parsed.to_type,
      amount: parsed.amount,
      desc_text: parsed.description || "",
      user_id: userId,
      payment_method: parsed.payment_method,
    });

    if (rpcError) throw rpcError;

    revalidatePath("/admin/finance");
    revalidatePath("/admin/analytics");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

const expenseSchema = z.object({
  request: z.string().uuid("Оновіть форму витрати"),
  category: z.string().uuid("Оберіть категорію витрати"),
  register: z.string().uuid("Оберіть касу"),
  amount: z.coerce.number().int("Вкажіть цілу суму").min(1).max(2147483647),
  description: z.string().trim(),
});

function postingResult(id: string | null, error: {message: string; code: string} | null): ActionState {
  if (error?.code === "PGRST202") {
    return {success:false, error:"Облік операцій ще не оновлено. Зверніться до адміністратора."};
  }
  if (error) return {success:false, error:parseError(error)};
  if (!id) return {success:false, error:"Не отримано підтвердження. Перевірте журнал перед повтором."};
  try {
    revalidatePath("/admin", "layout");
  } catch {
    // The commit already succeeded. A stale page must not prompt a new charge.
    console.error("Не вдалося оновити кеш після проведення операції");
  }
  return {success:true, data:{transactionId:id}};
}

export async function createExpenseAction(_prev: ActionState | null, form: FormData): Promise<ActionState> {
  try {
    const input = expenseSchema.parse({
      request:form.get("request_id"), category:form.get("category_id"),
      register:form.get("source_id"), amount:form.get("amount"),
      description:form.get("description") ?? "",
    });
    const {user} = await requireRole(MONEY_ROLES);
    const {data,error} = await createAdminClient().rpc("post_crm_expense", {
      p_actor:user.id, p_request:input.request, p_register:input.register,
      p_category:input.category, p_amount:input.amount, p_description:input.description,
    });
    return postingResult(data,error);
  } catch (error) {
    return {success:false,error:parseError(error)};
  }
}

export async function reverseExpenseAction(transactionId:string, reason:string): Promise<ActionState> {
  try {
    const {user} = await requireRole(MONEY_ROLES);
    const {data,error} = await createAdminClient().rpc("reverse_crm_expense", {
      p_actor:user.id, p_transaction:z.string().uuid().parse(transactionId),
      p_reason:z.string().trim().min(3,"Вкажіть причину сторно").max(500).parse(reason),
    });
    return postingResult(data,error);
  } catch (error) {
    return {success:false,error:parseError(error)};
  }
}

export async function deleteTransactionAction(transactionId: string): Promise<ActionState> {
  try {
    // `requireRole` уже сходив у `profiles` і звірив роль — ручна перевірка
    // нижче була другим таким самим запитом до тієї ж таблиці.
    await requireRole(MONEY_ROLES);
    const supabase = await createClient();

    // 1. Отримуємо транзакцію до видалення для перевірки спец-типів
    const { data: tx, error: readError } = await supabase
      .from("transactions")
      .select("reference_type")
      .eq("id", transactionId)
      .maybeSingle();

    if (readError || !tx) return {success:false,error:"Не вдалося перевірити операцію."};
    if (!canDeleteManualMovement(tx.reference_type)) {
      return {success:false,error:"Проведений документ не можна видаляти з журналу."};
    }

    // 2. Викликаємо атомарну збережену процедуру для повернення коштів на касу/сейф та видалення
    const { error: rpcError } = await supabase.rpc("delete_transaction", {
      transaction_id_to_delete: transactionId
    });

    if (rpcError) throw rpcError;

    revalidatePath("/admin/finance");
    revalidatePath("/admin/analytics");
    revalidatePath("/admin");

    return { success: true };
  } catch (err) {
    console.error("deleteTransactionAction Error:", err);
    return { success: false, error: parseError(err) };
  }
}

const topUpSchema = z.object({
  // Сейф має дві половини — операція мусить сказати, якої стосується.
  payment_method: z.enum(["cash", "cashless"]).optional().default("cash"),
  safe_id: z.string().uuid("Оберіть сейф для поповнення"),
  amount: z.coerce.number().min(1, "Сума поповнення має бути більше 0"),
  description: z.string().optional(),
});

export async function topUpSafeAction(prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const data = {
      safe_id: formData.get("safe_id"),
      amount: formData.get("amount"),
      description: formData.get("description") || "",
      payment_method: formData.get("payment_method") || "cash",
    };

    const parsed = topUpSchema.parse(data);
    // Поповнення сейфа з особистого гаманця — owner/manager.
    const { user } = await requireRole(MONEY_ROLES);
    const supabase = await createClient();

    // 2. Execute atomic RPC function
    const { error: rpcError } = await supabase.rpc("top_up_safe", {
      p_safe_id: parsed.safe_id,
      p_amount: parsed.amount,
      p_desc_text: parsed.description || "Поповнення з особистого гаманця",
      p_user_id: user.id,
      p_payment_method: parsed.payment_method,
    });

    if (rpcError) throw rpcError;

    // 3. Revalidate paths
    revalidatePath("/admin/finance");
    revalidatePath("/admin/analytics");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

const withdrawSchema = z.object({
  request: z.string().uuid("Оновіть форму виплати"),
  register: z.string().uuid("Оберіть рахунок для виплати"),
  amount: z.coerce.number().int("Вкажіть цілу суму").min(1).max(2147483647),
  description: z.string().trim(),
});

export async function withdrawOwnerShareAction(_prev: ActionState | null, form: FormData): Promise<ActionState> {
  try {
    const { user } = await requireRole(["owner"]);
    const input = withdrawSchema.parse({
      request: form.get("request_id"), register: form.get("source_id"),
      amount: form.get("amount"), description: form.get("description") ?? "",
    });
    const self = form.get("life_payout_self") === "on";
    if (self && !isLifeEmailAllowed(user.email)) {
      return {success:false,error:"Цей акаунт не пов’язаний із Life OS"};
    }
    const {data,error} = await createAdminClient().rpc("post_crm_owner_payout", {
      p_actor:user.id, p_request:input.request, p_register:input.register,
      p_amount:input.amount, p_description:input.description, p_self:self,
    });
    return postingResult(data,error);
  } catch (error) {
    return {success:false,error:parseError(error)};
  }
}

const convertSchema = z.object({
  safe_id: z.string().uuid("Оберіть сейф для конвертації"),
  amount: z.coerce.number().min(1, "Сума конвертації має бути більше 0"),
  // Напрямок: готівка → карта або карта → готівка
  direction: z.enum(["cash_to_card", "card_to_cash"], {
    error: "Оберіть напрямок конвертації",
  }),
  description: z.string().optional(),
});

/**
 * Конвертує гроші між готівковою та безготівковою половинами одного сейфу.
 *
 * cash_to_card — «обналічити» в зворотному розумінні: маємо безготівку,
 *   фізично видали готівкою → картка зменшилась, готівка зросла.
 *   (Або «поповнити карту» — узяли готівку, поклали на рахунок.)
 *
 * Загальний balance сейфу НЕ змінюється — це внутрішнє переміщення.
 */
export async function convertSafeHalvesAction(
  prevState: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  try {
    const data = {
      safe_id: formData.get("safe_id"),
      amount: formData.get("amount"),
      direction: formData.get("direction"),
      description: formData.get("description") || "",
    };

    const parsed = convertSchema.parse(data);
    const { user } = await requireRole(MONEY_ROLES);
    const supabase = await createClient();

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error: rpcError } = await supabase.rpc("convert_safe_halves" as any, {
      p_safe_id: parsed.safe_id,
      p_amount: parsed.amount,
      p_direction: parsed.direction,
      p_desc_text: parsed.description || "",
      p_user_id: user.id,
    });

    if (rpcError) throw rpcError;

    revalidatePath("/admin/finance");
    revalidatePath("/admin/analytics");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}
