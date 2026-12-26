import { describe, it, expect } from "vitest";
import {
  sanitizeShopDevice,
  sanitizeShopAccessory,
  sanitizeShopService,
  sanitizeShopBanner,
  sanitizeShopBundle,
  parsePublicShopContacts,
  parsePublicStorefrontSettings,
  filterWithinScheduleWindow,
  getPublicNavigationCategories,
  type PublicBannerSource,
  type PublicBundleSource,
} from "@/lib/data-shop";
import type { Database } from "@/types/database";
import type {
  PublicShopAccessory,
  PublicShopCatalog,
  PublicShopDevice,
  PublicShopService,
} from "@/types/shop";

type DeviceRow = Database["public"]["Tables"]["devices"]["Row"];
type AccessoryRow = Database["public"]["Tables"]["accessories"]["Row"];
type ServiceRow = Database["public"]["Tables"]["services"]["Row"];

describe("Shop public DTO projection", () => {
  it("strips all sensitive internal fields from device row while preserving public fields", () => {
    const raw: DeviceRow = {
      id: "d1",
      type: "phone",
      brand: "Apple",
      trade_in_enabled: false,
      care_installation_id: "internal-installation-id",
      model: "iPhone 15 Pro",
      storage: "256GB",
      ram: "8GB",
      cpu: "A17 Pro",
      gpu: null,
      screen_size: "6.1\"",
      charging_port: "Type-C",
      max_charging_watts: 27,
      color: "Natural Titanium",
      battery_health: 96,
      condition_grade: "perfect",
      condition_description: "Без подряпин",
      public_condition: [{ part: "screen", state: "intact", note: "", photos: ["https://example.com/1.jpg", "https://example.com/private.jpg"] }],
      original_box: true,
      accessories_included: "Кабель USB-C",
      warranty_months: 3,
      price: 38500,
      old_price: null,
      promo_badge: null,
      is_featured: false,
      description: "Ідеальний стан",
      photo_urls: [
        "https://example.com/crm_media/devices/48025073-b1c4-4f17-854c-091d37bb2f4e.png?rev=1",
        "https://example.com/crm_media/devices/mobimarket-diag-report.png",
        "https://example.com/DIAG-CERT-abc123.png?download=1",
        "https://example.com/diag%2Dcert%2Dfile.png",
        "https://example.com/1.jpg",
      ],
      status: "in_stock",
      created_at: "2026-11-10T10:00:00Z",
      updated_at: "2026-11-11T10:00:00Z",
      is_visible: true,
      // Sensitive fields that MUST NOT survive:
      cost_price: 29000,
      imei: "350000000000001",
      serial_number: "SN12345",
      purchased_from: "Олег",
      notes: "Маржа 9500",
      repair_cost: 1200,
      repair_node: "Екран",
      repair_np_ttn: "20450000000000",
      repair_parts_replaced: [],
      repair_status: "none",
      needs_repair: false,
      purchase_id: "pur-1",
      supplier_id: "sup-1",
      source: "buyout",
      source_reference: "OLX-123",
      sku: "DEV-001",
      warehouse_location: "Сейф-2",
    };

    const dto = sanitizeShopDevice(raw);
    expect(dto.photo_urls).toEqual(["https://example.com/1.jpg"]);
    expect(dto.findings?.[0]?.photos).toEqual(["https://example.com/1.jpg"]);
    expect(dto).not.toHaveProperty("public_condition");
    const sold = sanitizeShopDevice({ ...raw, status: "sold" });
    expect(sold.photo_urls).toEqual([]);
    expect(sold.findings).toBeUndefined();
    expect(sold.condition_description).toBeNull();
    expect(sold.description).toBeNull();

    expect(dto).not.toHaveProperty("cost_price");
    expect(dto).not.toHaveProperty("imei");
    expect(dto).not.toHaveProperty("serial_number");
    expect(dto).not.toHaveProperty("purchased_from");
    expect(dto).not.toHaveProperty("notes");
    expect(dto).not.toHaveProperty("repair_cost");
    expect(dto).not.toHaveProperty("supplier_id");
    expect(dto).not.toHaveProperty("purchase_id");
    expect(dto).not.toHaveProperty("warehouse_location");
    expect(dto).not.toHaveProperty("sku");
    expect(dto).not.toHaveProperty("is_visible");
    expect(dto).not.toHaveProperty("care_installation_id");

    expect(dto).toEqual({
      findings: [{ part: "screen", state: "intact", note: "", photos: ["https://example.com/1.jpg"] }],
      id: "d1",
      type: "phone",
      brand: "Apple",
      model: "iPhone 15 Pro",
      storage: "256GB",
      ram: "8GB",
      cpu: "A17 Pro",
      gpu: null,
      screen_size: "6.1\"",
      charging_port: "Type-C",
      max_charging_watts: 27,
      color: "Natural Titanium",
      battery_health: 96,
      condition_grade: "perfect",
      condition_description: "Без подряпин",
      original_box: true,
      accessories_included: "Кабель USB-C",
      warranty_months: 3,
      price: 38500,
      old_price: null,
      promo_badge: null,
      is_featured: false,
      description: "Ідеальний стан",
      photo_urls: ["https://example.com/1.jpg"],
      status: "in_stock",
      created_at: "2026-11-10T10:00:00Z",
    });
  });

  it("strips cost_price, supplier, and warehouse fields from accessory row", () => {
    const raw: AccessoryRow = {
      id: "a1",
      type: "charger",
      name: "Anker 30W",
      price: 799,
      old_price: null,
      promo_badge: null,
      is_featured: false,
      stock: 5,
      description: "GaN зарядка",
      photo_urls: null,
      compatible_model: "iPhone 15",
      screen_size: null,
      connector_in: "220V (МЗП)",
      connector_out: "Type-C",
      ports_count: 1,
      power_watts: 30,
      warranty_months: 6,
      status: "active",
      is_visible: true,
      created_at: "2026-11-10T10:00:00Z",
      updated_at: "2026-11-10T10:00:00Z",
      // Sensitive fields that MUST NOT survive:
      cost_price: 350,
      supplier_id: "sup-2",
      supplier_sku: "ANK-30",
      warehouse_location: "A1",
      min_stock: 2,
      barcode: "4820000000001",
      sku: "ACC-001",
      source: "supplier",
      purchase_ordered_at: "2026-11-01T10:00:00Z",
    };

    const dto = sanitizeShopAccessory(raw);

    expect(dto).not.toHaveProperty("cost_price");
    expect(dto).not.toHaveProperty("supplier_id");
    expect(dto).not.toHaveProperty("supplier_sku");
    expect(dto).not.toHaveProperty("warehouse_location");
    expect(dto).not.toHaveProperty("min_stock");
    expect(dto).not.toHaveProperty("barcode");
    expect(dto).not.toHaveProperty("sku");
    expect(dto).not.toHaveProperty("is_visible");

    expect(dto).toEqual({
      id: "a1",
      type: "charger",
      name: "Anker 30W",
      price: 799,
      old_price: null,
      promo_badge: null,
      is_featured: false,
      stock: 5,
      description: "GaN зарядка",
      photo_urls: [],
      compatible_model: "iPhone 15",
      screen_size: null,
      connector_in: "220V (МЗП)",
      connector_out: "Type-C",
      ports_count: 1,
      power_watts: 30,
      warranty_months: 6,
      status: "active",
    });
  });

  it("strips internal status/visibility fields from service row", () => {
    const raw: ServiceRow = {
      id: "s1",
      category: "battery",
      name: "Заміна батареї iPhone 15",
      price: 2200,
      duration_minutes: 45,
      warranty_days: 90,
      description: "Оригінальний елемент живлення",
      photo_urls: ["https://example.com/svc.jpg"],
      is_visible: true,
      status: "active",
      created_at: "2026-11-10T10:00:00Z",
      updated_at: "2026-11-10T10:00:00Z",
    };

    const dto = sanitizeShopService(raw);

    expect(dto).not.toHaveProperty("is_visible");
    expect(dto).not.toHaveProperty("status");
    expect(dto).not.toHaveProperty("created_at");
    expect(dto).not.toHaveProperty("updated_at");

    expect(dto).toEqual({
      id: "s1",
      category: "battery",
      name: "Заміна батареї iPhone 15",
      price: 2200,
      duration_minutes: 45,
      warranty_days: 90,
      description: "Оригінальний елемент живлення",
      photo_urls: ["https://example.com/svc.jpg"],
    });
  });

  it("extracts only public contact fields from settings rows and ignores finance/printer internals", () => {
    const contacts = parsePublicShopContacts([
      { key: "shop_name", value: "Volt & Pixel" },
      {
        key: "receipt_settings",
        value: {
          company_name: "Volt & Pixel Store",
          company_subtitle: "Сервіс та перевірена техніка",
          address: "м. Львів, вул. Франка 10",
          phone: "+380 67 111 2233",
          footer_text: "Internal footer",
          printer: { codepage: "cp1251", columns: 48 },
        },
      },
      { key: "finance_reinvest_fund", value: { amount: 50000 } },
    ]);

    expect(contacts).toEqual({
      shop_name: "Volt & Pixel",
      company_name: "Volt & Pixel Store",
      company_subtitle: "Сервіс та перевірена техніка",
      address: "м. Львів, вул. Франка 10",
      phone: "+380 67 111 2233",
    });
    expect(contacts).not.toHaveProperty("footer_text");
    expect(contacts).not.toHaveProperty("printer");
    expect(contacts).not.toHaveProperty("finance_reinvest_fund");
  });

  it("keeps CRM demo values out of public contact links", () => {
    const fallback = parsePublicShopContacts([]);
    expect(fallback).toMatchObject({shop_name:"МобіМаркет",address:"",phone:"+380 96 795 34 88"});
    for(const phone of ["+380 99 999 9999","0999999999","invalid",""]) {
      const card=parsePublicShopContacts([{key:"receipt_settings",value:{phone,address:"м. Київ, вул. Хрещатик 1"}}]);
      expect(card).toEqual(fallback);
    }
  });

  it("projects safe banner fields, strips is_active, and blocks unsafe URLs", () => {
    const raw: PublicBannerSource = {
      id: "b1",
      slot: "hero",
      title: "  Весняний розпродаж  ",
      subtitle: "Знижки до 20%",
      badge_text: "HOT",
      cta_label: "Перейти",
      cta_href: "/shop?tab=devices",
      secondary_cta_label: "Небезпечне посилання",
      secondary_cta_href: "javascript:alert(1)",
      image_url: "https://cdn.example.com/hero.webp",
      mobile_image_url: "//evil.example.com/x.png",
      theme: "accent",
      promo_code: "SPRING20",
      target_category: "devices",
      priority: 10,
      is_active: true,
      starts_at: "2026-11-10T00:00:00Z",
      ends_at: "2026-11-20T00:00:00Z",
    };

    const dto = sanitizeShopBanner(raw);
    expect(dto).not.toHaveProperty("is_active");
    expect(dto).toEqual({
      id: "b1",
      slot: "hero",
      title: "Весняний розпродаж",
      subtitle: "Знижки до 20%",
      badge_text: "HOT",
      cta_label: "Перейти",
      cta_href: "/shop?tab=devices",
      secondary_cta_label: "Небезпечне посилання",
      secondary_cta_href: null,
      image_url: "https://cdn.example.com/hero.webp",
      mobile_image_url: null,
      theme: "accent",
      promo_code: "SPRING20",
      target_category: "devices",
      priority: 10,
      starts_at: "2026-11-10T00:00:00Z",
      ends_at: "2026-11-20T00:00:00Z",
    });
  });

  it("projects bundle rule fields, strips is_active, and caps percent discount", () => {
    const raw: PublicBundleSource = {
      id: "bun1",
      title: "Чохол у подарунок",
      trigger_item_type: "device",
      trigger_device_type: "phone",
      target_accessory_type: "case",
      discount_type: "percent",
      discount_value: 150,
      priority: 5,
      is_active: true,
      starts_at: null,
      ends_at: null,
    };

    const dto = sanitizeShopBundle(raw);
    expect(dto).not.toHaveProperty("is_active");
    expect(dto).toEqual({
      id: "bun1",
      title: "Чохол у подарунок",
      trigger_item_type: "device",
      trigger_device_type: "phone",
      target_accessory_type: "case",
      discount_type: "percent",
      discount_value: 100,
      priority: 5,
      starts_at: null,
      ends_at: null,
    });
  });

  it("parses storefront_config free_shipping_threshold and keep_default_hero_slides safely", () => {
    expect(parsePublicStorefrontSettings(null)).toEqual({
      free_shipping_threshold: 0,
      keep_default_hero_slides: true,
    });
    expect(parsePublicStorefrontSettings(undefined)).toEqual({
      free_shipping_threshold: 0,
      keep_default_hero_slides: true,
    });
    expect(parsePublicStorefrontSettings({ free_shipping_threshold: -500 })).toEqual({
      free_shipping_threshold: 0,
      keep_default_hero_slides: true,
    });
    expect(parsePublicStorefrontSettings({ free_shipping_threshold: "invalid" })).toEqual({
      free_shipping_threshold: 0,
      keep_default_hero_slides: true,
    });
    expect(parsePublicStorefrontSettings({ free_shipping_threshold: 5000 })).toEqual({
      free_shipping_threshold: 5000,
      keep_default_hero_slides: true,
    });
    expect(
      parsePublicStorefrontSettings({
        free_shipping_threshold: "7500",
        keep_default_hero_slides: false,
      }),
    ).toEqual({
      free_shipping_threshold: 7500,
      keep_default_hero_slides: false,
    });
  });
});

