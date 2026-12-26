import { describe, it, expect } from "vitest";
import {
  extractFullAccessorySpecs,
  formatMarketingAccessoryName,
} from "@/lib/accessories-specs";
import {
  countActiveSheetFilters,
  DEFAULT_SHOP_FILTER_STATE,
  filterShopAccessories,
  filterShopDevices,
  filterShopServices,
  getShopFacets,
  hasActiveShopFilters,
  parseShopFilterState,
  serializeShopFilterState,
  type ShopFilterState,
} from "@/lib/shop-filters";
import type {
  PublicShopAccessory,
  PublicShopCatalog,
  PublicShopDevice,
  PublicShopService,
} from "@/types/shop";

const devices: PublicShopDevice[] = [
  {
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
    battery_health: 98,
    condition_grade: "perfect",
    condition_description: null,
    original_box: true,
    accessories_included: "Кабель USB-C",
    warranty_months: 12,
    price: 38500,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    description: "Ідеальний стан, без подряпин",
    photo_urls: [],
    status: "in_stock",
    created_at: "2026-11-10T10:00:00Z",
  },
  {
    id: "dev-2",
    type: "phone",
    brand: "Samsung",
    model: "Galaxy S24",
    storage: "128GB",
    ram: "8GB",
    cpu: "Snapdragon 8 Gen 3",
    gpu: null,
    screen_size: '6.2"',
    charging_port: null,
    max_charging_watts: null,
    color: "Onyx Black",
    battery_health: 95,
    condition_grade: "good",
    condition_description: "Ледь помітні сліди",
    original_box: false,
    accessories_included: null,
    warranty_months: 6,
    price: 24000,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    description: "Офіційний пристрій з двома SIM",
    photo_urls: [],
    status: "in_stock",
    created_at: "2026-11-14T12:00:00Z",
  },
  {
    id: "dev-3",
    type: "laptop",
    brand: "Apple",
    model: "MacBook Air M2",
    storage: "512GB",
    ram: "16GB",
    cpu: "Apple M2",
    gpu: "10-core",
    screen_size: '13.6"',
    charging_port: null,
    max_charging_watts: null,
    color: "Midnight",
    battery_health: 91,
    condition_grade: "fair",
    condition_description: "Невелика потертість на кришці",
    original_box: true,
    accessories_included: "MagSafe 3",
    warranty_months: 6,
    price: 34000,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    description: "Легкий ультрабук для роботи",
    photo_urls: [],
    status: "in_stock",
    created_at: "2026-11-12T08:30:00Z",
  },
];

const accessories: PublicShopAccessory[] = [
  {
    id: "acc-1",
    type: "charger",
    name: "Блок живлення GaN 65W",
    price: 1250,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    stock: 0,
    description: "Швидка зарядка PD 3.0",
    photo_urls: [],
    compatible_model: "MacBook Air, iPhone 15 Pro",
    screen_size: null,
    connector_in: "EU Plug",
    connector_out: "2x USB-C, USB-A",
    ports_count: 3,
    power_watts: 65,
    warranty_months: 12,
    status: "in_stock",
  },
  {
    id: "acc-2",
    type: "cable",
    name: "Кабель Baseus Type-C",
    price: 350,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    stock: 7,
    description: "Плетений нейлоновий кабель",
    photo_urls: [],
    compatible_model: "iPhone 15, Galaxy S24",
    screen_size: null,
    connector_in: "USB-C",
    connector_out: "USB-C",
    ports_count: null,
    power_watts: 100,
    warranty_months: 6,
    status: "in_stock",
  },
  {
    id: "acc-3",
    type: "case",
    name: "Чохол MagSafe Clear",
    price: 650,
    old_price: null,
    promo_badge: null,
    is_featured: false,
    stock: 4,
    description: "Прозорий ударостійкий бампер",
    photo_urls: [],
    compatible_model: "iPhone 15 Pro",
    screen_size: null,
    connector_in: null,
    connector_out: null,
    ports_count: null,
    power_watts: null,
    warranty_months: 3,
    status: "in_stock",
  },
];

