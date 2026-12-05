"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useShopDraft } from "./useShopDraft";
import { verifyPromoCodeAction } from "@/lib/actions/shop";
import {
  CART_STORAGE_KEY,
  PROMO_STORAGE_KEY,
  accessoryToCartCandidate,
  addItemToCart,
  deviceToCartCandidate,
  getCartTotals,
  hasAnyActiveOverlay,
  parseStoredCart,
  parseStoredPromo,
  removeCartItem,
  updateCartItemQty,
  type CartItem,
  type CartItemType,
  type ShopOverlayId,
} from "@/lib/shop-cart";
import {
  computeCartPricingBreakdown,
  computeFreeShippingProgress,
} from "@/lib/shop-pricing";
import type {
  CartPricingBreakdown,
  FreeShippingProgress,
  PublicShopAccessory,
  PublicShopBundleRule,
  PublicShopDevice,
  PublicShopService,
  ValidatedPromoOffer,
} from "@/types/shop";

export interface RepairBookingPreset {
  deviceCategoryLabel?: string;
  brand?: string;
  deviceModel?: string;
  workLabels?: string[];
  estimatedPriceLabel?: string;
  estimatedDurationLabel?: string;
  issueDetails?: string;
  serviceCategoryKey?: string;
}

export interface CartContextValue {
  items: CartItem[];
  totalItems: number;
  subtotal: number;
  hydrated: boolean;
  crossSellPool: PublicShopAccessory[];
  bundles: PublicShopBundleRule[];
  freeShippingThreshold: number;
  appliedPromo: ValidatedPromoOffer | null;
  promoError: string | null;
  isApplyingPromo: boolean;
  applyPromoCode: (rawCode: string) => Promise<boolean>;
  clearPromoCode: () => void;
  pricingBreakdown: CartPricingBreakdown;
  freeShippingProgress: FreeShippingProgress;
  addDevice: (device: PublicShopDevice) => void;
  addAccessory: (acc: PublicShopAccessory, qty?: number) => void;
  updateQty: (itemType: CartItemType, itemId: string, nextQty: number) => void;
  removeItem: (itemType: CartItemType, itemId: string) => void;
  clearCart: () => void;
  openCart: () => void;
  closeCart: () => void;
  openCheckout: () => void;
  closeCheckout: () => void;
  bookingService: PublicShopService | null;
  bookingPreset: RepairBookingPreset | null;
  openServiceBooking: (
    service: PublicShopService | null,
    preset?: RepairBookingPreset | null,
  ) => void;
  closeServiceBooking: () => void;
  openTradeIn: (desiredDeviceId?: string | null) => void;
  closeTradeIn: () => void;
  setOverlayOpen: (id: ShopOverlayId, open: boolean) => void;
  hasActiveOverlay: boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

const INVALID_PROMO_FALLBACK =
  "Промокод недійсний або не застосовується до обраних товарів";

interface ExternalStorageStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => string;
  getServerSnapshot: () => string;
  writeRaw: (serialized: string) => void;
  clearRaw: () => void;
}

function createLocalStorageStore(storageKey: string): ExternalStorageStore {
  const listeners = new Set<() => void>();
  let memoryFallbackRaw: string | null = null;

  function emitChange(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);

    function handleStorage(event: StorageEvent) {
      if (event.key !== null && event.key !== storageKey) return;
      if (event.newValue === null) {
        memoryFallbackRaw = null;
      }
      listener();
    }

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

  function getSnapshot(): string {
    if (typeof window === "undefined") return "";
    try {
      const stored = window.localStorage.getItem(storageKey);
      if (stored !== null) return stored;
      return memoryFallbackRaw ?? "";
    } catch {
      return memoryFallbackRaw ?? "";
    }
  }

  function getServerSnapshot(): string {
    return "";
  }

  function writeRaw(serialized: string): void {
    memoryFallbackRaw = serialized;

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(storageKey, serialized);
      } catch {
        // Keep in-memory fallback when localStorage is unavailable or full.
      }
    }

    emitChange();
  }

  function clearRaw(): void {
    if (getSnapshot() === "" && memoryFallbackRaw === null) return;
    memoryFallbackRaw = null;

    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // Ignore storage errors when clearing fallback.
      }
    }

    emitChange();
  }

  return {
    subscribe,
    getSnapshot,
    getServerSnapshot,
    writeRaw,
    clearRaw,
  };
}

