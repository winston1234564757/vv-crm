import type { CartItem } from "@/lib/shop-cart";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

const BRAND_NOISE_TOKENS = new Set([
  "apple",
  "iphone",
  "xiaomi",
  "redmi",
  "poco",
  "samsung",
  "galaxy",
  "realme",
  "oppo",
  "vivo",
  "oneplus",
  "zte",
  "blade",
  "blackview",
  "tab",
  "dell",
  "hp",
  "lenovo",
  "asus",
  "acer",
  "huawei",
  "honor",
  "motorola",
  "google",
  "pixel",
  "note",
  "pro",
  "max",
  "plus",
  "ultra",
  "lite",
  "mini",
  "4g",
  "5g",
]);

function normalizeQuery(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
}

function tokenizeQuery(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,/|()+-]+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

/**
 * Parses a screen diagonal like `6.1"`, `5.45"`, or `6,7` into a numeric inch value.
 */
export function parseDiagonalInches(
  raw: string | null | undefined,
): number | null {
  if (!raw) return null;
  const match = raw.replace(",", ".").match(/(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export type NormalizedPort =
  | "type-c"
  | "micro-usb"
  | "lightning"
  | "magsafe"
  | "dc"
  | "universal";

export function normalizePort(
  raw: string | null | undefined,
): NormalizedPort | null {
  const s = normalizeQuery(raw);
  if (!s) return null;
  if (s.includes("3 в 1") || s.includes("3-in-1") || s.includes("3в1")) {
    return "universal";
  }
  if (s.includes("type-c") || s.includes("usb-c") || s.includes("type c")) {
    return "type-c";
  }
  if (s.includes("micro")) {
    return "micro-usb";
  }
  if (s.includes("lightning") || s.includes("лайтнінг")) {
    return "lightning";
  }
  if (s.includes("magsafe")) {
    return "magsafe";
  }
  if (s === "dc" || s.includes("dc ")) {
    return "dc";
  }
  return null;
}

/**
 * Checks whether a candidate compatibility string (e.g. `"Redmi 14C / Poco C75"` or `"iPhone 13 / 13 Pro"`)
 * genuinely matches the target device title without false-positives on brand-only tokens like `"redmi"`.
 */
function hasStrictModelMatch(
  targetTitle: string,
  candidateRaw: string | null | undefined,
): number {
  const target = normalizeQuery(targetTitle);
  const candidate = normalizeQuery(candidateRaw);
  if (!target || !candidate) return 0;

  // Split multi-model compatibility lists by slash/comma
  const segments = candidate
    .split(/[/,|]+/)
    .map((seg) => seg.trim())
    .filter((seg) => seg.length >= 2);

  const targetTokens = tokenizeQuery(target);
  const modelKeyTokens = targetTokens.filter(
    (t) => !BRAND_NOISE_TOKENS.has(t) || /\d/.test(t),
  );

  for (const seg of segments) {
    if (seg === target || seg.includes(target)) {
      return 3;
    }
    if (seg.length >= 4 && target.includes(seg)) {
      return 3;
    }
    if (modelKeyTokens.length > 0) {
      const segTokens = tokenizeQuery(seg);
      const allKeyMatch = modelKeyTokens.every((kt) => segTokens.includes(kt));
      if (allKeyMatch) {
        return 2;
      }
    }
  }

  return 0;
}

/**
 * Scores how relevant an accessory is to a target model / title query.
 * Prevents false positives when only a generic brand word (e.g. "redmi") matches.
 */
export function scoreAccessoryCompatibility(
  accessory: PublicShopAccessory,
  modelQuery: string | null,
): number {
  const trimmedQuery = normalizeQuery(modelQuery);
  if (!trimmedQuery) return 0;

  const compatScore = hasStrictModelMatch(trimmedQuery, accessory.compatible_model);
  if (compatScore > 0) return compatScore;

  const nameScore = hasStrictModelMatch(trimmedQuery, accessory.name);
  if (nameScore > 0) return Math.min(2, nameScore);

  return 0;
}

/**
 * Strict compatibility scorer for a full PublicShopDevice (used on `/shop/device/[id]`).
 * Returns negative score when strictly incompatible (must be excluded).
 */
export function scoreAccessoryForDevice(
  accessory: PublicShopAccessory,
  device: PublicShopDevice,
): number {
  const deviceTitle = [device.brand, device.model].filter(Boolean).join(" ").trim();
  const devicePort = normalizePort(device.charging_port);
  const deviceDiagonal = parseDiagonalInches(device.screen_size);
  const accDiagonal = parseDiagonalInches(accessory.screen_size);
  const accOutPort =
    normalizePort(accessory.connector_out) ?? normalizePort(accessory.name);

  // 1. Screen protectors & cases
  if (accessory.type === "screen_protector" || accessory.type === "case") {
    if (device.type === "laptop") return -100;

    // Hard diagonal guard for screen protectors
    if (
      accessory.type === "screen_protector" &&
      deviceDiagonal !== null &&
      accDiagonal !== null &&
      Math.abs(deviceDiagonal - accDiagonal) > 0.15
    ) {
      return -100;
    }

    const modelMatch = scoreAccessoryCompatibility(accessory, deviceTitle);
    if (modelMatch > 0) {
      return 10 + modelMatch;
    }

    // Diagonal fallback ONLY for screen protectors with tight match (<= 0.08")
    if (
      accessory.type === "screen_protector" &&
      deviceDiagonal !== null &&
      accDiagonal !== null &&
      Math.abs(deviceDiagonal - accDiagonal) <= 0.08
    ) {
      return 5;
    }

    return 0;
  }

  // 2. Cables — strict port compatibility
  if (accessory.type === "cable") {
    if (devicePort && accOutPort && accOutPort !== "universal") {
      if (accOutPort !== devicePort) {
        return -100;
      }
      return 8;
    }
    if (accOutPort === "universal") return 6;
    return devicePort === null ? 2 : 0;
  }

  // 3. Chargers — port guard + wattage match
  if (accessory.type === "charger") {
    if (devicePort && devicePort !== "lightning" && accOutPort === "lightning") {
      return -100;
    }
    if (devicePort === "dc" && (accessory.power_watts ?? 0) < 45) {
      return -100;
    }
    if (
      device.max_charging_watts !== null &&
      accessory.power_watts !== null &&
      accessory.power_watts >= device.max_charging_watts
    ) {
      return 7;
    }
    return 4;
  }

  // 4. Universal complementary items (powerbanks, audio, mounts)
  if (accessory.type === "powerbank" || accessory.type === "headphones") {
    return 2;
  }
  if (accessory.type === "mount" && device.type !== "laptop") {
    return 1;
  }

  return 0;
}

/**
 * Selects strictly compatible in-stock accessories for a PublicShopDevice.
 * Never pads results with incompatible items (score <= 0 are excluded).
 */
export function selectRelatedAccessoriesForDevice(
  device: PublicShopDevice,
  accessories: ReadonlyArray<PublicShopAccessory>,
  limit = 4,
  excludeIds: ReadonlySet<string> = new Set(),
): PublicShopAccessory[] {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const inStock = accessories.filter(
    (item) =>
      item.stock > 0 && item.status === "active" && !excludeIds.has(item.id),
  );

  return inStock
    .map((item, index) => ({
      item,
      index,
      score: scoreAccessoryForDevice(item, device),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.item.stock !== a.item.stock) return b.item.stock - a.item.stock;
      return a.index - b.index;
    })
    .slice(0, safeLimit)
    .map((entry) => entry.item);
}

/**
 * Selects complementary in-stock accessories for a search string.
 * Excludes items with score <= 0 when a modelQuery is provided.
 */
export function selectRelatedAccessories(
  accessories: ReadonlyArray<PublicShopAccessory>,
  modelQuery: string | null,
  limit = 4,
  excludeIds: ReadonlySet<string> = new Set(),
): PublicShopAccessory[] {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const hasQuery = normalizeQuery(modelQuery).length > 0;
  const inStock = accessories.filter(
    (item) =>
      item.stock > 0 && item.status === "active" && !excludeIds.has(item.id),
  );

  return inStock
    .map((item, index) => ({
      item,
      index,
      score: scoreAccessoryCompatibility(item, modelQuery),
    }))
    .filter((entry) => !hasQuery || entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.item.stock !== a.item.stock) return b.item.stock - a.item.stock;
      return a.index - b.index;
    })
    .slice(0, safeLimit)
    .map((entry) => entry.item);
}

const COMPLEMENTARY_ACCESSORY_TYPES: Readonly<Record<string, ReadonlyArray<string>>> = {
  case: ["screen_protector", "charger", "cable", "powerbank"],
  screen_protector: ["case", "charger", "cable"],
  charger: ["cable", "powerbank", "case", "screen_protector"],
  cable: ["charger", "powerbank", "adapter"],
  powerbank: ["cable", "charger"],
  headphones: ["case", "charger", "cable"],
  adapter: ["cable", "charger"],
  mount: ["charger", "cable", "case"],
  storage: ["adapter", "cable"],
};

export function selectCrossSellForAccessory(
  current: PublicShopAccessory,
  pool: ReadonlyArray<PublicShopAccessory>,
  limit = 4,
): PublicShopAccessory[] {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const complementaryTypes = COMPLEMENTARY_ACCESSORY_TYPES[current.type] ?? [];
  const compatQuery = current.compatible_model ?? current.name;

  const candidates = pool.filter(
    (item) =>
      item.id !== current.id && item.stock > 0 && item.status === "active",
  );

  return candidates
    .map((item, index) => {
      const modelScore = scoreAccessoryCompatibility(item, compatQuery);
      const complementaryBonus = complementaryTypes.includes(item.type) ? 2 : 0;
      const differentTypeBonus = item.type !== current.type ? 1 : 0;
      return {
        item,
        index,
        score: modelScore * 2 + complementaryBonus + differentTypeBonus,
      };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.item.stock !== a.item.stock) return b.item.stock - a.item.stock;
      return a.index - b.index;
    })
    .slice(0, safeLimit)
    .map((entry) => entry.item);
}

