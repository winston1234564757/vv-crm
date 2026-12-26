/**
 * Модель розрахунку орієнтовного діапазону вартості ремонту у майстерні МобіМаркет.
 *
 * Структура каталогу:
 *   Категорія техніки -> Бренд -> Лінійка (серія) -> Конкретна модель
 *
 * Внутрішній розрахунок базується на вартості деталі для кожної окремої моделі,
 * але клієнту завжди показується виключно підсумковий діапазон під ключ
 * (з розкидом ~20% для бюджетних ремонтів і ~10-12% для дорогих) — без розкриття
 * внутрішньої собівартості деталі, доставки чи роботи.
 */

import { REPAIR_MODELS_DATA } from "@/lib/repair-models-data";

export type RepairDeviceCategory = "phone" | "laptop" | "tablet" | "printer";

export type RepairWorkTypeKey =
  | "display"
  | "battery"
  | "charging"
  | "frp_software"
  | "audio_mic_buttons"
  | "moisture_cleaning"
  | "board_repair"
  | "cooling_cleaning"
  | "windows_setup"
  | "ssd_upgrade"
  | "printer_maintenance";

export type PartQualityTier = "standard" | "optimal" | "original";

const INTERNAL_DELIVERY_FEE = 150;
const INTERNAL_WORK_FEE = 1000;
const INTERNAL_BATTERY_WORK_FEE = 700;

export interface RepairWorkTypeSpec {
  key: RepairWorkTypeKey;
  label: string;
  shortLabel: string;
  description: string;
  durationLabel: string;
  requiresPartOrder: boolean;
  warrantyLabel: string;
  deviceCategories: ReadonlyArray<RepairDeviceCategory>;
  serviceCategoryKey: string;
  usesPartQualityTiers: boolean;
  defaultBasePrice: number;
}

type CostKey = `${"battery"|"display"}_${PartQualityTier}`;
export interface RepairExactModel {
  manual?: Partial<Record<CostKey, number>>;
  ranges?: Partial<Record<CostKey, {minPrice:number;maxPrice:number}>>;
  id: string;
  deviceCategory: RepairDeviceCategory;
  brand: string;
  series: string;
  label: string;
  /** Додаткові коди моделі або альтернативні назви (напр. "sm-a546", "a2650"). */
  aliases?: ReadonlyArray<string>;
  /** Закупівельна ціна дисплейного модуля по класах якості: [Стандарт/Copy, Оптимальний/PRC, Оригінал] */
  displayPartCost: readonly [number, number, number];
  /** Закупівельна ціна АКБ: [Стандарт, Посилена/Оригінал] */
  batteryPartCost: readonly [number, number];
  /** Базова ціна під ключ для ремонту роз'єму зарядки / SUB */
  chargingBaseTotal: number;
  /** Базова ціна під ключ для ПЗ / FRP / MDM */
  softwareBaseTotal: number;
}

export const REPAIR_DEVICE_CATEGORIES: ReadonlyArray<{
  key: RepairDeviceCategory;
  label: string;
  subtitle: string;
}> = [
  {
    key: "phone",
    label: "Смартфони",
    subtitle: "iPhone, Samsung, Xiaomi/Redmi/Poco, Infinix, Tecno, Motorola, Realme",
  },
  {
    key: "laptop",
    label: "Ноутбуки, ПК та PS5",
    subtitle: "Asus, Acer, Lenovo, HP, Dell, MacBook, ПК та PlayStation",
  },
  {
    key: "tablet",
    label: "Планшети",
    subtitle: "Apple iPad, Samsung Tab, Lenovo Tab, Oscal Pad",
  },
  {
    key: "printer",
    label: "Принтери та БФП",
    subtitle: "Epson, Canon — чистка СНПЧ, друкуюча головка, подача паперу",
  },
];

