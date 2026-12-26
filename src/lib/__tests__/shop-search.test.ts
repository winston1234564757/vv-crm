import {publicListing} from "../shop-listing";
import {DEFAULT_SHOP_FILTER_STATE,filterShopDevices} from "../shop-filters";
import { describe, expect, it } from "vitest";
import { searchPublicShopCatalog } from "@/lib/shop-search";
import type {
  PublicShopAccessory,
  PublicShopCatalog,
  PublicShopDevice,
  PublicShopService,
  ShopSearchResultItem,
} from "@/types/shop";

function makeDevice(overrides: Partial<PublicShopDevice> = {}): PublicShopDevice {
  return {
    id: "dev-1",
    type: "phone",
    brand: "Apple",
    model: "iPhone 15 Pro",
    storage: "256GB",
    ram: "8GB",
    cpu: "A17 Pro",
    gpu: null,
    screen_size: '6.1"',
    charging_port: null,
    max_charging_watts: null,
    color: "Natural Titanium",
    battery_health: 96,
    condition_grade: "perfect",
    condition_description: "Ідеальний стан",
    original_box: true,
    accessories_included: "Кабель USB-C",
    warranty_months: 6,
    price: 38500,
    old_price: 41000,
    promo_badge: "Хіт",
    is_featured: true,
    description: "Перевірений пристрій",
    photo_urls: ["https://example.com/iphone15.jpg"],
    status: "in_stock",
    created_at: "2026-11-10T10:00:00Z",
    ...overrides,
  };
}

