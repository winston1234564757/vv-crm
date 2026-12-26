import {matchesAccessoryVariant, matchesShopQuery as matchesSearchQuery} from "./shop-query";
import { compatibilityModels, matchesListedModel } from "./shop-models";
import {
  extractFullAccessorySpecs,
  formatMarketingAccessoryName,
} from "@/lib/accessories-specs";
import {
  accessoryType,
  deviceCondition, labelOf, serviceCategory,
  deviceType,
  type LabelMap,
} from "@/lib/domain-labels";
import type {
  PublicShopAccessory,
  PublicShopCatalog,
  PublicShopDevice,
  PublicShopService,
  ShopDeviceCondition,
} from "@/types/shop";

export type ShopTab = "all" | "devices" | "accessories" | "services";
export type DeviceSortOrder = "newest" | "price_asc" | "price_desc";

export interface ShopFilterState {
  tab: ShopTab;
  q: string;
  brand: string;
  deviceType: string;
  condition: string;
  storage: string;
  ram: string;
  minPrice: string;
  maxPrice: string;
  sort: DeviceSortOrder;
  accType: string;
  accBrand: string;
  compat: string;
  compatBrand: string;
  connectorIn: string;
  connectorOut: string;
  portsCount: string;
  powerTier: string;
  capacityMah: string;
  cableLength: string;
  chargerKit: string;
  inStockOnly: boolean;
  onlyDiscounted: boolean;
  minWatts: string;
  svcCategory: string;
}

export interface ShopFacets {
  brands: string[];
  deviceTypes: string[];
  conditions: ShopDeviceCondition[];
  storages: string[];
  rams: string[];
  accessoryTypes: string[];
  accessoryBrands: string[];
  connectorIns: string[];
  connectorOuts: string[];
  portsCounts: number[];
  powerWattsList: number[];
  capacitiesMah: number[];
  cableLengths: string[];
  compatBrands: string[];
  compatModels: string[];
  serviceCategories: string[];
}

export const DEFAULT_SHOP_FILTER_STATE: ShopFilterState = {
  tab: "all",
  q: "",
  brand: "",
  deviceType: "",
  condition: "",
  storage: "",
  ram: "",
  minPrice: "",
  maxPrice: "",
  sort: "newest",
  accType: "",
  accBrand: "",
  compat: "",
  compatBrand: "",
  connectorIn: "",
  connectorOut: "",
  portsCount: "",
  powerTier: "",
  capacityMah: "",
  cableLength: "",
  chargerKit: "",
  inStockOnly: false,
  onlyDiscounted: false,
  minWatts: "",
  svcCategory: "",
};

const VALID_TABS: ReadonlySet<ShopTab> = new Set([
  "all",
  "devices",
  "accessories",
  "services",
]);

const VALID_SORTS: ReadonlySet<DeviceSortOrder> = new Set([
  "newest",
  "price_asc",
  "price_desc",
]);

function isShopTab(value: string): value is ShopTab {
  return VALID_TABS.has(value as ShopTab);
}

function isDeviceSortOrder(value: string): value is DeviceSortOrder {
  return VALID_SORTS.has(value as DeviceSortOrder);
}

type SearchParamsInput =
  | URLSearchParams
  | Readonly<Record<string, string | string[] | undefined>>;

function isURLSearchParams(input: SearchParamsInput): input is URLSearchParams {
  return (
    input instanceof URLSearchParams ||
    typeof (input as { get?: unknown }).get === "function"
  );
}

function readParam(searchParams: SearchParamsInput, key: string): string {
  if (isURLSearchParams(searchParams)) {
    return searchParams.get(key) ?? "";
  }
  const raw = searchParams[key];
  if (Array.isArray(raw)) {
    return raw[0] ?? "";
  }
  return raw ?? "";
}

