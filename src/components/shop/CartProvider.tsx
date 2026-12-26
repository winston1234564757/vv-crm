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
import { useCareRequests } from "./useCareRequests";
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
  reviewCart,
  type StockSnapshot,
  subtractPurchasedItems,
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
  calculator?: import("@/lib/repair-booking").RepairCalculation;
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
  addAccessory: (acc: PublicShopAccessory, qty?: number, expected?: number) => void;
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

function storeCartPromo(value: ValidatedPromoOffer | null) {
  if (value) promoStore.writeRaw(JSON.stringify(value));
  else promoStore.clearRaw();
}

export function acceptCatalogPrices(stock: Map<string, StockSnapshot>) {
  updateStoredCart(current => {
    const review = reviewCart(current, stock);
    return review.conflicts.length ? current : review.revised;
  });
}

export function completePurchase(purchased: CartItem[], cartPromo?: ValidatedPromoOffer | null) {
  updateStoredCart(current => subtractPurchasedItems(current, purchased));
  if (cartPromo && parseStoredPromo(promoStore.getSnapshot())?.code === cartPromo.code) {
    promoStore.clearRaw();
  }
}

export function usePromoControls(items: CartItem[], store: (promo: ValidatedPromoOffer | null) => void) {
  const [promoError, setPromoError] = useState<string | null>(null);
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);

  const clearPromoCode = useCallback(() => {
    store(null);
    setPromoError(null);
  }, [store]);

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
          store(res.data);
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
    [items, store],
  );

  return { promoError, isApplyingPromo, applyPromoCode, clearPromoCode };
}

interface CartProviderProps {
  children: ReactNode;
  categoryLookup: Record<string, string>;
  bundles?: PublicShopBundleRule[];
  freeShippingThreshold?: number;
}

export function CartProvider({
  children,
  categoryLookup,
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
  const addDevice = useCallback((device: PublicShopDevice) => {
    updateStoredCart((prev) => addItemToCart(prev, deviceToCartCandidate(device), 1));
  }, []);

  const addAccessory = useCallback((acc: PublicShopAccessory, qty = 1, expected = 0) => {
    updateStoredCart(prev => {
      // The same tap may arrive twice before React paints the cart state.
      const current = prev.find(line => line.item_type === "accessory" && line.item_id === acc.id);
      if ((current?.quantity ?? 0) !== expected || expected + qty > acc.stock) return prev;
      return addItemToCart(prev, accessoryToCartCandidate(acc), qty);
    });
  }, []);

  const {forget} = useCareRequests();
  const updateQty = useCallback(
    (itemType: CartItemType, itemId: string, nextQty: number) => {
      if (nextQty <= 0) forget([{item_type:itemType,item_id:itemId}]);
      updateStoredCart((prev) => updateCartItemQty(prev, itemType, itemId, nextQty));
    },
    [forget],
  );

  const removeItem = useCallback((itemType: CartItemType, itemId: string) => {
    forget([{item_type:itemType,item_id:itemId}]);
    updateStoredCart((prev) => removeCartItem(prev, itemType, itemId));
  }, [forget]);

  const { promoError, isApplyingPromo, applyPromoCode, clearPromoCode } = usePromoControls(items, storeCartPromo);

  const clearCart = useCallback(() => {
    forget(items);
    updateStoredCart(() => []);
    clearPromoCode();
  }, [clearPromoCode, forget, items]);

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
