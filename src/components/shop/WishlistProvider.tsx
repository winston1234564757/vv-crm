"use client";

import { isDiagnosticExport } from "@/lib/shop-media";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

export interface WishlistItem {
  id: string;
  kind: "device" | "accessory";
  title: string;
  price: number;
  photoUrl: string | null;
  href: string;
  subtitle?: string | null;
}

interface WishlistContextValue {
  items: WishlistItem[];
  hydrated: boolean;
  isSaved: (id: string) => boolean;
  toggleItem: (item: WishlistItem) => void;
  removeItem: (id: string) => void;
  openDrawer: () => void;
  closeDrawer: () => void;
}

const STORAGE_KEY = "mm_wishlist_v1";
const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedParsed: WishlistItem[] = [];
const SERVER_EMPTY: WishlistItem[] = [];

function emitChange() {
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) emitChange();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getSnapshot(): WishlistItem[] {
  if (typeof window === "undefined") return SERVER_EMPTY;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? "[]";
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      const parsed = JSON.parse(raw) as unknown;
      cachedParsed = Array.isArray(parsed)
        ? (parsed.filter(
            (x) =>
              x &&
              typeof x === "object" &&
              typeof (x as WishlistItem).id === "string" &&
              typeof (x as WishlistItem).title === "string",
          ) as WishlistItem[]).map(item => isDiagnosticExport(item.photoUrl) ? {...item, photoUrl:null} : item)
        : [];
    }
    return cachedParsed;
  } catch {
    return SERVER_EMPTY;
  }
}

function getServerSnapshot(): WishlistItem[] {
  return SERVER_EMPTY;
}

function writeStorage(next: WishlistItem[]) {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(next);
    cachedRaw = serialized;
    cachedParsed = next;
    window.localStorage.setItem(STORAGE_KEY, serialized);
    emitChange();
  } catch {
    // Ignore storage quota / private mode errors
  }
}

const emptySubscribe = () => () => {};

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const router = useRouter();

  const isSaved = useCallback(
    (id: string) => hydrated && items.some((item) => item.id === id),
    [hydrated, items],
  );

  const toggleItem = useCallback((item: WishlistItem) => {
    const current = getSnapshot();
    const exists = current.some((x) => x.id === item.id);
    const next = exists
      ? current.filter((x) => x.id !== item.id)
      : [item, ...current].slice(0, 40);
    writeStorage(next);
  }, []);

  const removeItem = useCallback((id: string) => {
    const current = getSnapshot();
    writeStorage(current.filter((x) => x.id !== id));
  }, []);

  const openDrawer = useCallback(() => router.push("/shop/wishlist"), [router]);
  const closeDrawer = useCallback(() => router.push("/shop/catalog"), [router]);

  const value = useMemo<WishlistContextValue>(
    () => ({
      items,
      hydrated,
      isSaved,
      toggleItem,
      removeItem,
      openDrawer,
      closeDrawer,
    }),
    [items, hydrated, isSaved, toggleItem, removeItem, openDrawer, closeDrawer],
  );

  return (
    <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return ctx;
}