const services: PublicShopService[] = [
  {
    id: "svc-1",
    category: "Акумулятор",
    name: "Заміна батареї iPhone 15 Pro",
    price: 2200,
    duration_minutes: 45,
    warranty_days: 180,
    description: "Оригінальний елемент живлення без помилок",
    photo_urls: [],
  },
  {
    id: "svc-2",
    category: "Діагностика",
    name: "Комплексна діагностика ноутбука",
    price: 400,
    duration_minutes: 30,
    warranty_days: null,
    description: "Перевірка материнської плати та системи охолодження",
    photo_urls: [],
  },
  {
    id: "svc-3",
    category: "Дисплей",
    name: "Заміна дисплейного модуля Galaxy S24",
    price: 6800,
    duration_minutes: 90,
    warranty_days: 180,
    description: "AMOLED оригінал зі збереженням вологозахисту",
    photo_urls: [],
  },
];

describe("shop-filters URL serialization & parsing", () => {
  it("omits default and empty values when serializing", () => {
    const emptyParams = serializeShopFilterState(DEFAULT_SHOP_FILTER_STATE);
    expect(emptyParams.toString()).toBe("");

    const tabOnlyParams = serializeShopFilterState({
      ...DEFAULT_SHOP_FILTER_STATE,
      tab: "devices",
      q: "   ",
    });
    expect(tabOnlyParams.toString()).toBe("tab=devices");
  });

  it("round-trips a full ShopFilterState through URLSearchParams", () => {
    const state: ShopFilterState = {
      ...DEFAULT_SHOP_FILTER_STATE,
      tab: "accessories",
      q: "USB-C",
      brand: "Apple",
      deviceType: "phone",
      condition: "perfect",
      storage: "256 GB",
      ram: "8 GB",
      minPrice: "500",
      maxPrice: "40000",
      sort: "price_asc",
      accType: "charger",
      accBrand: "Baseus",
      compat: "iPhone 15",
      compatBrand: "iPhone",
      connectorIn: "220V (Мережа)",
      connectorOut: "USB-A + 2×Type-C",
      portsCount: "3",
      powerTier: "65",
      capacityMah: "10000",
      cableLength: "1 м",
      inStockOnly: true,
      onlyDiscounted: true,
      minWatts: "30",
      svcCategory: "Акумулятор",
    };

    const params = serializeShopFilterState(state);
    const parsed = parseShopFilterState(params);
    expect(parsed).toEqual(state);
  });

  it("parses sale=1 and sale=true into onlyDiscounted and round-trips sale=1", () => {
    const parsedOne = parseShopFilterState(new URLSearchParams("sale=1"));
    expect(parsedOne.onlyDiscounted).toBe(true);

    const parsedTrue = parseShopFilterState(new URLSearchParams("sale=true"));
    expect(parsedTrue.onlyDiscounted).toBe(true);

    const parsedEmpty = parseShopFilterState(new URLSearchParams(""));
    expect(parsedEmpty.onlyDiscounted).toBe(false);

    const serializedActive = serializeShopFilterState({
      ...DEFAULT_SHOP_FILTER_STATE,
      onlyDiscounted: true,
    });
    expect(serializedActive.get("sale")).toBe("1");

    const serializedInactive = serializeShopFilterState({
      ...DEFAULT_SHOP_FILTER_STATE,
      onlyDiscounted: false,
    });
    expect(serializedInactive.has("sale")).toBe(false);
  });

  it("parses Next.js Record searchParams including arrays and falls back on invalid tab/sort", () => {
    const parsed = parseShopFilterState({
      tab: ["invalid_tab", "devices"],
      sort: "fastest",
      q: "MacBook",
      inStockOnly: "true",
      minPrice: ["1000", "2000"],
    });

    expect(parsed).toEqual({
      ...DEFAULT_SHOP_FILTER_STATE,
      tab: "all",
      sort: "newest",
      q: "MacBook",
      inStockOnly: true,
      minPrice: "1000",
    });
  });

  it("accepts valid tab and sort values and inStockOnly='1'", () => {
    const parsed = parseShopFilterState(
      new URLSearchParams("tab=services&sort=price_desc&inStockOnly=1"),
    );

    expect(parsed.tab).toBe("services");
    expect(parsed.sort).toBe("price_desc");
    expect(parsed.inStockOnly).toBe(true);
  });
});

