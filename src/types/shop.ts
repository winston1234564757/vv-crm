import type { Database } from "@/types/database";

export type ShopDeviceCondition = Database["public"]["Enums"]["device_condition"];

export interface PublicShopDevice {
  diagnostic?: { passed: number; failed: number; skipped: number };
  id: string;
  type: string;
  brand: string | null;
  model: string | null;
  storage: string | null;
  ram: string | null;
  cpu: string | null;
  gpu: string | null;
  screen_size: string | null;
  charging_port: string | null;
  max_charging_watts: number | null;
  color: string | null;
  battery_health: number | null;
  condition_grade: ShopDeviceCondition | null;
  trade_in_enabled?: boolean;
  findings?: import("@/lib/device-condition").DeviceFinding[];
  condition_description: string | null;
  original_box: boolean | null;
  accessories_included: string | null;
  warranty_months: number;
  price: number;
  old_price: number | null;
  promo_badge: string | null;
  is_featured: boolean;
  description: string | null;
  photo_urls: string[];
  status: string;
  created_at: string;
}

export interface PublicShopAccessory {
  id: string;
  type: string;
  name: string;
  price: number;
  old_price: number | null;
  promo_badge: string | null;
  is_featured: boolean;
  stock: number;
  description: string | null;
  photo_urls: string[];
  compatible_model: string | null;
  screen_size: string | null;
  connector_in: string | null;
  connector_out: string | null;
  ports_count: number | null;
  power_watts: number | null;
  warranty_months: number;
  status: string;
}

export interface PublicShopService {
  id: string;
  category: string;
  name: string;
  price: number;
  duration_minutes: number | null;
  warranty_days: number | null;
  description: string | null;
  photo_urls: string[];
}

export interface PublicShopContacts {
  shop_name: string;
  company_name: string;
  company_subtitle: string;
  address: string;
  phone: string;
}

export interface PublicShopCatalog {
  incomplete?: boolean;
  devices: PublicShopDevice[];
  accessories: PublicShopAccessory[];
  services: PublicShopService[];
}

export type BannerSlot = "top_bar" | "hero" | "catalog_inline" | "cart_nudge";

export type BannerTheme = "inverse" | "accent" | "surface" | "warning";

export type BannerTargetCategory = "all" | "devices" | "accessories" | "services";

export interface PublicShopBanner {
  id: string;
  slot: BannerSlot;
  title: string;
  subtitle: string | null;
  badge_text: string | null;
  cta_label: string | null;
  cta_href: string | null;
  secondary_cta_label: string | null;
  secondary_cta_href: string | null;
  image_url: string | null;
  mobile_image_url: string | null;
  theme: BannerTheme;
  promo_code: string | null;
  target_category: BannerTargetCategory;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
}

export type BundleDiscountType = "percent" | "fixed";

export interface PublicShopBundleRule {
  id: string;
  title: string;
  trigger_item_type: "device";
  trigger_device_type: string | null;
  target_accessory_type: string;
  discount_type: BundleDiscountType;
  discount_value: number;
  priority: number;
  starts_at: string | null;
  ends_at: string | null;
}

export type PromoSource = "partner" | "promotion";
export type PromoDiscountType = "percent" | "fixed";
export type PromoAppliesTo = "all" | "devices" | "accessories";

export interface ValidatedPromoOffer {
  code: string;
  source: PromoSource;
  title: string;
  discountType: PromoDiscountType;
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  appliesTo: PromoAppliesTo;
  startsAt: string | null;
  endsAt: string | null;
}

export interface CartBundleLineDiscount {
  item_id: string;
  discountedQty: number;
  totalDiscount: number;
  ruleTitle: string;
}

export interface CartPricingBreakdown {
  devicesSubtotal: number;
  accessoriesSubtotal: number;
  accessoriesNetTotal: number;
  subtotal: number;
  bundleDiscount: number;
  subtotalAfterBundle: number;
  bundleLineDiscounts: CartBundleLineDiscount[];
  promoDiscount: number;
  promoEligible: boolean;
  promoReason: string | null;
  totalDiscount: number;
  finalTotal: number;
}

export interface FreeShippingProgress {
  enabled: boolean;
  threshold: number;
  remaining: number;
  unlocked: boolean;
  percent: number;
}

export interface PublicStorefrontSettings {
  free_shipping_threshold: number;
  keep_default_hero_slides: boolean;
}

export interface ShopNavigationCategoryItem {
  key: string;
  label: string;
  count: number;
  href: string;
}

export interface ShopNavigationBrandItem extends ShopNavigationCategoryItem {
  types: string[];
}

export interface ShopNavigationTotals {
  devices: number;
  accessories: number;
  services: number;
  discounted: number;
}

export interface ShopNavigationCategories {
  deviceTypes: ShopNavigationCategoryItem[];
  accessoryTypes: ShopNavigationCategoryItem[];
  serviceCategories: ShopNavigationCategoryItem[];
  topBrands: ShopNavigationBrandItem[];
  totals: ShopNavigationTotals;
}

export interface ShopSearchResultItem {
  kind: "device" | "accessory" | "service";
  id: string;
  title: string;
  subtitle: string | null;
  categoryLabel: string;
  price: number;
  old_price: number | null;
  promo_badge: string | null;
  photo_url: string | null;
  inStock: boolean;
  href: string;
}

export interface TradeInRequestInput {
  customer_name: string;
  customer_phone: string;
  device_model: string;
  storage?: string | null;
  condition_note?: string | null;
  battery_health?: number | null;
  desired_device_id?: string | null;
  preferred_messenger?: "telegram" | "viber" | "whatsapp" | "call" | null;
  messenger_contact?: string | null;
}

export interface PublicShopDiagnosticTestItem {
  id: string;
  name: string;
  category: string;
  status: "passed" | "failed" | "skipped" | "pending";
  details: string | null;
}

export interface PublicShopDiagnosticReport {
  id: string;
  created_at: string;
  overall_status: "passed" | "failed" | "partial";
  passed_count: number;
  failed_count: number;
  skipped_count: number;
  battery_health_pct: number | null;
  battery_health_label: string | null;
  is_rooted: boolean;
  bootloader_status: string | null;
  widevine_level: string | null;
  knox_status: string | null;
  results: PublicShopDiagnosticTestItem[];
}