describe("Schedule window filtering after cache retrieval", () => {
  it("evaluates cached banners accurately at different timestamps without SQL time filters", () => {
    const cachedBanners = [
      sanitizeShopBanner({
        id: "always-on",
        slot: "top_bar",
        title: "Постійний банер",
        subtitle: null,
        badge_text: null,
        cta_label: null,
        cta_href: null,
        secondary_cta_label: null,
        secondary_cta_href: null,
        image_url: null,
        mobile_image_url: null,
        theme: "inverse",
        promo_code: null,
        target_category: "all",
        priority: 1,
        is_active: true,
        starts_at: null,
        ends_at: null,
      }),
      sanitizeShopBanner({
        id: "scheduled",
        slot: "hero",
        title: "Акція вихідного дня",
        subtitle: null,
        badge_text: null,
        cta_label: null,
        cta_href: null,
        secondary_cta_label: null,
        secondary_cta_href: null,
        image_url: null,
        mobile_image_url: null,
        theme: "accent",
        promo_code: null,
        target_category: "devices",
        priority: 2,
        is_active: true,
        starts_at: "2026-11-15T10:00:00Z",
        ends_at: "2026-11-15T18:00:00Z",
      }),
      sanitizeShopBanner({
        id: "broken-date",
        slot: "catalog_inline",
        title: "Невалідна дата",
        subtitle: null,
        badge_text: null,
        cta_label: null,
        cta_href: null,
        secondary_cta_label: null,
        secondary_cta_href: null,
        image_url: null,
        mobile_image_url: null,
        theme: "surface",
        promo_code: null,
        target_category: "all",
        priority: 3,
        is_active: true,
        starts_at: "not-a-date",
        ends_at: null,
      }),
    ];

    const beforeWindow = filterWithinScheduleWindow(
      cachedBanners,
      new Date("2026-11-15T09:59:59Z"),
    );
    expect(beforeWindow.map((b) => b.id)).toEqual(["always-on"]);

    const insideWindowStart = filterWithinScheduleWindow(
      cachedBanners,
      new Date("2026-11-15T10:00:00Z"),
    );
    expect(insideWindowStart.map((b) => b.id)).toEqual(["always-on", "scheduled"]);

    const atExactEnd = filterWithinScheduleWindow(
      cachedBanners,
      new Date("2026-11-15T18:00:00Z"),
    );
    expect(atExactEnd.map((b) => b.id)).toEqual(["always-on"]);
  });
});