export function formatCapacity(input?: string | null) {
  const value = input?.trim() ?? "";
  if (/^\d+$/.test(value)) return value + " GB";
  const match = /^(\d+)\s*(gb|гб|tb|тб|mb|мб)$/iu.exec(value);
  if (!match) return value;
  const unit = match[2].toUpperCase().replace("ГБ", "GB").replace("ТБ", "TB").replace("МБ", "MB");
  return match[1] + " " + unit;
}

/** Parses URL query parameters into a validated `ShopFilterState`. */
export function parseShopFilterState(
  searchParams: SearchParamsInput,
): ShopFilterState {
  const rawTab = readParam(searchParams, "tab");
  const rawSort = readParam(searchParams, "sort");
  const rawInStockOnly = readParam(searchParams, "inStockOnly");
  const rawSale = readParam(searchParams, "sale");

  return {
    tab: isShopTab(rawTab) ? rawTab : DEFAULT_SHOP_FILTER_STATE.tab,
    q: readParam(searchParams, "q"),
    brand: readParam(searchParams, "brand"),
    deviceType: readParam(searchParams, "deviceType"),
    condition: readParam(searchParams, "condition"),
    storage: formatCapacity(readParam(searchParams, "storage")),
    ram: formatCapacity(readParam(searchParams, "ram")),
    minPrice: readParam(searchParams, "minPrice"),
    maxPrice: readParam(searchParams, "maxPrice"),
    sort: isDeviceSortOrder(rawSort) ? rawSort : DEFAULT_SHOP_FILTER_STATE.sort,
    accType: readParam(searchParams, "accType"),
    accBrand: readParam(searchParams, "accBrand"),
    compat: readParam(searchParams, "compat"),
    compatBrand: readParam(searchParams, "compatBrand"),
    connectorIn: readParam(searchParams, "connectorIn"),
    connectorOut: readParam(searchParams, "connectorOut"),
    portsCount: readParam(searchParams, "portsCount"),
    powerTier: readParam(searchParams, "powerTier"),
    capacityMah: readParam(searchParams, "capacityMah"),
    cableLength: readParam(searchParams, "cableLength"),
    chargerKit: readParam(searchParams, "chargerKit"),
    inStockOnly: rawInStockOnly === "1" || rawInStockOnly === "true",
    onlyDiscounted: rawSale === "1" || rawSale === "true",
    minWatts: readParam(searchParams, "minWatts"),
    svcCategory: readParam(searchParams, "svcCategory"),
  };
}

/** Serializes `ShopFilterState` into clean `URLSearchParams`, omitting default/empty values. */
export function serializeShopFilterState(
  state: ShopFilterState,
  defaultTab: ShopTab = DEFAULT_SHOP_FILTER_STATE.tab,
): URLSearchParams {
  const params = new URLSearchParams();

  if (state.tab !== defaultTab) {
    params.set("tab", state.tab);
  }
  const q = state.q.trim();
  if (q !== "") {
    params.set("q", q);
  }
  if (state.brand !== "") {
    params.set("brand", state.brand);
  }
  if (state.deviceType !== "") {
    params.set("deviceType", state.deviceType);
  }
  if (state.condition !== "") {
    params.set("condition", state.condition);
  }
  if ((state.storage ?? "") !== "") {
    params.set("storage", formatCapacity(state.storage));
  }
  if ((state.ram ?? "") !== "") {
    params.set("ram", formatCapacity(state.ram));
  }
  const minPrice = state.minPrice.trim();
  if (minPrice !== "") {
    params.set("minPrice", minPrice);
  }
  const maxPrice = state.maxPrice.trim();
  if (maxPrice !== "") {
    params.set("maxPrice", maxPrice);
  }
  if (state.sort !== DEFAULT_SHOP_FILTER_STATE.sort) {
    params.set("sort", state.sort);
  }
  if (state.accType !== "") {
    params.set("accType", state.accType);
  }
  if ((state.accBrand ?? "") !== "") {
    params.set("accBrand", state.accBrand);
  }
  const compat = state.compat.trim();
  if (compat !== "") {
    params.set("compat", compat);
  }
  if ((state.compatBrand ?? "") !== "") {
    params.set("compatBrand", state.compatBrand);
  }
  if ((state.connectorIn ?? "") !== "") {
    params.set("connectorIn", state.connectorIn);
  }
  if ((state.connectorOut ?? "") !== "") {
    params.set("connectorOut", state.connectorOut);
  }
  if ((state.portsCount ?? "") !== "") {
    params.set("portsCount", state.portsCount);
  }
  if ((state.powerTier ?? "") !== "") {
    params.set("powerTier", state.powerTier);
  }
  if ((state.capacityMah ?? "") !== "") {
    params.set("capacityMah", state.capacityMah);
  }
  if ((state.cableLength ?? "") !== "") {
    params.set("cableLength", state.cableLength);
  }
  if ((state.chargerKit ?? "") !== "") {
    params.set("chargerKit", state.chargerKit);
  }
  if (state.inStockOnly) {
    params.set("inStockOnly", "1");
  }
  if (state.onlyDiscounted) {
    params.set("sale", "1");
  }
  const minWatts = state.minWatts.trim();
  if (minWatts !== "") {
    params.set("minWatts", minWatts);
  }
  if (state.svcCategory !== "") {
    params.set("svcCategory", state.svcCategory);
  }

  return params;
}