export function selectCompatibleDevicesForAccessory(
  accessory: PublicShopAccessory,
  devices: ReadonlyArray<PublicShopDevice>,
  limit = 4,
): PublicShopDevice[] {
  const safeLimit = Math.max(1, Math.min(12, Math.floor(limit)));
  const compat = normalizeQuery(accessory.compatible_model);
  if (!compat) return [];

  const scored: Array<{ device: PublicShopDevice; score: number; index: number }> = [];

  devices.forEach((device, index) => {
    if (device.status !== "in_stock") return;
    const deviceLabel = [device.brand, device.model]
      .filter(Boolean)
      .join(" ")
      .trim();
    if (!deviceLabel) return;

    const score = hasStrictModelMatch(deviceLabel, compat);
    if (score > 0) {
      scored.push({ device, score, index });
    }
  });

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.index - b.index;
    })
    .slice(0, safeLimit)
    .map((entry) => entry.device);
}

export function selectCartCrossSell(
  cartItems: ReadonlyArray<CartItem>,
  pool: ReadonlyArray<PublicShopAccessory>,
  limit = 3,
): PublicShopAccessory[] {
  const safeLimit = Math.max(1, Math.min(10, Math.floor(limit)));
  const cartAccessoryIds = new Set(
    cartItems
      .filter((item) => item.item_type === "accessory")
      .map((item) => item.item_id),
  );

  const candidates = pool.filter(
    (acc) =>
      acc.stock > 0 &&
      acc.status === "active" &&
      !cartAccessoryIds.has(acc.id),
  );

  if (candidates.length === 0) return [];

  const queries = cartItems
    .map((item) => item.title.trim())
    .filter((title) => title.length > 0);

  return candidates
    .map((acc, index) => {
      let bestScore = 0;
      for (const query of queries) {
        const s = scoreAccessoryCompatibility(acc, query);
        if (s > bestScore) bestScore = s;
      }
      const isUniversal = acc.type === "powerbank" || acc.type === "headphones";
      const score = bestScore > 0 ? bestScore * 2 + 2 : isUniversal ? 1 : 0;

      return {
        acc,
        index,
        score,
      };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.acc.stock !== a.acc.stock) return b.acc.stock - a.acc.stock;
      return a.index - b.index;
    })
    .slice(0, safeLimit)
    .map((entry) => entry.acc);
}
