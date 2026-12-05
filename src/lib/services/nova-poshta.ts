const NP_API_URL = "https://api.novaposhta.ua/v2.0/json/";
const NP_TIMEOUT_MS = 6000;
const MAX_DELIVERY_ADDRESS_LENGTH = 300;

export type TrackingStatus = {
  Number: string;
  Status: string;
  StatusCode: string;
  WarehouseRecipient: string;
  ActualDeliveryDate: string;
  ScheduledDeliveryDate: string;
  CityRecipient: string;
  RecipientAddress: string;
  PhoneSender: string;
  PhoneRecipient: string;
} | null;

export interface NovaPoshtaCity {
  ref: string;
  name: string;
  present: string;
  area: string;
  region: string;
  settlementType: string;
  warehousesCount: number;
}

export type NovaPoshtaWarehouseKind = "branch" | "postomat";

export interface NovaPoshtaWarehouse {
  ref: string;
  number: string;
  description: string;
  shortAddress: string;
  kind: NovaPoshtaWarehouseKind;
  maxWeightKg: number | null;
}

interface NpApiResponse<T> {
  success?: boolean;
  data?: T[];
  errors?: string[];
}

interface NpSettlementAddressRaw {
  Present?: string;
  Warehouses?: number;
  MainDescription?: string;
  Area?: string;
  Region?: string;
  SettlementTypeCode?: string;
  Ref?: string;
  DeliveryCity?: string;
}

interface NpSearchSettlementsDataRaw {
  TotalCount?: number;
  Addresses?: NpSettlementAddressRaw[];
}

interface NpWarehouseRaw {
  Ref?: string;
  Number?: string;
  Description?: string;
  ShortAddress?: string;
  CategoryOfWarehouse?: string;
  TypeOfWarehouse?: string;
  PlaceMaxWeightAllowed?: string;
}

// Статичний список найпопулярніших міст із валідними CityRef (DeliveryCity) Нової Пошти
// для миттєвого вибору без зайвого запиту при фокусі на порожньому полі.
export const POPULAR_NOVA_POSHTA_CITIES: ReadonlyArray<NovaPoshtaCity> = [
  {
    ref: "8d5a980d-391c-11dd-90d9-001a92567626",
    name: "Київ",
    present: "м. Київ",
    area: "Київська",
    region: "",
    settlementType: "м.",
    warehousesCount: 1000,
  },
  {
    ref: "db5c88f5-391c-11dd-90d9-001a92567626",
    name: "Львів",
    present: "м. Львів, Львівська обл.",
    area: "Львівська",
    region: "Львівський",
    settlementType: "м.",
    warehousesCount: 500,
  },
  {
    ref: "db5c88d0-391c-11dd-90d9-001a92567626",
    name: "Одеса",
    present: "м. Одеса, Одеська обл.",
    area: "Одеська",
    region: "Одеський",
    settlementType: "м.",
    warehousesCount: 500,
  },
  {
    ref: "db5c88f0-391c-11dd-90d9-001a92567626",
    name: "Дніпро",
    present: "м. Дніпро, Дніпропетровська обл.",
    area: "Дніпропетровська",
    region: "Дніпровський",
    settlementType: "м.",
    warehousesCount: 500,
  },
  {
    ref: "db5c88e0-391c-11dd-90d9-001a92567626",
    name: "Харків",
    present: "м. Харків, Харківська обл.",
    area: "Харківська",
    region: "Харківський",
    settlementType: "м.",
    warehousesCount: 500,
  },
];

async function callNovaPoshtaApi<T>(
  modelName: string,
  calledMethod: string,
  methodProperties: Record<string, unknown>,
): Promise<T[] | null> {
  const apiKey = process.env.NOVA_POSHTA_API_KEY?.trim();
  if (!apiKey) return null;

  try {
    const response = await fetch(NP_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(NP_TIMEOUT_MS),
      body: JSON.stringify({
        apiKey,
        modelName,
        calledMethod,
        methodProperties,
      }),
    });

    if (!response.ok) return null;

    const json = (await response.json()) as NpApiResponse<T>;
    if (json.success === false || !Array.isArray(json.data)) {
      return null;
    }

    return json.data;
  } catch {
    return null;
  }
}

export async function trackTTN(ttn: string): Promise<TrackingStatus> {
  const data = await callNovaPoshtaApi<NonNullable<TrackingStatus>>(
    "TrackingDocument",
    "getStatusDocuments",
    { Documents: [{ DocumentNumber: ttn }] },
  );
  return data?.[0] ?? null;
}

/**
 * Нормалізує сиру відповідь `Address/searchSettlements` у компактний список міст.
 * Відсіює населені пункти без жодного відділення або без `DeliveryCity` Ref.
 */
