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
import { ShopImage as Image } from "./ShopImage";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { MarketIcon } from "./MarketIcon";
import { IconClose, IconSpinner } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { useOverlay } from "@/components/ui/useOverlay";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import type {
  ShopNavigationCategories,
  ShopSearchResultItem,
} from "@/types/shop";

interface ShopSearchProps {
  navCategories?: ShopNavigationCategories;
}

const RECENT_SEARCHES_KEY = "vv_shop_recent_searches_v1";
const MAX_RECENT_SEARCHES = 5;
const SEARCH_DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 2;

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

const recentListeners = new Set<() => void>();
let memoryRecentRaw: string | null = null;

function emitRecentChange(): void {
  for (const listener of recentListeners) {
    listener();
  }
}

function subscribeRecentSearches(listener: () => void): () => void {
  recentListeners.add(listener);
  function handleStorage(event: StorageEvent) {
    if (event.key !== null && event.key !== RECENT_SEARCHES_KEY) return;
    listener();
  }
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    recentListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getRecentSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(RECENT_SEARCHES_KEY) ?? memoryRecentRaw ?? "[]";
  } catch {
    return memoryRecentRaw ?? "[]";
  }
}

function parseRecentSearches(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const entry of parsed) {
      if (typeof entry !== "string") continue;
      const trimmed = entry.trim();
      const lower = trimmed.toLowerCase();
      if (trimmed.length < MIN_QUERY_LENGTH || seen.has(lower)) continue;
      seen.add(lower);
      result.push(trimmed);
      if (result.length >= MAX_RECENT_SEARCHES) break;
    }
    return result;
  } catch {
    return [];
  }
}

function pushRecentSearch(rawQuery: string): void {
  const trimmed = rawQuery.trim();
  if (trimmed.length < MIN_QUERY_LENGTH) return;

  const existing = parseRecentSearches(getRecentSnapshot());
  const next = [
    trimmed,
    ...existing.filter((item) => item.toLowerCase() !== trimmed.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);

  const serialized = JSON.stringify(next);
  memoryRecentRaw = serialized;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(RECENT_SEARCHES_KEY, serialized);
    } catch {
      // Ignore storage quota errors in restricted browsing modes.
    }
  }
  emitRecentChange();
}

function clearStoredRecentSearches(): void {
  memoryRecentRaw = "[]";
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  emitRecentChange();
}