/** Returns true if any filter beyond `tab` and the default `sort` is active. */
export function hasActiveShopFilters(state: ShopFilterState): boolean {
  return (
    state.q.trim() !== "" ||
    state.brand !== "" ||
    state.deviceType !== "" ||
    state.condition !== "" ||
    (state.storage ?? "") !== "" ||
    (state.ram ?? "") !== "" ||
    state.minPrice.trim() !== "" ||
    state.maxPrice.trim() !== "" ||
    state.sort !== DEFAULT_SHOP_FILTER_STATE.sort ||
    state.accType !== "" ||
    (state.accBrand ?? "") !== "" ||
    state.compat.trim() !== "" ||
    (state.compatBrand ?? "") !== "" ||
    (state.connectorIn ?? "") !== "" ||
    (state.connectorOut ?? "") !== "" ||
    (state.portsCount ?? "") !== "" ||
    (state.powerTier ?? "") !== "" ||
    (state.capacityMah ?? "") !== "" ||
    (state.cableLength ?? "") !== "" ||
    (state.chargerKit ?? "") !== "" ||
    state.inStockOnly ||
    state.onlyDiscounted ||
    state.minWatts.trim() !== "" ||
    state.svcCategory !== ""
  );
}

/** Counts active sheet/attribute filters (excludes `tab`, `q`, and `sort`). */
export function countActiveSheetFilters(state: ShopFilterState): number {
  let count = 0;
  if (state.brand !== "") count += 1;
  if (state.deviceType !== "") count += 1;
  if (state.condition !== "") count += 1;
  if ((state.storage ?? "") !== "") count += 1;
  if ((state.ram ?? "") !== "") count += 1;
  if (state.minPrice.trim() !== "" || state.maxPrice.trim() !== "") count += 1;
  if (state.accType !== "") count += 1;
  if ((state.accBrand ?? "") !== "") count += 1;
  if (state.compat.trim() !== "") count += 1;
  if ((state.compatBrand ?? "") !== "") count += 1;
  if ((state.connectorIn ?? "") !== "") count += 1;
  if ((state.connectorOut ?? "") !== "") count += 1;
  if ((state.portsCount ?? "") !== "") count += 1;
  if ((state.powerTier ?? "") !== "") count += 1;
  if ((state.capacityMah ?? "") !== "") count += 1;
  if ((state.cableLength ?? "") !== "") count += 1;
  if ((state.chargerKit ?? "") !== "") count += 1;
  if (state.inStockOnly) count += 1;
  if (state.onlyDiscounted) count += 1;
  if (state.minWatts.trim() !== "") count += 1;
  if (state.svcCategory !== "") count += 1;
  return count;
}