describe("filterShopDevices", () => {
  it("sorts by newest (created_at desc) by default without mutating input", () => {
    const snapshot = [...devices];
    const result = filterShopDevices(devices, DEFAULT_SHOP_FILTER_STATE);

    expect(result.map((d) => d.id)).toEqual(["dev-2", "dev-3", "dev-1"]);
    expect(devices).toEqual(snapshot);
  });

  it("sorts by price_asc and price_desc", () => {
    const asc = filterShopDevices(devices, {
      ...DEFAULT_SHOP_FILTER_STATE,
      sort: "price_asc",
    });
    expect(asc.map((d) => d.id)).toEqual(["dev-2", "dev-3", "dev-1"]);

    const desc = filterShopDevices(devices, {
      ...DEFAULT_SHOP_FILTER_STATE,
      sort: "price_desc",
    });
    expect(desc.map((d) => d.id)).toEqual(["dev-1", "dev-3", "dev-2"]);
  });

  it("searches across brand, model, storage, color, and description case-insensitively", () => {
    expect(
      filterShopDevices(devices, { ...DEFAULT_SHOP_FILTER_STATE, q: "titanium" }).map(
        (d) => d.id,
      ),
    ).toEqual(["dev-1"]);

    expect(
      filterShopDevices(devices, { ...DEFAULT_SHOP_FILTER_STATE, q: "512gb" }).map(
        (d) => d.id,
      ),
    ).toEqual(["dev-3"]);

    expect(
      filterShopDevices(devices, { ...DEFAULT_SHOP_FILTER_STATE, q: "двома sim" }).map(
        (d) => d.id,
      ),
    ).toEqual(["dev-2"]);

    expect(
      filterShopDevices(devices, { ...DEFAULT_SHOP_FILTER_STATE, q: "APPLE" }).map(
        (d) => d.id,
      ),
    ).toEqual(["dev-3", "dev-1"]);
  });

  it("filters by brand, deviceType, condition, and price range", () => {
    const byBrandAndType = filterShopDevices(devices, {
      ...DEFAULT_SHOP_FILTER_STATE,
      brand: "Apple",
      deviceType: "laptop",
    });
    expect(byBrandAndType.map((d) => d.id)).toEqual(["dev-3"]);

    const byConditionAndPrice = filterShopDevices(devices, {
      ...DEFAULT_SHOP_FILTER_STATE,
      condition: "good",
      minPrice: "20000",
      maxPrice: "25000",
    });
    expect(byConditionAndPrice.map((d) => d.id)).toEqual(["dev-2"]);
  });

  it("ignores non-numeric minPrice/maxPrice strings gracefully", () => {
    const result = filterShopDevices(devices, {
      ...DEFAULT_SHOP_FILTER_STATE,
      minPrice: "abc",
      maxPrice: "",
    });
    expect(result).toHaveLength(3);
  });

  it("filters only discounted devices when onlyDiscounted is true (excluding null, equal, or lower old_price)", () => {
    const saleDevices: PublicShopDevice[] = [
      { ...devices[0], id: "dev-sale", price: 35000, old_price: 38500 },
      { ...devices[1], id: "dev-same", price: 24000, old_price: 24000 },
      { ...devices[2], id: "dev-lower", price: 34000, old_price: 30000 },
      { ...devices[0], id: "dev-null", price: 38500, old_price: null },
    ];

    const filtered = filterShopDevices(saleDevices, {
      ...DEFAULT_SHOP_FILTER_STATE,
      onlyDiscounted: true,
    });

    expect(filtered.map((d) => d.id)).toEqual(["dev-sale"]);
  });
});

