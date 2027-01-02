"use server";
import { requireRole } from "@/lib/utils/rbac";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { parseError } from "@/lib/utils/errors";
import type { ActionState } from "./types";
import type { Database } from "@/types/database";

type PurchaseUpdate = Database["public"]["Tables"]["purchases"]["Update"];

interface InputPurchaseItem {
  item_type: "device" | "accessory" | "part" | "service";
  item_name: string;
  quantity: number;
  unit_price: number;
}

const purchaseSchema = z.object({
  // Сейф має дві половини — оплата закупівлі мусить сказати, з якої брати.
  payment_method: z.enum(["cash", "cashless"]).optional().default("cash"),
  supplier_id: z.string().nullable().optional(),
  total_amount: z.coerce.number().min(0, "Сума не може бути від'ємною"),
  status: z.string().optional().default("pending"),
  paid_from_safe_id: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  payment_type: z.enum(["transit", "prepaid", "on_receipt"]).default("transit"),
  prepaid_safe_id: z.string().nullable().optional(),
});

export async function createPurchase(prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const data = {
      supplier_id: formData.get("supplier_id") || null,
      total_amount: formData.get("total_amount") || 0,
      status: "pending",
      paid_from_safe_id: null,
      notes: formData.get("notes") || null,
      payment_type: formData.get("payment_type") || "transit",
      prepaid_safe_id: formData.get("prepaid_safe_id") || null,
      payment_method: formData.get("payment_method") || "cash",
    };
    const parsed = purchaseSchema.parse(data);

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized: " + (authError?.message || "User not found"));

    const { data: purchase, error } = await supabase.from("purchases").insert({
      supplier_id: parsed.supplier_id ?? null,
      total_amount: parsed.total_amount,
      status: "pending",
      notes: parsed.notes ?? null,
      payment_type: parsed.payment_type,
      created_by: user.id,
    }).select().single();

    if (error) throw error;

    // Handle items from dynamically generated JSON field
    const itemsRaw = formData.get("items");
    if (typeof itemsRaw === "string" && itemsRaw.trim()) {
      const items = JSON.parse(itemsRaw) as InputPurchaseItem[];
      if (items.length > 0) {
        const purchaseItems = [];

        for (const item of items) {
          let inventoryItemId: string | null = null;

          if (item.item_type === "device") {
            // Для пристроїв: створюємо записи у статусі transit
            const brand = item.item_name.split(" ")[0] || "Unknown";
            const model = item.item_name.substring(brand.length).trim() || "Device";
            
            for (let i = 0; i < item.quantity; i++) {
              const { data: dev, error: devErr } = await supabase.from("devices").insert({
                type: "phone", // за замовчуванням телефон
                brand,
                model,
                status: "transit",
                is_visible: true,
                cost_price: item.unit_price,
                price: Math.round(item.unit_price * 1.25),
                purchase_id: purchase.id,
                supplier_id: parsed.supplier_id || null,
                repair_parts_replaced: [],
              }).select("id").single();
              
              if (devErr) throw devErr;
              if (dev && i === 0) {
                // Зв'язуємо першу створену одиницю з purchase_item
                inventoryItemId = dev.id;
              }
            }
          } else if (item.item_type === "accessory") {
            // Для аксесуарів: шукаємо або створюємо
            const { data: existing } = await supabase
              .from("accessories")
              .select("id")
              .eq("name", item.item_name)
              .maybeSingle();

            if (existing) {
              inventoryItemId = existing.id;
            } else {
              const { data: created, error: accErr } = await supabase.from("accessories").insert({
                name: item.item_name,
                type: "other",
                stock: 0,
                is_visible: true,
                cost_price: item.unit_price,
                price: Math.round(item.unit_price * 1.25),
                supplier_id: parsed.supplier_id || null,
              }).select("id").single();
              
              if (accErr) throw accErr;
              inventoryItemId = created?.id || null;
            }
          } else if (item.item_type === "part") {
            // Для запчастин: шукаємо або створюємо
            const { data: existing } = await supabase
              .from("parts")
              .select("id")
              .eq("name", item.item_name)
              .maybeSingle();

            if (existing) {
              inventoryItemId = existing.id;
            } else {
              const { data: created, error: partErr } = await supabase.from("parts").insert({
                name: item.item_name,
                type: "other",
                stock: 0,
                cost_price: item.unit_price,
                price: Math.round(item.unit_price * 1.25),
                supplier_id: parsed.supplier_id || null,
              }).select("id").single();
              
              if (partErr) throw partErr;
              inventoryItemId = created?.id || null;
            }
          }

          purchaseItems.push({
            purchase_id: purchase.id,
            item_type: item.item_type,
            item_id: inventoryItemId,
            quantity: item.quantity || 1,
            unit_price: item.unit_price || 0,
            total_price: (item.quantity || 1) * (item.unit_price || 0),
          });
        }

        const itemNamesDesc = items.map(i => `${i.item_type}: ${i.item_name} (${i.quantity} шт по ${i.unit_price} грн)`).join(", ");
        const updatedNotes = parsed.notes ? `${parsed.notes}\n\nПозиції: ${itemNamesDesc}` : `Позиції: ${itemNamesDesc}`;
        await supabase.from("purchases").update({ notes: updatedNotes }).eq("id", purchase.id);

        const { error: itemError } = await supabase.from("purchase_items").insert(purchaseItems);
        if (itemError) throw itemError;
      }
    }
    // If payment_type = 'prepaid' and a safe was selected — pay immediately
    if (parsed.payment_type === "prepaid" && parsed.prepaid_safe_id) {
      const { error: payError } = await supabase.rpc("pay_purchase_atomic", {
        p_id: purchase.id,
        p_safe_id: parsed.prepaid_safe_id,
        user_id: user.id,
        p_payment_method: parsed.payment_method,
      });
      if (payError) throw payError;
    }

    revalidatePath("/admin/purchases");
    revalidatePath("/admin/devices");
    revalidatePath("/admin/accessories");
    revalidatePath("/admin/parts");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function updatePurchaseStatus(
  id: string,
  status: string,
  safeId?: string | null,
  /* Оплата з сейфа списує з конкретної половини, тож спосіб має приїхати з
     інтерфейсу, а не вгадуватись тут. Для каси його визначає сама каса. */
  paymentMethod: "cash" | "cashless" = "cash",
  /* Джерело оплати. `safe` за замовчуванням — щоб старі виклики з самим
     `safeId` працювали без змін. */
  sourceType: "safe" | "cash_register" = "safe",
): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized: " + (authError?.message || "User not found"));

    if (status === "received") {
      const { error: rpcError } = await supabase.rpc("receive_purchase_atomic", {
        p_id: id
      });
      if (rpcError) throw rpcError;
    } else if (status === "paid") {
      if (!safeId) {
        throw new Error("Оберіть, звідки оплатити закупівлю");
      }
      const { data: purRow } = await supabase
        .from("purchases")
        .select("total_amount")
        .eq("id", id)
        .maybeSingle();
      const { error: rpcError } = await supabase.rpc("pay_purchase_atomic", {
        p_id: id,
        /* Веде перед `p_source_id`; для каси мусить бути null. У згенерованих
           типах поле не nullable — `database.ts` навмисно не перегенеровується
           (див. AGENTS.md). */
        // @ts-expect-error — див. коментар вище
        p_safe_id: sourceType === "safe" ? safeId : null,
        user_id: user.id,
        p_payment_method: paymentMethod,
        p_source_type: sourceType,
        p_source_id: safeId,
      });
      if (rpcError) throw rpcError;
      if (sourceType === "cash_register" && purRow?.total_amount && purRow.total_amount > 0) {
        const { deductReinvestFund } = await import("../crm-funds");
        await deductReinvestFund(purRow.total_amount);
      }
    } else {
      const updateData: PurchaseUpdate = { status };
      const { error } = await supabase.from("purchases").update(updateData).eq("id", id);
      if (error) throw error;
    }

    revalidatePath("/admin/purchases");
    revalidatePath("/admin/devices");
    revalidatePath("/admin/accessories");
    revalidatePath("/admin/parts");
    revalidatePath("/admin");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function deletePurchase(id: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const supabase = await createClient();
    
    // 1. Отримуємо поточний статус закупівлі
    const { data: purchase, error: getErr } = await supabase
      .from("purchases")
      .select("status")
      .eq("id", id)
      .single();

    if (getErr) throw getErr;
    if (!purchase) throw new Error("Закупівлю не знайдено");

    // 2. Блокуємо видалення отриманих та оплачених закупівель
    if (purchase.status === "received" || purchase.status === "paid") {
      throw new Error("Неможливо видалити вже отриману або оплачену закупівлю.");
    }
    
    // Видаляємо зв'язані пристрої у статусі transit
    await supabase.from("devices").delete().eq("purchase_id", id).eq("status", "transit");

    const { error } = await supabase.from("purchase_items").delete().eq("purchase_id", id);
    if (error) throw error;
    
    const { error: delError } = await supabase.from("purchases").delete().eq("id", id);
    if (delError) throw delError;

    revalidatePath("/admin/purchases");
    revalidatePath("/admin/devices");
    revalidatePath("/admin/parts");
    revalidatePath("/admin/accessories");
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}
