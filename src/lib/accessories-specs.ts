/**
 * Структуровані технічні характеристики для кабелів, зарядних пристроїв та павербанків:
 * - connector_in (Вхід)
 * - connector_out (Вихід / Конфігурація вихідних портів)
 * - ports_count (Кількість портів — для блоків та павербанків)
 * - power_watts (Потужність у Ватах — W)
 * А також розумна нормалізація моделей захисного скла і підрахунок продажів за весь час.
 */

export const CABLE_IN_OPTIONS = [
  "Type-C",
  "USB-A",
  "Lightning",
] as const;

export const CABLE_OUT_OPTIONS = [
  "Type-C",
  "Lightning",
  "Micro-USB",
  "3-в-1",
] as const;

export const CABLE_WATTS_OPTIONS = [12, 18, 20, 27, 30, 60, 100, 240] as const;

export const CHARGER_IN_OPTIONS = [
  "220V (МЗП)",
  "12-24V (АЗП)",
  "Бездротова (Qi/MagSafe)",
] as const;

export const CHARGER_OUT_OPTIONS: {
  value: string;
  label: string;
  defaultPorts: number;
}[] = [
  { value: "Type-C", label: "Type-C (1 порт)", defaultPorts: 1 },
  { value: "USB-A", label: "USB-A (1 порт)", defaultPorts: 1 },
  { value: "USB-A + Type-C", label: "USB-A + Type-C (2 порти)", defaultPorts: 2 },
  { value: "2×Type-C", label: "2×Type-C (2 порти)", defaultPorts: 2 },
  { value: "USB-A + 2×Type-C", label: "USB-A + 2×Type-C (3 порти)", defaultPorts: 3 },
  { value: "2×USB-A", label: "2×USB-A (2 порти)", defaultPorts: 2 },
];

export const CHARGER_WATTS_OPTIONS = [18, 20, 22, 30, 35, 45, 65, 67, 100, 140] as const;

export const POWERBANK_IN_OPTIONS = [
  "Type-C",
  "Type-C / Micro-USB",
  "Type-C / Lightning",
] as const;

export const POWERBANK_OUT_OPTIONS: {
  value: string;
  label: string;
  defaultPorts: number;
}[] = [
  { value: "USB-A + Type-C", label: "USB-A + Type-C", defaultPorts: 3 },
  { value: "Type-C + MagSafe", label: "Type-C + MagSafe (БЗП)", defaultPorts: 1 },
  {
    value: "Type-C + MagSafe + Кабель",
    label: "Type-C + MagSafe + Вбуд. кабель",
    defaultPorts: 2,
  },
  {
    value: "USB-A + Type-C + Кабелі",
    label: "USB-A + Type-C + Вбуд. кабелі",
    defaultPorts: 4,
  },
];

export const POWERBANK_WATTS_OPTIONS = [15, 20, 22, 30, 65, 100] as const;

export const PORTS_COUNT_OPTIONS = [1, 2, 3, 4] as const;

export interface InferredAccessorySpecs {
  connector_in: string | null;
  connector_out: string | null;
  ports_count: number | null;
  power_watts: number | null;
}

/**
 * Перевіряє, чи є зарядний пристрій комплектом «блок + кабель» в одній коробці.
 */
export function isChargerCableKit(type: string, name: string): boolean {
  if (type !== "charger") return false;
  return (
    /\+\s*(?:кабел|cable)|(?:^|\s)з\s+кабелем(?=\s|$)|(?:\b(?:type-c|usb(?:-a)?|lightning)\s+(?:to|->|→)\s+(?:type-c|lightning|micro))/i.test(
      name,
    )
  );
}

/**
 * Автоматично розпізнає Вхід, Вихід, Кількість портів та Потужність (W) із назви товару.
 */
const namedWatts = /(?:^|[\s(+/])(\d+(?:[.,]\d+)?)\s*(?:w|вт)(?=\s|\)|$|\+)/i;

export function wattageConflict(item: {name: string; power_watts?: number | null}) {
  const match = namedWatts.exec(item.name);
  if (!match || item.power_watts == null) return null;
  const advertised = Number(match[1].replace(",", "."));
  return advertised !== item.power_watts ? advertised : null;
}

