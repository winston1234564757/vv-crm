import { cache } from "react";
import { unstable_cache } from "next/cache";
import {
  accessoryType,
  deviceType,
  labelOf,
  serviceCategory,
  type LabelMap,
} from "@/lib/domain-labels";
import { SHOP_CACHE_TAGS } from "@/lib/shop-cache";
import {
  selectCompatibleDevicesForAccessory,
  selectCrossSellForAccessory,
  selectRelatedAccessories,
  selectRelatedAccessoriesForDevice,
} from "@/lib/shop-cross-sell";
import { isWithinScheduleWindow } from "@/lib/shop-pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";
import type {
  BannerSlot,
  BannerTargetCategory,
  BannerTheme,
  BundleDiscountType,
  PublicShopAccessory,
  PublicShopBanner,
  PublicShopBundleRule,
  PublicShopCatalog,
  PublicShopContacts,
  PublicShopDevice,
  PublicShopDiagnosticReport,
  PublicShopDiagnosticTestItem,
  PublicShopService,
  PublicStorefrontSettings,
  ShopNavigationBrandItem,
  ShopNavigationCategories,
  ShopNavigationCategoryItem,
} from "@/types/shop";

type DeviceRow = Database["public"]["Tables"]["devices"]["Row"];
type AccessoryRow = Database["public"]["Tables"]["accessories"]["Row"];
type ServiceRow = Database["public"]["Tables"]["services"]["Row"];
type BannerRow = Database["public"]["Tables"]["shop_banners"]["Row"];
type BundleRow = Database["public"]["Tables"]["shop_bundles"]["Row"];
type SettingRow = Pick<Database["public"]["Tables"]["settings"]["Row"], "key" | "value">;

export type PublicDeviceSource = Pick<
  DeviceRow,
  | "id"
  | "type"
  | "brand"
  | "model"
  | "storage"
  | "ram"
  | "cpu"
  | "gpu"
  | "screen_size"
  | "charging_port"
  | "max_charging_watts"
  | "color"
  | "battery_health"
  | "condition_grade"
  | "condition_description"
  | "original_box"
  | "accessories_included"
  | "warranty_months"
  | "price"
  | "old_price"
  | "promo_badge"
  | "is_featured"
  | "description"
  | "photo_urls"
  | "status"
  | "created_at"
>;

export type PublicAccessorySource = Pick<
  AccessoryRow,
  | "id"
  | "type"
  | "name"
  | "price"
  | "old_price"
  | "promo_badge"
  | "is_featured"
  | "stock"
  | "description"
  | "photo_urls"
  | "compatible_model"
  | "screen_size"
  | "connector_in"
  | "connector_out"
  | "ports_count"
  | "power_watts"
  | "warranty_months"
  | "status"
>;

export type PublicServiceSource = Pick<
  ServiceRow,
  | "id"
  | "category"
  | "name"
  | "price"
  | "duration_minutes"
  | "warranty_days"
  | "description"
  | "photo_urls"
>;

export type PublicBannerSource = Pick<
  BannerRow,
  | "id"
  | "slot"
  | "title"
  | "subtitle"
  | "badge_text"
  | "cta_label"
  | "cta_href"
  | "secondary_cta_label"
  | "secondary_cta_href"
  | "image_url"
  | "mobile_image_url"
  | "theme"
  | "promo_code"
  | "target_category"
  | "priority"
  | "is_active"
  | "starts_at"
  | "ends_at"
>;

export type PublicBundleSource = Pick<
  BundleRow,
  | "id"
  | "title"
  | "trigger_item_type"
  | "trigger_device_type"
  | "target_accessory_type"
  | "discount_type"
  | "discount_value"
  | "priority"
  | "is_active"
  | "starts_at"
  | "ends_at"
>;

const PUBLIC_DEVICE_SELECT =
  "id, type, brand, model, storage, ram, cpu, gpu, screen_size, charging_port, max_charging_watts, color, battery_health, condition_grade, condition_description, original_box, accessories_included, warranty_months, price, old_price, promo_badge, is_featured, description, photo_urls, status, created_at" as const;

