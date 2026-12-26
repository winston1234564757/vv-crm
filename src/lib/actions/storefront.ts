"use server";

import { revalidatePath } from "next/cache";
import { tradeReviewSchema, type TradeCommand } from "@/lib/trade-review";
import { z } from "zod";
import type {
  ShopBannerRow,
  ShopBundleRow,
  ShopPromotionRow,
  TradeInRequestRow,
} from "@/lib/data-storefront-admin";
import { invalidateShopCache, type ShopCacheTagKey } from "@/lib/shop-cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { parseError } from "@/lib/utils/errors";
import { requireRole } from "@/lib/utils/rbac";
import {
  shopBannerSchema,
  shopBundleSchema,
  shopPromotionSchema,
  storefrontSettingsSchema,
  type ShopBannerUpsertInput,
  type ShopBundleUpsertInput,
  type ShopPromotionUpsertInput,
  type StorefrontSettingsInput,
} from "@/lib/validation/storefront-promo";
import type { PublicStorefrontSettings } from "@/types/shop";
import type { ActionState } from "./types";

const CRM_MEDIA_PUBLIC_PREFIX = "/storage/v1/object/public/crm_media/";

const uuidSchema = z.string().uuid("Некоректний ідентифікатор запису");

function extractCrmMediaStoragePath(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  let pathname = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      pathname = new URL(trimmed).pathname;
    } catch {
      return null;
    }
  }

  const markerIndex = pathname.indexOf(CRM_MEDIA_PUBLIC_PREFIX);
  if (markerIndex === -1) return null;

  const rawRelativePath = pathname.slice(
    markerIndex + CRM_MEDIA_PUBLIC_PREFIX.length,
  );
  if (!rawRelativePath) return null;

  let decodedPath = rawRelativePath;
  try {
    decodedPath = decodeURIComponent(rawRelativePath);
  } catch {
    return null;
  }

  const normalized = decodedPath.replace(/^\/+/, "");
  if (!normalized || normalized.split("/").includes("..")) {
    return null;
  }

  return normalized;
}

async function removeReplacedCrmMediaObjects(
  urls: ReadonlyArray<string | null | undefined>,
): Promise<void> {
  const paths = Array.from(
    new Set(
      urls
        .map(extractCrmMediaStoragePath)
        .filter((path): path is string => path !== null),
    ),
  );

  if (paths.length === 0) return;

  try {
    const adminClient = createAdminClient();
    const { error } = await adminClient.storage.from("crm_media").remove(paths);
    if (error) {
      console.error(
        "Не вдалося видалити старі медіа-файли з бакету crm_media:",
        error,
      );
    }
  } catch (storageError) {
    console.error(
      "Помилка очищення медіа-файлів у бакеті crm_media:",
      storageError,
    );
  }
}

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function revalidateStorefrontAll(
  tags: ReadonlyArray<ShopCacheTagKey> = ["promo"],
): void {
  invalidateShopCache(tags);
  revalidatePath("/admin/storefront");
  revalidatePath("/shop");
}

/**
 * Створює або оновлює банер вітрини `/shop` та прибирає замінені зображення з `crm_media`.
 */
