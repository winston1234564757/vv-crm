import { getSiteUrl } from "@/lib/site-url";

export type PhoneModuleNode =
  | "display"
  | "battery"
  | "charging_port"
  | "camera"
  | "back_glass"
  | "speaker"
  | "board"
  | "software"
  | "other";

export interface ReplacedModuleInfo {
  name: string;
  node: PhoneModuleNode;
  node_label: string;
  reportedOnly?: boolean;
  origin_type: string | null;
  quantity: number;
}

export interface MarketingOfferItem {
  title: string;
  subtitle: string;
  tag: string;
  category: string;
  url: string;
}

export interface MarketingBlock {
  content_version: number;
  headline: string;
  subcopy: string;
  promo_code: string;
  promo_badge: string;
  promo_terms?: string;
  shop_url: string;
  items: MarketingOfferItem[];
}

const NODE_LABELS: Record<PhoneModuleNode, string> = {
  display: "Дисплейний модуль",
  battery: "Акумулятор (АКБ)",
  charging_port: "Нижня плата / порт зарядки",
  camera: "Камера / оптика",
  back_glass: "Корпус / задня панель",
  speaker: "Аудіо / динамік",
  board: "Системна плата / пайка",
  software: "Програмні роботи / ПЗ",
  other: "Сервісні роботи",
};

/**
 * Order matters: more specific sub-assemblies (charging_port "sub board",
 * software "unlocktool / frp", battery) are matched BEFORE generic board/display.
 */
const NODE_MATCHERS: Array<{ node: PhoneModuleNode; keywords: string[] }> = [
  {
    node: "software",
    keywords: [
      "unlocktool",
      "unlock",
      "frp",
      "прошив",
      "перепрошив",
      "розблокуван",
      "акаунт",
      "аккаунт",
      "mi account",
      "icloud",
      "google account",
      "windows",
      "офісних програм",
      "встановлен",
      "налаштуван",
      "скидан",
      "firmware",
      "software",
      "bios",
      "imei repair",
      "ліцензі",
    ],
  },
  {
    node: "charging_port",
    keywords: [
      "sub board",
      "sub ",
      "нижня плата",
      "нижній шлейф",
      "шлейф заряд",
      "платка",
      "charging",
      "port",
      "usb",
      "type-c",
      "lightning",
      "роз'єм",
      "розєм",
      "гніздо",
      "заряд",
    ],
  },
  {
    node: "battery",
    keywords: ["battery", "akb", "акб", "батар", "акумулятор"],
  },
  {
    node: "camera",
    keywords: ["camera", "lens", "камер", "об'єктив", "обєктив", "скло камер"],
  },
  {
    node: "speaker",
    keywords: [
      "speaker",
      "mic",
      "audio",
      "earpiece",
      "buzzer",
      "динамік",
      "мікрофон",
      "слухов",
      "звук",
    ],
  },
  {
    node: "board",
    keywords: [
      "cpu",
      "reball",
      "компонентн",
      "міжплатн",
      "основної плати",
      "motherboard",
      "pcb",
      "пайк",
      "контролер",
      "мікросхем",
      "процесор",
      "плата ",
      "шлейф",
      "волог",
      "залит",
      "корозі",
      "не вмикається",
      "діагностика основної",
      "board",
      "chip",
    ],
  },
  {
    node: "back_glass",
    keywords: [
      "back glass",
      "back cover",
      "housing",
      "frame",
      "задн",
      "кришк",
      "корпус",
      "рамк",
      "скло корпус",
    ],
  },
  {
    node: "display",
    keywords: [
      "display",
      "lcd",
      "oled",
      "amoled",
      "touch",
      "digitizer",
      "диспле",
      "екран",
      "тач",
      "сенсор",
      "скло диспл",
      "переклейк",
      "матриц",
    ],
  },
];

const NON_DISPLAY_HINT_KEYWORDS = [
  "доставка",
  "клавіатур",
  "keyboard",
  "картридж",
  "профілактик",
  "чистк",
  "термопаст",
];

export function getModuleNodeLabel(node: PhoneModuleNode): string {
  return NODE_LABELS[node];
}