const PUBLIC_ACCESSORY_SELECT =
  "id, type, name, price, old_price, promo_badge, is_featured, stock, description, photo_urls, compatible_model, screen_size, connector_in, connector_out, ports_count, power_watts, warranty_months, status" as const;

const PUBLIC_SERVICE_SELECT =
  "id, category, name, price, duration_minutes, warranty_days, description, photo_urls" as const;

const PUBLIC_BANNER_SELECT =
  "id, slot, title, subtitle, badge_text, cta_label, cta_href, secondary_cta_label, secondary_cta_href, image_url, mobile_image_url, theme, promo_code, target_category, priority, is_active, starts_at, ends_at" as const;

const PUBLIC_BUNDLE_SELECT =
  "id, title, trigger_item_type, trigger_device_type, target_accessory_type, discount_type, discount_value, priority, is_active, starts_at, ends_at" as const;

const DEFAULT_SHOP_CONTACTS: PublicShopContacts = {
  shop_name: "VV CRM",
  company_name: "VV CRM",
  company_subtitle: "Магазин та сервісний центр",
  address: "м. Київ, вул. Хрещатик 1",
  phone: "+380 99 999 9999",
};

const DEFAULT_STOREFRONT_SETTINGS: PublicStorefrontSettings = {
  free_shipping_threshold: 0,
  keep_default_hero_slides: true,
};

const VALID_BANNER_SLOTS: ReadonlySet<BannerSlot> = new Set([
  "top_bar",
  "hero",
  "catalog_inline",
  "cart_nudge",
]);

const VALID_BANNER_THEMES: ReadonlySet<BannerTheme> = new Set([
  "inverse",
  "accent",
  "surface",
  "warning",
]);

const VALID_BANNER_TARGETS: ReadonlySet<BannerTargetCategory> = new Set([
  "all",
  "devices",
  "accessories",
  "services",
]);

const SHOP_CACHE_REVALIDATE_SECONDS = 60;
const TOP_BRANDS_LIMIT = 8;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizePhotoUrls(urls: string[] | null | undefined): string[] {
  if (!Array.isArray(urls)) return [];
  return urls.filter((url): url is string => typeof url === "string" && url.length > 0);
}

function sanitizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function sanitizeOptionalHref(value: string | null | undefined): string | null {
  const trimmed = sanitizeOptionalText(value);
  if (!trimmed) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  if (trimmed.startsWith("#")) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
}

function sanitizeBannerSlot(value: string): BannerSlot {
  return VALID_BANNER_SLOTS.has(value as BannerSlot)
    ? (value as BannerSlot)
    : "hero";
}

function sanitizeBannerTheme(value: string): BannerTheme {
  return VALID_BANNER_THEMES.has(value as BannerTheme)
    ? (value as BannerTheme)
    : "inverse";
}

function sanitizeBannerTargetCategory(value: string): BannerTargetCategory {
  return VALID_BANNER_TARGETS.has(value as BannerTargetCategory)
    ? (value as BannerTargetCategory)
    : "all";
}

function sanitizeBundleDiscountType(value: string): BundleDiscountType {
  return value === "fixed" ? "fixed" : "percent";
}

function sanitizePriority(value: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.round(value)
    : 100;
}

/**
 * Explicitly projects only whitelisted public fields from a device row.
 * Never spreads `...raw` so internal columns (cost_price, imei, notes, etc.) cannot leak.
 */