function parseOptionalNumber(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function hasActiveDiscount(price: number, oldPrice: number | null): boolean {
  return oldPrice !== null && oldPrice > price;
}

function matchesPriceRange(
  price: number,
  minPrice: number | null,
  maxPrice: number | null,
): boolean {
  if (minPrice !== null && price < minPrice) return false;
  if (maxPrice !== null && price > maxPrice) return false;
  return true;
}


function compareCreatedAtDesc(a: string, b: string): number {
  const timeA = Date.parse(a);
  const timeB = Date.parse(b);
  if (Number.isNaN(timeA) && Number.isNaN(timeB)) {
    return b.localeCompare(a);
  }
  if (Number.isNaN(timeA)) return 1;
  if (Number.isNaN(timeB)) return -1;
  return timeB - timeA;
}

/** Filters and sorts public shop devices according to the active filter state. */
export function filterShopDevices(
  devices: ReadonlyArray<PublicShopDevice>,
  state: ShopFilterState,
): PublicShopDevice[] {
  const query = state.q.trim().toLowerCase();
  const minPrice = parseOptionalNumber(state.minPrice);
  const maxPrice = parseOptionalNumber(state.maxPrice);
  const storageFilter = formatCapacity(state.storage);
  const ramFilter = formatCapacity(state.ram);

  const filtered = devices.filter((device) => {
    const fullName = [device.brand, device.model].filter(Boolean).join(" ");
    if (
      !matchesSearchQuery(query, [
        fullName, labelOf(deviceType,device.type).label,
        device.brand,
        device.model,
        device.storage,
        device.ram,
        device.color,
        device.description,
      ])
    ) {
      return false;
    }
    if (state.brand !== "" && device.brand !== state.brand) return false;
    if (state.deviceType !== "" && device.type !== state.deviceType) return false;
    if (state.condition !== "" && device.condition_grade !== state.condition) {
      return false;
    }
    if (storageFilter !== "" && formatCapacity(device.storage) !== storageFilter) return false;
    if (ramFilter !== "" && formatCapacity(device.ram) !== ramFilter) return false;
    if (
      state.onlyDiscounted &&
      !hasActiveDiscount(device.price, device.old_price)
    ) {
      return false;
    }
    return matchesPriceRange(device.price, minPrice, maxPrice);
  });

  return filtered.sort((a, b) => {
    if (state.sort === "price_asc") {
      return a.price - b.price || compareCreatedAtDesc(a.created_at, b.created_at);
    }
    if (state.sort === "price_desc") {
      return b.price - a.price || compareCreatedAtDesc(a.created_at, b.created_at);
    }
    return compareCreatedAtDesc(a.created_at, b.created_at);
  });
}

function matchesPowerTier(watts: number | null, tier: string): boolean {
  if (!tier) return true;
  if (watts === null || watts <= 0) return false;
  switch (tier) {
    case "up_to_18":
      return watts <= 18;
    case "20_30":
      return watts >= 20 && watts <= 30;
    case "33_65":
      return watts >= 33 && watts <= 65;
    case "67_plus":
      return watts >= 67;
    default: {
      const exact = Number(tier);
      return Number.isFinite(exact) ? watts === exact : true;
    }
  }
}

/** Filters and sorts public shop accessories according to the active filter state. */
export function filterShopAccessories(
  accessories: ReadonlyArray<PublicShopAccessory>,
  state: ShopFilterState,
): PublicShopAccessory[] {
  const query = state.q.trim().toLowerCase();
  const compatQuery = state.compat.trim().toLowerCase();
  const minPrice = parseOptionalNumber(state.minPrice);
  const maxPrice = parseOptionalNumber(state.maxPrice);
  const minWatts = parseOptionalNumber(state.minWatts);

  const accBrand = (state.accBrand ?? "").trim();
  const compatBrand = (state.compatBrand ?? "").trim();
  const connectorIn = (state.connectorIn ?? "").trim();
  const connectorOut = (state.connectorOut ?? "").trim();
  const portsCount = parseOptionalNumber(state.portsCount);
  const powerTier = (state.powerTier ?? "").trim();
  const capacityMah = parseOptionalNumber(state.capacityMah);
  const cableLength = (state.cableLength ?? "").trim();
  const chargerKit = (state.chargerKit ?? "").trim();

  const filtered = accessories.filter((accessory) => {
    const specs = extractFullAccessorySpecs(accessory);
    const marketingName = formatMarketingAccessoryName(accessory);

    if (chargerKit === "kit" && !specs.is_kit) return false;
    if (chargerKit === "block_only" && (accessory.type !== "charger" || specs.is_kit)) {
      return false;
    }

    if (
      !matchesSearchQuery(query, [
        accessory.name, labelOf(accessoryType,accessory.type).label,
        marketingName,
        specs.power_watts ? specs.power_watts + " Вт" : "",
        accessory.compatible_model,
        specs.compat_model,
        specs.brand,
        accessory.description,
        accessory.connector_in,
        accessory.connector_out,
        specs.connector_in,
        specs.connector_out,
      ])
    ) {
      return false;
    }
    if ((accessory.type === "screen_protector" || accessory.type === "case") &&
      !matchesAccessoryVariant(query, accessory.compatible_model || specs.compat_model)) return false;
    if (state.accType !== "" && accessory.type !== state.accType) return false;
    if (accBrand !== "" && specs.brand !== accBrand) return false;
    if (compatBrand !== "" && specs.compat_brand !== compatBrand) return false;
    if (compatQuery !== "") {
      const hayCompat = [
        accessory.compatible_model ?? "",
        specs.compat_model ?? "",
        accessory.name,
      ]
        .join(" ")
        .toLowerCase();
      const exact = (accessory.type === "case" || accessory.type === "screen_protector") && /\d/.test(compatQuery);
      if (exact ? !compatibilityModels(compatQuery).some(model => matchesListedModel(model, accessory.compatible_model)) : !hayCompat.includes(compatQuery)) {
        return false;
      }
    }
    if (connectorIn !== "" && specs.connector_in !== connectorIn && accessory.connector_in !== connectorIn) {
      return false;
    }
    if (connectorOut !== "" && specs.connector_out !== connectorOut && accessory.connector_out !== connectorOut) {
      return false;
    }
    if (portsCount !== null) {
      const itemPorts = specs.ports_count;
      if (portsCount >= 4) {
        if (itemPorts === null || itemPorts < 4) return false;
      } else if (itemPorts !== portsCount) {
        return false;
      }
    }
    if (powerTier !== "" && !matchesPowerTier(specs.power_watts, powerTier)) {
      return false;
    }
    if (capacityMah !== null) {
      const itemCap = specs.capacity_mah;
      if (capacityMah >= 30000) {
        if (itemCap === null || itemCap < 30000) return false;
      } else if (itemCap !== capacityMah) {
        return false;
      }
    }
    if (cableLength !== "" && specs.cable_length !== cableLength) {
      return false;
    }
    if (state.inStockOnly && accessory.stock <= 0) return false;
    if (
      state.onlyDiscounted &&
      !hasActiveDiscount(accessory.price, accessory.old_price)
    ) {
      return false;
    }
    if (
      minWatts !== null &&
      (specs.power_watts === null || specs.power_watts < minWatts)
    ) {
      return false;
    }
    return matchesPriceRange(accessory.price, minPrice, maxPrice);
  });

  return filtered.sort((a, b) => {
    if (state.sort === "price_asc") {
      return a.price - b.price;
    }
    if (state.sort === "price_desc") {
      return b.price - a.price;
    }
    const aInStock = a.stock > 0 ? 1 : 0;
    const bInStock = b.stock > 0 ? 1 : 0;
    return bInStock - aInStock;
  });
}

/** Filters public shop services according to the active filter state. */
export function filterShopServices(
  services: ReadonlyArray<PublicShopService>,
  state: ShopFilterState,
): PublicShopService[] {
  const query = state.q.trim().toLowerCase();
  const minPrice = parseOptionalNumber(state.minPrice);
  const maxPrice = parseOptionalNumber(state.maxPrice);

  return services.filter((service) => {
    if (!matchesSearchQuery(query, [service.name, service.description, service.category, labelOf(serviceCategory,service.category).label,"ремонт"])) {
      return false;
    }
    if (state.svcCategory !== "" && service.category !== state.svcCategory) {
      return false;
    }
    return matchesPriceRange(service.price, minPrice, maxPrice);
  });
}

function uniqueSortedValues<T extends string>(
  values: ReadonlyArray<T | null | undefined>,
  labelMap?: LabelMap,
): T[] {
  const unique = new Set<T>();
  for (const value of values) {
    if (value && value.trim() !== "") {
      unique.add(value);
    }
  }

  const order = labelMap ? Object.keys(labelMap) : null;
  return Array.from(unique).sort((a, b) => {
    if (order) {
      const idxA = order.indexOf(a);
      const idxB = order.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
    }
    return a.localeCompare(b, "uk-UA", { numeric: true });
  });
}

function uniqueSortedNumbers(values: ReadonlyArray<number | null | undefined>): number[] {
  const unique = new Set<number>();
  for (const v of values) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) {
      unique.add(v);
    }
  }
  return Array.from(unique).sort((a, b) => a - b);
}