function makePublicDevice(overrides: Partial<PublicShopDevice> = {}): PublicShopDevice {
  return {
    id: "d1",
    type: "phone",
    brand: "Apple",
    model: "iPhone 15",
    storage: "128GB",
    ram: null,
    cpu: null,
    gpu: null,
    screen_size: null,
    charging_port: null,
    max_charging_watts: null,
    color: null,
    battery_health: 95,
    condition_grade: "perfect",
    condition_description: null,
    original_box: null,
    accessories_included: null,
    warranty_months: 3,
    price: 30000,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    description: null,
    photo_urls: [],
    status: "in_stock",
    created_at: "2026-11-10T10:00:00Z",
    ...overrides,
  };
}

function makePublicAccessory(
  overrides: Partial<PublicShopAccessory> = {},
): PublicShopAccessory {
  return {
    id: "a1",
    type: "case",
    name: "Чохол MagSafe",
    price: 500,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    stock: 3,
    description: null,
    photo_urls: [],
    compatible_model: null,
    screen_size: null,
    connector_in: null,
    connector_out: null,
    ports_count: null,
    power_watts: null,
    warranty_months: 3,
    status: "active",
    ...overrides,
  };
}

function makePublicService(overrides: Partial<PublicShopService> = {}): PublicShopService {
  return {
    id: "s1",
    category: "diagnostics",
    name: "Діагностика",
    price: 300,
    duration_minutes: 30,
    warranty_days: 30,
    description: null,
    photo_urls: [],
    ...overrides,
  };
}