export function mapNovaPoshtaCities(
  rawList: ReadonlyArray<NpSettlementAddressRaw>,
): NovaPoshtaCity[] {
  const seen = new Set<string>();
  const result: NovaPoshtaCity[] = [];

  for (const item of rawList) {
    const ref = (item.DeliveryCity ?? "").trim();
    const present = (item.Present ?? "").trim();
    const name = (item.MainDescription ?? present).trim();
    const warehousesCount = Number(item.Warehouses ?? 0);

    if (!ref || !present || warehousesCount <= 0 || seen.has(ref)) {
      continue;
    }

    seen.add(ref);
    result.push({
      ref,
      name,
      present,
      area: (item.Area ?? "").trim(),
      region: (item.Region ?? "").trim(),
      settlementType: (item.SettlementTypeCode ?? "").trim(),
      warehousesCount,
    });
  }

  return result;
}

/**
 * Визначає тип точки видачі Нової Пошти (відділення чи поштомат).
 */
export function resolveWarehouseKind(raw: NpWarehouseRaw): NovaPoshtaWarehouseKind {
  const category = (raw.CategoryOfWarehouse ?? "").toLowerCase();
  const description = (raw.Description ?? "").toLowerCase();
  if (category.includes("postomat") || description.includes("поштомат")) {
    return "postomat";
  }
  return "branch";
}

/**
 * Нормалізує сиру відповідь `Address/getWarehouses`.
 */
export function mapNovaPoshtaWarehouses(
  rawList: ReadonlyArray<NpWarehouseRaw>,
): NovaPoshtaWarehouse[] {
  const seen = new Set<string>();
  const result: NovaPoshtaWarehouse[] = [];

  for (const item of rawList) {
    const ref = (item.Ref ?? "").trim();
    const description = (item.Description ?? "").trim();
    if (!ref || !description || seen.has(ref)) {
      continue;
    }

    seen.add(ref);
    const maxWeightRaw = Number(item.PlaceMaxWeightAllowed ?? 0);

    result.push({
      ref,
      number: (item.Number ?? "").trim(),
      description,
      shortAddress: (item.ShortAddress ?? "").trim(),
      kind: resolveWarehouseKind(item),
      maxWeightKg: Number.isFinite(maxWeightRaw) && maxWeightRaw > 0 ? maxWeightRaw : null,
    });
  }

  return result;
}

/**
 * Шукає населені пункти через API Нової Пошти (`Address.searchSettlements`).
 * Повертає `null`, якщо API-ключ відсутній або сервіс НП не відповів.
 */
export async function searchNovaPoshtaCities(
  query: string,
  limit = 20,
): Promise<NovaPoshtaCity[] | null> {
  const cleanQuery = query.trim();
  if (cleanQuery.length < 2) {
    return [...POPULAR_NOVA_POSHTA_CITIES];
  }

  const data = await callNovaPoshtaApi<NpSearchSettlementsDataRaw>(
    "Address",
    "searchSettlements",
    {
      CityName: cleanQuery,
      Limit: String(Math.min(Math.max(limit, 1), 50)),
      Page: "1",
    },
  );

  if (!data) return null;

  const addresses = data[0]?.Addresses ?? [];
  return mapNovaPoshtaCities(addresses);
}

/**
 * Завантажує відділення та поштомати для обраного `CityRef` (`Address.getWarehouses`).
 * Повертає `null`, якщо API-ключ відсутній або сервіс НП не відповів.
 */
export async function getNovaPoshtaWarehouses(
  cityRef: string,
  query = "",
  limit = 50,
): Promise<NovaPoshtaWarehouse[] | null> {
  const cleanCityRef = cityRef.trim();
  if (!cleanCityRef) return [];

  const methodProperties: Record<string, unknown> = {
    CityRef: cleanCityRef,
    Limit: String(Math.min(Math.max(limit, 1), 150)),
    Page: "1",
  };

  const cleanQuery = query.trim();
  if (cleanQuery.length > 0) {
    methodProperties.FindByString = cleanQuery;
  }

  const data = await callNovaPoshtaApi<NpWarehouseRaw>(
    "Address",
    "getWarehouses",
    methodProperties,
  );

  if (!data) return null;

  return mapNovaPoshtaWarehouses(data);
}

/**
 * Формує єдиний рядок адреси доставки для збереження в замовленні (до 300 символів).
 */
export function formatNovaPoshtaAddress(
  cityPresent: string,
  warehouseDescription: string,
): string {
  const city = cityPresent.trim();
  const warehouse = warehouseDescription.trim();
  if (!city) return warehouse.slice(0, MAX_DELIVERY_ADDRESS_LENGTH);
  if (!warehouse) return city.slice(0, MAX_DELIVERY_ADDRESS_LENGTH);

  const combined = `${city}, ${warehouse}`;
  if (combined.length <= MAX_DELIVERY_ADDRESS_LENGTH) {
    return combined;
  }

  return `${combined.slice(0, MAX_DELIVERY_ADDRESS_LENGTH - 1)}…`;
}
