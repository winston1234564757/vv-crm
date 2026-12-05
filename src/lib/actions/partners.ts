"use server";
import { requireRole } from "@/lib/utils/rbac";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { invalidateShopCache } from "@/lib/shop-cache";
import { createClient } from "@/lib/supabase/server";
import { parseError } from "@/lib/utils/errors";
import type { ActionState } from "./types";

const partnerSchema = z.object({
  name: z.string().trim().min(2, "Назва обов'язкова"),
  phone: z.string().trim().min(5, "Телефон обов'язковий"),
  promo_code: z
    .string()
    .trim()
    .min(3, "Промокод обов'язковий")
    .transform((value) => value.toUpperCase()),
  discount_percent: z.coerce.number().min(0).max(100).default(0),
  reward_percent: z.coerce.number().min(0).max(100).default(0),
  status: z.enum(["active", "inactive"]).optional().default("active"),
});

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

async function assertUniquePartnerPromoCode(
  supabase: Awaited<ReturnType<typeof createClient>>,
  promoCode: string,
  excludePartnerId?: string,
): Promise<void> {
  const normalizedCode = promoCode.trim().toUpperCase();
  const ilikePattern = escapeIlikePattern(normalizedCode);

  let partnerQuery = supabase
    .from("partners")
    .select("id, promo_code")
    .ilike("promo_code", ilikePattern);

  if (excludePartnerId) {
    partnerQuery = partnerQuery.neq("id", excludePartnerId);
  }

  const { data: partnerMatches, error: partnerErr } = await partnerQuery;
  if (partnerErr) throw partnerErr;

  const duplicatePartner = (partnerMatches ?? []).find(
    (partner) => partner.promo_code.trim().toUpperCase() === normalizedCode,
  );
  if (duplicatePartner) {
    throw new Error(
      excludePartnerId
        ? "Такий промокод вже існує в іншого партнера."
        : "Такий промокод вже існує. Придумайте інший або згенеруйте новий.",
    );
  }

  const { data: promoMatches, error: promoErr } = await supabase
    .from("shop_promotions")
    .select("id, code, title")
    .ilike("code", ilikePattern);

  if (promoErr) throw promoErr;

  const collidingPromo = (promoMatches ?? []).find(
    (promo) => promo.code.trim().toUpperCase() === normalizedCode,
  );
  if (collidingPromo) {
    throw new Error(
      `Промокод «${normalizedCode}» уже використовується в акції вітрини («${collidingPromo.title}»). Оберіть інший код.`,
    );
  }
}

export async function createPartner(prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);

    const data = {
      name: formData.get("name"),
      phone: formData.get("phone"),
      promo_code: formData.get("promo_code"),
      discount_percent: formData.get("discount_percent"),
      reward_percent: formData.get("reward_percent"),
      status: formData.get("status") || "active",
    };

    const parsed = partnerSchema.parse(data);
    const supabase = await createClient();

    await assertUniquePartnerPromoCode(supabase, parsed.promo_code);

    const { error } = await supabase.from("partners").insert(parsed);
    if (error) throw error;

    revalidatePath("/admin/partners");
    revalidatePath("/admin/storefront");
    invalidateShopCache(["promo"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function updatePartner(id: string, prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);

    const data = {
      name: formData.get("name"),
      phone: formData.get("phone"),
      promo_code: formData.get("promo_code"),
      discount_percent: formData.get("discount_percent"),
      reward_percent: formData.get("reward_percent"),
      status: formData.get("status") || "active",
    };

    const parsed = partnerSchema.parse(data);
    const supabase = await createClient();

    await assertUniquePartnerPromoCode(supabase, parsed.promo_code, id);

    const { error } = await supabase.from("partners").update(parsed).eq("id", id);
    if (error) throw error;

    revalidatePath("/admin/partners");
    revalidatePath("/admin/storefront");
    invalidateShopCache(["promo"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function validatePromoCode(promo_code: string) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("partners")
      .select("id, name, discount_percent, reward_percent, status")
      .eq("promo_code", promo_code.toUpperCase())
      .single();

    if (error || !data) return { success: false, error: "Промокод не знайдено" };
    if (data.status !== "active") return { success: false, error: "Промокод не активний" };

    return { success: true, partner: data };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function deletePartner(id: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const supabase = await createClient();

    // Delete the partner record from database
    const { error } = await supabase
      .from("partners")
      .delete()
      .eq("id", id);

    if (error) throw error;

    revalidatePath("/admin/partners");
    revalidatePath("/admin/storefront");
    invalidateShopCache(["promo"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