export function sanitizeShopDevice(raw: PublicDeviceSource): PublicShopDevice {
  return {
    id: raw.id,
    type: raw.type,
    brand: raw.brand ?? null,
    model: raw.model ?? null,
    storage: raw.storage ?? null,
    ram: raw.ram ?? null,
    cpu: raw.cpu ?? null,
    gpu: raw.gpu ?? null,
    screen_size: raw.screen_size ?? null,
    charging_port: raw.charging_port ?? null,
    max_charging_watts: raw.max_charging_watts ?? null,
    color: raw.color ?? null,
    battery_health: raw.battery_health ?? null,
    condition_grade: raw.condition_grade ?? null,
    condition_description: raw.condition_description ?? null,
    original_box: raw.original_box ?? null,
    accessories_included: raw.accessories_included ?? null,
    warranty_months: raw.warranty_months,
    price: raw.price,
    old_price: raw.old_price ?? null,
    promo_badge: raw.promo_badge ?? null,
    is_featured: Boolean(raw.is_featured),
    description: raw.description ?? null,
    photo_urls: sanitizePhotoUrls(raw.photo_urls),
    status: raw.status,
    created_at: raw.created_at,
  };
}

/**
 * Explicitly projects only whitelisted public fields from an accessory row.
 */
export function sanitizeShopAccessory(raw: PublicAccessorySource): PublicShopAccessory {
  return {
    id: raw.id,
    type: raw.type,
    name: raw.name,
    price: raw.price,
    old_price: raw.old_price ?? null,
    promo_badge: raw.promo_badge ?? null,
    is_featured: Boolean(raw.is_featured),
    stock: raw.stock,
    description: raw.description ?? null,
    photo_urls: sanitizePhotoUrls(raw.photo_urls),
    compatible_model: raw.compatible_model ?? null,
    screen_size: raw.screen_size ?? null,
    connector_in: raw.connector_in ?? null,
    connector_out: raw.connector_out ?? null,
    ports_count: raw.ports_count ?? null,
    power_watts: raw.power_watts ?? null,
    warranty_months: raw.warranty_months,
    status: raw.status,
  };
}

/**
 * Explicitly projects only whitelisted public fields from a service row.
 */
export function sanitizeShopService(raw: PublicServiceSource): PublicShopService {
  return {
    id: raw.id,
    category: raw.category,
    name: raw.name,
    price: raw.price,
    duration_minutes: raw.duration_minutes ?? null,
    warranty_days: raw.warranty_days ?? null,
    description: raw.description ?? null,
    photo_urls: sanitizePhotoUrls(raw.photo_urls),
  };
}

/**
 * Explicitly projects only safe public display fields from a `shop_banners` row.
 */
export function sanitizeShopBanner(raw: PublicBannerSource): PublicShopBanner {
  return {
    id: raw.id,
    slot: sanitizeBannerSlot(raw.slot),
    title: typeof raw.title === "string" ? raw.title.trim() : "",
    subtitle: sanitizeOptionalText(raw.subtitle),
    badge_text: sanitizeOptionalText(raw.badge_text),
    cta_label: sanitizeOptionalText(raw.cta_label),
    cta_href: sanitizeOptionalHref(raw.cta_href),
    secondary_cta_label: sanitizeOptionalText(raw.secondary_cta_label),
    secondary_cta_href: sanitizeOptionalHref(raw.secondary_cta_href),
    image_url: sanitizeOptionalHref(raw.image_url),
    mobile_image_url: sanitizeOptionalHref(raw.mobile_image_url),
    theme: sanitizeBannerTheme(raw.theme),
    promo_code: sanitizeOptionalText(raw.promo_code),
    target_category: sanitizeBannerTargetCategory(raw.target_category),
    priority: sanitizePriority(raw.priority),
    starts_at: raw.starts_at ?? null,
    ends_at: raw.ends_at ?? null,
  };
}

/**
 * Explicitly projects only safe public pricing rule fields from a `shop_bundles` row.
 */
export function sanitizeShopBundle(raw: PublicBundleSource): PublicShopBundleRule {
  const discountType = sanitizeBundleDiscountType(raw.discount_type);
  const rawDiscount =
    typeof raw.discount_value === "number" && Number.isFinite(raw.discount_value)
      ? Math.max(0, Math.round(raw.discount_value))
      : 0;
  const discountValue =
    discountType === "percent" ? Math.min(100, rawDiscount) : rawDiscount;

  return {
    id: raw.id,
    title: typeof raw.title === "string" ? raw.title.trim() : "",
    trigger_item_type: "device",
    trigger_device_type: sanitizeOptionalText(raw.trigger_device_type),
    target_accessory_type: raw.target_accessory_type,
    discount_type: discountType,
    discount_value: discountValue,
    priority: sanitizePriority(raw.priority),
    starts_at: raw.starts_at ?? null,
    ends_at: raw.ends_at ?? null,
  };
}