function matchKeywords(text: string): PhoneModuleNode | null {
  const normalized = text.toLowerCase();
  for (const matcher of NODE_MATCHERS) {
    if (matcher.keywords.some((kw) => normalized.includes(kw))) {
      return matcher.node;
    }
  }
  return null;
}

export function normalizeModuleNode(
  ...inputs: Array<string | null | undefined>
): PhoneModuleNode {
  const haystack = inputs
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ")
    .trim();

  if (!haystack) return "other";
  return matchKeywords(haystack) ?? "other";
}

export function classifyPartModuleNode(params: {
  partName?: string | null;
  partType?: string | null;
  issueNodes?: string[] | null;
  issueText?: string | null;
}): PhoneModuleNode {
  const cleanName = params.partName?.trim() ?? "";
  const cleanType = params.partType?.trim().toLowerCase() ?? "";
  const issueContext = [...(params.issueNodes ?? []), params.issueText ?? ""]
    .filter((v) => v.trim().length > 0)
    .join(" ");

  // 1. Highest priority: explicit semantic match in part name (e.g. "UnlockTool + Desk", "Акумулятор ...", "SUB BOARD ...")
  if (cleanName) {
    const byName = matchKeywords(cleanName);
    if (byName) return byName;

    const lowerName = cleanName.toLowerCase();
    if (NON_DISPLAY_HINT_KEYWORDS.some((kw) => lowerName.includes(kw))) {
      return "other";
    }
  }

  // 2. Second priority: repair issue / issue_nodes context (e.g. "FRP прошивка", "Заміна дисплея")
  if (issueContext) {
    const byIssue = matchKeywords(issueContext);
    if (byIssue) return byIssue;

    const lowerIssue = issueContext.toLowerCase();
    if (NON_DISPLAY_HINT_KEYWORDS.some((kw) => lowerIssue.includes(kw))) {
      return "other";
    }
  }

  // 3. Fallback to explicit non-default part.type (battery / charging_port / other)
  if (cleanType === "battery") return "battery";
  if (cleanType === "charging_port") return "charging_port";
  if (cleanType === "camera") return "camera";
  if (cleanType === "speaker") return "speaker";
  if (cleanType === "board") return "board";
  if (cleanType === "software") return "software";

  // Note: "screen" is the warehouse default in VV CRM, so only map to "display"
  // when there's no contradictory context and name looks like a screen/model fallback.
  if ((cleanType === "screen" || cleanType === "display") && cleanName) {
    return "display";
  }

  return "other";
}

export interface RawRepairPartRow {
  quantity: number | null;
  parts:
    | {
        name: string;
        type: string | null;
        origin_type: string | null;
      }
    | Array<{
        name: string;
        type: string | null;
        origin_type: string | null;
      }>
    | null;
}

const ORIGIN_LABELS: Record<string, string> = {
  original: "Оригінал",
  service_pack: "Service Pack",
  oem: "OEM якість",
  high_copy: "Висока копія",
  copy: "Аналог",
};

function formatOriginLabel(origin: string | null | undefined): string | null {
  if (!origin) return null;
  const trimmed = origin.trim();
  if (!trimmed) return null;
  return ORIGIN_LABELS[trimmed.toLowerCase()] ?? trimmed;
}

export function extractReplacedModules(params: {
  partsRows?: RawRepairPartRow[] | null;
  issueNodes?: string[] | null;
  issueText?: string | null;
}): ReplacedModuleInfo[] {
  const modules: ReplacedModuleInfo[] = [];

  for (const row of params.partsRows ?? []) {
    const part = Array.isArray(row.parts) ? row.parts[0] : row.parts;
    if (!part?.name) continue;
    const node = classifyPartModuleNode({
      partName: part.name,
      partType: part.type,
      issueNodes: params.issueNodes,
      issueText: params.issueText,
    });
    modules.push({
      name: part.name,
      node,
      node_label: getModuleNodeLabel(node),
      origin_type: formatOriginLabel(part.origin_type),
      quantity: Math.max(1, row.quantity ?? 1),
    });
  }

  if (modules.length > 0) {
    return modules;
  }

  for (const rawNode of params.issueNodes ?? []) {
    const trimmed = rawNode.trim();
    if (!trimmed) continue;
    const node = normalizeModuleNode(trimmed, params.issueText);
    modules.push({
      name: trimmed,
      reportedOnly: true,
      node,
      node_label: getModuleNodeLabel(node),
      origin_type: null,
      quantity: 1,
    });
  }

  if (modules.length > 0) {
    return modules;
  }

  if (params.issueText && params.issueText.trim().length > 0) {
    const node = normalizeModuleNode(params.issueText);
    modules.push({
      name: params.issueText.trim(),
      reportedOnly: true,
      node,
      node_label: getModuleNodeLabel(node),
      origin_type: null,
      quantity: 1,
    });
  }

  return modules;
}

