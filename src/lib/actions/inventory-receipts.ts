"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MONEY_ROLES } from "@/lib/roles";
import { invalidateShopCache } from "@/lib/shop-cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import { requireRole } from "@/lib/utils/rbac";
import type { ActionState } from "./types";

const payment = z.discriminatedUnion("mode", [
  z.strictObject({ mode: z.literal("safe"), safe: z.uuid(), method: z.enum(["cash", "cashless"]) }),
  z.strictObject({ mode: z.literal("outside"), note: z.string().trim().min(1).max(500) }),
  z.strictObject({ mode: z.literal("deferred"), due: z.iso.date() }),
  z.strictObject({ mode: z.literal("recorded") }),
  z.strictObject({ mode: z.literal("free") }),
]);

export type ReceiptPayment = z.infer<typeof payment>;

const receipt = z.strictObject({
  request: z.uuid(),
  item: z.uuid(),
  kind: z.enum(["device", "part", "debt"]),
  quantity: z.int().positive().max(2147483647),
  amount: z.int().nonnegative().max(2147483647),
  payment,
}).refine(({ kind, quantity, amount, payment: { mode } }) =>
  (kind === "part" || (quantity === 1 && mode !== "deferred")) &&
  (kind !== "debt" || mode === "safe") &&
  ((amount === 0) === (mode === "free"))
);

export async function postInventoryReceipt(input: z.infer<typeof receipt>): Promise<ActionState> {
  try {
    const { user } = await requireRole(MONEY_ROLES);
    const parsed = receipt.safeParse(input);
    if (!parsed.success) return { success: false, error: "Перевірте кількість, суму й умови оплати" };
    const { request, kind, item, quantity, amount, payment: pay } = parsed.data;
    const { data, error } = await createAdminClient().rpc("post_crm_inventory_receipt", {
      p_actor: user.id, p_request: request, p_kind: kind, p_item: item,
      p_quantity: quantity, p_amount: amount, p_mode: pay.mode,
      p_safe: pay.mode === "safe" ? pay.safe : null,
      p_method: pay.mode === "safe" ? pay.method : null,
      p_due: pay.mode === "deferred" ? pay.due : null,
      p_note: pay.mode === "outside" ? pay.note : null,
    });
    if (error) throw error;
    if (!data) throw new Error("Оновіть сторінку й перевірте стан операції");
  } catch (error) {
    return { success: false, error: parseError(error) };
  }

  try {
    revalidatePath("/admin", "layout");
    if (input.kind === "device") invalidateShopCache(["catalog"]);
  } catch {
    // The receipt is committed. Cache failure must not invite a new charge.
    console.warn("Не вдалося оновити кеш після складської операції");
  }
  return { success: true };
}
