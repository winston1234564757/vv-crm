"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Activity } from "lucide-react";
import {
  IconAccessory,
  IconCheck,
  IconClose,
  IconDevice,
  IconPurchase,
  IconRepair,
  IconRocket,
  IconSale,
} from "@/components/icons";

function PhoneGlyph({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}
import { useCart } from "@/components/shop/CartProvider";
import { MobiMarketLogo } from "@/components/shop/MobiMarketLogo";
import { ShopSearch } from "@/components/shop/ShopSearch";
import { HeartGlyph } from "@/components/shop/HeartGlyph";
import { useWishlist } from "@/components/shop/WishlistProvider";
import { useOverlay } from "@/components/ui/useOverlay";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import type { ShopNavigationCategories } from "@/types/shop";

interface ShopHeaderProps {
  shopName: string;
  navCategories: ShopNavigationCategories;
  phone?: string;
}

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

const DEFAULT_PHONE = "+380 96 795 34 88";

export function ShopHeader({
  navCategories,
  phone = DEFAULT_PHONE,
}: ShopHeaderProps) {
  const pathname = usePathname();
  const isClient = useIsClient();
  const drawerTitleId = useId();

  const { totalItems, hydrated, setOverlayOpen } = useCart();
  const {
    items: wishlistItems,
    hydrated: wishlistHydrated,
  } = useWishlist();
  const wishlistCount = wishlistHydrated ? wishlistItems.length : 0;

  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null);
  const [openSupportPath, setOpenSupportPath] = useState<string | null>(null);
  const isMenuOpen = openMenuPath === pathname;
  const isSupportOpen = openSupportPath === pathname;
  const supportRef = useRef<HTMLDivElement>(null);

  const isTrackActive = pathname?.startsWith("/track") ?? false;
  const isCatalogActive = pathname?.startsWith("/shop/catalog") ?? false;
  const isAccessoriesActive = pathname?.startsWith("/shop/accessories") ?? false;
  const isRepairActive = pathname?.startsWith("/shop/repair") ?? false;
  const isTradeInActive = pathname?.startsWith("/shop/trade-in") ?? false;
  const displayCount = hydrated ? totalItems : 0;
  const cartAriaLabel =
    displayCount > 0
      ? `Відкрити кошик: ${displayCount} ${pluralUk(displayCount, "товар", "товари", "товарів")}`
      : "Відкрити кошик";

  const closeMenu = useCallback(() => {
    setOpenMenuPath(null);
  }, []);

  const drawerPanelRef = useOverlay(isMenuOpen, closeMenu);

  useEffect(() => {
    setOverlayOpen("menu", isMenuOpen);
    return () => {
      setOverlayOpen("menu", false);
    };
  }, [isMenuOpen, setOverlayOpen]);

  // Close support popover on outside click or Escape
  useEffect(() => {
    if (!isSupportOpen) return;
    function handleOutside(e: PointerEvent) {
      if (supportRef.current && !supportRef.current.contains(e.target as Node)) {
        setOpenSupportPath(null);
      }
    }
    function handleEsc(e: globalThis.KeyboardEvent) {
      if (e.key === "Escape") setOpenSupportPath(null);
    }
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [isSupportOpen]);

  const handleSupportKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "Escape") setOpenSupportPath(null);
  };

  const telHref = `tel:${phone.replace(/[^\d+]/g, "")}`;

  return (
    <>
      <header className="sticky top-0 z-[var(--z-sticky)] border-b border-[#0B1220]/6 bg-white">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6 lg:h-16">
          {/* LEFT ZONE: Menu Pill + Search (Desktop) / Menu Trigger (Mobile) */}
          <div className="flex items-center gap-2 lg:min-w-0 lg:flex-1">
            <button
              type="button"
              onClick={() =>
                setOpenMenuPath((prev) => (prev === pathname ? null : pathname))
              }
              aria-expanded={isMenuOpen}
              aria-label={isMenuOpen ? "Закрити меню" : "Відкрити меню"}
              className={cn(
                "inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-full px-3 sm:px-3.5 text-sm font-semibold transition-[background-color,color,transform] active:scale-[0.97] cursor-pointer",
                isMenuOpen
                  ? "bg-[#1338BE] text-white"
                  : "bg-[#EDF1FA] text-[#0B1220] hover:bg-[#E2E8F6]",
              )}
            >
              {/* Animated 2-line hamburger -> X */}
              <span className="relative flex h-4 w-4 flex-col items-center justify-center">
                <span
                  className={cn(
                    "absolute h-[1.75px] w-4 rounded-full bg-current transition-transform duration-200",
                    isMenuOpen ? "rotate-45" : "-translate-y-1",
                  )}
                />
                <span
                  className={cn(
                    "absolute h-[1.75px] w-4 rounded-full bg-current transition-transform duration-200",
                    isMenuOpen ? "-rotate-45" : "translate-y-1",
                  )}
                />
              </span>
              <span className="hidden sm:inline">Меню</span>
            </button>

            <div className="hidden lg:block lg:w-64 xl:w-72">
              <ShopSearch navCategories={navCategories} />
            </div>
          </div>

          {/* CENTER ZONE: Strict MM Brand Anchor */}
          <Link
            href="/shop"
            className="shrink-0 rounded-xl px-1 py-1 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1338BE]"
            aria-label="МобіМаркет — на головну"
          >
            <span className="sm:hidden">
              <MobiMarketLogo size="sm" className="mm-header-logo" />
            </span>
            <span className="hidden sm:inline-flex">
              <MobiMarketLogo size="md" />
            </span>
          </Link>

          {/* RIGHT ZONE: Utilities & Conversion */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 lg:min-w-0 lg:flex-1">
            {/* Mobile search slot (Slot 3 of 4 on mobile) */}
            <div className="lg:hidden">
              <ShopSearch navCategories={navCategories} />
            </div>

            {/* Desktop: Status /track pill */}
            <Link
              href="/track"
              className={cn(
                "hidden lg:inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors",
                isTrackActive
                  ? "bg-[#EEF3FF] font-semibold text-[#1338BE]"
                  : "bg-[#F6F8FC] text-[#475569] hover:bg-[#EDF1FA] hover:text-[#0B1220]",
              )}
            >
              <span className="text-[#1338BE]">
                <Activity size={15} strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span>Статус</span>
            </Link>

            {/* Desktop: Wishlist button */}
            <Link href="/shop/wishlist"
              aria-label={`Відкрити обране (${wishlistCount})`}
              className="relative hidden lg:inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#DDE4F0] bg-[#F6F8FC] text-[#0B1220] transition-colors hover:border-[#1338BE] hover:bg-[#EEF3FF] hover:text-[#1338BE] cursor-pointer"
            >
              <HeartGlyph filled={wishlistCount > 0} size={16} />
              {wishlistCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#93C901] px-1 py-0.5 text-[10px] font-bold leading-none text-[#0B1220] tabular-nums">
                  {wishlistCount}
                </span>
              ) : null}
            </Link>

            {/* Desktop: Support phone popover */}
            <div ref={supportRef} className="relative hidden lg:block">
              <button
                type="button"
                onClick={() =>
                  setOpenSupportPath((prev) =>
                    prev === pathname ? null : pathname,
                  )
                }
                onKeyDown={handleSupportKeyDown}
                aria-expanded={isSupportOpen}
                aria-label="Контакти та графік роботи"
                className={cn(
                  "inline-flex h-10 w-10 items-center justify-center rounded-full border transition-colors cursor-pointer",
                  isSupportOpen
                    ? "border-[#1338BE] bg-[#EEF3FF] text-[#1338BE]"
                    : "border-[#DDE4F0] bg-[#F6F8FC] text-[#0B1220] hover:bg-[#EDF1FA]",
                )}
              >
                <PhoneGlyph size={16} />
              </button>

              <AnimatePresence>
                {isSupportOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 top-12 z-[var(--z-dropdown)] w-72 rounded-2xl border border-[#DDE4F0] bg-white p-4 shadow-xl"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                      Жива підтримка та сервіс
                    </p>
                    <a
                      href={telHref}
                      className="mt-1.5 block font-display text-lg font-bold text-[#1338BE] hover:underline tabular-nums"
                    >
                      {phone}
                    </a>
                    <p className="mt-1 text-xs text-[#475569]">
                      Пн – Сб: 9:00 – 18:00 · Нд — вихідний
                    </p>
                    <div className="mt-3 flex gap-2">
                      <a
                        href={telHref}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1338BE] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B5FFF]"
                      >
                        <PhoneGlyph size={13} />
                        Зателефонувати
                      </a>
                      <Link
                        href="/shop/repair"
                        className="inline-flex items-center justify-center rounded-full bg-[#EDF1FA] px-3 py-2 text-xs font-semibold text-[#0B1220] transition-colors hover:bg-[#E2E8F6]"
                      >
                        Ремонт
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Cart Pill CTA (Cobalt + Lime counter dot with #0B1220 text) */}
            <Link href="/shop/cart"
              aria-label={cartAriaLabel}
              className="inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#1338BE] px-3.5 text-sm font-semibold text-white transition-[background-color,color,transform] hover:bg-[#0B5FFF] active:scale-[0.97] cursor-pointer"
            >
              <IconPurchase size={16} />
              <span className="hidden sm:inline">Кошик</span>
              <span
                aria-live="polite"
                aria-atomic="true"
                className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-[#93C901] px-1.5 py-0.5 text-[11px] font-bold leading-none text-[#0B1220] tabular-nums"
              >
                {displayCount}
              </span>
            </Link>
          </div>
        </div>
      </header>

      {/* Category navigation on every viewport */}
      <nav
        aria-label="Швидка навігація"
        className="border-b border-[#DDE4F0] bg-white"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-1.5 lg:justify-center [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-6">
          <Link
            href="/shop/catalog"
            aria-current={isCatalogActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-[background-color,color,transform] active:scale-[0.97]",
              isCatalogActive
                ? "bg-[#1338BE] text-white"
                : "text-[#475569] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <IconDevice size={14} />
            <span>Техніка</span>
          </Link>

          <Link
            href="/shop/accessories"
            aria-current={isAccessoriesActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-[background-color,color,transform] active:scale-[0.97]",
              isAccessoriesActive
                ? "bg-[#1338BE] text-white"
                : "text-[#475569] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <IconAccessory size={14} />
            <span>Аксесуари</span>
          </Link>

          <Link
            href="/shop/repair"
            aria-current={isRepairActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-[background-color,color,transform] active:scale-[0.97]",
              isRepairActive
                ? "bg-[#1338BE] text-white"
                : "text-[#475569] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <IconRepair size={14} />
            <span>Ремонт</span>
          </Link>

          <Link
            href="/shop/trade-in"
            aria-current={isTradeInActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-[background-color,color,transform] active:scale-[0.97]",
              isTradeInActive
                ? "bg-[#1338BE] text-white"
                : "text-[#475569] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <IconRocket size={14} />
            <span>Trade-In</span>
          </Link>

          <Link
            href="/track"
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap transition-[background-color,color,transform] active:scale-[0.97] lg:hidden",
              isTrackActive
                ? "bg-[#1338BE] text-white"
                : "text-[#475569] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <Activity size={14} strokeWidth={2.2} aria-hidden="true" />
            <span>Статус</span>
          </Link>

          <Link href="/shop/wishlist"
            aria-label={`Відкрити обране (${wishlistCount})`}
            className="inline-flex min-h-[44px] shrink-0 cursor-pointer lg:hidden items-center gap-1.5 rounded-full bg-[#F6F8FC] px-3.5 text-xs font-semibold text-[#0B1220] whitespace-nowrap ring-1 ring-[#DDE4F0] transition-[background-color,color,transform] hover:bg-[#EDF1FA] active:scale-[0.97]"
          >
            <HeartGlyph filled={wishlistCount > 0} size={14} />
            <span>Обране{wishlistCount > 0 ? ` (${wishlistCount})` : ""}</span>
          </Link>
        </div>
      </nav>

      {/* FLUID DIRECTORY OVERLAY (Desktop & Mobile Fullscreen) */}
      {isClient &&
        createPortal(
          <AnimatePresence>
            {isMenuOpen && (
              <div className="mm-storefront fixed inset-0 z-[var(--z-drawer)] flex flex-col">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="fixed inset-0 bg-[#0B1220]/35 backdrop-blur-sm"
                  onClick={closeMenu}
                />

                <motion.div
                  ref={drawerPanelRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={drawerTitleId}
                  initial={{ opacity: 0, y: -12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  className="relative z-10 mx-auto mt-2 w-[calc(100%-1rem)] max-w-6xl overflow-y-auto overscroll-contain rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:mt-4 sm:p-7 max-h-[calc(100dvh-1.5rem)]"
                >
                  {/* Overlay Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDE4F0] pb-4">
                    <div id={drawerTitleId} className="min-w-0">
                      <span className="sm:hidden">
                        <MobiMarketLogo size="sm" />
                      </span>
                      <span className="hidden sm:inline-flex">
                        <MobiMarketLogo size="md" showDescriptor />
                      </span>
                    </div>
                    <div className="flex items-center gap-2 sm:gap-3">
                      <Link
                        href="/shop/wishlist"
                        onClick={closeMenu}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#EDF1FA] px-3.5 py-2 text-xs font-semibold text-[#0B1220] hover:bg-[#E2E8F6] cursor-pointer"
                      >
                        <HeartGlyph filled={wishlistCount > 0} size={15} />
                        <span>Обране ({wishlistCount})</span>
                      </Link>
                      <a
                        href={telHref}
                        className="hidden sm:inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#EEF3FF] px-3.5 py-2 text-xs font-semibold text-[#1338BE] tabular-nums hover:bg-[#E2E8F6]"
                      >
                        <PhoneGlyph size={13} />
                        {phone}
                      </a>
                      <button
                        type="button"
                        onClick={closeMenu}
                        aria-label="Закрити меню"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#EDF1FA] text-[#0B1220] transition-colors hover:bg-[#E2E8F6] cursor-pointer"
                      >
                        <IconClose size={18} />
                      </button>
                    </div>
                  </div>

                  {/* 4-Pillar Ecosystem Directory */}
                  <div className="mt-5 grid grid-cols-1 gap-4 sm:mt-6 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
                    {/* 1. Devices */}
                    <div className="rounded-2xl bg-[#EEF3FF]/65 p-4">
                      <Link
                        href="/shop/catalog"
                        onClick={closeMenu}
                        className="flex min-h-[44px] items-center gap-2.5 font-display text-sm font-bold text-[#0B1220] hover:text-[#1338BE]"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1338BE] text-white">
                          <IconDevice size={16} />
                        </span>
                        Техніка з гарантією
                      </Link>
                      <ul className="mt-2.5 space-y-1 text-sm">
                        <li>
                          <Link
                            href="/shop/catalog"
                            onClick={closeMenu}
                            className="flex min-h-[40px] items-center rounded-xl px-2.5 py-1.5 font-medium text-[#1338BE] hover:bg-white"
                          >
                            Уся техніка →
                          </Link>
                        </li>
                        {navCategories.deviceTypes.slice(0, 5).map((cat) => (
                          <li key={cat.key}>
                            <Link
                              href={`/shop/catalog?deviceType=${encodeURIComponent(cat.key)}`}
                              onClick={closeMenu}
                              className="flex min-h-[40px] items-center justify-between rounded-xl px-2.5 py-1.5 text-[#475569] hover:bg-white hover:text-[#0B1220]"
                            >
                              <span>{cat.label}</span>
                              <span className="text-xs text-[#64748B] tabular-nums">
                                {cat.count}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* 2. Accessories */}
                    <div className="rounded-2xl bg-[#F1F8DC]/75 p-4">
                      <Link
                        href="/shop/accessories"
                        onClick={closeMenu}
                        className="flex min-h-[44px] items-center gap-2.5 font-display text-sm font-bold text-[#0B1220] hover:text-[#1338BE]"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#93C901] text-[#0B1220]">
                          <IconAccessory size={16} />
                        </span>
                        Аксесуари
                      </Link>
                      <ul className="mt-2.5 space-y-1 text-sm">
                        <li>
                          <Link
                            href="/shop/accessories"
                            onClick={closeMenu}
                            className="flex min-h-[40px] items-center rounded-xl px-2.5 py-1.5 font-medium text-[#0B1220] hover:bg-white"
                          >
                            Усі аксесуари →
                          </Link>
                        </li>
                        {navCategories.accessoryTypes.slice(0, 5).map((cat) => (
                          <li key={cat.key}>
                            <Link
                              href={`/shop/accessories?accType=${encodeURIComponent(cat.key)}`}
                              onClick={closeMenu}
                              className="flex min-h-[40px] items-center justify-between rounded-xl px-2.5 py-1.5 text-[#475569] hover:bg-white hover:text-[#0B1220]"
                            >
                              <span>{cat.label}</span>
                              <span className="text-xs text-[#64748B] tabular-nums">
                                {cat.count}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* 3. Repair & Track */}
                    <div className="rounded-2xl bg-[#0B1D6B] p-4 text-white">
                      <Link
                        href="/shop/repair"
                        onClick={closeMenu}
                        className="flex min-h-[44px] items-center gap-2.5 font-display text-sm font-bold text-white hover:text-[#93C901]"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-[#93C901]">
                          <IconRepair size={16} />
                        </span>
                        Ремонт та сервіс
                      </Link>
                      <p className="mt-2 text-xs leading-relaxed text-white/75">
                        Власна майстерня. Діагностика, заміна екрана, батареї, роз’ємів із гарантією.
                      </p>
                      <div className="mt-3.5 space-y-2">
                        <Link
                          href="/shop/repair"
                          onClick={closeMenu}
                          className="flex min-h-[44px] items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                        >
                          <span>Записатися на ремонт</span>
                          <span>→</span>
                        </Link>
                        <Link
                          href="/track"
                          onClick={closeMenu}
                          className="flex min-h-[44px] items-center justify-between rounded-xl bg-[#93C901] px-3.5 py-2.5 text-xs font-bold text-[#0B1220] hover:bg-[#A4DC0B]"
                        >
                          <span>Перевірити статус /track</span>
                          <span>→</span>
                        </Link>
                      </div>
                    </div>

                    {/* 4. Trade-In & Deals */}
                    <div className="rounded-2xl bg-[#F6F8FC] p-4 border border-[#DDE4F0]">
                      <Link
                        href="/shop/trade-in"
                        onClick={closeMenu}
                        className="flex min-h-[44px] items-center gap-2.5 font-display text-sm font-bold text-[#0B1220] hover:text-[#1338BE]"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EDF1FA] text-[#1338BE]">
                          <IconRocket size={16} />
                        </span>
                        Викуп і Trade-In
                      </Link>
                      <p className="mt-2 text-xs leading-relaxed text-[#475569]">
                        Швидка оцінка вашого ґаджета за 15 хв. Миттєвий викуп або обмін із доплатою.
                      </p>
                      <div className="mt-3.5 space-y-2">
                        <Link
                          href="/shop/trade-in"
                          onClick={closeMenu}
                          className="flex min-h-[44px] items-center justify-between rounded-xl bg-[#1338BE] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B5FFF]"
                        >
                          <span>Оцінити пристрій</span>
                          <span>→</span>
                        </Link>
                        <Link
                          href="/shop/catalog?sale=1"
                          onClick={closeMenu}
                          className="flex min-h-[44px] items-center justify-between rounded-xl bg-white px-3.5 py-2.5 text-xs font-semibold text-[#0B1220] border border-[#DDE4F0] hover:border-[#1338BE]"
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-[#1338BE]"><IconSale size={13} /></span>
                            Акції та знижки
                          </span>
                          <span>→</span>
                        </Link>
                      </div>
                    </div>
                  </div>

                  {/* Mobile quick footer inside overlay */}
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#DDE4F0] pt-4 text-xs text-[#475569]">
                    <span className="inline-flex items-center gap-1.5 font-medium text-[#0B1220]">
                      <span className="text-[#16A34A]"><IconCheck size={14} /></span>
                      Гарантія 3 місяці · monobank на 6 частин · Нова Пошта
                    </span>
                    <a
                      href={telHref}
                      className="sm:hidden font-display text-sm font-bold text-[#1338BE] tabular-nums"
                    >
                      {phone}
                    </a>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
