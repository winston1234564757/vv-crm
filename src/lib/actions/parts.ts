"use server";
import { requireRole } from "@/lib/utils/rbac";
import { MONEY_ROLES } from "@/lib/roles";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import type { ActionState } from "./types";
import { notifyStaffLowStock } from "@/lib/services/telegram";
import { createStaffNotification } from "@/lib/services/notifications";

const partSchema = z.object({
  // Сейф тримає дві половини, і закупівля мусить сказати, з якої брати.
  payment_method: z.enum(["cash", "cashless"]).optional().default("cash"),
  name: z.string().min(1, "Назва обов'язкова"),
  part_number: z.string().nullable().optional(),
  type: z.string().min(1, "Тип обов'язковий"),
  compatible_with: z.string().nullable().optional(),
  cost_price: z.coerce.number().min(0),
  price: z.coerce.number().min(0).nullable().optional(),
  stock: z.coerce.number().min(0),
  min_stock: z.coerce.number().min(0).default(3),
  supplier_id: z.string().uuid().nullable().optional(),
  np_ttn: z.string().nullable().optional(),
  origin_type: z.string().nullable().optional(),
  status: z.enum(["transit", "in_stock"]).default("in_stock"),
  payment_status: z.enum(["paid", "deferred"]).default("paid"),
  payment_due_date: z.string().nullable().optional(),
});