export function publicPowerFields(item: {name: string; power_watts?: number | null}) {
  if (wattageConflict(item) === null) return { name: item.name, power_watts: item.power_watts ?? null };
  // Never replace a conflicting specification with another unverified value.
  const name = item.name.replace(/(?:^|\s)\d+(?:[.,]\d+)?\s*(?:w|вт)(?:\+PD\d+(?:[.,]\d+)?W)?(?=\s|$)/gi, "").trim();
  return { name, power_watts: null };
}

export function inferAccessorySpecs(
  type: string,
  rawName: string,
): InferredAccessorySpecs {
  const name = rawName.trim();
  const lower = name.toLowerCase();

  let power_watts: number | null = null;
  const wattMatch = name.match(namedWatts);
  if (wattMatch) {
    const exact = Number(wattMatch[1].replace(",", "."));
    power_watts = Number.isInteger(exact) ? exact : null;
  } else if (/(?:^|[\s(])3a(?=[\s)]|$)/i.test(name)) {
    power_watts = 18;
  } else if (/(?:^|[\s(])2[.,][14]a(?=[\s)]|$)/i.test(name)) {
    power_watts = 12;
  }

  if (type === "cable") {
    let connector_in: string | null = null;
    let connector_out: string | null = null;

    if (lower.includes("type-c to")) connector_in = "Type-C";
    else if (lower.includes("usb to") || lower.includes("usb-a to")) connector_in = "USB-A";
    else if (lower.includes("lightning to")) connector_in = "Lightning";

    if (lower.includes("to type-c")) connector_out = "Type-C";
    else if (lower.includes("to lightning")) connector_out = "Lightning";
    else if (lower.includes("to micro")) connector_out = "Micro-USB";
    else if (lower.includes("3in1") || lower.includes("3-в-1") || lower.includes("3 в 1")) {
      connector_out = "3-в-1";
    }

    return {
      connector_in,
      connector_out,
      ports_count: 1,
      power_watts,
    };
  }

  if (type === "charger") {
    const connector_in = lower.includes("азп")
      ? "12-24V (АЗП)"
      : lower.includes("magsafe") || lower.includes("бездротов")
        ? "Бездротова (Qi/MagSafe)"
        : "220V (МЗП)";

    let connector_out: string | null = null;
    let ports_count: number | null = null;

    if (lower.includes("1usb-a/2c")) {
      connector_out = "USB-A + 2×Type-C";
      ports_count = 3;
    } else if (lower.includes("1usb-a/1c") || (lower.includes("usb-a") && lower.includes("usb-c"))) {
      connector_out = "USB-A + Type-C";
      ports_count = 2;
    } else if (lower.includes("2usb-c") || lower.includes("2c")) {
      connector_out = "2×Type-C";
      ports_count = 2;
    } else if (lower.includes("1usb-c") || lower.includes("usb-c") || lower.includes("pd")) {
      connector_out = "Type-C";
      ports_count = 1;
    } else if (lower.includes("1usb-a") || lower.includes("usb-a") || lower.includes("qc3.0")) {
      connector_out = "USB-A";
      ports_count = 1;
    }

    return {
      connector_in,
      connector_out,
      ports_count,
      power_watts,
    };
  }

  if (type === "powerbank") {
    const connector_in = "Type-C";
    let connector_out = "USB-A + Type-C";
    let ports_count = 3;

    if (lower.includes("чотирма кабелями") || lower.includes("four cables")) {
      connector_out = "USB-A + Type-C + Кабелі";
      ports_count = 4;
    } else if (lower.includes("з бзп з кабелем")) {
      connector_out = "Type-C + MagSafe + Кабель";
      ports_count = 2;
    } else if (lower.includes("з бзп") || lower.includes("magsafe")) {
      connector_out = "Type-C + MagSafe";
      ports_count = 1;
    } else if (power_watts && power_watts >= 65) {
      ports_count = 4;
    }

    return {
      connector_in,
      connector_out,
      ports_count,
      power_watts,
    };
  }

  if (type === "headphones" || type === "speaker") {
    let connector_in: string | null = null;
    if (lower.includes("3.5mm") || lower.includes("aux")) {
      connector_in = "AUX 3.5mm";
    } else if (lower.includes("type-c") || lower.includes("usb-c")) {
      connector_in = "Type-C";
    } else if (lower.includes("lightning")) {
      connector_in = "Lightning";
    } else if (
      lower.includes("tws") ||
      lower.includes("бездротов") ||
      lower.includes("bluetooth")
    ) {
      connector_in = "Bluetooth (Бездротові)";
    }
    return {
      connector_in,
      connector_out: null,
      ports_count: null,
      power_watts: null,
    };
  }

  if (type === "other") {
    let connector_in: string | null = null;
    let connector_out: string | null = null;

    if (lower.includes("type-c to aux") || lower.includes("type-c на 3.5")) {
      connector_in = "Type-C";
      connector_out = "AUX 3.5mm";
    } else if (lower.includes("lightning to aux") || lower.includes("lightning на 3.5")) {
      connector_in = "Lightning";
      connector_out = "AUX 3.5mm";
    } else if (lower.includes("type-c (тато) на usb") || lower.includes("type-c на usb")) {
      connector_in = "Type-C";
      connector_out = "USB-A";
    } else if (lower.includes("usb (тато) на type-c") || lower.includes("usb на type-c")) {
      connector_in = "USB-A";
      connector_out = "Type-C";
    } else if (lower.includes("lightning (тато) на type-c") || lower.includes("lightning на type-c")) {
      connector_in = "Lightning";
      connector_out = "Type-C";
    } else if (lower.includes("3in1") && lower.includes("на usb")) {
      connector_in = "3-в-1";
      connector_out = "USB-A";
    } else if (lower.includes("aux") || lower.includes("3.5mm")) {
      connector_in = "AUX 3.5mm";
      connector_out = "AUX 3.5mm";
    } else if (lower.includes("bluetooth")) {
      connector_in = "Bluetooth (Бездротові)";
    }

    return {
      connector_in,
      connector_out,
      ports_count: null,
      power_watts: null,
    };
  }

  return {
    connector_in: null,
    connector_out: null,
    ports_count: null,
    power_watts: null,
  };
}