/**
 * Filters cached scheduled rows in TypeScript using `now` so `unstable_cache`
 * stays time-independent until the schedule window is evaluated per request.
 */
export function filterWithinScheduleWindow<
  T extends { starts_at: string | null; ends_at: string | null },
>(items: ReadonlyArray<T>, now: Date = new Date()): T[] {
  return items.filter((item) =>
    isWithinScheduleWindow(item.starts_at, item.ends_at, now),
  );
}

/**
 * Parses public contact details from whitelisted `settings` rows (`shop_name`, `receipt_settings`),
 * ignoring internal templates, printer config, and all financial settings.
 */
export function parsePublicShopContacts(rows: ReadonlyArray<SettingRow>): PublicShopContacts {
  const resolved: PublicShopContacts = { ...DEFAULT_SHOP_CONTACTS };

  for (const row of rows) {
    if (row.key === "shop_name" && typeof row.value === "string" && row.value.trim() !== "") {
      resolved.shop_name = row.value.trim();
    } else if (
      row.key === "receipt_settings" &&
      typeof row.value === "object" &&
      row.value !== null &&
      !Array.isArray(row.value)
    ) {
      const obj = row.value as Record<string, unknown>;
      if (typeof obj.company_name === "string" && obj.company_name.trim() !== "") {
        resolved.company_name = obj.company_name;
      }
      if (typeof obj.company_subtitle === "string") {
        resolved.company_subtitle = obj.company_subtitle;
      }
      if (typeof obj.address === "string") {
        resolved.address = obj.address;
      }
      if (typeof obj.phone === "string") {
        resolved.phone = obj.phone;
      }
    }
  }

  return resolved;
}

/**
 * Parses `settings.storefront_config` safely with a `{ free_shipping_threshold: 0 }` fallback.
 */
export function parsePublicStorefrontSettings(value: unknown): PublicStorefrontSettings {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ...DEFAULT_STOREFRONT_SETTINGS };
  }

  const record = value as Record<string, unknown>;
  const rawThreshold = record.free_shipping_threshold;
  const keepDefaultHeroSlides =
    typeof record.keep_default_hero_slides === "boolean"
      ? record.keep_default_hero_slides
      : true;

  const numeric =
    typeof rawThreshold === "number"
      ? rawThreshold
      : typeof rawThreshold === "string" && rawThreshold.trim() !== ""
        ? Number(rawThreshold)
        : 0;

  if (!Number.isFinite(numeric) || numeric <= 0) {
    return {
      free_shipping_threshold: 0,
      keep_default_hero_slides: keepDefaultHeroSlides,
    };
  }

  return {
    free_shipping_threshold: Math.round(numeric),
    keep_default_hero_slides: keepDefaultHeroSlides,
  };
}

function buildShopFilterHref(
  tab: "devices" | "accessories" | "services",
  paramKey: string,
  value: string,
): string {
  const params = new URLSearchParams();
  params.set(paramKey, value);
  if (tab === "devices") {
    return `/shop/catalog?${params.toString()}`;
  }
  if (tab === "accessories") {
    return `/shop/accessories?${params.toString()}`;
  }
  return `/shop/repair?${params.toString()}`;
}