export const REPAIR_WORK_TYPES: ReadonlyArray<RepairWorkTypeSpec> = [
  {
    key: "display",
    label: "Заміна дисплейного модуля (екрана)",
    shortLabel: "Заміна дисплея",
    description:
      "Розбитий екран, немає зображення, плями або смуги на матриці, не працює сенсор",
    durationLabel: "40–90 хв*",
    requiresPartOrder: true,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["phone", "tablet"],
    serviceCategoryKey: "display",
    usesPartQualityTiers: true,
    defaultBasePrice: 2100,
  },
  {
    key: "battery",
    label: "Заміна акумулятора (АКБ)",
    shortLabel: "Заміна акумулятора",
    description:
      "Швидко розряджається, вимикається на холоді, здулася батарея або знос нижче 80%",
    durationLabel: "40–60 хв*",
    requiresPartOrder: true,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["phone", "tablet", "laptop"],
    serviceCategoryKey: "battery",
    usesPartQualityTiers: true,
    defaultBasePrice: 1450,
  },
  {
    key: "charging",
    label: "Роз'єм зарядки / нижня плата (SUB)",
    shortLabel: "Роз'єм зарядки",
    description:
      "Не заряджається, відходить кабель, немає швидкої зарядки або пошкоджене гніздо",
    durationLabel: "40–90 хв*",
    requiresPartOrder: true,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["phone", "tablet"],
    serviceCategoryKey: "charging",
    usesPartQualityTiers: false,
    defaultBasePrice: 950,
  },
  {
    key: "frp_software",
    label: "Прошивка / Розблокування FRP / MDM",
    shortLabel: "Прошивка та FRP",
    description:
      "Забули Google-акаунт (FRP) після скидання, зависає на логотипі, програмний збій або MDM",
    durationLabel: "40–120 хв",
    requiresPartOrder: false,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["phone", "tablet"],
    serviceCategoryKey: "software",
    usesPartQualityTiers: false,
    defaultBasePrice: 1100,
  },
  {
    key: "audio_mic_buttons",
    label: "Мікрофон, динамік, кнопки або кришка",
    shortLabel: "Мікрофон / динамік / кнопки",
    description:
      "Співрозмовник не чує, хрипить чи тихий динамік, запала кнопка або розбита задня кришка",
    durationLabel: "40–90 хв*",
    requiresPartOrder: true,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["phone", "tablet"],
    serviceCategoryKey: "other",
    usesPartQualityTiers: false,
    defaultBasePrice: 900,
  },
  {
    key: "moisture_cleaning",
    label: "Чистка після води / усунення перегріву",
    shortLabel: "Чистка після вологи",
    description:
      "Потрапила рідина, окислення коннекторів, сильний нагрів під час роботи або зарядки",
    durationLabel: "2–4 год",
    requiresPartOrder: false,
    warrantyLabel: "Після вологи — за результатом огляду",
    deviceCategories: ["phone", "tablet", "laptop"],
    serviceCategoryKey: "cleaning",
    usesPartQualityTiers: false,
    defaultBasePrice: 1000,
  },
  {
    key: "board_repair",
    label: "Складний ремонт плати / Не вмикається",
    shortLabel: "Ремонт плати (BGA)",
    description:
      "Не вмикається після удару чи стрибка напруги, немає мережі/Wi-Fi, компонентний ремонт плати",
    durationLabel: "1–3 дні",
    requiresPartOrder: false,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["phone", "tablet", "laptop"],
    serviceCategoryKey: "board",
    usesPartQualityTiers: false,
    defaultBasePrice: 2200,
  },
  {
    key: "cooling_cleaning",
    label: "Чистка охолодження + заміна термопасти",
    shortLabel: "Чистка та термопаста",
    description:
      "Шумить кулер, гріється й тротлить в іграх — повна чистка радіаторів і заміна термоінтерфейсу",
    durationLabel: "60–120 хв",
    requiresPartOrder: false,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["laptop"],
    serviceCategoryKey: "cleaning",
    usesPartQualityTiers: false,
    defaultBasePrice: 1350,
  },
  {
    key: "windows_setup",
    label: "Встановлення Windows + драйвери та ПЗ",
    shortLabel: "Windows та програми",
    description:
      "Встановлення Windows 10/11, офіційних драйверів, програм та оптимізація системи",
    durationLabel: "60–90 хв",
    requiresPartOrder: false,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["laptop"],
    serviceCategoryKey: "software",
    usesPartQualityTiers: false,
    defaultBasePrice: 800,
  },
  {
    key: "ssd_upgrade",
    label: "Встановлення SSD / Апгрейд пам'яті",
    shortLabel: "Встановлення SSD / RAM",
    description:
      "Прискорення ноутбука чи ПК шляхом встановлення швидкісного SSD-накопичувача або ОЗП",
    durationLabel: "40–60 хв*",
    requiresPartOrder: true,
    warrantyLabel: "Гарантія до 12 міс",
    deviceCategories: ["laptop"],
    serviceCategoryKey: "setup",
    usesPartQualityTiers: false,
    defaultBasePrice: 2000,
  },
  {
    key: "printer_maintenance",
    label: "Чистка СНПЧ, головки та подача паперу",
    shortLabel: "Ремонт та чистка принтера",
    description:
      "Друкує смугами, не захоплює папір, відсутній колір, прокачка СНПЧ та профілактика",
    durationLabel: "1–2 год",
    requiresPartOrder: false,
    warrantyLabel: "Гарантія 3 міс",
    deviceCategories: ["printer"],
    serviceCategoryKey: "cleaning",
    usesPartQualityTiers: false,
    defaultBasePrice: 850,
  },
];

