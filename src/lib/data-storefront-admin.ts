import { getStaffReviews, type ReviewRow } from "./data-reviews";
import { availableForExchange } from "./exchange-options";
import type { ExchangeOption } from "./trade-review";
import { parsePublicStorefrontSettings } from "@/lib/data-shop";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/utils/rbac";
import type { Database } from "@/types/database";
import type { PublicStorefrontSettings } from "@/types/shop";

export type ShopBannerRow = Database["public"]["Tables"]["shop_banners"]["Row"];
export type ShopPromotionRow =
  Database["public"]["Tables"]["shop_promotions"]["Row"];
export type ShopBundleRow = Database["public"]["Tables"]["shop_bundles"]["Row"];
export type TradeInRequestRow =
  Database["public"]["Tables"]["trade_in_requests"]["Row"];
export type StorefrontPartnerSummary = Pick<
  Database["public"]["Tables"]["partners"]["Row"],
  "id" | "name" | "promo_code" | "discount_percent" | "status"
>;

export interface StorefrontAdminData {
  banners: ShopBannerRow[];
  promotions: ShopPromotionRow[];
  bundles: ShopBundleRow[];
  tradeInRequests: TradeInRequestRow[];
  exchangeOptions: ExchangeOption[];
  reviews: ReviewRow[]|null;
  settings: PublicStorefrontSettings;
  partners: StorefrontPartnerSummary[];
}

const TRADE_IN_REQUESTS_LIMIT = 200;

/**
 * Завантажує повний набір даних для адмін-панелі вітрини `/admin/storefront`.
 * Доступ суворо обмежено ролями `owner` та `manager`.
 */
export async function getStorefrontAdminData(): Promise<StorefrontAdminData> {
  await requireRole(["owner", "manager"]);
  const supabase = await createClient();

  const [
    bannersRes,
    promotionsRes,
    bundlesRes,
    tradeInRes,
    settingsRes,
    partnersRes,
    reviews,
    exchangeOptions,
  ] = await Promise.all([
    supabase
      .from("shop_banners")
      .select("*")
      .order("slot", { ascending: true })
      .order("priority", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("shop_promotions")
      .select("*")
      .order("is_active", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("shop_bundles")
      .select("*")
      .order("is_active", { ascending: false })
      .order("priority", { ascending: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("trade_in_requests")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(TRADE_IN_REQUESTS_LIMIT),
    supabase
      .from("settings")
      .select("key, value")
      .eq("key", "storefront_config")
      .maybeSingle(),
    supabase
      .from("partners")
      .select("id, name, promo_code, discount_percent, status")
      .order("name", { ascending: true }),
    getStaffReviews(),
    availableForExchange(),
  ]);

  if (bannersRes.error) throw new Error(bannersRes.error.message);
  if (promotionsRes.error) throw new Error(promotionsRes.error.message);
  if (bundlesRes.error) throw new Error(bundlesRes.error.message);
  if (tradeInRes.error) throw new Error(tradeInRes.error.message);
  if (settingsRes.error) throw new Error(settingsRes.error.message);
  if (partnersRes.error) throw new Error(partnersRes.error.message);

  return {
    reviews,
    exchangeOptions,
    banners: bannersRes.data ?? [],
    promotions: promotionsRes.data ?? [],
    bundles: bundlesRes.data ?? [],
    tradeInRequests: tradeInRes.data ?? [],
    settings: parsePublicStorefrontSettings(settingsRes.data?.value),
    partners: partnersRes.data ?? [],
  };
}
