"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { MarketIcon } from "./MarketIcon";
import { ArrowUpRight } from "lucide-react";
import {
  IconClose,
} from "@/components/icons";
import shell from "./StorefrontNav.module.css";
import { useCart } from "@/components/shop/CartProvider";
import { HeartGlyph } from "@/components/shop/HeartGlyph";
import { MobiMarketLogo } from "@/components/shop/MobiMarketLogo";
import { ShopSearch } from "@/components/shop/ShopSearch";
import { useWishlist } from "@/components/shop/WishlistProvider";
import { useOverlay } from "@/components/ui/useOverlay";
import { cn } from "@/lib/utils/cn";
import { SHOP_HOURS, SHOP_PHONE as DEFAULT_PHONE } from "@/lib/shop-contact";
import { formatPhoneUk } from "@/lib/utils/phone";
import { pluralUk } from "@/lib/utils/plural";
import type {
  ShopNavigationCategories,
  ShopNavigationCategoryItem,
} from "@/types/shop";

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


const DEVICE_PLURAL_LABELS: Record<string, string> = {
  phone: "Смартфони",
  laptop: "Ноутбуки",
  tablet: "Планшети",
  watch: "Смарт-годинники",
  smartwatch: "Смарт-годинники",
  audio: "Аудіо",
  other: "Інша техніка",
};

const ACCESSORY_PLURAL_LABELS: Record<string, string> = {
  screen_protector: "Захисне скло",
  charger: "Зарядки",
  cable: "Кабелі",
  powerbank: "Павербанки",
  case: "Чохли",
  audio: "Навушники",
  headphones: "Навушники",
  earphones: "Навушники",
  speaker: "Колонки",
  holder: "Тримачі",
  other: "Інше",
};

function sortAndLabelCategories(
  items: ReadonlyArray<ShopNavigationCategoryItem>,
  labels: Record<string, string>,
): ShopNavigationCategoryItem[] {
  return items
    .map((item) => ({
      ...item,
      label: labels[item.key] ?? item.label,
    }))
    .sort((a, b) => {
      if (a.key === "other" && b.key !== "other") return 1;
      if (b.key === "other" && a.key !== "other") return -1;
      return b.count - a.count || a.label.localeCompare(b.label, "uk");
    });
}