export async function createPart(prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const data = {
      name: formData.get("name"),
      part_number: formData.get("part_number") || null,
      type: formData.get("type"),
      compatible_with: formData.get("compatible_with") || null,
      cost_price: formData.get("cost_price"),
      price: formData.get("price") || null,
      stock: formData.get("stock"),
      min_stock: formData.get("min_stock") || 3,
      supplier_id: formData.get("supplier_id") || null,
      np_ttn: formData.get("np_ttn") || null,
      origin_type: formData.get("origin_type") || null,
      status: formData.get("status") || "in_stock",
      payment_status: formData.get("payment_status") || "paid",
      payment_due_date: formData.get("payment_due_date") || null,
    };
    const parsed = partSchema.parse(data);
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Неавторизовано: " + (authError?.message || "Користувач не знайдений"));
    }

    const isTransit = parsed.status === "transit";
    const isDeferred = !isTransit && parsed.payment_status === "deferred";
    const stockToInsert = isTransit ? 0 : parsed.stock;
    const totalCost = parsed.cost_price * stockToInsert;

    /* Джерело оплати — сейф або каса. `safe_id` лишається для сумісності зі
       старими викликами й веде перед `p_source_id`. */
    const sourceTypeRaw = (formData.get("source_type") as string | null) ?? "safe";
    const sourceType: "safe" | "cash_register" =
      sourceTypeRaw === "cash_register" ? "cash_register" : "safe";
    let sourceId =
      (formData.get("source_id") as string | null) || (formData.get("safe_id") as string | null);
    let chosenType = sourceType;

    if (!sourceId && !isTransit && !isDeferred && totalCost > 0) {
      const regType = parsed.payment_method === "cashless" ? "cashless" : "repairs";
      const { data: activeReg } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("type", regType)
        .maybeSingle();
      sourceId = activeReg?.id ?? null;
      chosenType = "cash_register";
    }

    // @ts-expect-error - register_part_purchase is missing from database.ts types
    const { error: rpcError } = await supabase.rpc("register_part_purchase", {
      p_name: parsed.name,
      p_part_number: parsed.part_number,
      p_type: parsed.type,
      p_compatible_with: parsed.compatible_with,
      p_cost_price: parsed.cost_price,
      p_price: parsed.price,
      p_stock: parsed.stock,
      p_min_stock: parsed.min_stock,
      p_supplier_id: parsed.supplier_id,
      p_np_ttn: parsed.np_ttn,
      p_origin_type: parsed.origin_type,
      p_status: parsed.status,
      p_payment_status: parsed.payment_status,
      p_payment_due_date: parsed.payment_due_date,
      // Веде перед `p_source_id`; для каси мусить бути null.
      p_safe_id: chosenType === "safe" ? sourceId : null,
      p_user_id: user.id,
      p_payment_method: parsed.payment_method,
      p_source_type: chosenType,
      p_source_id: sourceId,
    });

    if (rpcError) throw rpcError;

    if (totalCost > 0 && !isTransit && !isDeferred && chosenType === "cash_register" && sourceId) {
      const { deductReinvestFund } = await import("../crm-funds");
      await deductReinvestFund(totalCost);
    }

    revalidatePath("/admin/parts");
    revalidatePath("/admin/finance");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function updatePart(id: string, prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const data = {
      name: formData.get("name"),
      part_number: formData.get("part_number") || null,
      type: formData.get("type"),
      compatible_with: formData.get("compatible_with") || null,
      cost_price: formData.get("cost_price"),
      price: formData.get("price") || null,
      stock: formData.get("stock"),
      min_stock: formData.get("min_stock") || 3,
      supplier_id: formData.get("supplier_id") || null,
      np_ttn: formData.get("np_ttn") || null,
      origin_type: formData.get("origin_type") || null,
      payment_due_date: formData.get("payment_due_date") || null,
    };
    // Defaults for new parts must never mark a deferred debt paid during edits.
    const parsed = partSchema.omit({ status: true, payment_status: true }).parse(data);
    // `payment_method` описує платіж, а не деталь — колонки під нього в `parts`
    // немає, тож у запис він не їде.
    const { payment_method: _method, ...partFields } = parsed;
    void _method;
    const supabase = await createClient();
    const version = formData.get("expected_updated_at");
    if (typeof version !== "string" || !version) throw new Error("Оновіть картку деталі");
    const { data: updated, error } = await supabase.from("parts").update(partFields)
      .eq("id", id).eq("updated_at", version).select("id").maybeSingle();
    if (!error && !updated) throw new Error("Деталь змінилася. Оновіть картку перед збереженням");
    if (error) throw error;

    // Отримуємо поточного користувача для транзакцій
    const { data: { user } } = await supabase.auth.getUser();

    // Обробка фінансового коригування собівартості для деталей
    const adjustmentAction = formData.get("adjustment_action") as string | null;
    const adjustmentSourceType = (formData.get("adjustment_source_type") as string | null) || "safe";
    const adjustmentSourceId = formData.get("adjustment_source_id") as string | null;
    const adjustmentPaymentMethod = (formData.get("adjustment_payment_method") as string | null) || "cash";
    const costDelta = Number(formData.get("cost_delta")) || 0;

    if (adjustmentAction === "apply" && costDelta !== 0 && adjustmentSourceId && user) {
      const adminTxClient = createAdminClient();
      if (costDelta > 0) {
        // Збільшення закупівлі -> списуємо costDelta з рахунку
        const { data: accData, error: accError } = await supabase.rpc("account_apply", {
          p_type: adjustmentSourceType,
          p_id: adjustmentSourceId,
          p_amount: -costDelta,
          p_method: adjustmentPaymentMethod,
        });
        if (accError) throw accError;

        const resObj = Array.isArray(accData) ? accData[0] : accData;
        const bb = resObj?.o_balance_before ?? null;
        const ba = resObj?.o_balance_after ?? null;
        const method = resObj?.o_method ?? adjustmentPaymentMethod;

        const { error: txError } = await adminTxClient.from("transactions").insert({
          amount: costDelta,
          from_type: adjustmentSourceType,
          from_id: adjustmentSourceId,
          to_type: "external",
          to_id: null,
          reference_type: "part",
          reference_id: id,
          description: `Доплата за закупівлю деталей (+${costDelta} грн): ${parsed.name}`,
          created_by: user.id,
          payment_method: method,
          from_balance_before: bb,
          from_balance_after: ba,
        });
        if (txError) throw txError;
      } else {
        // Зменшення закупівлі -> повертаємо abs(costDelta) у сейф/касу
        const refundAmount = Math.abs(costDelta);
        const { data: accData, error: accError } = await supabase.rpc("account_apply", {
          p_type: adjustmentSourceType,
          p_id: adjustmentSourceId,
          p_amount: refundAmount,
          p_method: adjustmentPaymentMethod,
        });
        if (accError) throw accError;

        const resObj = Array.isArray(accData) ? accData[0] : accData;
        const bb = resObj?.o_balance_before ?? null;
        const ba = resObj?.o_balance_after ?? null;
        const method = resObj?.o_method ?? adjustmentPaymentMethod;

        const { error: txError } = await adminTxClient.from("transactions").insert({
          amount: refundAmount,
          from_type: "external",
          from_id: null,
          to_type: adjustmentSourceType,
          to_id: adjustmentSourceId,
          reference_type: "part",
          reference_id: id,
          description: `Повернення коштів за коригування закупівлі деталей (-${refundAmount} грн): ${parsed.name}`,
          created_by: user.id,
          payment_method: method,
          to_balance_before: bb,
          to_balance_after: ba,
        });
        if (txError) throw txError;
      }
      if (adjustmentSourceType === "cash_register") {
        const { deductReinvestFund } = await import("../crm-funds");
        await deductReinvestFund(costDelta);
      }
    }

    revalidatePath("/admin/parts");
    revalidatePath("/admin");
    revalidatePath("/admin/finance");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function deletePart(id: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const supabase = await createClient();
    const { error } = await supabase.from("parts").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/admin/parts");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function adjustPartStock(partId: string, quantityChange: number, reason: string, referenceId?: string): Promise<ActionState> {
  try {
    const supabase = await createClient();

    // Read current stock
    const { data: part } = await supabase.from("parts").select("stock, name, min_stock").eq("id", partId).single();
    if (!part) throw new Error("Деталь не знайдено");

    const newStock = Math.max(0, part.stock + quantityChange);

    // Optimistic lock: only update if stock hasn't changed since we read it
    const { data: updatedRows, error: updateErr } = await supabase
      .from("parts")
      .update({ stock: newStock })
      .eq("id", partId)
      .eq("stock", part.stock) // optimistic lock condition
      .select("id");

    if (updateErr) throw updateErr;
    if (!updatedRows || updatedRows.length === 0) {
      throw new Error("Конфлікт залишку: запчастина перед цим була змінена. Спробуйте ще раз.");
    }

    await supabase.from("inventory_movements").insert({
      item_type: "part",
      item_id: partId,
      quantity_change: quantityChange,
      reason,
      reference_id: referenceId,
    });

    // Alert staff if stock falls below minimum
    if (newStock <= part.min_stock) {
      const isUrgent = newStock === 0;
      await createStaffNotification({
        type: "low_stock",
        title: isUrgent ? "Закінчилась запчастина" : "Низький залишок запчастини",
        body: `${part.name} • залишилось ${newStock} шт.`,
        href: "/admin/parts",
        entityType: "part",
        entityId: partId,
        metadata: {
          part_name: part.name,
          stock: newStock,
          is_urgent: isUrgent,
        },
      });
      await notifyStaffLowStock(part.name, newStock, isUrgent);
    }

    revalidatePath("/admin/parts");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function bulkUpdatePartsTtn(ids: string[], ttn: string | null): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("parts")
      .update({ np_ttn: ttn })
      .in("id", ids);

    if (error) throw error;
    revalidatePath("/admin/parts");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

// ============================================================
// RETURN PART TO SUPPLIER
// ============================================================
export interface ReturnPartParams {
  partId: string;
  quantity: number;
  source: {
    type: "safe" | "cash_register";
    id: string;
    method: "cash" | "cashless";
  } | null;
  refundAmount?: number;
}

export async function returnPartToSupplier({
  partId,
  quantity,
  source,
  refundAmount,
}: ReturnPartParams): Promise<ActionState> {
  try {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new Error("Кількість для повернення має бути не менше 1");
    }

    const { user } = await requireRole(MONEY_ROLES);
    const supabase = await createClient();

    const parsedRefund =
      refundAmount !== undefined && Number.isFinite(refundAmount)
        ? Math.max(0, Math.round(refundAmount))
        : null;

    // @ts-expect-error — return_part_to_supplier RPC is added in migration 20261205100500
    const { error: rpcErr } = await supabase.rpc("return_part_to_supplier", {
      p_part_id: partId,
      p_quantity: quantity,
      p_source_type: source?.type ?? null,
      p_source_id: source?.id ?? null,
      p_method: source?.method ?? null,
      p_refund_amount: parsedRefund,
      p_user_id: user.id,
    });
    if (rpcErr) throw rpcErr;

    revalidatePath("/admin/parts");
    revalidatePath("/admin");
    revalidatePath("/admin/finance");
    revalidatePath("/admin/analytics");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}