describe("filterShopAccessories", () => {
  it("keeps in-stock accessories first on default sort", () => {
    const result = filterShopAccessories(accessories, DEFAULT_SHOP_FILTER_STATE);
    expect(result.map((a) => a.id)).toEqual(["acc-2", "acc-3", "acc-1"]);
  });

  it("sorts accessories by price_asc and price_desc when selected", () => {
    const asc = filterShopAccessories(accessories, {
      ...DEFAULT_SHOP_FILTER_STATE,
      sort: "price_asc",
    });
    expect(asc.map((a) => a.id)).toEqual(["acc-2", "acc-3", "acc-1"]);

    const desc = filterShopAccessories(accessories, {
      ...DEFAULT_SHOP_FILTER_STATE,
      sort: "price_desc",
    });
    expect(desc.map((a) => a.id)).toEqual(["acc-1", "acc-3", "acc-2"]);
  });

  it("searches across name, compatible_model, description, connector_in, connector_out", () => {
    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        q: "eu plug",
      }).map((a) => a.id),
    ).toEqual(["acc-1"]);

    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        q: "нейлоновий",
      }).map((a) => a.id),
    ).toEqual(["acc-2"]);

    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        q: "iphone 15 pro",
      }).map((a) => a.id),
    ).toEqual(["acc-3", "acc-1"]);
  });

  it("filters by accType, compat substring, inStockOnly, minWatts, and price range", () => {
    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        accType: "case",
      }).map((a) => a.id),
    ).toEqual(["acc-3"]);

    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        compat: "galaxy",
      }).map((a) => a.id),
    ).toEqual(["acc-2"]);

    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        inStockOnly: true,
      }).map((a) => a.id),
    ).toEqual(["acc-2", "acc-3"]);

    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        minWatts: "65",
        inStockOnly: true,
      }).map((a) => a.id),
    ).toEqual(["acc-2"]);

    expect(
      filterShopAccessories(accessories, {
        ...DEFAULT_SHOP_FILTER_STATE,
        minPrice: "400",
        maxPrice: "1000",
      }).map((a) => a.id),
    ).toEqual(["acc-3"]);
  });

  it("filters only discounted accessories when onlyDiscounted is true (excluding null, equal, or lower old_price)", () => {
    const saleAccessories: PublicShopAccessory[] = [
      { ...accessories[0], id: "acc-sale", price: 990, old_price: 1250 },
      { ...accessories[1], id: "acc-same", price: 350, old_price: 350 },
      { ...accessories[2], id: "acc-lower", price: 650, old_price: 500 },
      { ...accessories[1], id: "acc-null", price: 350, old_price: null },
    ];

    const filtered = filterShopAccessories(saleAccessories, {
      ...DEFAULT_SHOP_FILTER_STATE,
      onlyDiscounted: true,
    });

    expect(filtered.map((a) => a.id)).toEqual(["acc-sale"]);
  });
});

describe("filterShopServices", () => {
  it("filters services by search query, category, and price range", () => {
    expect(
      filterShopServices(services, {
        ...DEFAULT_SHOP_FILTER_STATE,
        q: "вологозахисту",
      }).map((s) => s.id),
    ).toEqual(["svc-3"]);

    expect(
      filterShopServices(services, {
        ...DEFAULT_SHOP_FILTER_STATE,
        svcCategory: "Діагностика",
      }).map((s) => s.id),
    ).toEqual(["svc-2"]);

    expect(
      filterShopServices(services, {
        ...DEFAULT_SHOP_FILTER_STATE,
        minPrice: "1000",
        maxPrice: "3000",
      }).map((s) => s.id),
    ).toEqual(["svc-1"]);
  });
});