function buildCountedCategoryItems(
  rawKeys: ReadonlyArray<string | null | undefined>,
  labelMap: LabelMap,
  tab: "devices" | "accessories" | "services",
  paramKey: string,
): ShopNavigationCategoryItem[] {
  const counts = new Map<string, number>();

  for (const rawKey of rawKeys) {
    const key = typeof rawKey === "string" ? rawKey.trim() : "";
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([key, count]) => ({
      key,
      label: labelOf(labelMap, key).label,
      count,
      href: buildShopFilterHref(tab, paramKey, key),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "uk"));
}

/**
 * Pure helper that derives active navigation categories, top brands, and catalog totals
 * strictly from currently visible items (never emits zero-count categories).
 */
export function getPublicNavigationCategories(
  catalog: PublicShopCatalog,
): ShopNavigationCategories {
  const deviceTypes = buildCountedCategoryItems(
    catalog.devices.map((d) => d.type),
    deviceType,
    "devices",
    "deviceType",
  );

  const accessoryTypes = buildCountedCategoryItems(
    catalog.accessories.map((a) => a.type),
    accessoryType,
    "accessories",
    "accType",
  );

  const serviceCategories = buildCountedCategoryItems(
    catalog.services.map((s) => s.category),
    serviceCategory,
    "services",
    "svcCategory",
  );

  const brandAccumulator = new Map<
    string,
    { count: number; typeCounts: Map<string, number> }
  >();

  for (const device of catalog.devices) {
    const brand = typeof device.brand === "string" ? device.brand.trim() : "";
    if (!brand) continue;

    let entry = brandAccumulator.get(brand);
    if (!entry) {
      entry = { count: 0, typeCounts: new Map<string, number>() };
      brandAccumulator.set(brand, entry);
    }

    entry.count += 1;
    const typeKey = typeof device.type === "string" ? device.type.trim() : "";
    if (typeKey) {
      entry.typeCounts.set(typeKey, (entry.typeCounts.get(typeKey) ?? 0) + 1);
    }
  }

  const topBrands: ShopNavigationBrandItem[] = Array.from(brandAccumulator.entries())
    .map(([brand, info]) => ({
      key: brand,
      label: brand,
      count: info.count,
      href: buildShopFilterHref("devices", "brand", brand),
      types: Array.from(info.typeCounts.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "uk"))
        .map(([typeKey]) => typeKey),
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "uk"))
    .slice(0, TOP_BRANDS_LIMIT);

  const discountedDevices = catalog.devices.filter(
    (d) => d.old_price !== null && d.old_price > d.price,
  ).length;
  const discountedAccessories = catalog.accessories.filter(
    (a) => a.old_price !== null && a.old_price > a.price,
  ).length;

  return {
    deviceTypes,
    accessoryTypes,
    serviceCategories,
    topBrands,
    totals: {
      devices: catalog.devices.length,
      accessories: catalog.accessories.length,
      services: catalog.services.length,
      discounted: discountedDevices + discountedAccessories,
    },
  };
}

const getCachedPublicShopCatalog = unstable_cache(
  async (): Promise<PublicShopCatalog> => {
    const supabase = createAdminClient();

    const [devicesRes, accessoriesRes, servicesRes] = await Promise.all([
      supabase
        .from("devices")
        .select(PUBLIC_DEVICE_SELECT)
        .eq("is_visible", true)
        .eq("status", "in_stock")
        .order("created_at", { ascending: false }),
      supabase
        .from("accessories")
        .select(PUBLIC_ACCESSORY_SELECT)
        .eq("is_visible", true)
        .eq("status", "active")
        .order("stock", { ascending: false })
        .order("name", { ascending: true }),
      supabase
        .from("services")
        .select(PUBLIC_SERVICE_SELECT)
        .eq("is_visible", true)
        .eq("status", "active")
        .order("category", { ascending: true })
        .order("name", { ascending: true }),
    ]);

    if (devicesRes.error) {
      console.error("Error in getPublicShopCatalog (devices):", devicesRes.error);
    }
    if (accessoriesRes.error) {
      console.error("Error in getPublicShopCatalog (accessories):", accessoriesRes.error);
    }
    if (servicesRes.error) {
      console.error("Error in getPublicShopCatalog (services):", servicesRes.error);
    }

    return {
      devices: (devicesRes.data ?? []).map(sanitizeShopDevice),
      accessories: (accessoriesRes.data ?? []).map(sanitizeShopAccessory),
      services: (servicesRes.data ?? []).map(sanitizeShopService),
    };
  },
  ["public-shop-catalog"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.catalog] },
);