/* ============================================================================
   Розумне розпізнавання моделей захисного скла та історії продажів за весь час
   ============================================================================ */

export type GlassBrandGroup = "iPhone" | "Xiaomi / Redmi / Poco" | "Samsung" | "Інші";

export interface GlassModelInfo {
  canonKey: string;
  modelLabel: string;
  brand: GlassBrandGroup;
  isCamera: boolean;
}

/**
 * Витягує чисту модель телефона з повної назви захисного скла/плівки,
 * відкидаючи бренд скла (SKLO 5D, Remax 3D, 5D Hard, Weva AirBag), "(тех.пак)", "Чорний" тощо,
 * щоб дублікати однієї моделі об'єднувалися в один канонічний ключ.
 */
export function extractGlassModelInfo(
  rawName: string,
  compatibleModel?: string | null,
): GlassModelInfo {
  const isCamera = /на камеру|full block/i.test(rawName);
  let base = compatibleModel?.trim() || rawName.trim();

  const dlyaIdx = base.toLowerCase().indexOf(" для ");
  if (dlyaIdx !== -1) {
    base = base.slice(dlyaIdx + 5).trim();
  } else {
    base = base
      .replace(/^захисне\s+(?:2\.5d\s+)?скло\s*/i, "")
      .replace(/^захисна\s+гідрогелева\s+плівка\s*/i, "")
      .replace(/^матове\s+скло\s*/i, "")
      .replace(/^скло\s+/i, "")
      .trim();
  }

  // Прибираємо колір та технічні примітки в кінці
  const cleanedLabel = base
    .replace(/\(тех\.?\s*пак\.?\)/gi, "")
    .replace(/\((?:чорний|білий|прозорий|black|clear)\)/gi, "")
    .replace(/(?:^|\s)(?:чорний|білий|прозорий)\s*$/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  const modelLabel = cleanedLabel || rawName.trim();
  const lower = modelLabel.toLowerCase();

  let brand: GlassBrandGroup = "Інші";
  if (lower.includes("iphone") || lower.includes("apple")) {
    brand = "iPhone";
  } else if (
    lower.includes("xiaomi") ||
    lower.includes("redmi") ||
    lower.includes("poco")
  ) {
    brand = "Xiaomi / Redmi / Poco";
  } else if (
    lower.includes("samsung") ||
    lower.includes("galaxy") ||
    /\b(?:s24|s25|a04|a12|a14|a24|a30s|a32|a36|a52|m32)\b/i.test(lower)
  ) {
    brand = "Samsung";
  }

  // Канонічний ключ (прибираємо "apple ", "xiaomi ", "galaxy " та зайві пробіли для точного збігу дублікатів)
  const canonKey =
    (isCamera ? "cam:" : "scr:") +
    lower
      .replace(/\b(?:apple|xiaomi|galaxy)\b/g, "")
      .replace(/[^a-zа-яіїєґ0-9/+."()-]+/gi, " ")
      .replace(/\s+/g, " ")
      .trim();

  return {
    canonKey,
    modelLabel: isCamera ? `Камера: ${modelLabel}` : modelLabel,
    brand,
    isCamera,
  };
}

export interface AccessorySalesStat {
  /** Продано конкретно по цьому item.id */
  directSold: number;
  /** Для захисного скла: сумарно продано по цій моделі телефона (включно з дублікатами і видаленими) */
  modelSold: number;
  /** Чиста назва моделі для захисного скла */
  glassInfo: GlassModelInfo | null;
}

export interface GlassModelSummaryRow {
  canonKey: string;
  modelLabel: string;
  brand: GlassBrandGroup;
  isCamera: boolean;
  totalStock: number;
  totalSold: number;
  skuIds: string[];
}

export function computeAccessorySalesStats(
  accessories: Array<{
    id: string;
    name: string;
    type: string;
    stock: number;
    compatible_model?: string | null;
  }>,
  sales: Array<{
    status: string;
    notes?: string | null;
    items: Array<{
      item_type: string;
      item_id: string;
      quantity: number;
      name: string;
    }>;
  }>,
): {
  byAccessoryId: Map<string, AccessorySalesStat>;
  glassModelSummaries: GlassModelSummaryRow[];
  totalGlassSoldAllTime: number;
} {
  const directSoldMap = new Map<string, number>();
  const accById = new Map(accessories.map((a) => [a.id, a]));
  const glassInfoById = new Map<string, GlassModelInfo>();

  for (const a of accessories) {
    if (a.type === "screen_protector") {
      glassInfoById.set(a.id, extractGlassModelInfo(a.name, a.compatible_model));
    }
  }

  // Додаткові продажі скла, витягнуті з sales.notes для випадків, коли старий товар був видалений і не мав живого ID
  const orphanModelSoldMap = new Map<string, { info: GlassModelInfo; qty: number }>();

  for (const sale of sales) {
    if (sale.status === "cancelled" || sale.status === "returned") continue;

    for (const item of sale.items) {
      if (item.item_type !== "accessory") continue;

      if (accById.has(item.item_id)) {
        directSoldMap.set(
          item.item_id,
          (directSoldMap.get(item.item_id) ?? 0) + Number(item.quantity || 0),
        );
      } else if (sale.notes) {
        // Якщо item_id більше немає в таблиці accessories — перевіряємо нотатку чека POS
        const lines = sale.notes.split("\n");
        for (const line of lines) {
          if (!/скло|плівк|sklo|remax|weva/i.test(line)) continue;
          const m = line.match(/^-\s*(.+?):\s*(\d+)\s*x/i);
          if (m) {
            const rawItemName = m[1].trim();
            const info = extractGlassModelInfo(rawItemName);
            const prev = orphanModelSoldMap.get(info.canonKey) ?? { info, qty: 0 };
            prev.qty += Number(item.quantity || 1);
            orphanModelSoldMap.set(info.canonKey, prev);
            break;
          }
        }
      }
    }
  }

  // Групуємо всі захисні стекла за канонічною моделлю
  const modelGroupMap = new Map<string, GlassModelSummaryRow>();

  for (const a of accessories) {
    if (a.type !== "screen_protector") continue;
    const info = glassInfoById.get(a.id)!;
    const direct = directSoldMap.get(a.id) ?? 0;

    const existing = modelGroupMap.get(info.canonKey) ?? {
      canonKey: info.canonKey,
      modelLabel: info.modelLabel,
      brand: info.brand,
      isCamera: info.isCamera,
      totalStock: 0,
      totalSold: 0,
      skuIds: [],
    };

    // Обираємо інформативніший підпис моделі (якщо один із дублікатів довший)
    if (info.modelLabel.length > existing.modelLabel.length) {
      existing.modelLabel = info.modelLabel;
    }

    existing.totalStock += a.stock;
    existing.totalSold += direct;
    existing.skuIds.push(a.id);
    modelGroupMap.set(info.canonKey, existing);
  }

  // Додаємо продажі видалених дублікатів із нотаток (якщо вони ще не були переприв'язані в БД)
  for (const [canonKey, orphan] of orphanModelSoldMap.entries()) {
    const existing = modelGroupMap.get(canonKey);
    if (existing) {
      existing.totalSold += orphan.qty;
    }
  }

  const byAccessoryId = new Map<string, AccessorySalesStat>();
  for (const a of accessories) {
    const directSold = directSoldMap.get(a.id) ?? 0;
    const glassInfo = glassInfoById.get(a.id) ?? null;
    const modelSold = glassInfo
      ? (modelGroupMap.get(glassInfo.canonKey)?.totalSold ?? directSold)
      : directSold;

    byAccessoryId.set(a.id, {
      directSold,
      modelSold,
      glassInfo,
    });
  }

  const glassModelSummaries = Array.from(modelGroupMap.values()).sort(
    (a, b) => b.totalSold - a.totalSold || b.totalStock - a.totalStock,
  );

  const totalGlassSoldAllTime = glassModelSummaries.reduce(
    (sum, g) => sum + g.totalSold,
    0,
  );

  return {
    byAccessoryId,
    glassModelSummaries,
    totalGlassSoldAllTime,
  };
}

/* ============================================================================
   Маркетингові назви для вітрини /shop та повний екстрактор характеристик
   ============================================================================ */

export interface MarketingAccessoryInput {
  type: string;
  name: string;
  compatible_model?: string | null;
  screen_size?: string | null;
  connector_in?: string | null;
  connector_out?: string | null;
  ports_count?: number | null;
  power_watts?: number | null;
}

export interface FullAccessorySpecs {
  brand: string | null;
  connector_in: string | null;
  connector_out: string | null;
  ports_count: number | null;
  power_watts: number | null;
  capacity_mah: number | null;
  cable_length: string | null;
  is_kit: boolean;
  compat_brand: GlassBrandGroup | null;
  compat_model: string | null;
}

const KNOWN_ACCESSORY_BRANDS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /\bhoco\b/i, label: "Hoco" },
  { pattern: /\bborofone\b/i, label: "Borofone" },
  { pattern: /\bbaseus\b/i, label: "Baseus" },
  { pattern: /\bproove\b/i, label: "Proove" },
  { pattern: /\bacefast\b/i, label: "Acefast" },
  { pattern: /\bremax\b/i, label: "Remax" },
  { pattern: /\bwiwu\b/i, label: "WIWU" },
  { pattern: /\bgetman\b/i, label: "GETMAN" },
  { pattern: /\bepik\b/i, label: "Epik" },
  { pattern: /\bsklo\b/i, label: "SKLO" },
  { pattern: /\banker\b/i, label: "Anker" },
  { pattern: /\bugreen\b/i, label: "Ugreen" },
  { pattern: /\bgelius\b/i, label: "Gelius" },
  { pattern: /\bxo\b/i, label: "XO" },
  { pattern: /\bjbl\b/i, label: "JBL" },
  { pattern: /\bamazfit\b/i, label: "Amazfit" },
  { pattern: /\bapple\b/i, label: "Apple" },
  { pattern: /\bsamsung\b/i, label: "Samsung" },
  { pattern: /\bxiaomi\b|\bmi\b/i, label: "Xiaomi" },
  { pattern: /\bcolorway\b/i, label: "ColorWay" },
  { pattern: /\bpromate\b/i, label: "Promate" },
  { pattern: /\bbelkin\b/i, label: "Belkin" },
  { pattern: /\bspigen\b/i, label: "Spigen" },
];

export function extractAccessoryBrand(name: string, type?: string): string | null {
  // Для захисного скла та чохлів слова Apple/Samsung/Xiaomi зазвичай означають сумісний телефон
  const isModelBound = type === "screen_protector" || type === "case";
  for (const b of KNOWN_ACCESSORY_BRANDS) {
    if (
      isModelBound &&
      (b.label === "Apple" || b.label === "Samsung" || b.label === "Xiaomi")
    ) {
      continue;
    }
    if (b.pattern.test(name)) {
      return b.label;
    }
  }
  return null;
}

export function extractCapacityMah(name: string): number | null {
  const match = name.match(/\b(\d{1,3}(?:[\s.,]\d{3})|\d{4,6})\s*m\s*ah\b/i);
  if (!match) return null;
  const digits = Number(match[1].replace(/[\s.,]/g, ""));
  return Number.isFinite(digits) && digits >= 1000 ? digits : null;
}

export function extractCableLength(name: string): string | null {
  const m = name.match(/(?:\(|\b)(\d+(?:[.,]\d+)?)\s*(?:m|м)(?:\)|\b)/i);
  if (!m) return null;
  const val = parseFloat(m[1].replace(",", "."));
  if (!Number.isFinite(val) || val <= 0 || val > 15) return null;
  return `${String(val).replace(".", ",")} м`;
}

function normalizeConnectorIn(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.includes("type-c") || lower.includes("usb-c")) {
    if (lower.includes("micro")) return "Type-C / Micro-USB";
    if (lower.includes("lightning")) return "Type-C / Lightning";
    return "Type-C";
  }
  if (lower.includes("usb-a") || lower === "usb") return "USB-A";
  if (lower.includes("lightning")) return "Lightning";
  if (lower.includes("220v") || lower.includes("eu plug") || lower.includes("мзп")) {
    return "220V (Мережа)";
  }
  if (lower.includes("12-24v") || lower.includes("азп")) return "12-24V (Авто)";
  if (lower.includes("bluetooth")) return "Bluetooth";
  if (lower.includes("magsafe") || lower.includes("qi")) {
    return "MagSafe / Qi";
  }
  if (lower.includes("aux") || lower.includes("3.5")) return "AUX 3.5mm";
  return trimmed;
}

