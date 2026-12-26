import { isChargerCableKit } from "./accessories-specs";
import { compatibilityModels, matchesListedModel } from "./shop-models";
import type { CartItem } from "@/lib/shop-cart";
import type { PublicShopAccessory, PublicShopDevice } from "@/types/shop";

export type CompatibilityProfile = Pick<PublicShopDevice,
  "id" | "type" | "brand" | "model" | "screen_size" | "charging_port" | "max_charging_watts" | "status"
>;

function normalizeQuery(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? "";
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
 * Scores how relevant an accessory is to a target model / title query.
 * Prevents false positives when only a generic brand word (e.g. "redmi") matches.
 */
export function scoreAccessoryCompatibility(
  accessory: PublicShopAccessory,
  modelQuery: string | null,
): number {
  const trimmedQuery = normalizeQuery(modelQuery);
  if (!trimmedQuery) return 0;

  if (accessory.compatible_model?.trim()) {
    return matchesListedModel(trimmedQuery, accessory.compatible_model) ? 3 : 0;
  }
  return 0;
}

/**
 * Strict compatibility scorer for a full PublicShopDevice (used on `/shop/device/[id]`).
 * Returns negative score when strictly incompatible (must be excluded).
 */
export function scoreAccessoryForDevice(
  accessory: PublicShopAccessory,
  device: CompatibilityProfile,
): number {
  const deviceTitle = [device.brand, device.model].filter(Boolean).join(" ").trim();
  const devicePort = normalizePort(device.charging_port);
  const deviceDiagonal = parseDiagonalInches(device.screen_size);
  const accDiagonal = parseDiagonalInches(accessory.screen_size);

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

    return 0;
  }

  // Device profiles contain a socket and wattage, but no negotiated protocol.
  if (!devicePort || !["type-c", "micro-usb", "lightning"].includes(devicePort)) return 0;
  if (device.type === "laptop") return 0;

  if (accessory.type === "cable") {
    // The input may be USB-C even when the phone end is Lightning.
    const output = normalizePort(accessory.connector_out);
    if (output !== devicePort || !sourceSockets(accessory.connector_in).length) return 0;
    return 8;
  }

  if (accessory.type === "charger" || accessory.type === "powerbank") {
    const sockets = sourceSockets(accessory.connector_out);
    if (!sockets.length || !accessory.power_watts) return 0;
    // No dedicated field for the included cable's phone end.
    if (isChargerCableKit(accessory.type, accessory.name) ||
        /кабел|cables?|magsafe|бездротов|\bqi\b/i.test(accessory.name + " " + accessory.connector_out)) return 0;
    if (accessory.type === "powerbank") return 2;
    return device.max_charging_watts && accessory.power_watts >= device.max_charging_watts ? 6 : 4;
  }
  return 0;
}

function sourceSockets(value: string | null) {
  const sockets: string[] = [];
  if (/usb[ -]?a\b/i.test(value ?? "")) sockets.push("USB-A");
  if (/(?:type|usb)[ -]?c\b/i.test(value ?? "")) sockets.push("USB-C");
  return sockets;
}

export function matchesCableSource(cable: PublicShopAccessory, source: PublicShopAccessory) {
  const sockets = sourceSockets(source.connector_out);
  return sourceSockets(cable.connector_in).some(socket => sockets.includes(socket));
}

export function recommendationLabel(item: PublicShopAccessory) {
  if (item.type === "screen_protector" || item.type === "case") return "Для цієї моделі";
  if (item.type === "cable") return [item.connector_in, item.connector_out].join(" → ");
  return "Вихід " + sourceSockets(item.connector_out).join(" / ");
}

// Keep different categories first and never propose a cable and incompatible power source together.
export function diversePicks(ranked: PublicShopAccessory[], limit: number, existing: PublicShopAccessory[] = []) {
  const picks: PublicShopAccessory[] = [];
  const chosen = [...existing];
  for (const item of ranked) {
    if (chosen.some(other => other.type === item.type)) continue;
    if (item.type === "cable" && chosen.some(other =>
      ["charger", "powerbank"].includes(other.type) && !matchesCableSource(item, other))) continue;
    if (["charger", "powerbank"].includes(item.type) && chosen.some(other =>
      other.type === "cable" && !matchesCableSource(other, item))) continue;
    picks.push(item);
    chosen.push(item);
    if (picks.length >= limit) break;
  }
  return picks;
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

  const ranked = inStock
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
    });
  return diversePicks(ranked.map(entry => entry.item), safeLimit);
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

// Only suggest a matching case or glass. A glass SKU cannot establish a charging port.
export function selectCrossSellForAccessory(
  current: PublicShopAccessory,
  pool: ReadonlyArray<PublicShopAccessory>,
  limit = 4,
): PublicShopAccessory[] {
  const target = current.type === "case" ? "screen_protector" : current.type === "screen_protector" ? "case" : null;
  const models = compatibilityModels(current.compatible_model);
  if (!target || !models.length || current.stock <= 0) return [];
  return pool.filter(item => item.type === target && item.status === "active" && item.stock > 0 &&
    models.some(model => matchesListedModel(model, item.compatible_model)))
    .slice(0, Math.max(0, Math.min(20, limit)));
}

export function selectReplacement(current: PublicShopAccessory, pool: ReadonlyArray<PublicShopAccessory>) {
  return pool.filter(item => {
    if (item.id === current.id || item.type !== current.type || item.stock < 1 || item.status !== "active") return false;
    if (current.type === "case" || current.type === "screen_protector") {
      const models = compatibilityModels(current.compatible_model);
      return models.length > 0 && models.every(model => matchesListedModel(model, item.compatible_model));
    }
    if (current.type === "cable") {
      return Boolean(current.connector_in && current.connector_out && item.connector_in === current.connector_in &&
        item.connector_out === current.connector_out && current.power_watts && item.power_watts &&
        item.power_watts >= current.power_watts);
    }
    return false;
  }).sort((a,b) => Math.abs(current.price-a.price) - Math.abs(current.price-b.price))[0] ?? null;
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

    const score = matchesListedModel(deviceLabel, compat) ? scoreAccessoryForDevice(accessory, device) : 0;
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
  profiles: ReadonlyArray<CompatibilityProfile> = [],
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

  const deviceIds = new Set(cartItems.filter(item => item.item_type === "device").map(item => item.item_id));
  const targets = profiles.filter(profile => profile.status === "in_stock" && deviceIds.has(profile.id));

  const existing = pool.filter(acc => cartAccessoryIds.has(acc.id));
  if (!deviceIds.size) {
    return existing.flatMap(item => selectCrossSellForAccessory(item, candidates, safeLimit))
      .filter((item, i, all) => all.findIndex(other => other.id === item.id) === i).slice(0, safeLimit);
  }
  const ranked = candidates
    .map((acc, index) => {
      // Never infer compatibility from the unverified local cart title or from a bundle.
      const score = targets.reduce((best, device) => Math.max(best, scoreAccessoryForDevice(acc, device)), 0);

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
    .map((entry) => entry.acc);
  return diversePicks(ranked, safeLimit, existing);
}