/**
 * Fetches visible public catalog items (devices, accessories, services) using strict column whitelists.
 * Wrapped with React.cache() for per-request deduplication between ShopLayout and pages.
 */
export const getPublicShopCatalog = cache(
  async (): Promise<PublicShopCatalog> => getCachedPublicShopCatalog(),
);

const getCachedPublicShopContacts = unstable_cache(
  async (): Promise<PublicShopContacts> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("settings")
      .select("key, value")
      .in("key", ["shop_name", "receipt_settings"]);

    if (error) {
      console.error("Error in getPublicShopContacts:", error);
      return { ...DEFAULT_SHOP_CONTACTS };
    }

    return parsePublicShopContacts(data ?? []);
  },
  ["public-shop-contacts"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.settings] },
);

/**
 * Fetches only public shop contacts (`shop_name` and contact fields from `receipt_settings`).
 */
export const getPublicShopContacts = cache(
  async (): Promise<PublicShopContacts> => getCachedPublicShopContacts(),
);

const getCachedPublicShopDeviceById = unstable_cache(
  async (id: string): Promise<PublicShopDevice | null> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("devices")
      .select(PUBLIC_DEVICE_SELECT)
      .eq("id", id)
      .eq("is_visible", true)
      .eq("status", "in_stock")
      .maybeSingle();

    if (error) {
      console.error("Error in getPublicShopDeviceById:", error);
      return null;
    }

    return data ? sanitizeShopDevice(data) : null;
  },
  ["public-shop-device-by-id"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.catalog] },
);

/**
 * Fetches a single visible in-stock device by ID using strict column whitelist projection.
 */
export async function getPublicShopDeviceById(id: string): Promise<PublicShopDevice | null> {
  if (!UUID_REGEX.test(id)) {
    return null;
  }

  return getCachedPublicShopDeviceById(id);
}

const getCachedPublicShopAccessoryById = unstable_cache(
  async (id: string): Promise<PublicShopAccessory | null> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("accessories")
      .select(PUBLIC_ACCESSORY_SELECT)
      .eq("id", id)
      .eq("is_visible", true)
      .eq("status", "active")
      .maybeSingle();

    if (error) {
      console.error("Error in getPublicShopAccessoryById:", error);
      return null;
    }

    return data ? sanitizeShopAccessory(data) : null;
  },
  ["public-shop-accessory-by-id"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.catalog] },
);

/**
 * Fetches a single visible active accessory by ID using strict column whitelist projection.
 */
export async function getPublicShopAccessoryById(
  id: string,
): Promise<PublicShopAccessory | null> {
  if (!UUID_REGEX.test(id)) {
    return null;
  }

  return getCachedPublicShopAccessoryById(id);
}

export {
  selectCompatibleDevicesForAccessory,
  selectCrossSellForAccessory,
  selectRelatedAccessories,
};

const getCachedPublicShopCrossSellPool = unstable_cache(
  async (safeLimit: number): Promise<PublicShopAccessory[]> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("accessories")
      .select(PUBLIC_ACCESSORY_SELECT)
      .eq("is_visible", true)
      .eq("status", "active")
      .gt("stock", 0)
      .order("stock", { ascending: false })
      .order("name", { ascending: true })
      .limit(safeLimit);

    if (error) {
      console.error("Error in getPublicShopCrossSellPool:", error);
      return [];
    }

    return (data ?? []).map(sanitizeShopAccessory);
  },
  ["public-shop-cross-sell-pool"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.catalog] },
);

/**
 * Fetches active, in-stock, visible accessories pool for cart and product cross-sells.
 */
export const getPublicShopCrossSellPool = cache(
  async (limit = 32): Promise<PublicShopAccessory[]> => {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    return getCachedPublicShopCrossSellPool(safeLimit);
  },
);

/**
 * Fetches up to `limit` visible, active, in-stock accessories strictly compatible
 * with a device (or fallback model query string).
 */