function makeAccessory(
  overrides: Partial<PublicShopAccessory> = {},
): PublicShopAccessory {
  return {
    id: "acc-1",
    type: "case",
    name: "Силіконовий чохол MagSafe",
    price: 890,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    stock: 5,
    description: "Оригінальний чохол",
    photo_urls: ["https://example.com/case.jpg"],
    compatible_model: "iPhone 15 Pro",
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

function makeService(
  overrides: Partial<PublicShopService> = {},
): PublicShopService {
  return {
    id: "svc-1",
    category: "diagnostics",
    name: "Комплексна діагностика смартфона",
    price: 350,
    duration_minutes: 30,
    warranty_days: 14,
    description: "Повна перевірка всіх модулів",
    photo_urls: [],
    ...overrides,
  };
}

const SAMPLE_CATALOG: PublicShopCatalog = {
  devices: [
    makeDevice(),
    makeDevice({
      id: "dev-2",
      type: "laptop",
      brand: "Apple",
      model: "MacBook Air M2",
      storage: "512GB",
      color: "Midnight",
      price: 34000,
      old_price: null,
      promo_badge: null,
      photo_urls: [],
    }),
    makeDevice({
      id: "dev-3",
      type: "phone",
      brand: "Samsung",
      model: "Galaxy S24 Ultra",
      storage: "512GB",
      color: "Titanium Gray",
      price: 42000,
      old_price: null,
      promo_badge: null,
    }),
  ],
  accessories: [
    makeAccessory(),
    makeAccessory({
      id: "acc-2",
      type: "charger",
      name: "Блок живлення GaN 65W",
      compatible_model: "MacBook Air M2, iPhone 15 Pro",
      stock: 0,
      price: 1250,
      photo_urls: [],
    }),
  ],
  services: [
    makeService(),
    makeService({
      id: "svc-2",
      category: "cleaning",
      name: "Чистка динаміків та роз'ємів",
      price: 500,
      photo_urls: ["https://example.com/clean.jpg"],
    }),
  ],
};

describe("searchPublicShopCatalog", () => {
  it("returns empty array for queries shorter than 2 trimmed characters", () => {
    expect(searchPublicShopCatalog(SAMPLE_CATALOG, "")).toEqual([]);
    expect(searchPublicShopCatalog(SAMPLE_CATALOG, "   ")).toEqual([]);
    expect(searchPublicShopCatalog(SAMPLE_CATALOG, " a ")).toEqual([]);
    expect(searchPublicShopCatalog(SAMPLE_CATALOG, "і")).toEqual([]);
  });

  it("matches across devices (brand, model, storage, color), accessories (name, compatible_model), and services (name, category)", () => {
    // Device by storage + color (multi-token)
    const deviceBySpec = searchPublicShopCatalog(
      SAMPLE_CATALOG,
      "256gb natural",
    );
    expect(deviceBySpec.map((item) => item.id)).toContain("dev-1");

    // Device by brand + model
    const deviceByBrandModel = searchPublicShopCatalog(
      SAMPLE_CATALOG,
      "samsung galaxy",
    );
    expect(deviceByBrandModel[0]?.id).toBe("dev-3");

    // Accessory by name
    const accByName = searchPublicShopCatalog(SAMPLE_CATALOG, "magsafe");
    expect(accByName.map((item) => item.id)).toContain("acc-1");

    // Accessory by compatible_model
    const accByCompat = searchPublicShopCatalog(SAMPLE_CATALOG, "macbook air");
    expect(accByCompat.map((item) => item.id)).toEqual(
      expect.arrayContaining(["dev-2", "acc-2"]),
    );

    // Service by name
    const svcByName = searchPublicShopCatalog(SAMPLE_CATALOG, "динаміків");
    expect(svcByName.map((item) => item.id)).toContain("svc-2");

    // Service by raw category key and Ukrainian category label
    const svcByCategoryKey = searchPublicShopCatalog(
      SAMPLE_CATALOG,
      "diagnostics",
    );
    expect(svcByCategoryKey.map((item) => item.id)).toContain("svc-1");

    const svcByCategoryLabel = searchPublicShopCatalog(
      SAMPLE_CATALOG,
      "чистка",
    );
    expect(svcByCategoryLabel.map((item) => item.id)).toContain("svc-2");
  });

  it("ranks exact and prefix title matches higher than substring and subtitle matches", () => {
    const catalog: PublicShopCatalog = {
      devices: [
        makeDevice({
          id: "dev-sub",
          brand: "Samsung",
          model: "Galaxy A55",
          color: "iPhone Blue",
        }),
        makeDevice({
          id: "dev-prefix",
          brand: "Apple",
          model: "iPhone 15 Pro Max",
        }),
        makeDevice({
          id: "dev-exact",
          brand: "",
          model: "iPhone 15",
        }),
      ],
      accessories: [
        makeAccessory({
          id: "acc-substr",
          name: "Скло захисне для iPhone 15",
          compatible_model: "iPhone 15",
          stock: 4,
        }),
      ],
      services: [],
    };

    const results = searchPublicShopCatalog(catalog, "iPhone 15");
    expect(results.map((r) => r.id)).toEqual([
      "dev-exact",
      "dev-prefix",
      "acc-substr",
    ]);
  });

  it("ranks in-stock accessories ahead of out-of-stock (stock <= 0) accessories", () => {
    const catalog: PublicShopCatalog = {
      devices: [],
      accessories: [
        makeAccessory({
          id: "acc-out",
          name: "Чохол шкіряний",
          stock: 0,
        }),
        makeAccessory({
          id: "acc-in",
          name: "Силіконовий чохол",
          stock: 3,
        }),
      ],
      services: [],
    };

    const results = searchPublicShopCatalog(catalog, "чохол");
    expect(results.map((r) => r.id)).toEqual(["acc-in", "acc-out"]);
    expect(results[0]?.inStock).toBe(true);
    expect(results[1]?.inStock).toBe(false);
  });

  it("limits output to 8 items by default and respects custom limit", () => {
    const manyDevices = Array.from({ length: 12 }, (_, idx) =>
      makeDevice({
        id: `dev-${idx + 1}`,
        brand: "Apple",
        model: `iPhone 15 #${idx + 1}`,
      }),
    );
    const catalog: PublicShopCatalog = {
      devices: manyDevices,
      accessories: [],
      services: [],
    };

    expect(searchPublicShopCatalog(catalog, "iPhone")).toHaveLength(8);
    expect(searchPublicShopCatalog(catalog, "iPhone", 3)).toHaveLength(3);
  });

  it("strictly projects only safe ShopSearchResultItem fields without leaking internal columns", () => {
    const dirtyDevice = {
      ...makeDevice({ id: "dev-safe" }),
      imei: "350000000000001",
      cost_price: 25000,
      notes: "Внутрішня примітка",
      serial_number: "SN-SECRET",
      supplier_id: "sup-1",
    } as PublicShopDevice;

    const dirtyAccessory = {
      ...makeAccessory({ id: "acc-safe" }),
      cost_price: 300,
      notes: "Секретний постачальник",
    } as PublicShopAccessory;

    const catalog: PublicShopCatalog = {
      devices: [dirtyDevice],
      accessories: [dirtyAccessory],
      services: [makeService({ id: "svc-safe" })],
    };

    const results = searchPublicShopCatalog(catalog, "iPhone");
    expect(results.length).toBeGreaterThanOrEqual(2);

    const allowedKeys: ReadonlyArray<keyof ShopSearchResultItem> = [
      "kind",
      "id",
      "title",
      "subtitle",
      "categoryLabel",
      "price",
      "old_price",
      "promo_badge",
      "photo_url",
      "inStock",
      "href",
    ];

    for (const item of results) {
      expect(Object.keys(item).sort()).toEqual([...allowedKeys].sort());
      expect(item).not.toHaveProperty("imei");
      expect(item).not.toHaveProperty("cost_price");
      expect(item).not.toHaveProperty("notes");
      expect(item).not.toHaveProperty("serial_number");
      expect(item).not.toHaveProperty("supplier_id");
    }
  });

  it("builds valid hrefs for devices, accessories, and services", () => {
    const devResult = searchPublicShopCatalog(SAMPLE_CATALOG, "Galaxy S24")[0];
    expect(devResult?.kind).toBe("device");
    expect(devResult?.href).toBe("/shop/device/dev-3");

    const accResult = searchPublicShopCatalog(SAMPLE_CATALOG, "MagSafe")[0];
    expect(accResult?.kind).toBe("accessory");
    expect(accResult?.href).toBe("/shop/accessory/acc-1");

    const svcResult = searchPublicShopCatalog(SAMPLE_CATALOG, "динаміків")[0];
    expect(svcResult?.kind).toBe("service");
    expect(svcResult?.href).toBe("/shop/repair/booking?service=svc-2");
  });
});

describe("listing and autocomplete consistency",()=>{
  const redmi=makeDevice({id:"redmi",brand:"Xiaomi",model:"Redmi Note 12 Pro",storage:"128 GB"});
  const galaxy=makeDevice({id:"sam",brand:"Samsung",model:"Galaxy A54 5G"});
  const devices=[redmi,galaxy];
  it.each([["редмі ноут 12","redmi"],["rn12pro","redmi"],["рн 12 128гб","redmi"],
    ["самсунг а54","sam"],["galaxy A 54","sam"],["Samsung S54",null],["редмі 13",null]])(
    "matches %s in both places",(q,id)=>{
      const expected=id?[id]:[];
      expect(searchPublicShopCatalog({devices,accessories:[],services:[]},q!).map(row=>row.id)).toEqual(expected);
      expect(filterShopDevices(devices,{...DEFAULT_SHOP_FILTER_STATE,q:q!}).map(row=>row.id)).toEqual(expected);
    });
  it("keeps a service in a busy category",()=>{
    const accessories=Array.from({length:10},(_,idx)=>makeAccessory({id:"case"+idx,name:"Redmi "+idx}));
    const services=[makeService({name:"Заміна скла Redmi"})];
    const results=searchPublicShopCatalog({devices,accessories,services},"redmi");
    expect(results).toHaveLength(8);
    expect(new Set(results.map(item=>item.kind))).toEqual(new Set(["device","accessory","service"]));
  });
  it("only restores approved listing URLs",()=>{
    expect(publicListing("//another.example/","q=test")).toBeNull();
    expect(publicListing("/shop/catalog","tab=all&token=private&q=test&view=grid&sort=price_asc"))
      .toBe("/shop/catalog?tab=all&q=test&sort=price_asc&view=grid");
    expect(publicListing("/shop/accessories","returnTo=https://example.com&view=unknown")).toBe("/shop/accessories");
  });
});