describe("getPublicNavigationCategories", () => {
  it("returns empty arrays and zero totals for an empty catalog without hardcoding categories", () => {
    const empty: PublicShopCatalog = { devices: [], accessories: [], services: [] };
    expect(getPublicNavigationCategories(empty)).toEqual({
      deviceTypes: [],
      accessoryTypes: [],
      serviceCategories: [],
      topBrands: [],
      totals: {
        devices: 0,
        accessories: 0,
        services: 0,
        discounted: 0,
      },
    });
  });

  it("emits only non-empty categories/brands sorted by count, trims brands, caps topBrands at 8, and counts discounted items", () => {
    const devices: PublicShopDevice[] = [
      makePublicDevice({ id: "d1", type: "phone", brand: " Apple ", price: 28000, old_price: 32000 }),
      makePublicDevice({ id: "d2", type: "phone", brand: "Apple", price: 30000, old_price: null }),
      makePublicDevice({ id: "d3", type: "laptop", brand: "Apple", price: 45000, old_price: 45000 }),
      makePublicDevice({ id: "d4", type: "phone", brand: "Samsung", price: 22000, old_price: 25000 }),
      makePublicDevice({ id: "d5", type: "tablet", brand: "   ", price: 15000, old_price: null }),
      makePublicDevice({ id: "d6", type: "phone", brand: null, price: 12000, old_price: null }),
      makePublicDevice({ id: "d7", type: "phone", brand: "Google", price: 18000 }),
      makePublicDevice({ id: "d8", type: "phone", brand: "Xiaomi", price: 11000 }),
      makePublicDevice({ id: "d9", type: "laptop", brand: "Lenovo", price: 21000 }),
      makePublicDevice({ id: "d10", type: "laptop", brand: "Dell", price: 23000 }),
      makePublicDevice({ id: "d11", type: "laptop", brand: "Asus", price: 24000 }),
      makePublicDevice({ id: "d12", type: "phone", brand: "OnePlus", price: 19000 }),
      makePublicDevice({ id: "d13", type: "phone", brand: "Sony", price: 20000 }),
    ];

    const accessories: PublicShopAccessory[] = [
      makePublicAccessory({ id: "a1", type: "case", price: 400, old_price: 600 }),
      makePublicAccessory({ id: "a2", type: "case", price: 500, old_price: null }),
      makePublicAccessory({ id: "a3", type: "charger", price: 900, old_price: 800 }),
    ];

    const services: PublicShopService[] = [
      makePublicService({ id: "s1", category: "cleaning" }),
      makePublicService({ id: "s2", category: "cleaning" }),
      makePublicService({ id: "s3", category: "diagnostics" }),
    ];

    const nav = getPublicNavigationCategories({ devices, accessories, services });

    expect(nav.deviceTypes).toEqual([
      {
        key: "phone",
        label: "Телефон",
        count: 8,
        href: "/shop/catalog?deviceType=phone",
      },
      {
        key: "laptop",
        label: "Ноутбук",
        count: 4,
        href: "/shop/catalog?deviceType=laptop",
      },
      {
        key: "tablet",
        label: "Планшет",
        count: 1,
        href: "/shop/catalog?deviceType=tablet",
      },
    ]);

    expect(nav.accessoryTypes).toEqual([
      {
        key: "case",
        label: "Чохол",
        count: 2,
        href: "/shop/accessories?accType=case",
      },
      {
        key: "charger",
        label: "Зарядний пристрій",
        count: 1,
        href: "/shop/accessories?accType=charger",
      },
    ]);

    expect(nav.serviceCategories).toEqual([
      {
        key: "cleaning",
        label: "Чистка та охолодження",
        count: 2,
        href: "/shop/repair?svcCategory=cleaning",
      },
      {
        key: "diagnostics",
        label: "Діагностика",
        count: 1,
        href: "/shop/repair?svcCategory=diagnostics",
      },
    ]);

    expect(nav.topBrands).toHaveLength(8);
    expect(nav.topBrands[0]).toEqual({
      key: "Apple",
      label: "Apple",
      count: 3,
      href: "/shop/catalog?brand=Apple",
      types: ["phone", "laptop"],
    });
    expect(nav.topBrands.every((b) => b.key.trim().length > 0 && b.count > 0)).toBe(true);

    expect(nav.totals).toEqual({
      devices: 13,
      accessories: 3,
      services: 3,
      discounted: 3,
    });
  });
});