export async function getRelatedAccessories(
  deviceOrQuery: PublicShopDevice | string | null,
  limit = 4,
): Promise<PublicShopAccessory[]> {
  const pool = await getPublicShopCrossSellPool(100);
  if (deviceOrQuery && typeof deviceOrQuery === "object") {
    return selectRelatedAccessoriesForDevice(deviceOrQuery, pool, limit);
  }
  return selectRelatedAccessories(pool, deviceOrQuery, limit);
}

const getCachedCompatibleDevicesPool = unstable_cache(
  async (): Promise<PublicShopDevice[]> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("devices")
      .select(PUBLIC_DEVICE_SELECT)
      .eq("is_visible", true)
      .eq("status", "in_stock")
      .order("created_at", { ascending: false })
      .limit(60);

    if (error) {
      console.error(
        "Error in getAccessoryDetailCrossSells (devices):",
        error,
      );
      return [];
    }

    return (data ?? []).map(sanitizeShopDevice);
  },
  ["public-shop-compatible-devices-pool"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.catalog] },
);

/**
 * Fetches complementary accessories and compatible in-stock devices for an accessory detail page.
 */
export async function getAccessoryDetailCrossSells(
  accessory: PublicShopAccessory,
): Promise<{
  complementaryAccessories: PublicShopAccessory[];
  compatibleDevices: PublicShopDevice[];
}> {
  const [accessoriesPool, devices] = await Promise.all([
    getPublicShopCrossSellPool(100),
    accessory.compatible_model?.trim()
      ? getCachedCompatibleDevicesPool()
      : Promise.resolve<PublicShopDevice[]>([]),
  ]);

  return {
    complementaryAccessories: selectCrossSellForAccessory(
      accessory,
      accessoriesPool,
      4,
    ),
    compatibleDevices: selectCompatibleDevicesForAccessory(
      accessory,
      devices,
      4,
    ),
  };
}

const getCachedRawPublicShopBanners = unstable_cache(
  async (): Promise<PublicShopBanner[]> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("shop_banners")
      .select(PUBLIC_BANNER_SELECT)
      .eq("is_active", true)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error in getPublicShopBanners:", error);
      return [];
    }

    return (data ?? []).map(sanitizeShopBanner);
  },
  ["public-shop-banners"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.promo] },
);

const getDedupedRawPublicShopBanners = cache(
  async (): Promise<PublicShopBanner[]> => getCachedRawPublicShopBanners(),
);

/**
 * Fetches active storefront banners from cache, then filters `starts_at`/`ends_at`
 * in TypeScript against `now` so schedule boundaries evaluate freshly per request.
 */
export async function getPublicShopBanners(
  now: Date = new Date(),
): Promise<PublicShopBanner[]> {
  const banners = await getDedupedRawPublicShopBanners();
  return filterWithinScheduleWindow(banners, now);
}

const getCachedRawPublicShopBundles = unstable_cache(
  async (): Promise<PublicShopBundleRule[]> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("shop_bundles")
      .select(PUBLIC_BUNDLE_SELECT)
      .eq("is_active", true)
      .order("priority", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error in getPublicShopBundles:", error);
      return [];
    }

    return (data ?? [])
      .map(sanitizeShopBundle)
      .filter((rule) => rule.discount_value > 0);
  },
  ["public-shop-bundles"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.promo] },
);

const getDedupedRawPublicShopBundles = cache(
  async (): Promise<PublicShopBundleRule[]> => getCachedRawPublicShopBundles(),
);

/**
 * Fetches active bundle discount rules from cache, then filters `starts_at`/`ends_at`
 * in TypeScript against `now`.
 */
export async function getPublicShopBundles(
  now: Date = new Date(),
): Promise<PublicShopBundleRule[]> {
  const bundles = await getDedupedRawPublicShopBundles();
  return filterWithinScheduleWindow(bundles, now);
}