const cartStore = createLocalStorageStore(CART_STORAGE_KEY);
const promoStore = createLocalStorageStore(PROMO_STORAGE_KEY);

function updateStoredCart(updater: (prev: CartItem[]) => CartItem[]): void {
  const prev = parseStoredCart(cartStore.getSnapshot());
  const next = updater(prev);
  if (next === prev) return;
  cartStore.writeRaw(JSON.stringify(next));
}

const emptySubscribe = () => () => {};

interface CartProviderProps {
  children: ReactNode;
  crossSellPool?: PublicShopAccessory[];
  bundles?: PublicShopBundleRule[];
  freeShippingThreshold?: number;
}

export function CartProvider({
  children,
  crossSellPool = [],
  bundles = [],
  freeShippingThreshold = 0,
}: CartProviderProps) {
  const rawCart = useSyncExternalStore(
    cartStore.subscribe,
    cartStore.getSnapshot,
    cartStore.getServerSnapshot,
  );
  const rawPromo = useSyncExternalStore(
    promoStore.subscribe,
    promoStore.getSnapshot,
    promoStore.getServerSnapshot,
  );
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const items = useMemo(() => parseStoredCart(rawCart), [rawCart]);
  const appliedPromo = useMemo(() => parseStoredPromo(rawPromo), [rawPromo]);

  const router = useRouter();
  const [bookingService, setBookingService] = useShopDraft<PublicShopService | null>("booking-context", "service", null);
  const [bookingPreset, setBookingPreset] = useShopDraft<RepairBookingPreset | null>("booking-context", "preset", null);
  const [externalOverlays, setExternalOverlays] = useState<Set<ShopOverlayId>>(
    () => new Set(),
  );
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);

  const addDevice = useCallback((device: PublicShopDevice) => {
    updateStoredCart((prev) => addItemToCart(prev, deviceToCartCandidate(device), 1));
  }, []);

  const addAccessory = useCallback((acc: PublicShopAccessory, qty = 1) => {
    updateStoredCart((prev) => addItemToCart(prev, accessoryToCartCandidate(acc), qty));
  }, []);

  const updateQty = useCallback(
    (itemType: CartItemType, itemId: string, nextQty: number) => {
      updateStoredCart((prev) => updateCartItemQty(prev, itemType, itemId, nextQty));
    },
    [],
  );

  const removeItem = useCallback((itemType: CartItemType, itemId: string) => {
    updateStoredCart((prev) => removeCartItem(prev, itemType, itemId));
  }, []);

  const clearPromoCode = useCallback(() => {
    promoStore.clearRaw();
    setPromoError(null);
  }, []);

  const clearCart = useCallback(() => {
    updateStoredCart(() => []);
    promoStore.clearRaw();
    setPromoError(null);
  }, []);

  const applyPromoCode = useCallback(
    async (rawCode: string): Promise<boolean> => {
      const trimmed = rawCode.trim();
      if (!trimmed) {
        setPromoError("Введіть промокод");
        return false;
      }

      setIsApplyingPromo(true);
      setPromoError(null);

      try {
        const res = await verifyPromoCodeAction({
          code: trimmed,
          items: items.map((item) => ({
            item_type: item.item_type,
            item_id: item.item_id,
            quantity: item.quantity,
          })),
        });

        if (res.success && res.data) {
          promoStore.writeRaw(JSON.stringify(res.data));
          setPromoError(null);
          return true;
        }

        setPromoError(res.error ?? INVALID_PROMO_FALLBACK);
        return false;
      } catch {
        setPromoError("Не вдалося перевірити промокод. Спробуйте ще раз.");
        return false;
      } finally {
        setIsApplyingPromo(false);
      }
    },
    [items],
  );

  const openCart = useCallback(() => router.push("/shop/cart"), [router]);
  const closeCart = useCallback(() => router.push("/shop/catalog"), [router]);
  const openCheckout = useCallback(() => router.push("/shop/checkout"), [router]);
  const closeCheckout = useCallback(() => router.push("/shop/cart"), [router]);
  const openServiceBooking = useCallback((service: PublicShopService | null, preset?: RepairBookingPreset | null) => {
    setBookingService(service);
    setBookingPreset(preset ?? null);
    router.push(`/shop/repair/booking${service ? `?service=${encodeURIComponent(service.id)}` : ""}`);
  }, [router, setBookingService, setBookingPreset]);
  const closeServiceBooking = useCallback(() => router.push("/shop/repair"), [router]);
  const openTradeIn = useCallback((desiredDeviceId?: string | null) => {
    router.push(`/shop/trade-in/evaluate${desiredDeviceId ? `?device=${encodeURIComponent(desiredDeviceId)}` : ""}`);
  }, [router]);
  const closeTradeIn = useCallback(() => router.push("/shop/trade-in"), [router]);

  const setOverlayOpen = useCallback((id: ShopOverlayId, open: boolean) => {
    setExternalOverlays((prev) => {
      const alreadyOpen = prev.has(id);
      if (alreadyOpen === open) return prev;
      const next = new Set(prev);
      if (open) {
        next.add(id);
      } else {
        next.delete(id);
      }
      return next;
    });
  }, []);

  const totals = useMemo(() => getCartTotals(items), [items]);

  const categoryLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const acc of crossSellPool) {
      if (acc.id && acc.type) {
        map[acc.id] = acc.type;
      }
    }
    return map;
  }, [crossSellPool]);

  const pricingBreakdown = useMemo(
    () =>
      computeCartPricingBreakdown({
        items,
        bundles,
        promo: appliedPromo,
        categoryLookup,
      }),
    [items, bundles, appliedPromo, categoryLookup],
  );

  const freeShippingProgress = useMemo(
    () => computeFreeShippingProgress(pricingBreakdown.finalTotal, freeShippingThreshold),
    [pricingBreakdown.finalTotal, freeShippingThreshold],
  );

  const hasActiveOverlay = hasAnyActiveOverlay(externalOverlays);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalItems: totals.totalItems,
      subtotal: totals.subtotal,
      hydrated,
      crossSellPool,
      bundles,
      freeShippingThreshold,
      appliedPromo,
      promoError,
      isApplyingPromo,
      applyPromoCode,
      clearPromoCode,
      pricingBreakdown,
      freeShippingProgress,
      addDevice,
      addAccessory,
      updateQty,
      removeItem,
      clearCart,
      openCart,
      closeCart,
      openCheckout,
      closeCheckout,
      bookingService,
      bookingPreset,
      openServiceBooking,
      closeServiceBooking,
      openTradeIn,
      closeTradeIn,
      setOverlayOpen,
      hasActiveOverlay,
    }),
    [
      items,
      totals.totalItems,
      totals.subtotal,
      hydrated,
      crossSellPool,
      bundles,
      freeShippingThreshold,
      appliedPromo,
      promoError,
      isApplyingPromo,
      applyPromoCode,
      clearPromoCode,
      pricingBreakdown,
      freeShippingProgress,
      addDevice,
      addAccessory,
      updateQty,
      removeItem,
      clearCart,
      openCart,
      closeCart,
      openCheckout,
      closeCheckout,
      bookingService,
      bookingPreset,
      openServiceBooking,
      closeServiceBooking,
      openTradeIn,
      closeTradeIn,
      setOverlayOpen,
      hasActiveOverlay,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return ctx;
}