const CHARGER_ALLOWED_INS: ReadonlySet<string> = new Set([
  "220V (Мережа)",
  "12-24V (Авто)",
  "MagSafe / Qi",
]);

const CHARGER_ALLOWED_OUTS: ReadonlySet<string> = new Set([
  "Type-C",
  "USB-A",
  "USB-A + Type-C",
  "2×Type-C",
  "USB-A + 2×Type-C",
  "2×USB-A",
]);

const CABLE_ALLOWED_INS: ReadonlySet<string> = new Set([
  "Type-C",
  "USB-A",
  "Lightning",
]);

const CABLE_ALLOWED_OUTS: ReadonlySet<string> = new Set([
  "Type-C",
  "Lightning",
  "Micro-USB",
  "3-в-1",
]);

const POWERBANK_ALLOWED_OUTS: ReadonlySet<string> = new Set([
  "USB-A + Type-C",
  "Type-C + MagSafe",
  "Type-C + MagSafe + Кабель",
  "USB-A + Type-C + Кабелі",
]);

/**
 * Extracts sorted unique facet options from the public shop catalog.
 * When `state` is provided, facets adapt smartly to the selected category (`accType` / `deviceType`)
 * and parent filters (`compatBrand`, `chargerKit`, `brand`), so unrelated options (like AUX in Chargers)
 * never appear.
 */