function normalizeConnectorOut(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower.includes("3-в-1") || lower.includes("3in1") || lower.includes("3 в 1")) {
    return "3-в-1";
  }
  if (lower.includes("magsafe")) {
    if (lower.includes("кабел")) return "Type-C + MagSafe + Кабель";
    return "Type-C + MagSafe";
  }
  if (
    (lower.includes("2x usb-c") || lower.includes("2×type-c") || lower.includes("2c")) &&
    lower.includes("usb-a")
  ) {
    return "USB-A + 2×Type-C";
  }
  if (lower.includes("2x usb-c") || lower.includes("2×type-c")) {
    return "2×Type-C";
  }
  if (
    (lower.includes("usb-a") && (lower.includes("type-c") || lower.includes("usb-c"))) ||
    lower.includes("1usb-a/1c")
  ) {
    if (lower.includes("кабел")) return "USB-A + Type-C + Кабелі";
    return "USB-A + Type-C";
  }
  if (lower.includes("2×usb-a") || lower.includes("2x usb-a")) return "2×USB-A";
  if (lower.includes("type-c") || lower.includes("usb-c")) return "Type-C";
  if (lower.includes("lightning")) return "Lightning";
  if (lower.includes("micro")) return "Micro-USB";
  if (lower.includes("usb-a")) return "USB-A";
  if (lower.includes("aux") || lower.includes("3.5")) return "AUX 3.5mm";
  return trimmed;
}