export async function upsertShopBannerAction(
  input: ShopBannerUpsertInput,
): Promise<ActionState<ShopBannerRow>> {
  try {
    await requireRole(["owner", "manager"]);
    const parsed = shopBannerSchema.parse(input);
    const { id, ...fields } = parsed;
    const supabase = await createClient();

    if (id) {
      const { data: existing, error: fetchError } = await supabase
        .from("shop_banners")
        .select("id, image_url, mobile_image_url")
        .eq("id", id)
        .maybeSingle();

      if (fetchError) throw fetchError;
      if (!existing) {
        throw new Error("Банер не знайдено");
      }

      const { data: updated, error: updateError } = await supabase
        .from("shop_banners")
        .update(fields)
        .eq("id", id)
        .select("*")
        .single();

      if (updateError) throw updateError;

      const keptUrls = new Set<string>(
        [fields.image_url, fields.mobile_image_url].filter(
          (url): url is string => Boolean(url),
        ),
      );
      const staleUrls = [existing.image_url, existing.mobile_image_url].filter(
        (url): url is string =>
          typeof url === "string" && url.length > 0 && !keptUrls.has(url),
      );

      await removeReplacedCrmMediaObjects(staleUrls);
      revalidateStorefrontAll(["promo"]);

      return { success: true, data: updated };
    }

    const { data: inserted, error: insertError } = await supabase
      .from("shop_banners")
      .insert(fields)
      .select("*")
      .single();

    if (insertError) throw insertError;

    revalidateStorefrontAll(["promo"]);
    return { success: true, data: inserted };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Видаляє банер вітрини та пов'язані з ним зображення з бакету `crm_media`.
 */
export async function deleteShopBannerAction(id: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const bannerId = uuidSchema.parse(id);
    const supabase = await createClient();

    const { data: existing, error: fetchError } = await supabase
      .from("shop_banners")
      .select("id, image_url, mobile_image_url")
      .eq("id", bannerId)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!existing) {
      throw new Error("Банер не знайдено");
    }

    const { error: deleteError } = await supabase
      .from("shop_banners")
      .delete()
      .eq("id", bannerId);

    if (deleteError) throw deleteError;

    await removeReplacedCrmMediaObjects([
      existing.image_url,
      existing.mobile_image_url,
    ]);
    revalidateStorefrontAll(["promo"]);

    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Вмикає або вимикає відображення банера на публічній вітрині.
 */
export async function toggleShopBannerActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const bannerId = uuidSchema.parse(id);
    const active = z.boolean().parse(isActive);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("shop_banners")
      .update({ is_active: active })
      .eq("id", bannerId)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new Error("Банер не знайдено");
    }

    revalidateStorefrontAll(["promo"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Створює або оновлює маркетинговий промокод вітрини з попередньою перевіркою
 * колізій з партнерськими кодами у таблиці `partners`.
 */
export async function upsertShopPromotionAction(
  input: ShopPromotionUpsertInput,
): Promise<ActionState<ShopPromotionRow>> {
  try {
    await requireRole(["owner", "manager"]);
    const parsed = shopPromotionSchema.parse(input);
    const { id, ...fields } = parsed;
    const normalizedCode = fields.code.trim().toUpperCase();
    const ilikePattern = escapeIlikePattern(normalizedCode);
    const supabase = await createClient();

    const { data: partnerMatches, error: partnerCheckError } = await supabase
      .from("partners")
      .select("id, name, promo_code")
      .ilike("promo_code", ilikePattern);

    if (partnerCheckError) throw partnerCheckError;

    const collidingPartner = (partnerMatches ?? []).find(
      (partner) => partner.promo_code.trim().toUpperCase() === normalizedCode,
    );
    if (collidingPartner) {
      throw new Error(
        `Промокод «${normalizedCode}» уже використовується партнером (${collidingPartner.name}). Оберіть інший код.`,
      );
    }

    let promoQuery = supabase
      .from("shop_promotions")
      .select("id, code")
      .ilike("code", ilikePattern);

    if (id) {
      promoQuery = promoQuery.neq("id", id);
    }

    const { data: promoMatches, error: promoCheckError } = await promoQuery;
    if (promoCheckError) throw promoCheckError;

    const duplicatePromo = (promoMatches ?? []).find(
      (promo) => promo.code.trim().toUpperCase() === normalizedCode,
    );
    if (duplicatePromo) {
      throw new Error(
        `Промокод «${normalizedCode}» уже існує в акціях вітрини.`,
      );
    }

    if (id) {
      const { data: updated, error: updateError } = await supabase
        .from("shop_promotions")
        .update({ ...fields, code: normalizedCode })
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (updateError) throw updateError;
      if (!updated) {
        throw new Error("Акцію не знайдено");
      }

      revalidateStorefrontAll(["promo"]);
      return { success: true, data: updated };
    }

    const { data: inserted, error: insertError } = await supabase
      .from("shop_promotions")
      .insert({ ...fields, code: normalizedCode })
      .select("*")
      .single();

    if (insertError) throw insertError;

    revalidateStorefrontAll(["promo"]);
    return { success: true, data: inserted };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Активує або деактивує маркетинговий промокод без видалення історії використань.
 */
export async function toggleShopPromotionActiveAction(
  id: string,
  isActive: boolean,
): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const promotionId = uuidSchema.parse(id);
    const active = z.boolean().parse(isActive);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("shop_promotions")
      .update({ is_active: active })
      .eq("id", promotionId)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new Error("Акцію не знайдено");
    }

    revalidateStorefrontAll(["promo"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Створює або оновлює правило знижки на комплект (пристрій + аксесуар).
 */
export async function upsertShopBundleAction(
  input: ShopBundleUpsertInput,
): Promise<ActionState<ShopBundleRow>> {
  try {
    await requireRole(["owner", "manager"]);
    const parsed = shopBundleSchema.parse(input);
    const { id, ...fields } = parsed;
    const supabase = await createClient();

    if (id) {
      const { data: updated, error: updateError } = await supabase
        .from("shop_bundles")
        .update(fields)
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (updateError) throw updateError;
      if (!updated) {
        throw new Error("Правило комплекту не знайдено");
      }

      revalidateStorefrontAll(["promo"]);
      return { success: true, data: updated };
    }

    const { data: inserted, error: insertError } = await supabase
      .from("shop_bundles")
      .insert(fields)
      .select("*")
      .single();

    if (insertError) throw insertError;

    revalidateStorefrontAll(["promo"]);
    return { success: true, data: inserted };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Видаляє правило знижки на комплект.
 */
export async function deleteShopBundleAction(id: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const bundleId = uuidSchema.parse(id);
    const supabase = await createClient();

    const { data, error } = await supabase
      .from("shop_bundles")
      .delete()
      .eq("id", bundleId)
      .select("id")
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      throw new Error("Правило комплекту не знайдено");
    }

    revalidateStorefrontAll(["promo"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Оновлює публічні налаштування вітрини (`settings.key = 'storefront_config'`).
 * Використовує `createAdminClient()` за правилом RLS таблиці `settings`.
 */
export async function updateStorefrontSettingsAction(
  input: StorefrontSettingsInput,
): Promise<ActionState<PublicStorefrontSettings>> {
  try {
    await requireRole(["owner", "manager"]);
    const parsed = storefrontSettingsSchema.parse(input);
    const value = {
      free_shipping_threshold: parsed.free_shipping_threshold,
      keep_default_hero_slides: parsed.keep_default_hero_slides,
    };

    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from("settings")
      .upsert(
        {
          key: "storefront_config",
          value,
        },
        { onConflict: "key" },
      );

    if (error) throw error;

    revalidateStorefrontAll(["settings"]);
    return { success: true, data: value };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Оновлює статус, попередню оцінку та нотатку менеджера для заявки Trade-In.
 */
export async function updateTradeInStatusAction(input: TradeCommand): Promise<ActionState<TradeInRequestRow>> {
  try {
    await requireRole(["owner", "manager"]);
    const { id, version, ...command } = tradeReviewSchema.parse(input);
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("review_shop_trade", {
      p_id: id, p_version: version, p_input: command,
    });
    if (error) {
      if (error.code === "PGRST202") return {success:false,error:"Спершу оновіть базу даних для оцінок."};
      if (error.code === "P0001") return {success:false,error:error.message};
      throw error;
    }
    if (!data || typeof data !== "object" || !("id" in data) || data.id !== id) {
      throw new Error("Не вдалося підтвердити зміни заявки.");
    }
    revalidatePath("/admin/storefront");
    revalidatePath("/admin/purchases");
    if (command.action === "receive") {
      revalidatePath("/admin/devices");
      revalidatePath("/admin");
    }
    return {success:true,data:data as TradeInRequestRow};
  } catch (err) {
    return {success:false,error:parseError(err)};
  }
}