const getCachedPublicStorefrontSettings = unstable_cache(
  async (): Promise<PublicStorefrontSettings> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("settings")
      .select("key, value")
      .eq("key", "storefront_config")
      .maybeSingle();

    if (error) {
      console.error("Error in getPublicStorefrontSettings:", error);
      return { ...DEFAULT_STOREFRONT_SETTINGS };
    }

    return parsePublicStorefrontSettings(data?.value);
  },
  ["public-storefront-settings"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.settings] },
);

/**
 * Fetches public storefront configuration (`free_shipping_threshold`) with safe fallback.
 */
export const getPublicStorefrontSettings = cache(
  async (): Promise<PublicStorefrontSettings> => getCachedPublicStorefrontSettings(),
);

const getCachedPublicShopDeviceDiagnostic = unstable_cache(
  async (deviceId: string): Promise<PublicShopDiagnosticReport | null> => {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("device_diagnostics")
      .select(
        "id, created_at, overall_status, passed_count, failed_count, skipped_count, battery_level, battery_health, is_rooted, bootloader_status, results, system_info"
      )
      .eq("device_id", deviceId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      return null;
    }

    const sys =
      data.system_info && typeof data.system_info === "object" && !Array.isArray(data.system_info)
        ? (data.system_info as Record<string, unknown>)
        : {};

    const rawResults = Array.isArray(data.results) ? data.results : [];
    const results: PublicShopDiagnosticTestItem[] = rawResults
      .filter(
        (item): item is { [key: string]: Database["public"]["Tables"]["device_diagnostics"]["Row"]["results"] | undefined } =>
          Boolean(item && typeof item === "object" && !Array.isArray(item))
      )
      .map((item) => {
        const rawStatus = typeof item.status === "string" ? item.status : "pending";
        const status: PublicShopDiagnosticTestItem["status"] =
          rawStatus === "passed" ||
          rawStatus === "failed" ||
          rawStatus === "skipped" ||
          rawStatus === "pending"
            ? rawStatus
            : "pending";
        return {
          id: typeof item.id === "string" ? item.id : "",
          name: typeof item.name === "string" ? item.name : "",
          category: typeof item.category === "string" ? item.category : "",
          status,
          details: sanitizeOptionalText(
            typeof item.details === "string" ? item.details : null
          ),
        };
      })
      .filter((item) => item.id.length > 0 && item.name.length > 0);

    const overallStatus: PublicShopDiagnosticReport["overall_status"] =
      data.overall_status === "passed" ||
      data.overall_status === "failed" ||
      data.overall_status === "partial"
        ? data.overall_status
        : "partial";

    return {
      id: data.id,
      created_at: data.created_at,
      overall_status: overallStatus,
      passed_count: data.passed_count,
      failed_count: data.failed_count,
      skipped_count: data.skipped_count,
      battery_health_pct:
        typeof sys.batteryHealthPct === "number" ? sys.batteryHealthPct : null,
      battery_health_label: sanitizeOptionalText(data.battery_health),
      is_rooted: Boolean(data.is_rooted),
      bootloader_status: sanitizeOptionalText(data.bootloader_status),
      widevine_level: sanitizeOptionalText(
        typeof sys.widevineLevel === "string" ? sys.widevineLevel : null
      ),
      knox_status: sanitizeOptionalText(
        typeof sys.knoxWarrantyBit === "string" ? sys.knoxWarrantyBit : null
      ),
      certificate_url: sanitizeOptionalHref(
        typeof sys.certificateUrl === "string" ? sys.certificateUrl : null
      ),
      results,
    };
  },
  ["public-shop-device-diagnostic"],
  { revalidate: SHOP_CACHE_REVALIDATE_SECONDS, tags: [SHOP_CACHE_TAGS.catalog] }
);

/**
 * Fetches the latest MobiMarket Diag hardware diagnostic report for a public device.
 */
export async function getPublicShopDeviceDiagnostic(
  deviceId: string
): Promise<PublicShopDiagnosticReport | null> {
  if (!UUID_REGEX.test(deviceId)) {
    return null;
  }
  return getCachedPublicShopDeviceDiagnostic(deviceId);
}