/**
 * Розширений каталог моделей техніки (320+ моделей з урахуванням варіантів).
 */
export const REPAIR_MODELS: ReadonlyArray<RepairExactModel> = REPAIR_MODELS_DATA;

function roundTo50(value: number): number {
  return Math.round(value / 50) * 50;
}

/**
 * Формує діапазон цін із розкидом 10–20% (чим нижча ціна — тим ширший відсоток розкиду).
 * Завжди повертає два різні значення (`minPrice < maxPrice`).
 */
export function buildAdaptivePriceRange(baseTotal: number): {
  minPrice: number;
  maxPrice: number;
} {
  const safeBase = Math.max(400, baseTotal);
  // Чим менша ціна, тим більший відсоток розкиду: <=1500 -> ~20%, 1500..3500 -> ~15%, >3500 -> ~10-12%
  const spreadPercent =
    safeBase <= 1500 ? 0.2 : safeBase <= 3500 ? 0.15 : 0.11;

  const halfSpread = safeBase * (spreadPercent / 2);
  let minPrice = roundTo50(safeBase - halfSpread);
  let maxPrice = roundTo50(safeBase + halfSpread);

  if (maxPrice <= minPrice) {
    minPrice = roundTo50(safeBase - 50);
    maxPrice = roundTo50(safeBase + 50);
  }

  return { minPrice, maxPrice };
}

export function repairTiming(keys: readonly string[]) {
  const label = keys.length === 1 ? REPAIR_WORK_TYPES.find(work => work.key === keys[0])?.durationLabel : null;
  return {
    duration: label?.replace(/\*$/, "") || "Строк уточнить майстер",
    needsPart: Boolean(label?.endsWith("*")),
    partner: keys.includes("board_repair"),
  };
}

export function getWorkTypeSpec(key: RepairWorkTypeKey): RepairWorkTypeSpec {
  return (
    REPAIR_WORK_TYPES.find((w) => w.key === key) ?? REPAIR_WORK_TYPES[0]
  );
}

const CYRILLIC_TERM_MAP: ReadonlyArray<readonly [RegExp, string]> = [
  [/айфон/g, "iphone"],
  [/самсунг/g, "samsung"],
  [/гелаксі|галаксі/g, "galaxy"],
  [/ксіомі|сяомі|ксяомі|шаомі/g, "xiaomi"],
  [/редмі/g, "redmi"],
  [/поко/g, "poco"],
  [/моторола/g, "motorola"],
  [/мото/g, "moto"],
  [/піксель|піксел/g, "pixel"],
  [/макбук/g, "macbook"],
  [/айпад/g, "ipad"],
  [/ванплас|ван плюс/g, "oneplus"],
  [/насінг|назінг/g, "nothing"],
  [/інфінікс/g, "infinix"],
  [/текно/g, "tecno"],
  [/ріалмі|реалмі/g, "realme"],
  [/оппо/g, "oppo"],
  [/віво/g, "vivo"],
  [/хонор/g, "honor"],
  [/хуавей/g, "huawei"],
  [/епсон/g, "epson"],
  [/кенон/g, "canon"],
  [/леново/g, "lenovo"],
  [/асус/g, "asus"],
  [/ейсер/g, "acer"],
  [/плейстейшн|пс5/g, "ps5"],
  [/пс4/g, "ps4"],
  [/про/g, "pro"],
  [/макс/g, "max"],
  [/міні/g, "mini"],
  [/ультра/g, "ultra"],
  [/плюс/g, "plus"],
  [/ноут/g, "note"],
];