export function ShopHeader({
  navCategories,
  phone = DEFAULT_PHONE,
}: ShopHeaderProps) {
  const pathname = usePathname();
  const isClient = useIsClient();
  const drawerTitleId = useId();

  const { totalItems, hydrated, setOverlayOpen } = useCart();
  const { items: wishlistItems, hydrated: wishlistHydrated } = useWishlist();
  const wishlistCount = wishlistHydrated ? wishlistItems.length : 0;

  const [openMenuPath, setOpenMenuPath] = useState<string | null>(null);
  const [openSupportPath, setOpenSupportPath] = useState<string | null>(null);
  const isMenuOpen = openMenuPath === pathname;
  const isSupportOpen = openSupportPath === pathname;
  const supportRef = useRef<HTMLDivElement>(null);

  const isTrackActive = pathname?.startsWith("/track") ?? false;
  const isCatalogActive =
    (pathname?.startsWith("/shop/catalog") ||
      pathname?.startsWith("/shop/device")) ??
    false;
  const isAccessoriesActive =
    (pathname?.startsWith("/shop/accessories") ||
      pathname?.startsWith("/shop/accessory")) ??
    false;
  const isRepairActive = pathname?.startsWith("/shop/repair") ?? false;
  const isTradeInActive = pathname?.startsWith("/shop/trade-in") ?? false;
  const isWishlistActive = pathname?.startsWith("/shop/wishlist") ?? false;

  const displayCount = hydrated ? totalItems : 0;
  const cartAriaLabel =
    displayCount > 0
      ? `Відкрити кошик: ${displayCount} ${pluralUk(displayCount, "товар", "товари", "товарів")}`
      : "Відкрити кошик";

  const formattedPhone = formatPhoneUk(phone) || DEFAULT_PHONE;
  const telHref = `tel:${formattedPhone.replace(/[^\d+]/g, "")}`;

  const deviceDirectoryItems = useMemo(
    () => sortAndLabelCategories(navCategories.deviceTypes, DEVICE_PLURAL_LABELS),
    [navCategories.deviceTypes],
  );

  const accessoryDirectoryItems = useMemo(
    () =>
      sortAndLabelCategories(
        navCategories.accessoryTypes,
        ACCESSORY_PLURAL_LABELS,
      ),
    [navCategories.accessoryTypes],
  );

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

  return (
    <>
      <header className="relative z-[var(--z-sticky)] bg-white lg:border-b lg:border-[#0B1220]/8">
        <div className={shell.header} data-catalog={pathname === "/shop/catalog" || pathname === "/shop/accessories"}>
          {/* LEFT ZONE: Menu Trigger + Search */}
          <div className={shell.search}>
            <button
              type="button"
              onClick={() =>
                setOpenMenuPath((prev) => (prev === pathname ? null : pathname))
              }
              aria-expanded={isMenuOpen}
              aria-label={isMenuOpen ? "Закрити меню" : "Відкрити меню"}
              className={cn(
                shell.menu,
                isMenuOpen
                  ? "bg-[#1338BE] text-white"
                  : "bg-[#EDF1FA] text-[#0B1220] hover:bg-[#E2E8F6]",
              )}
            >
              <MarketIcon name="menu" size={20} aria-hidden="true" /><span className="hidden lg:inline">Меню</span>
            </button>

            <div className="min-w-0 flex-1 lg:max-w-64">
              <ShopSearch navCategories={navCategories} />
            </div>
          </div>

          {/* CENTER ZONE: Brand Anchor */}
          <Link
            href="/shop"
            className="flex min-h-11 shrink-0 items-center rounded-xl lg:px-1 transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1338BE]"
            aria-label="МобіМаркет — на головну"
          >
            <span className="flex lg:hidden">
              <MobiMarketLogo size="sm" className={shell.logo} />
            </span>
            <span className="hidden lg:inline-flex">
              <MobiMarketLogo size="md" />
            </span>
          </Link>

          {/* RIGHT ZONE: Utilities & Cart */}
          <div className="flex items-center justify-end gap-1.5 sm:gap-2 lg:min-w-0 lg:flex-1">
            <div className={shell.tools}>
              <Link href="/care"><MarketIcon name="care" size={17} aria-hidden="true" />Care</Link>
              <Link href="/track"><MarketIcon name="diag" size={17} aria-hidden="true" />Статус</Link>
              <a href={telHref} aria-label={`Зателефонувати ${formattedPhone}`}><MarketIcon name="call" size={18} /></a>
            </div>

            <Link
              href="/track"
              className={cn(
                "hidden lg:inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-semibold transition-colors",
                isTrackActive
                  ? "bg-[#EEF3FF] text-[#1338BE]"
                  : "bg-[#F6F8FC] text-[#475569] hover:bg-[#EDF1FA] hover:text-[#0B1220]",
              )}
            >
              <span className="text-[#1338BE]">
                <MarketIcon name="diag" size={16} />
              </span>
              <span>Статус</span>
            </Link>

            <Link
              href="/shop/wishlist"
              aria-label={`Відкрити обране (${wishlistCount})`}
              className={cn(
                "relative hidden lg:inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors cursor-pointer",
                isWishlistActive
                  ? "border-[#1338BE] bg-[#EEF3FF] text-[#1338BE]"
                  : "border-[#DDE4F0] bg-[#F6F8FC] text-[#0B1220] hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]",
              )}
            >
              <HeartGlyph filled={wishlistCount > 0} size={17} />
              {wishlistCount > 0 ? (
                <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] items-center justify-center rounded-full bg-[#93C901] px-1 py-0.5 text-[10px] font-bold leading-none text-[#0B1220] tabular-nums">
                  {wishlistCount}
                </span>
              ) : null}
            </Link>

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
                  "inline-flex h-11 w-11 items-center justify-center rounded-full border transition-colors cursor-pointer",
                  isSupportOpen
                    ? "border-[#1338BE] bg-[#EEF3FF] text-[#1338BE]"
                    : "border-[#DDE4F0] bg-[#F6F8FC] text-[#0B1220] hover:bg-[#EDF1FA]",
                )}
              >
                <MarketIcon name="call" size={16} />
              </button>

              <AnimatePresence>
                {isSupportOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.16 }}
                    className="absolute right-0 top-13 z-[var(--z-dropdown)] w-72 rounded-2xl border border-[#DDE4F0] bg-white p-4 shadow-xl"
                  >
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Жива підтримка та сервіс
                    </p>
                    <a
                      href={telHref}
                      className="mt-1.5 block font-display text-lg font-bold text-[#1338BE] hover:underline tabular-nums"
                    >
                      {formattedPhone}
                    </a>
                    <p className="mt-1 text-xs text-[#475569]">
                      {SHOP_HOURS}
                    </p>
                    <Link href="/shop/contacts" onClick={()=>setOpenSupportPath(null)} className="inline-flex min-h-11 items-center text-sm font-semibold text-[#1338be]">Контакти й маршрут ↗</Link>
                    <div className="mt-1 flex gap-2">
                      <a
                        href={telHref}
                        className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1338BE] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0B5FFF]"
                      >
                        <MarketIcon name="call" size={13} />
                        Зателефонувати
                      </a>
                      <Link
                        href="/shop/repair"
                        onClick={() => setOpenSupportPath(null)}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#EDF1FA] px-3.5 py-2 text-xs font-semibold text-[#0B1220] transition-colors hover:bg-[#E2E8F6]"
                      >
                        Ремонт
                      </Link>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <Link
              href="/shop/cart"
              aria-label={cartAriaLabel}
              className="hidden lg:inline-flex h-11 min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full bg-[#1338BE] px-3.5 text-[14px] font-semibold text-white transition-[background-color,color,transform] duration-150 hover:bg-[#0B1D6B] active:scale-[0.97] cursor-pointer sm:px-4"
            >
              <MarketIcon name="bag" size={16} />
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

      {/* Primary Section Navigation Bar */}
      <nav
        aria-label="Основна навігація розділів"
        className="hidden border-b border-[#DDE4F0] bg-white lg:block"
      >
        <div className="mx-auto flex max-w-7xl items-center gap-1.5 overflow-x-auto px-4 py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-6 lg:justify-center lg:gap-2">
          <Link
            href="/shop/catalog"
            aria-current={isCatalogActive ? "page" : undefined}
            className={cn(
              "group inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.97] lg:text-[15px]",
              isCatalogActive
                ? "bg-[#1338BE] text-white shadow-[0_6px_16px_-8px_rgba(19,56,190,0.55)]"
                : "text-[#0B1220] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <MarketIcon name="phone" size={16} />
            <span>Техніка</span>
            {navCategories.totals.devices > 0 && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-bold leading-none tabular-nums",
                  isCatalogActive
                    ? "bg-white/20 text-white"
                    : "bg-[#EDF1FA] text-[#475569] group-hover:bg-white group-hover:text-[#1338BE]",
                )}
              >
                {navCategories.totals.devices}
              </span>
            )}
          </Link>

          <Link
            href="/shop/accessories"
            aria-current={isAccessoriesActive ? "page" : undefined}
            className={cn(
              "group inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.97] lg:text-[15px]",
              isAccessoriesActive
                ? "bg-[#1338BE] text-white shadow-[0_6px_16px_-8px_rgba(19,56,190,0.55)]"
                : "text-[#0B1220] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <MarketIcon name="accessory" size={16} />
            <span>Аксесуари</span>
            {navCategories.totals.accessories > 0 && (
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[11px] font-bold leading-none tabular-nums",
                  isAccessoriesActive
                    ? "bg-white/20 text-white"
                    : "bg-[#EDF1FA] text-[#475569] group-hover:bg-white group-hover:text-[#1338BE]",
                )}
              >
                {navCategories.totals.accessories}
              </span>
            )}
          </Link>

          <Link
            href="/shop/repair"
            aria-current={isRepairActive ? "page" : undefined}
            className={cn(
              "group inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.97] lg:text-[15px]",
              isRepairActive
                ? "bg-[#1338BE] text-white shadow-[0_6px_16px_-8px_rgba(19,56,190,0.55)]"
                : "text-[#0B1220] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <MarketIcon name="repair" size={16} />
            <span>Ремонт</span>
          </Link>

          <Link
            href="/shop/trade-in"
            aria-current={isTradeInActive ? "page" : undefined}
            className={cn(
              "group inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.97] lg:text-[15px]",
              isTradeInActive
                ? "bg-[#1338BE] text-white shadow-[0_6px_16px_-8px_rgba(19,56,190,0.55)]"
                : "text-[#0B1220] hover:bg-[#EEF3FF] hover:text-[#1338BE]",
            )}
          >
            <MarketIcon name="trade" size={16} />
            <span>Trade-In</span>
          </Link>

          <Link href="/care" className="inline-flex min-h-11 items-center gap-2 rounded-full px-4 font-semibold hover:bg-[#EEF3FF]"><MarketIcon name="care" size={17} /> Care</Link>
          {navCategories.totals.discounted > 0 && (
            <Link
              href="/shop/catalog?sale=1"
              className="group inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold text-[#0B1220] whitespace-nowrap transition-[background-color,color,transform] duration-150 hover:bg-[#F1F8DC] active:scale-[0.97] lg:text-[15px]"
            >
              <span className="h-2 w-2 rounded-full bg-[#93C901]" aria-hidden="true" />
              <span>Знижки</span>
              <span className="rounded-full bg-[#F1F8DC] px-2 py-0.5 text-[11px] font-bold leading-none text-[#0B1220] ring-1 ring-[#93C901]/40 tabular-nums">
                {navCategories.totals.discounted}
              </span>
            </Link>
          )}

        </div>
      </nav>

      {/* CALM SLIDE-OVER NAVIGATION DRAWER */}
      {isClient &&
        createPortal(
          <AnimatePresence>
            {isMenuOpen && (
              <div className="mm-storefront fixed inset-0 z-[var(--z-drawer)] flex">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="fixed inset-0 bg-[#0B1220]/35 backdrop-blur-[2px]"
                  onClick={closeMenu}
                />

                <motion.div
                  ref={drawerPanelRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={drawerTitleId}
                  initial={{ x: "-100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "-100%" }}
                  transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
                  className="relative z-10 flex h-full w-full max-w-[390px] flex-col border-r border-[#DDE4F0] bg-white shadow-[16px_0_48px_-16px_rgba(11,18,32,0.2)]"
                >
                  {/* Drawer Header */}
                  <div className="flex items-center justify-between gap-3 border-b border-[#E6ECF5] px-5 py-3.5 sm:px-6">
                    <div id={drawerTitleId} className="min-w-0">
                      <MobiMarketLogo size="sm" />
                    </div>
                    <button
                      type="button"
                      onClick={closeMenu}
                      aria-label="Закрити меню"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#F6F8FC] text-[#0B1220] transition-colors hover:bg-[#EDF1FA] cursor-pointer"
                    >
                      <IconClose size={18} />
                    </button>
                  </div>

                  {/* Drawer Body */}
                  <nav
                    aria-label="Меню магазину"
                    className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6 sm:py-6"
                  >
                    {/* 1. Техніка */}
                    <div>
                      <Link
                        href="/shop/catalog"
                        onClick={closeMenu}
                        className={cn(
                          "group flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-2 -mx-2 transition-colors hover:bg-[#F6F8FC]",
                          isCatalogActive && "bg-[#EEF3FF]",
                        )}
                      >
                        <span className="inline-flex items-center gap-2.5 font-display text-[16px] font-bold text-[#0B1220] group-hover:text-[#1338BE]">
                          <span className="text-[#1338BE]">
                            <MarketIcon name="phone" size={18} />
                          </span>
                          <span>Техніка</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#64748B] tabular-nums group-hover:text-[#1338BE]">
                          <span>{navCategories.totals.devices}</span>
                          <ArrowUpRight size={15} />
                        </span>
                      </Link>

                      {deviceDirectoryItems.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {deviceDirectoryItems.slice(0, 5).map((cat) => (
                            <Link
                              key={cat.key}
                              href={`/shop/catalog?deviceType=${encodeURIComponent(cat.key)}`}
                              onClick={closeMenu}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-3 py-1 text-[13px] font-medium text-[#0B1220] transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                            >
                              <span>{cat.label}</span>
                              <span className="text-[11.5px] text-[#64748B] tabular-nums">
                                {cat.count}
                              </span>
                            </Link>
                          ))}
                          {navCategories.totals.discounted > 0 && (
                            <Link
                              href="/shop/catalog?sale=1"
                              onClick={closeMenu}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#F1F8DC] px-3 py-1 text-[13px] font-semibold text-[#0B1220] ring-1 ring-[#93C901]/40 transition-colors hover:bg-[#93C901]"
                            >
                              <span>Знижки</span>
                              <span className="text-[11.5px] font-bold tabular-nums">
                                {navCategories.totals.discounted}
                              </span>
                            </Link>
                          )}
                        </div>
                      )}
                    </div>

                    {/* 2. Аксесуари */}
                    <div className="border-t border-[#E6ECF5] pt-5">
                      <Link
                        href="/shop/accessories"
                        onClick={closeMenu}
                        className={cn(
                          "group flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-2 -mx-2 transition-colors hover:bg-[#F6F8FC]",
                          isAccessoriesActive && "bg-[#EEF3FF]",
                        )}
                      >
                        <span className="inline-flex items-center gap-2.5 font-display text-[16px] font-bold text-[#0B1220] group-hover:text-[#1338BE]">
                          <span className="text-[#1338BE]">
                            <MarketIcon name="accessory" size={18} />
                          </span>
                          <span>Аксесуари</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#64748B] tabular-nums group-hover:text-[#1338BE]">
                          <span>{navCategories.totals.accessories}</span>
                          <ArrowUpRight size={15} />
                        </span>
                      </Link>

                      {accessoryDirectoryItems.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {accessoryDirectoryItems
                            .filter((cat) => cat.key !== "other")
                            .slice(0, 6)
                            .map((cat) => (
                              <Link
                                key={cat.key}
                                href={`/shop/accessories?accType=${encodeURIComponent(cat.key)}`}
                                onClick={closeMenu}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#DDE4F0] bg-[#F6F8FC] px-3 py-1 text-[13px] font-medium text-[#0B1220] transition-colors hover:border-[#1338BE]/40 hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                              >
                                <span>{cat.label}</span>
                                <span className="text-[11.5px] text-[#64748B] tabular-nums">
                                  {cat.count}
                                </span>
                              </Link>
                            ))}
                        </div>
                      )}
                    </div>

                    {/* 3. Сервіси та інші розділи */}
                    <div className="space-y-1 border-t border-[#E6ECF5] pt-5">
                      <Link
                        href="/shop/repair"
                        onClick={closeMenu}
                        className={cn(
                          "flex min-h-[46px] items-center justify-between rounded-xl px-2 -mx-2 text-[15px] font-semibold transition-colors hover:bg-[#F6F8FC] hover:text-[#1338BE]",
                          isRepairActive
                            ? "bg-[#EEF3FF] text-[#1338BE]"
                            : "text-[#0B1220]",
                        )}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <span className="text-[#1338BE]">
                            <MarketIcon name="repair" size={17} />
                          </span>
                          <span>Ремонт і калькулятор</span>
                        </span>
                        <ArrowUpRight size={15} className="text-[#64748B]" />
                      </Link>

                      <Link
                        href="/shop/trade-in"
                        onClick={closeMenu}
                        className={cn(
                          "flex min-h-[46px] items-center justify-between rounded-xl px-2 -mx-2 text-[15px] font-semibold transition-colors hover:bg-[#F6F8FC] hover:text-[#1338BE]",
                          isTradeInActive
                            ? "bg-[#EEF3FF] text-[#1338BE]"
                            : "text-[#0B1220]",
                        )}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <span className="text-[#1338BE]">
                            <MarketIcon name="trade" size={17} />
                          </span>
                          <span>Викуп і Trade-In</span>
                        </span>
                        <ArrowUpRight size={15} className="text-[#64748B]" />
                      </Link>

                      <Link
                        href="/track"
                        onClick={closeMenu}
                        className={cn(
                          "flex min-h-[46px] items-center justify-between rounded-xl px-2 -mx-2 text-[15px] font-semibold transition-colors hover:bg-[#F6F8FC] hover:text-[#1338BE]",
                          isTrackActive
                            ? "bg-[#EEF3FF] text-[#1338BE]"
                            : "text-[#0B1220]",
                        )}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <MarketIcon name="diag" size={17} className="text-[#1338BE]" />
                          <span>Статус ремонту та замовлення</span>
                        </span>
                        <ArrowUpRight size={15} className="text-[#64748B]" />
                      </Link>

                      <Link
                        href="/shop/wishlist"
                        onClick={closeMenu}
                        className={cn(
                          "flex min-h-[46px] items-center justify-between rounded-xl px-2 -mx-2 text-[15px] font-semibold transition-colors hover:bg-[#F6F8FC] hover:text-[#1338BE] lg:hidden",
                          isWishlistActive
                            ? "bg-[#EEF3FF] text-[#1338BE]"
                            : "text-[#0B1220]",
                        )}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <span className="text-[#1338BE]">
                            <HeartGlyph filled={wishlistCount > 0} size={17} />
                          </span>
                          <span>Обране</span>
                        </span>
                        {wishlistCount > 0 ? (
                          <span className="rounded-full bg-[#EDF1FA] px-2 py-0.5 text-[12px] font-bold text-[#0B1220] tabular-nums">
                            {wishlistCount}
                          </span>
                        ) : null}
                      </Link>
                      <Link href="/shop/cart" onClick={closeMenu}
                        className="flex min-h-11 items-center gap-2.5 font-semibold lg:hidden">
                        <MarketIcon name="bag" size={17} /> Кошик ({displayCount})
                      </Link>
                    </div>
                  </nav>

                  {/* Drawer Footer */}
                  <div className="border-t border-[#E6ECF5] bg-[#F6F8FC] px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
                    <div className="flex items-center justify-between gap-3">
                      <a
                        href={telHref}
                        className="inline-flex items-center gap-2 font-display text-[15px] font-bold text-[#1338BE] tabular-nums hover:underline"
                      >
                        <MarketIcon name="call" size={15} />
                        <span>{formattedPhone}</span>
                      </a>
                      <span className="text-[12px] font-medium text-[#64748B]">
                        Пн–Сб · 9:00–18:00
                      </span>
                    </div>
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