/**
 * Повертає повні нормалізовані характеристики аксесуара, поєднуючи колонки БД
 * та автоматичний розбір складської назви.
 */
export function extractFullAccessorySpecs(item: MarketingAccessoryInput): FullAccessorySpecs {
  const inferred = inferAccessorySpecs(item.type, item.name);
  const rawIn = item.connector_in || inferred.connector_in;
  const rawOut = item.connector_out || inferred.connector_out;
  const ports = item.ports_count ?? inferred.ports_count;
  const explicit = namedWatts.exec(item.name);
  const watts = wattageConflict(item) === null
    ? item.power_watts ?? (explicit ? Number(explicit[1].replace(",", ".")) : inferred.power_watts)
    : null;
  const capacityMah = extractCapacityMah(item.name);
  const brand = extractAccessoryBrand(item.name, item.type);
  const isKit = isChargerCableKit(item.type, item.name);

  let compatBrand: GlassBrandGroup | null = null;
  let compatModel: string | null = null;

  if (
    item.type === "screen_protector" ||
    item.type === "case" ||
    Boolean(item.compatible_model?.trim())
  ) {
    const info = extractGlassModelInfo(item.name, item.compatible_model);
    if (info.brand !== "Інші" || Boolean(item.compatible_model?.trim())) {
      compatBrand = info.brand;
    }
    const rawCompat = item.compatible_model?.trim();
    if (rawCompat) {
      compatModel = rawCompat.replace(/\s*\/\s*/g, " / ");
    } else if (item.type === "screen_protector" || item.type === "case") {
      compatModel = info.modelLabel
        .replace(/^Камера:\s*/i, "")
        .replace(/\b(?:SKLO|Remax|Weva|5D|3D|2\.5D|9H|Hard|AirBag|Full\s*Glue)\b/gi, "")
        .replace(/\s*\/\s*/g, " / ")
        .replace(/\s{2,}/g, " ")
        .trim();
    }
  }

  return {
    brand,
    connector_in:
      item.type === "cable" && normalizeConnectorIn(rawIn) === "AUX 3.5mm"
        ? null
        : normalizeConnectorIn(rawIn),
    connector_out:
      item.type === "cable" && normalizeConnectorOut(rawOut) === "AUX 3.5mm"
        ? null
        : normalizeConnectorOut(rawOut),
    ports_count: ports && ports > 0 ? ports : null,
    power_watts:
      item.type === "other" || item.type === "headphones" || item.type === "speaker"
        ? null
        : watts && watts > 0
          ? watts
          : null,
    capacity_mah: item.type === "powerbank" ? capacityMah : null,
    cable_length:
      item.type === "cable" || item.type === "other"
        ? extractCableLength(item.name)
        : null,
    is_kit: isKit,
    compat_brand: compatBrand,
    compat_model: compatModel || null,
  };
}