export function getShopFacets(
  catalog: PublicShopCatalog,
  state?: ShopFilterState,
): ShopFacets {
  const activeDeviceType = state?.deviceType ?? "";
  const activeDeviceBrand = state?.brand ?? "";

  const devicesForBrands =
    activeDeviceType !== ""
      ? catalog.devices.filter((d) => d.type === activeDeviceType)
      : catalog.devices;

  const devicesForSpecs = devicesForBrands.filter(
    (d) => activeDeviceBrand === "" || d.brand === activeDeviceBrand,
  );

  const activeAccType = state?.accType ?? "";
  const activeChargerKit = state?.chargerKit ?? "";
  const activeCompatBrand = state?.compatBrand ?? "";

  const scopedAccessories = catalog.accessories.filter((a) => {
    if (activeAccType !== "" && a.type !== activeAccType) return false;
    if (activeAccType === "charger" && activeChargerKit !== "") {
      const specs = extractFullAccessorySpecs(a);
      if (activeChargerKit === "kit" && !specs.is_kit) return false;
      if (activeChargerKit === "block_only" && specs.is_kit) return false;
    }
    return true;
  });

  const accSpecsList = scopedAccessories.map((a) => ({
    item: a,
    specs: extractFullAccessorySpecs(a),
  }));

  const rawConnectorIns = accSpecsList
    .map(({ item, specs }) => {
      if (item.type === "charger") {
        return specs.connector_in && CHARGER_ALLOWED_INS.has(specs.connector_in)
          ? specs.connector_in
          : null;
      }
      if (item.type === "cable") {
        return specs.connector_in && CABLE_ALLOWED_INS.has(specs.connector_in)
          ? specs.connector_in
          : null;
      }
      if (item.type === "powerbank") {
        return null;
      }
      return specs.connector_in;
    })
    .filter((v): v is string => Boolean(v));

  const rawConnectorOuts = accSpecsList
    .map(({ item, specs }) => {
      if (item.type === "charger") {
        return specs.connector_out && CHARGER_ALLOWED_OUTS.has(specs.connector_out)
          ? specs.connector_out
          : null;
      }
      if (item.type === "cable") {
        return specs.connector_out && CABLE_ALLOWED_OUTS.has(specs.connector_out)
          ? specs.connector_out
          : null;
      }
      if (item.type === "powerbank") {
        return specs.connector_out && POWERBANK_ALLOWED_OUTS.has(specs.connector_out)
          ? specs.connector_out
          : null;
      }
      return specs.connector_out;
    })
    .filter((v): v is string => Boolean(v));

  const compatModelsPool = accSpecsList.filter(({ item, specs }) => {
    if (
      activeAccType === "" &&
      item.type !== "case" &&
      item.type !== "screen_protector"
    ) {
      return false;
    }
    if (activeCompatBrand !== "" && specs.compat_brand !== activeCompatBrand) {
      return false;
    }
    return true;
  });

  return {
    brands: uniqueSortedValues(devicesForBrands.map((d) => d.brand)),
    deviceTypes: uniqueSortedValues(
      catalog.devices.map((d) => d.type),
      deviceType,
    ),
    conditions: uniqueSortedValues(
      devicesForSpecs.map((d) => d.condition_grade),
      deviceCondition,
    ),
    storages: uniqueSortedValues(devicesForSpecs.map((d) => formatCapacity(d.storage))),
    rams: uniqueSortedValues(devicesForSpecs.map((d) => formatCapacity(d.ram))),
    accessoryTypes: uniqueSortedValues(
      catalog.accessories.map((a) => a.type),
      accessoryType,
    ),
    accessoryBrands: uniqueSortedValues(accSpecsList.map(({ specs }) => specs.brand)),
    connectorIns: uniqueSortedValues(rawConnectorIns),
    connectorOuts: uniqueSortedValues(rawConnectorOuts),
    portsCounts: uniqueSortedNumbers(
      accSpecsList.map(({ item, specs }) =>
        item.type === "charger" || item.type === "powerbank"
          ? specs.ports_count
          : null,
      ),
    ),
    powerWattsList: uniqueSortedNumbers(
      accSpecsList.map(({ item, specs }) =>
        item.type === "charger" || item.type === "powerbank" || item.type === "cable"
          ? specs.power_watts
          : null,
      ),
    ),
    capacitiesMah: uniqueSortedNumbers(
      accSpecsList.map(({ item, specs }) =>
        item.type === "powerbank" ? specs.capacity_mah : null,
      ),
    ),
    cableLengths: uniqueSortedValues(
      accSpecsList.map(({ item, specs }) =>
        item.type === "cable" || item.type === "other" ? specs.cable_length : null,
      ),
    ),
    compatBrands: uniqueSortedValues(
      accSpecsList
        .filter(
          ({ item }) =>
            activeAccType !== "" ||
            item.type === "case" ||
            item.type === "screen_protector",
        )
        .map(({ specs }) => specs.compat_brand),
    ),
    compatModels: uniqueSortedValues(
      compatModelsPool.flatMap(({ item }) => compatibilityModels(item.compatible_model)),
    ),
    serviceCategories: uniqueSortedValues(
      catalog.services.map((s) => s.category),
    ),
  };
}
