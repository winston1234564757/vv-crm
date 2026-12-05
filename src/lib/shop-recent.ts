export const RECENTLY_VIEWED_STORAGE_KEY = "vv_shop_recently_viewed_v1";
export const RECENTLY_VIEWED_EVENT = "vv-shop-recent-change";
const MAX_RECENTLY_VIEWED = 8;

export interface RecentlyViewedEntry {
  item_type: "device" | "accessory";
  item_id: string;
  viewed_at: number;
}

let cachedRawSnapshot: string | null | undefined;
let cachedParsedSnapshot: RecentlyViewedEntry[] = [];
const EMPTY_RECENTLY_VIEWED: RecentlyViewedEntry[] = [];

function sanitizeRecentlyViewedEntries(input: unknown): RecentlyViewedEntry[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const cleaned: RecentlyViewedEntry[] = [];

  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const itemType = (raw as { item_type?: unknown }).item_type;
    const itemId = (raw as { item_id?: unknown }).item_id;
    const viewedAt = (raw as { viewed_at?: unknown }).viewed_at;

    if (itemType !== "device" && itemType !== "accessory") continue;
    if (typeof itemId !== "string" || itemId.trim().length === 0) continue;

    const dedupeKey = `${itemType}:${itemId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    cleaned.push({
      item_type: itemType,
      item_id: itemId,
      viewed_at:
        typeof viewedAt === "number" && Number.isFinite(viewedAt)
          ? viewedAt
          : 0,
    });

    if (cleaned.length >= MAX_RECENTLY_VIEWED) break;
  }

  return cleaned;
}

/**
 * Reads recently viewed storefront items from localStorage with reference-stable
 * snapshot caching for React's useSyncExternalStore.
 */
export function getRecentlyViewedSnapshot(): RecentlyViewedEntry[] {
  if (typeof window === "undefined") return EMPTY_RECENTLY_VIEWED;
  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_STORAGE_KEY);
    if (raw === cachedRawSnapshot) return cachedParsedSnapshot;
    cachedRawSnapshot = raw;
    if (!raw) {
      cachedParsedSnapshot = EMPTY_RECENTLY_VIEWED;
      return cachedParsedSnapshot;
    }
    const parsed: unknown = JSON.parse(raw);
    const sanitized = sanitizeRecentlyViewedEntries(parsed);
    cachedParsedSnapshot =
      sanitized.length > 0 ? sanitized : EMPTY_RECENTLY_VIEWED;
    return cachedParsedSnapshot;
  } catch {
    cachedRawSnapshot = null;
    cachedParsedSnapshot = EMPTY_RECENTLY_VIEWED;
    return cachedParsedSnapshot;
  }
}

export function getRecentlyViewedServerSnapshot(): RecentlyViewedEntry[] {
  return EMPTY_RECENTLY_VIEWED;
}

/**
 * Subscribes to same-tab and cross-tab updates for recently viewed items.
 */
export function subscribeRecentlyViewed(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === RECENTLY_VIEWED_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(RECENTLY_VIEWED_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(RECENTLY_VIEWED_EVENT, callback);
  };
}

/**
 * Prepends an item to recently viewed history (deduplicated, capped at 8).
 */
export function recordRecentlyViewed(
  itemType: "device" | "accessory",
  itemId: string,
): void {
  if (typeof window === "undefined" || !itemId.trim()) return;
  try {
    const existing = getRecentlyViewedSnapshot().filter(
      (entry) => !(entry.item_type === itemType && entry.item_id === itemId),
    );
    const next: RecentlyViewedEntry[] = [
      { item_type: itemType, item_id: itemId, viewed_at: Date.now() },
      ...existing,
    ].slice(0, MAX_RECENTLY_VIEWED);
    const raw = JSON.stringify(next);
    window.localStorage.setItem(RECENTLY_VIEWED_STORAGE_KEY, raw);
    cachedRawSnapshot = raw;
    cachedParsedSnapshot = next;
    window.dispatchEvent(new Event(RECENTLY_VIEWED_EVENT));
  } catch {
    // Ignore storage quota or private mode restrictions on optional history.
  }
}