describe("hasActiveShopFilters & getShopFacets", () => {
  it("ignores tab and default sort, but detects any active filter or non-default sort", () => {
    expect(hasActiveShopFilters(DEFAULT_SHOP_FILTER_STATE)).toBe(false);
    expect(
      hasActiveShopFilters({
        ...DEFAULT_SHOP_FILTER_STATE,
        tab: "accessories",
        q: "   ",
      }),
    ).toBe(false);

    expect(
      hasActiveShopFilters({
        ...DEFAULT_SHOP_FILTER_STATE,
        sort: "price_asc",
      }),
    ).toBe(true);
    expect(
      hasActiveShopFilters({
        ...DEFAULT_SHOP_FILTER_STATE,
        inStockOnly: true,
      }),
    ).toBe(true);
    expect(
      hasActiveShopFilters({
        ...DEFAULT_SHOP_FILTER_STATE,
        onlyDiscounted: true,
      }),
    ).toBe(true);
    expect(
      countActiveSheetFilters({
        ...DEFAULT_SHOP_FILTER_STATE,
        onlyDiscounted: true,
      }),
    ).toBe(1);
    expect(
      hasActiveShopFilters({
        ...DEFAULT_SHOP_FILTER_STATE,
        svcCategory: "Дисплей",
      }),
    ).toBe(true);
  });

  it("groups capacity spellings and matches old links to every equivalent device", () => {
    const entries = ["128GB", "128 GB", "128 гб", "256 GB"].map(storage => ({...devices[0], storage, ram: storage === "128GB" ? "8" : "8гб"}));
    const facets = getShopFacets({devices:entries, accessories:[], services:[]});
    expect(facets.storages).toEqual(["128 GB", "256 GB"]);
    expect(facets.rams).toEqual(["8 GB"]);
    const filters = parseShopFilterState(new URLSearchParams("storage=128GB&ram=8gb"));
    expect(filters.storage).toBe("128 GB");
    expect(filterShopDevices(entries, filters)).toHaveLength(3);
  });

  it("extracts sorted unique facets from the catalog and adapts them to active category state", () => {
    const catalog: PublicShopCatalog = {
      devices,
      accessories,
      services,
    };

    expect(getShopFacets(catalog)).toEqual({
      brands: ["Apple", "Samsung"],
      deviceTypes: ["phone", "laptop"],
      conditions: ["perfect", "good", "fair"],
      storages: ["128 GB", "256 GB", "512 GB"],
      rams: ["8 GB", "16 GB"],
      accessoryTypes: ["case", "charger", "cable"],
      accessoryBrands: ["Baseus"],
      connectorIns: ["220V (Мережа)", "Type-C"],
      connectorOuts: ["Type-C", "USB-A + 2×Type-C"],
      portsCounts: [3],
      powerWattsList: [65, 100],
      capacitiesMah: [],
      cableLengths: [],
      compatBrands: ["iPhone"],
      compatModels: ["iPhone 15 Pro"],
      serviceCategories: ["Акумулятор", "Дисплей", "Діагностика"],
    });

    // When accType="charger" is selected, cable connectors (Type-C input) and 100W cable wattage must NOT leak into charger facets
    const chargerFacets = getShopFacets(catalog, {
      ...DEFAULT_SHOP_FILTER_STATE,
      tab: "accessories",
      accType: "charger",
    });
    expect(chargerFacets.connectorIns).toEqual(["220V (Мережа)"]);
    expect(chargerFacets.connectorOuts).toEqual(["USB-A + 2×Type-C"]);
    expect(chargerFacets.portsCounts).toEqual([3]);
    expect(chargerFacets.powerWattsList).toEqual([65]);
  });

  it("converts warehouse accessory names into clean marketing names and filters by all technical specs", () => {
    expect(
      formatMarketingAccessoryName({
        type: "charger",
        name: "МЗП Hoco C149A Charm PD30W+QC3.0 (1USB-A/1C) Білий (00000070503_1)",
      }),
    ).toBe("Блок живлення Hoco C149A Charm PD30W+QC3.0 (Type-C + USB-A) Білий");

    expect(
      formatMarketingAccessoryName({
        type: "charger",
        name: "МЗП Hoco C102A Force 20W + кабель Type-C to Lightning Білий",
      }),
    ).toBe("Зарядний комплект Hoco C102A Force 20W + кабель Type-C → Lightning Білий");

    expect(
      formatMarketingAccessoryName({
        type: "charger",
        name: "МЗП Hoco N22 25W Type-C to Type-C Чорний",
      }),
    ).toBe("Зарядний комплект Hoco N22 25W + кабель Type-C → Type-C Чорний");

    expect(
      formatMarketingAccessoryName({
        type: "powerbank",
        name: "Портативний ЗП Power Bank Hoco J159 22.5W+PD20W 10000 mAh з БЗП Чорний",
      }),
    ).toBe("Павербанк Hoco J159 22.5W+PD20W 10 000 mAh з MagSafe Чорний");

    expect(
      formatMarketingAccessoryName({
        type: "screen_protector",
        name: "Захисне скло SKLO 5D для Apple iPhone 13/13 Pro/14 (тех.пак) Чорний",
      }),
    ).toBe("Захисне 5D-скло для iPhone 13 / 13 Pro / 14");

    expect(
      formatMarketingAccessoryName({
        type: "cable",
        name: "Кабель Hoco X128 Type-C to Lightning 27W (1m) Black",
      }),
    ).toBe("Кабель Hoco X128 Type-C → Lightning 27W (1 м) Black");

    const pbSpec = extractFullAccessorySpecs({
      type: "powerbank",
      name: "Портативний ЗП Power Bank Hoco J159 22.5W+PD20W 10000 mAh з БЗП",
    });
    expect(pbSpec.brand).toBe("Hoco");
    expect(pbSpec.capacity_mah).toBe(10000);
    expect(pbSpec.power_watts).toBe(22.5);
    expect(pbSpec.connector_out).toBe("Type-C + MagSafe");
  });
});

describe("Вкладка каталогу в URL", () => {
  it.each(["accessories", "devices"] as const)("зберігає активний розділ для %s", (base) => {
    for (const tab of ["all", "accessories", "devices", "services"] as const) {
      const params = serializeShopFilterState({ ...DEFAULT_SHOP_FILTER_STATE, tab, q: "Redmi" }, base);
      expect(params.get("tab") ?? base).toBe(tab);
      expect(params.get("q")).toBe("Redmi");
      expect(params.has("tab")).toBe(tab !== base);
    }
  });
});