function SearchResultThumbnail({
  photoUrl,
  title,
  kind,
}: {
  photoUrl: string | null;
  title: string;
  kind: ShopSearchResultItem["kind"];
}) {
  const [failed, setFailed] = useState(false);

  if (!photoUrl || failed) {
    return (
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-border-subtle bg-bg text-faint">
        {kind === "device" ? (
          <MarketIcon name="phone" size={18} />
        ) : kind === "accessory" ? (
          <MarketIcon name="accessory" size={18} />
        ) : (
          <MarketIcon name="repair" size={18} />
        )}
      </span>
    );
  }

  return (
    <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[var(--radius-sm)] border border-border-subtle bg-bg">
      <Image
        src={photoUrl}
        alt={title}
        fill
        sizes="44px"
        className="object-cover"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function SearchResultRow({
  item,
  optionId,
  highlighted,
  onSelect,
}: {
  item: ShopSearchResultItem;
  optionId: string;
  highlighted?: boolean;
  onSelect: () => void;
}) {
  const hasOldPrice = item.old_price !== null && item.old_price > item.price;
  const stockText =
    item.kind === "service"
      ? "Запис на сервіс"
      : item.inStock
        ? "В наявності"
        : "Немає в наявності";

  return (
    <Link
      id={optionId}
      href={item.href}
      onClick={onSelect}
      role="option"
      aria-selected={Boolean(highlighted)}
      className={cn(
        "flex items-center gap-3 rounded-[var(--radius-md)] px-2.5 py-2 transition-colors",
        highlighted ? "bg-[#eef3ff] ring-1 ring-inset ring-[#1338be]" : "hover:bg-hover",
      )}
    >
      <SearchResultThumbnail
        key={item.photo_url ?? item.id}
        photoUrl={item.photo_url}
        title={item.title}
        kind={item.kind}
      />

      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold text-ink">{item.title}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
          {(!item.subtitle || !item.title.includes(item.subtitle)) && (
            <span className="min-w-0 [overflow-wrap:anywhere]">
              {item.subtitle || item.categoryLabel}
            </span>
          )}

          <span
            className={cn(
              "shrink-0 font-medium",
              item.kind === "service"
                ? "text-accent-ink"
                : item.inStock
                  ? "text-success"
                  : "text-faint",
            )}
          >
            {stockText}
          </span>
        </div>
      </div>

      <div className="shrink-0 text-right">
        <p className="font-display text-sm font-bold text-ink tabular-nums">
          {item.kind==="service" && !item.price ? "Уточнимо" : uah(item.price)}
        </p>
        {hasOldPrice && item.old_price !== null ? (
          <p className="text-[11px] text-faint line-through tabular-nums">
            {uah(item.old_price)}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

const groups = {
  device: {title:"Техніка",icon:"phone"},
  accessory: {title:"Аксесуари",icon:"accessory"},
  service: {title:"Ремонт",icon:"repair"},
} as const;

interface SearchState {
  query?:string;
  attempt?:number;
  items: ShopSearchResultItem[];
  isLoading: boolean;
  error: string | null;
}

function useDebouncedShopSearch(query: string, attempt:number): SearchState {
  const trimmed = query.trim();
  const [state, setState] = useState<SearchState>({
    items: [],
    isLoading: false,
    error: null,
  });

  useEffect(() => {
    if (trimmed.length < MIN_QUERY_LENGTH) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {

      try {
        const res = await fetch(`/api/shop/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error("Search request failed");
        }
        const payload = (await res.json()) as { items?: unknown };
        const items = Array.isArray(payload.items)
          ? (payload.items as ShopSearchResultItem[])
          : [];
        if (!controller.signal.aborted) {
          const sections = [...new Set(items.map(item=>item.kind))];
          setState({query:trimmed,attempt,items:sections.flatMap(kind=>items.filter(item=>item.kind===kind)),isLoading:false,error:null});
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === "AbortError") return;
        setState({query:trimmed,attempt,
          items: [],
          isLoading: false,
          error: "Не вдалося виконати пошук. Спробуйте ще раз.",
        });
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed,attempt]);

  if (trimmed.length < MIN_QUERY_LENGTH) {
    return { items: [], isLoading: false, error: null };
  }

  return state.query===trimmed && state.attempt===attempt ? state : {items:[],isLoading:true,error:null};
}

interface QuickChip {
  label: string;
  href: string;
}

const DEVICE_CHIP_LABELS: Record<string, string> = {
  phone: "Смартфони",
  laptop: "Ноутбуки",
  tablet: "Планшети",
  watch: "Смарт-годинники",
  smartwatch: "Смарт-годинники",
  audio: "Аудіо",
};

const ACCESSORY_CHIP_LABELS: Record<string, string> = {
  screen_protector: "Скло та плівки",
  charger: "Зарядні пристрої",
  cable: "Кабелі",
  powerbank: "Павербанки",
  case: "Чохли",
};

function buildQuickChips(navCategories?: ShopNavigationCategories): QuickChip[] {
  const chips: QuickChip[] = [];

  if (navCategories) {
    for (const item of navCategories.deviceTypes.slice(0, 4)) {
      chips.push({
        label: DEVICE_CHIP_LABELS[item.key] ?? item.label,
        href: item.href,
      });
    }
    for (const item of navCategories.accessoryTypes
      .filter((a) => a.key !== "other")
      .slice(0, 2)) {
      chips.push({
        label: ACCESSORY_CHIP_LABELS[item.key] ?? item.label,
        href: item.href,
      });
    }
    if (navCategories.totals.discounted > 0) {
      chips.push({ label: "Знижки та акції", href: "/shop/catalog?sale=1#catalog" });
    }
  }

  if (chips.length === 0) {
    chips.push(
      { label: "Уся техніка", href: "/shop/catalog" },
      { label: "Аксесуари", href: "/shop/accessories" },
      { label: "Сервіс і ремонт", href: "/shop/repair" },
      { label: "Знижки", href: "/shop/catalog?sale=1#catalog" },
    );
  }

  return chips;
}

export function ShopSearch({ navCategories }: ShopSearchProps) {
  const router = useRouter();
  const isClient = useIsClient();
  const { setOverlayOpen } = useCart();

  const desktopListboxId = useId();
  const mobileTitleId = useId();
  const mobileListboxId = useId();

  const [query, setQuery] = useState("");
  const [desktopOpen, setDesktopOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const desktopContainerRef = useRef<HTMLDivElement>(null);
  const desktopInputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);

  const trimmedQuery = query.trim();
  const canSearch = trimmedQuery.length >= MIN_QUERY_LENGTH;
  const [attempt,retry]=useState(0);
  const { items, isLoading, error } = useDebouncedShopSearch(query,attempt);

  const rawRecent = useSyncExternalStore(
    subscribeRecentSearches,
    getRecentSnapshot,
    () => "[]",
  );
  const recentSearches = useMemo(() => parseRecentSearches(rawRecent), [rawRecent]);
  const quickChips = useMemo(() => buildQuickChips(navCategories), [navCategories]);

  const closeMobile = useCallback(() => {
    setActiveIndex(-1);
    setMobileOpen(false);
  }, []);

  const mobilePanelRef = useOverlay(mobileOpen, closeMobile);

  useEffect(() => {
    setOverlayOpen("search", mobileOpen);
    return () => {
      setOverlayOpen("search", false);
    };
  }, [mobileOpen, setOverlayOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const raf = requestAnimationFrame(() => {
      mobileInputRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [mobileOpen]);

  useEffect(() => {
    if (!desktopOpen) return;
    function handleOutsidePointer(event: PointerEvent) {
      if (
        desktopContainerRef.current &&
        !desktopContainerRef.current.contains(event.target as Node)
      ) {
        setDesktopOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer);
  }, [desktopOpen]);

  useEffect(() => {
    function handleShortcut(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        if (window.innerWidth >= 1024) {
          event.preventDefault();
          desktopInputRef.current?.focus();
          setDesktopOpen(true);
        }
      }
    }
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, []);

  const noResults = !isLoading && !error && items.length === 0;
  const allResultsHref = noResults ? "/shop/catalog" : `/shop/catalog?tab=all&q=${encodeURIComponent(trimmedQuery)}#catalog`;

  const navigateToAllResults = useCallback(() => {
    if (!trimmedQuery) return;
    pushRecentSearch(trimmedQuery);
    setDesktopOpen(false);
    setMobileOpen(false);
    setActiveIndex(-1);
    router.push(allResultsHref);
  }, [allResultsHref, router, trimmedQuery]);

  const handleResultSelect = useCallback(() => {
    if (trimmedQuery) {
      pushRecentSearch(trimmedQuery);
    }
    setDesktopOpen(false);
    setMobileOpen(false);
    setActiveIndex(-1);
  }, [trimmedQuery]);

  const handleSearchKeyDown = useCallback(
    (event: KeyboardEvent<HTMLInputElement>) => {
      if(event.nativeEvent.isComposing)return;
      const totalOptions = canSearch && !isLoading ? items.length + 1 : 0;

      if (event.key === "Escape") {
        event.preventDefault();
        setMobileOpen(false);
        setDesktopOpen(false);
        setActiveIndex(-1);
        desktopInputRef.current?.blur();
        return;
      }

      if (event.key === "ArrowDown") {
        if (!desktopOpen && !mobileOpen) setDesktopOpen(true);
        if (totalOptions === 0) return;
        event.preventDefault();
        setActiveIndex((prev) => (prev + 1 >= totalOptions ? 0 : prev + 1));
        return;
      }

      if (event.key === "ArrowUp") {
        if (!desktopOpen && !mobileOpen) setDesktopOpen(true);
        if (totalOptions === 0) return;
        event.preventDefault();
        setActiveIndex((prev) => (prev <= 0 ? totalOptions - 1 : prev - 1));
        return;
      }

      if (event.key === "Enter") {
        if (!trimmedQuery) return;
        event.preventDefault();
        if (activeIndex >= 0 && activeIndex < items.length) {
          const picked = items[activeIndex];
          pushRecentSearch(trimmedQuery);
          setDesktopOpen(false);
          setMobileOpen(false);
          setActiveIndex(-1);
          router.push(picked.href);
          return;
        }
        navigateToAllResults();
      }
    },
    [
      activeIndex,
      canSearch, isLoading, mobileOpen,
      desktopOpen,
      items,
      navigateToAllResults,
      router,
      trimmedQuery,
    ],
  );

  const showDesktopPanel = desktopOpen && canSearch;
  const listId = mobileOpen ? mobileListboxId : desktopListboxId;
  const activeId = activeIndex>=0 && canSearch && !isLoading ? listId+"-"+activeIndex : undefined;
  useEffect(()=>{
    if(activeId)document.getElementById(activeId)?.scrollIntoView({block:"nearest"});
  },[activeId]);

  function renderResults(id:string) {
    if(error) return <div role="status" className="p-4 text-center">
      <p className="text-sm text-muted">{error}</p>
      <button type="button" className="mt-2 min-h-[44px] rounded-full bg-[#eef3ff] px-5 font-semibold text-[#1338be]"
        onClick={()=>{setActiveIndex(-1);retry(v=>v+1);(mobileOpen?mobileInputRef:desktopInputRef).current?.focus();}}>Повторити пошук</button>
    </div>;
    if(isLoading)return <p role="status" className="p-5 text-center text-sm text-muted">Шукаємо у каталозі…</p>;
    if(!items.length)return <div role="status" className="p-4 text-center">
      <p className="text-sm font-semibold text-ink">Нічого не знайшли</p>
      <p className="mt-1 text-sm text-muted">Спробуйте назву моделі або коротший запит.</p>
      <button type="button" className="mt-2 min-h-[44px] px-3 font-semibold text-[#1338be]"
        onClick={()=>{setQuery("");setActiveIndex(-1);(mobileOpen?mobileInputRef:desktopInputRef).current?.focus();}}>Змінити запит</button>
    </div>;
    return [...new Set(items.map(item=>item.kind))].map(kind=>{
      const group=groups[kind];
      return <div key={kind} role="group" aria-label={group.title}>
        <div aria-hidden="true" className="mx-1 flex items-center gap-2 border-b border-[#e0e7f7] px-1 py-2 text-xs font-bold text-[#1338be]">
          <MarketIcon name={group.icon} size={17}/>{group.title}
        </div>
        {items.map((item,index)=>item.kind===kind && <SearchResultRow key={item.id} optionId={id+"-"+index}
          item={item} highlighted={activeIndex===index} onSelect={handleResultSelect}/>)}
      </div>;
    });
  }

  return (
    <>
      {/* Desktop inline search (lg+) */}
      <div ref={desktopContainerRef} className="relative hidden lg:block">
        <div className="relative flex items-center">
          <MarketIcon name="search"
            size={16}
            className="pointer-events-none absolute left-3.5 text-[#64748B]"
          />
          <input
            ref={desktopInputRef}
            type="text" inputMode="search" enterKeyHint="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setDesktopOpen(true);
              setActiveIndex(-1);
            }}
            onFocus={() => setDesktopOpen(true)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Пошук по каталогу…"
            aria-label="Пошук по каталогу"
            aria-expanded={showDesktopPanel}
            aria-controls={showDesktopPanel ? desktopListboxId : undefined}
            aria-activedescendant={showDesktopPanel?activeId:undefined}
            maxLength={80}
            aria-autocomplete="list"
            role="combobox"
            className="h-11 w-64 rounded-full border border-[#DDE4F0] bg-[#F6F8FC] pl-10 pr-10 text-[14px] text-[#0B1220] placeholder:text-[#64748B] transition-colors focus:border-[#1338BE] focus:bg-white focus:outline-none xl:w-72"
          />
          {isLoading ? (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 text-[#475569]"
            >
              <IconSpinner size={15} className="animate-spin" />
            </span>
          ) : query.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(-1);
                desktopInputRef.current?.focus();
              }}
              aria-label="Очистити пошук"
              className="absolute right-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#EDF1FA] hover:text-[#0B1220]"
            >
              <IconClose size={14} />
            </button>
          ) : null}
        </div>

        {showDesktopPanel ? (
          <div
            id={desktopListboxId}
            role="listbox"
            aria-label="Результати пошуку"
            className="absolute left-0 top-[calc(100%+0.5rem)] z-[var(--z-dropdown)] w-[26rem] overflow-hidden rounded-2xl border border-[#DDE4F0] bg-white shadow-[0_18px_44px_-12px_rgba(11,18,32,0.18)]"
          >
            <div className="max-h-[24rem] overflow-y-auto overscroll-contain p-2">
              {renderResults(desktopListboxId)}
            </div>

            <div className="border-t border-border-subtle bg-bg/70 p-2">
              <Link
                href={allResultsHref}
                onClick={handleResultSelect}
                id={desktopListboxId+"-"+items.length}
                role="option"
                aria-selected={activeIndex === items.length}
                className={cn(
                  "flex items-center justify-between rounded-[var(--radius-md)] px-3 py-2 text-xs font-semibold text-accent-ink transition-colors",
                  activeIndex === items.length ? "bg-accent-subtle" : "hover:bg-hover",
                )}
              >
                <span>{noResults ? "До каталогу" : "Показати всі результати"}</span>
                <span aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      {/* Mobile & Tablet search trigger (< lg) */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Відкрити пошук по каталогу"
        aria-expanded={mobileOpen}
        className="flex h-11 w-full cursor-pointer items-center gap-2.5 pl-3 text-left text-[12px] text-[#506078] min-[367px]:text-sm lg:hidden"
      >
        <MarketIcon name="search" size={18} />
        <span>Знайти техніку чи аксесуари</span>
      </button>

      {/* Mobile & Tablet search modal portal */}
      {isClient
        ? createPortal(
            <AnimatePresence>
              {mobileOpen ? (
                <>
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    onClick={closeMobile}
                    className="fixed inset-0 z-[var(--z-modal-backdrop)] bg-ink/45"
                    aria-hidden="true"
                  />

                  <motion.div
                    ref={mobilePanelRef}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={mobileTitleId}
                    tabIndex={-1}
                    initial={{ opacity: 0, y: -12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                    className="mm-storefront fixed inset-x-0 top-0 z-[var(--z-modal)] mx-auto flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden border-b border-border bg-surface shadow-[0_16px_44px_oklch(0%_0_0/0.18)] focus:outline-none sm:top-6 sm:rounded-[var(--radius-xl)] sm:border"
                  >
                    <h2 id={mobileTitleId} className="sr-only">
                      Пошук по каталогу
                    </h2>

                    <div className="flex items-center gap-2 border-b border-border px-3 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] sm:px-4">
                      <div className="relative flex flex-1 items-center">
                        <MarketIcon name="search"
                          size={18}
                          className="pointer-events-none absolute left-3.5 text-faint"
                        />
                        <input
                          ref={mobileInputRef}
                          type="text" inputMode="search" enterKeyHint="search"
                          value={query}
                          maxLength={80} role="combobox" aria-expanded={canSearch}
                          aria-controls={canSearch?mobileListboxId:undefined} aria-autocomplete="list" aria-activedescendant={activeId}
                          onChange={(event) => {setQuery(event.target.value);setActiveIndex(-1);}}
                          onKeyDown={handleSearchKeyDown}
                          placeholder="Redmi, Samsung, зарядка, ремонт…"
                          aria-label="Пошук товарів і послуг"
                          className="h-12 w-full rounded-[var(--radius-md)] border border-border bg-bg pl-10 pr-11 text-base text-ink placeholder:text-faint focus:border-accent focus:bg-surface focus:outline-none"
                        />
                        {isLoading ? (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-3 text-muted"
                          >
                            <IconSpinner size={16} className="animate-spin" />
                          </span>
                        ) : query.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setQuery(""); setActiveIndex(-1);
                              mobileInputRef.current?.focus();
                            }}
                            aria-label="Очистити рядок пошуку"
                            className="absolute right-1 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-faint hover:bg-hover hover:text-ink"
                          >
                            <IconClose size={16} />
                          </button>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={closeMobile}
                        aria-label="Закрити пошук"
                        className="btn-press min-h-11 shrink-0 px-1 text-sm font-bold text-[#1338BE]"
                      >
                        Закрити
                      </button>
                    </div>

                    <div role={canSearch?"listbox":undefined} id={mobileListboxId} aria-label={canSearch?"Результати пошуку":undefined}
                      aria-owns={canSearch?mobileListboxId+"-"+items.length:undefined} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-4">
                      {!canSearch ? (
                        <div className="space-y-5">
                          {recentSearches.length > 0 ? (
                            <section aria-label="Нещодавні пошуки">
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <h3 className="text-xs font-semibold uppercase tracking-wider text-faint">
                                  Нещодавні пошуки
                                </h3>
                                <button
                                  type="button"
                                  onClick={clearStoredRecentSearches}
                                  className="inline-flex min-h-[36px] cursor-pointer items-center px-1 text-xs font-medium text-muted hover:text-ink"
                                >
                                  Очистити
                                </button>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {recentSearches.map((term) => (
                                  <button
                                    key={term}
                                    type="button"
                                    onClick={() => {
                                      setQuery(term);setActiveIndex(-1);
                                      mobileInputRef.current?.focus();
                                    }}
                                    className="btn-press inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-full border border-border bg-bg px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-border-strong hover:bg-hover"
                                  >
                                    <MarketIcon name="search" size={12} className="text-faint" />
                                    <span>{term}</span>
                                  </button>
                                ))}
                              </div>
                            </section>
                          ) : null}

                          <section aria-label="Швидкі категорії">
                            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-faint">
                              Популярні категорії
                            </h3>
                            <div className="flex flex-wrap gap-2">
                              {quickChips.map((chip) => (
                                <Link
                                  key={chip.href}
                                  href={chip.href}
                                  onClick={closeMobile}
                                  className="inline-flex min-h-[42px] items-center rounded-full border border-border bg-surface px-3.5 py-2 text-xs font-medium text-ink transition-colors hover:border-accent hover:bg-accent-subtle hover:text-accent-ink"
                                >
                                  {chip.label}
                                </Link>
                              ))}
                            </div>
                          </section>
                        </div>
                      ) : renderResults(mobileListboxId)}
                    </div>

                    {canSearch ? (
                      <div className="border-t border-border bg-bg/70 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                        <Link
                          id={mobileListboxId+"-"+items.length} role="option" aria-selected={activeIndex===items.length}
                          href={allResultsHref}
                          onClick={handleResultSelect}
                          className="btn-press flex min-h-[46px] w-full aria-selected:ring-4 aria-selected:ring-[#93c901] items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-accent px-4 text-sm font-semibold text-on-accent transition-colors hover:bg-accent-hover"
                        >
                          <span>{noResults ? "До каталогу" : "Показати всі результати"}</span>
                          <span aria-hidden="true">→</span>
                        </Link>
                      </div>
                    ) : null}
                  </motion.div>
                </>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}