/**
 * Нормалізує пошуковий рядок моделі: переводить кириличні назви у латиницю,
 * прибирає зайві символи та розклеює злиті модифікатори ("14pro" -> "14 pro").
 */
export function normalizeRepairQuery(raw: string): string {
  let q = raw.toLowerCase().trim();
  if (!q) return "";

  for (const [pattern, replacement] of CYRILLIC_TERM_MAP) {
    q = q.replace(pattern, replacement);
  }

  q = q
    .replace(/(\d)(pro|max|mini|ultra|plus|fe|lite|neo|gt)/g, "$1 $2")
    .replace(/(pro)(max)/g, "$1 $2")
    .replace(/[^\p{L}\p{N}\s+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  return q;
}

function getModelSearchableText(model: RepairExactModel): string {
  const aliases = model.aliases?.join(" ") ?? "";
  return `${model.label} ${model.brand} ${model.series} ${aliases}`.toLowerCase();
}

const KNOWN_BRAND_TOKENS = [
  "iphone",
  "samsung",
  "galaxy",
  "xiaomi",
  "redmi",
  "poco",
  "pixel",
  "oneplus",
  "nothing",
  "motorola",
  "moto",
  "infinix",
  "tecno",
  "realme",
  "oppo",
  "vivo",
  "honor",
  "huawei",
  "zte",
  "macbook",
  "ipad",
  "asus",
  "acer",
  "lenovo",
  "dell",
  "epson",
  "canon",
] as const;

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasTokenMatch(text: string, tok: string): boolean {
  if (/\d/.test(tok)) {
    const boundary = new RegExp(`(?<![a-z0-9])${escapeRegExp(tok)}(?![a-z0-9])`, "i");
    return boundary.test(text);
  }
  return text.includes(tok);
}

function scoreModelMatch(
  model: RepairExactModel,
  normalizedQuery: string,
  tokens: ReadonlyArray<string>,
): number {
  const labelLower = model.label.toLowerCase();
  const hay = getModelSearchableText(model);

  // Якщо в запиті явно вказаний бренд — не підсовуємо модель іншого бренду.
  const queryBrands = tokens.filter((t) =>
    (KNOWN_BRAND_TOKENS as ReadonlyArray<string>).includes(t),
  );
  if (queryBrands.length > 0 && !queryBrands.some((b) => hay.includes(b))) {
    return 0;
  }

  const identifierTokens = tokens.filter((t) => /\d/.test(t));

  // Якщо користувач ввів конкретний номер моделі (напр. "17", "a54", "s26"),
  // не можна підсовувати іншу модель лише через спільне слово "iphone" чи "samsung".
  if (identifierTokens.length > 0) {
    const matchesAnyIdentifier = identifierTokens.some((tok) =>
      hasTokenMatch(hay, tok),
    );
    if (!matchesAnyIdentifier) return 0;
  }

  let score = 0;
  if (labelLower === normalizedQuery) score += 100;
  else if (labelLower.includes(normalizedQuery)) score += 40;
  else if (model.aliases?.some((a) => a.toLowerCase() === normalizedQuery)) score += 90;
  else if (model.aliases?.some((a) => a.toLowerCase().includes(normalizedQuery))) score += 35;

  let matchedTokens = 0;
  for (const tok of tokens) {
    if (hasTokenMatch(labelLower, tok)) {
      matchedTokens += 1;
      score += /\d/.test(tok) ? 14 : 6;
    } else if (hasTokenMatch(hay, tok)) {
      matchedTokens += 1;
      score += /\d/.test(tok) ? 10 : 3;
    }
  }

  if (matchedTokens === 0) return 0;
  if (matchedTokens === tokens.length) score += 20;

  return score;
}

/**
 * Шукає релевантні моделі в обраній категорії техніки (з урахуванням синонімів і кодів моделей).
 */
export function searchRepairModels(
  query: string,
  deviceCategory: RepairDeviceCategory,
  models = REPAIR_MODELS,
): ReadonlyArray<RepairExactModel> {
  const pool = models.filter((m) => m.deviceCategory === deviceCategory);
  const normalized = normalizeRepairQuery(query);
  if (normalized.length === 0) return pool;

  const tokens = normalized.split(/\s+/).filter((t) => t.length >= 1);
  if (tokens.length === 0) return pool;

  return pool
    .map((m) => ({ m, score: scoreModelMatch(m, normalized, tokens) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.m);
}

/**
 * Знаходить найбільш підходящу модель (за ID, рядком пошуку або брендом).
 */
export function resolveExactModel(options: {
  models?: readonly RepairExactModel[];
  deviceCategory: RepairDeviceCategory;
  brand?: string;
  series?: string;
  modelQuery?: string;
  modelId?: string;
}): RepairExactModel | null {
  const pool = (options.models ?? REPAIR_MODELS).filter(
    (m) => m.deviceCategory === options.deviceCategory,
  );
  if (pool.length === 0) return null;

  if (options.modelId) {
    const exact = pool.find((m) => m.id === options.modelId);
    if (exact) return exact;
  }

  const normalized = normalizeRepairQuery(options.modelQuery ?? "");
  if (normalized.length >= 2) {
    const matches = searchRepairModels(normalized, options.deviceCategory, options.models);
    return matches[0] ?? null;
  }

  if (options.series) {
    const bySeries = pool.find((m) => m.series === options.series);
    if (bySeries) return bySeries;
  }

  if (options.brand) {
    const byBrand = pool.find((m) => m.brand === options.brand);
    if (byBrand) return byBrand;
  }

  return null;
}

interface FallbackClassProfile {
  displayPartCost: readonly [number, number, number];
  batteryPartCost: readonly [number, number];
  chargingBaseTotal: number;
  softwareBaseTotal: number;
}

/** Unrounded components of the workshop estimate. Delivery is always separate. */
export function repairPartCosts(
  profile: Pick<RepairExactModel, "displayPartCost" | "batteryPartCost" | "manual">,
  kind: "display" | "battery",
  quality: PartQualityTier,
) {
  const [standard, enhanced] = profile.batteryPartCost;
  const tiers = kind === "display" ? profile.displayPartCost :
    [standard, Math.round((standard + enhanced) / 2), enhanced];
  const part = profile.manual ? profile.manual[`${kind}_${quality}`] : tiers[quality === "standard" ? 0 : quality === "optimal" ? 1 : 2];
  if (!part || part<=0 || (!profile.manual && tiers[0]<=0)) return null;
  const work = kind === "display"
    ? INTERNAL_WORK_FEE + (part >= 4500 ? 450 : part >= 2500 ? 200 : 0)
    : INTERNAL_BATTERY_WORK_FEE;
  return {part, work};
}

function resolveFallbackProfile(
  deviceCategory: RepairDeviceCategory,
  normalizedQuery: string,
): FallbackClassProfile {
  if (deviceCategory === "laptop") {
    if (normalizedQuery.includes("macbook") || normalizedQuery.includes("apple")) {
      return {
        displayPartCost: [5200, 8200, 12200],
        batteryPartCost: [1850, 2900],
        chargingBaseTotal: 1750,
        softwareBaseTotal: 1100,
      };
    }
    return {
      displayPartCost: [2400, 3300, 4600],
      batteryPartCost: [1150, 1850],
      chargingBaseTotal: 1150,
      softwareBaseTotal: 800,
    };
  }

  if (deviceCategory === "tablet") {
    if (normalizedQuery.includes("ipad")) {
      return {
        displayPartCost: [2200, 3500, 5600],
        batteryPartCost: [950, 1550],
        chargingBaseTotal: 1350,
        softwareBaseTotal: 1050,
      };
    }
    return {
      displayPartCost: [1450, 2050, 2900],
      batteryPartCost: [700, 1100],
      chargingBaseTotal: 1000,
      softwareBaseTotal: 950,
    };
  }

  // Phone fallback by segment keywords (calibrated to ~46.10 UAH/USD)
  if (
    /ultra|pro max|fold|flip|find x|magic|14 pro|15 pro|16 pro|17|s24|s25|s26|iphone/.test(
      normalizedQuery,
    )
  ) {
    return {
      displayPartCost: [3800, 6200, 9600],
      batteryPartCost: [920, 1450],
      chargingBaseTotal: 1650,
      softwareBaseTotal: 1450,
    };
  }

  if (/pixel|oneplus|nothing|edge|reno|xiaomi|poco|note|galaxy a[357]/.test(normalizedQuery)) {
    return {
      displayPartCost: [1650, 2950, 4250],
      batteryPartCost: [620, 980],
      chargingBaseTotal: 1150,
      softwareBaseTotal: 1250,
    };
  }

  return {
    displayPartCost: [620, 880, 1220],
    batteryPartCost: [440, 680],
    chargingBaseTotal: 880,
    softwareBaseTotal: 1000,
  };
}

export interface PriceEstimateResult {
  workType: RepairWorkTypeKey;
  workLabel: string;
  durationLabel: string;
  warrantyLabel: string;
  minPrice: number;
  maxPrice: number;
  /** true, якщо точної моделі немає в каталозі й оцінка побудована за класом пристрою */
  isFallbackEstimate?: boolean;
}

/**
 * Розраховує діапазон орієнтовної вартості ремонту під ключ для конкретної моделі
 * і класу якості комплектуючої (без розкриття внутрішніх складових ціни).
 */
export function estimateRepairWorkPrice(
  workType: RepairWorkTypeKey,
  options: {
    deviceCategory: RepairDeviceCategory;
    brand?: string;
    series?: string;
    modelQuery?: string;
    modelId?: string;
    partQuality?: PartQualityTier;
    models?: readonly RepairExactModel[];
  },
): PriceEstimateResult {
  const spec = getWorkTypeSpec(workType);
  const model = resolveExactModel(options);
  const quality = options.partQuality ?? "optimal";

  if (workType === "board_repair") {
    return {
      workType,
      workLabel: spec.label,
      durationLabel: spec.durationLabel,
      warrantyLabel: spec.warrantyLabel,
      minPrice: 1500,
      maxPrice: 5000,
    };
  }

  const normalizedQuery = normalizeRepairQuery(options.modelQuery ?? "");
  let isFallback = !model && normalizedQuery.length >= 2;
  const profile: FallbackClassProfile | null =
    model ?? (isFallback ? resolveFallbackProfile(options.deviceCategory, normalizedQuery) : null);

  let baseTotal = spec.defaultBasePrice;

  if ((workType === "display" || workType === "battery") && profile) {
    const range = model?.ranges?.[`${workType}_${quality}`];
    if (range) return {workType,workLabel:spec.label,durationLabel:spec.durationLabel,warrantyLabel:spec.warrantyLabel,...range,isFallbackEstimate:false};
    const costs = repairPartCosts(profile, workType, quality);
    if (!costs) isFallback = true;
    if (costs) baseTotal = costs.part + INTERNAL_DELIVERY_FEE + costs.work;
  } else if (workType === "charging" && profile && profile.chargingBaseTotal > 0) {
    baseTotal = profile.chargingBaseTotal;
  } else if (
    workType === "frp_software" &&
    profile &&
    profile.softwareBaseTotal > 0
  ) {
    baseTotal = profile.softwareBaseTotal;
  }

  const { minPrice, maxPrice } = buildAdaptivePriceRange(baseTotal);

  return {
    workType,
    workLabel: spec.label,
    durationLabel: spec.durationLabel,
    warrantyLabel: spec.warrantyLabel,
    minPrice,
    maxPrice,
    isFallbackEstimate: isFallback,
  };
}