export function buildMarketingOffers(params: {
  passportType: "sale" | "repair";
  deviceTitle: string;
  replacedNodes: PhoneModuleNode[];
  baseShopUrl?: string;
}): MarketingBlock {
  const baseShop = (params.baseShopUrl ?? `${getSiteUrl().origin}/shop`).replace(/\/$/, "");
  const cleanTitle = params.deviceTitle.trim();
  const deviceLabel = cleanTitle || "вашого смартфона";
  const primaryNode = params.replacedNodes[0] ?? "other";

  const sharedItems: MarketingOfferItem[] = [
    {
      title: "Смартфони з гарантією",
      subtitle: "Перевірені моделі в наявності",
      tag: "Каталог",
      category: "phones",
      url: `${baseShop}/catalog`,
    },
    {
      title: "Вигідний Trade-In",
      subtitle: `Оцінимо ${deviceLabel} у залік нового`,
      tag: "Обмін",
      category: "trade-in",
      url: `${baseShop}/trade-in`,
    },
  ];

  if (params.passportType === "repair") {
    if (primaryNode === "display") {
      return {
        content_version: 2,
        headline: "Захистіть новий екран",
        subcopy: `Підберіть захисне скло або чохол із бортиком для ${deviceLabel}, щоб зберегти дисплей без подряпин`,
        promo_code: "",
        promo_badge: "",
        shop_url: `${baseShop}/accessories`,
        items: sharedItems,
      };
    }

    if (primaryNode === "battery") {
      return {
        content_version: 2,
        headline: "Бережіть нову батарею",
        subcopy: `Оригінальні блоки GaN та перевірені кабелі для ${deviceLabel} зберігають ресурс акумулятора надовго`,
        promo_code: "",
        promo_badge: "",
        shop_url: `${baseShop}/accessories`,
        items: sharedItems,
      };
    }

    if (primaryNode === "charging_port") {
      return {
        content_version: 2,
        headline: "Надійне живлення після сервісу",
        subcopy: `Доглядайте за роз’ємом ${deviceLabel}: сертифіковані кабелі та блоки живлення без стрибків напруги`,
        promo_code: "",
        promo_badge: "",
        shop_url: `${baseShop}/accessories`,
        items: sharedItems,
      };
    }

    if (primaryNode === "software") {
      return {
        content_version: 2,
        headline: "Доповніть захист після налаштування",
        subcopy: `Перевірені аксесуари та захист корпусу для ${deviceLabel} з гарантією якості в МобіМаркет`,
        promo_code: "",
        promo_badge: "",
        shop_url: `${baseShop}/accessories`,
        items: sharedItems,
      };
    }

    return {
      content_version: 2,
      headline: "Аксесуари після ремонту",
      subcopy: `Підібрали перевірений захист, зарядки та чохли для ${deviceLabel} у магазині МобіМаркет`,
      promo_code: "",
      promo_badge: "",
      shop_url: `${baseShop}/accessories`,
      items: sharedItems,
    };
  }

  return {
    content_version: 2,
    headline: "Аксесуари до вашого телефона",
    subcopy: `Захисне скло, чохли та швидкі зарядки для ${deviceLabel}, а також вигідний Trade-In у МобіМаркет`,
    promo_code: "",
    promo_badge: "",
    shop_url: `${baseShop}/accessories`,
    items: sharedItems,
  };
}