/**
 * Автоматично перетворює складську назву аксесуара на чисту, привабливу
 * маркетингову назву для вітрини /shop.
 */
export function formatMarketingAccessoryName(item: MarketingAccessoryInput): string {
  const raw = item.name.trim();
  if (!raw) return "Аксесуар";

  const specs = extractFullAccessorySpecs(item);

  // 1. Захисне скло та плівки
  if (item.type === "screen_protector") {
    const isCamera = /на камеру|full block/i.test(raw);
    const isMatte = /матов/i.test(raw);
    const isPrivacy = /антишпигун|privacy/i.test(raw);
    const isFilm = /плівк|гідрогел/i.test(raw);

    let prefix = "Захисне 5D-скло";
    if (isCamera) prefix = "Захисне скло на камеру";
    else if (isFilm) prefix = isMatte ? "Матова гідрогелева плівка" : "Гідрогелева плівка";
    else if (isPrivacy) prefix = "Захисне скло Антишпигун";
    else if (isMatte) prefix = "Матове захисне скло";

    const targetModel = specs.compat_model;
    if (targetModel && targetModel.toLowerCase() !== raw.toLowerCase()) {
      const cleanTarget = targetModel
        .replace(/^для\s+/i, "")
        .replace(/^apple\s+/i, "")
        .trim();
      if (cleanTarget) {
        return `${prefix} для ${cleanTarget}`;
      }
    }
  }

  // 2. Загальна очистка складських абревіатур та технічного сміття
  // Важливо: для кирилиці в JS RegExp використовуємо (?=\s|$) замість \b!
  const chargerPrefix = specs.is_kit ? "Зарядний комплект" : "Блок живлення";
  const hasExplicitCableWord = /\+\s*(?:кабел|cable)|(?:^|\s)з\s+кабелем(?=\s|$)/i.test(raw);

  let cleaned = raw
    // Прибираємо "(тех.пак)", "тех.пак" та артикули постачальника в дужках напр. (00000070503_1)
    .replace(/\(тех\.?\s*пак\.?\)/gi, "")
    .replace(/(?:^|\s)тех\.?\s*пак\.?(?=\s|$)/gi, " ")
    .replace(/\(\s*\d{5,}[_\-\dA-Za-z]*\s*\)/g, "")
    // Розшифровуємо складські абревіатури на початку
    .replace(/^Портативний\s+ЗП\s+Power\s*Bank(?=\s|$)/i, "Павербанк")
    .replace(/^Портативний\s+ЗП(?=\s|$)/i, "Павербанк")
    .replace(/^ЗП\s+Power\s*Bank(?=\s|$)/i, "Павербанк")
    .replace(/^Power\s*Bank(?=\s|$)/i, "Павербанк")
    .replace(/^УМБ(?=\s|$)/i, "Павербанк")
    .replace(/^Мережевий\s+ЗП(?=\s|$)/i, chargerPrefix)
    .replace(/^МЗП(?=\s|$)/i, chargerPrefix)
    .replace(/^СЗП(?=\s|$)/i, chargerPrefix)
    .replace(/^АЗП(?=\s|$)/i, specs.is_kit ? "Автозарядка з кабелем" : "Автомобільний зарядний блок")
    .replace(/^БЗП(?=\s|$)/i, "Бездротова зарядка")
    // Замінюємо складські коди портів у дужках на зрозумілі покупцю
    .replace(/\(1USB-A\/2C\)/gi, "(USB-A + 2×Type-C)")
    .replace(/\(1USB-A\/1C\)/gi, "(Type-C + USB-A)")
    .replace(/\(2USB-C\)|\(2C\)/gi, "(2×Type-C)")
    .replace(/\(1USB-C\)|\(1C\)/gi, "(Type-C)")
    .replace(/\(1USB-A\)/gi, "(USB-A)")
    .replace(/\(2USB-A\)/gi, "(2×USB-A)")
    // Замінюємо "з БЗП" у павербанках на "з MagSafe"
    .replace(/(?:^|\s)з\s+БЗП\s+з\s+кабелем(?=\s|$)/gi, " з MagSafe та кабелем")
    .replace(/(?:^|\s)з\s+БЗП(?=\s|$)/gi, " з MagSafe")
    // Якщо це комплект блок + кабель без слова "кабель" (напр. "МЗП Hoco C102A 20W Type-C to Lightning"),
    // перетворюємо пару роз'ємів на "+ кабель Type-C → Lightning"
    .replace(
      /\b(Type-C|USB(?:-A)?)\s+to\s+(Type-C|Lightning|Micro(?:-USB)?)\b/gi,
      (_match, fromPort: string, toPort: string) => {
        const normFrom = /^usb$/i.test(fromPort) ? "USB-A" : fromPort;
        const normTo = /^micro$/i.test(toPort) ? "Micro-USB" : toPort;
        const pair = `${normFrom} → ${normTo}`;
        if (specs.is_kit && !hasExplicitCableWord) {
          return `+ кабель ${pair}`;
        }
        return pair;
      },
    )
    // Форматуємо ємність mAh із пробілом тисяч (10000 mAh -> 10 000 mAh)
    .replace(/\b(\d{2})(\d{3})\s*m\s*ah\b/gi, "$1 $2 mAh")
    // Форматуємо довжину в дужках (1m) -> (1 м)
    .replace(/\((\d+(?:[.,]\d+)?)\s*m\)/gi, "($1 м)")
    // Акуратні пробіли навколо слешів у моделях iPhone 13/13 Pro/14
    .replace(/([A-Za-z0-9])\s*\/\s*([A-Za-z0-9])/g, "$1 / $2")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (specs.is_kit && !/зарядний комплект|автозарядка|блок\s*\+\s*кабел/i.test(cleaned)) {
    cleaned = `Зарядний комплект ${cleaned}`;
  }

  if (!cleaned) return raw;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

