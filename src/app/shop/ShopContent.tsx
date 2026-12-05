"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  IconChevron,
  IconClose,
  IconRepair,
  IconSearch,
} from "@/components/icons";
import { AccessoryCard } from "@/components/shop/AccessoryCard";
import { DeviceCard } from "@/components/shop/DeviceCard";
import { ServiceCard } from "@/components/shop/ServiceCard";
import {
  ShopFilters,
  type ShopFilterCounts,
} from "@/components/shop/ShopFilters";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  accessoryType,
  deviceType,
  labelOf,
  serviceCategory,
} from "@/lib/domain-labels";
import {
  DEFAULT_SHOP_FILTER_STATE,
  filterShopAccessories,
  filterShopDevices,
  filterShopServices,
  getShopFacets,
  hasActiveShopFilters,
  parseShopFilterState,
  serializeShopFilterState,
  type ShopFilterState,
} from "@/lib/shop-filters";
import { pluralUk } from "@/lib/utils/plural";
import type {
  PublicShopAccessory,
  PublicShopDevice,
  PublicShopService,
} from "@/types/shop";

interface ShopContentProps {
  devices: PublicShopDevice[];
  accessories: PublicShopAccessory[];
  services: PublicShopService[];
  defaultTab?: ShopFilterState["tab"];
  headingSlot?: ReactNode;
  topDiscoverySlot?: ReactNode;
  bottomConversionSlot?: ReactNode;
}

interface FilterDraft {
  baseQueryString: string;
  values: Partial<ShopFilterState>;
}

const TEXT_INPUT_KEYS: ReadonlySet<keyof ShopFilterState> = new Set([
  "q",
  "compat",
  "minPrice",
  "maxPrice",
  "minWatts",
]);

function isTextPatch(patch: Partial<ShopFilterState>): boolean {
  const keys = Object.keys(patch) as Array<keyof ShopFilterState>;
  return keys.length > 0 && keys.every((key) => TEXT_INPUT_KEYS.has(key));
}

function getActiveBreadcrumbLabel(state: ShopFilterState): string {
  const query = state.q.trim();
  if (state.onlyDiscounted) {
    return query ? `Акції та знижки · «${query}»` : "Акції та знижки";
  }
  if (query !== "") {
    return `Пошук: «${query}»`;
  }
  if (state.deviceType !== "") {
    return state.brand
      ? `${labelOf(deviceType, state.deviceType).label} · ${state.brand}`
      : labelOf(deviceType, state.deviceType).label;
  }
  if (state.accType !== "") {
    const base = labelOf(accessoryType, state.accType).label;
    if (state.chargerKit === "kit") return "Зарядні комплекти (блок + кабель)";
    if (state.chargerKit === "block") return "Блоки живлення";
    if (state.accBrand) return `${base} · ${state.accBrand}`;
    return base;
  }
  if (state.chargerKit === "kit") {
    return "Зарядні комплекти (блок + кабель)";
  }
  if (state.chargerKit === "block") {
    return "Блоки живлення";
  }
  if (state.svcCategory !== "") {
    return labelOf(serviceCategory, state.svcCategory).label;
  }
  if (state.brand !== "") {
    return `Бренд: ${state.brand}`;
  }
  if (state.accBrand !== "") {
    return `Бренд: ${state.accBrand}`;
  }
  if (state.compatBrand !== "" || state.compat.trim() !== "") {
    return `Сумісність: ${state.compat.trim() || state.compatBrand}`;
  }
  if (state.connectorOut !== "" || state.connectorIn !== "") {
    return `Роз'єм: ${[state.connectorIn, state.connectorOut].filter(Boolean).join(" → ")}`;
  }
  if (state.powerTier !== "" || state.minWatts.trim() !== "") {
    return `Потужність: ${state.powerTier ? `${state.powerTier} Вт` : `від ${state.minWatts} Вт`}`;
  }
  if (state.capacityMah !== "") {
    return `Ємність: ${Number(state.capacityMah).toLocaleString("uk-UA")} mAh`;
  }
  if (state.portsCount !== "") {
    return `Порти: ${state.portsCount}`;
  }
  if (state.cableLength !== "") {
    return `Довжина: ${state.cableLength}`;
  }
  if (state.storage !== "" || state.ram !== "") {
    return [state.storage, state.ram].filter(Boolean).join(" / ");
  }
  if (hasActiveShopFilters(state)) {
    return "Підбір за фільтрами";
  }
  if (state.tab === "devices") {
    return "Техніка";
  }
  if (state.tab === "accessories") {
    return "Аксесуари";
  }
  if (state.tab === "services") {
    return "Послуги";
  }
  return "Підбір за фільтрами";
}

export function ShopContent({
  devices,
  accessories,
  services,
  defaultTab,
  headingSlot,
  topDiscoverySlot,
  bottomConversionSlot,
}: ShopContentProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchParamsString = searchParams.toString();

  const urlState = useMemo(() => {
    const parsed = parseShopFilterState(new URLSearchParams(searchParamsString));
    if (defaultTab && !searchParams.has("tab") && parsed.tab === "all") {
      return { ...parsed, tab: defaultTab };
    }
    return parsed;
  }, [searchParamsString, defaultTab, searchParams]);

  const [draft, setDraft] = useState<FilterDraft | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const state = useMemo<ShopFilterState>(() => {
    if (draft && draft.baseQueryString === searchParamsString) {
      return { ...urlState, ...draft.values };
    }
    return urlState;
  }, [draft, searchParamsString, urlState]);

  const replaceUrl = useCallback(
    (nextState: ShopFilterState) => {
      const nextParams = serializeShopFilterState(nextState);
      const nextQuery = nextParams.toString();
      if (nextQuery === searchParamsString) return;

      const target = nextQuery ? `${pathname}?${nextQuery}` : pathname;
      router.replace(target, { scroll: false });
    },
    [pathname, router, searchParamsString],
  );

  const handleFilterChange = useCallback(
    (patch: Partial<ShopFilterState>) => {
      const nextState: ShopFilterState = { ...state, ...patch };

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      if (isTextPatch(patch) && patch.q !== "") {
        setDraft({
          baseQueryString: searchParamsString,
          values: {
            ...(draft && draft.baseQueryString === searchParamsString
              ? draft.values
              : {}),
            ...patch,
          },
        });
        debounceTimerRef.current = setTimeout(() => {
          replaceUrl(nextState);
        }, 250);
        return;
      }

      setDraft(null);
      replaceUrl(nextState);
    },
    [draft, replaceUrl, searchParamsString, state],
  );

  const handleReset = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setDraft(null);
    const baseTab = defaultTab ?? state.tab;
    if (defaultTab && pathname !== "/shop") {
      router.replace(pathname, { scroll: false });
      return;
    }
    replaceUrl({ ...DEFAULT_SHOP_FILTER_STATE, tab: baseTab });
  }, [defaultTab, pathname, replaceUrl, router, state.tab]);

  const handleResetAll = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setDraft(null);
    if (pathname !== "/shop") {
      router.push("/shop");
      return;
    }
    if (searchParamsString !== "") {
      router.replace("/shop", { scroll: false });
    }
  }, [pathname, router, searchParamsString]);

  const facets = useMemo(
    () => getShopFacets({ devices, accessories, services }, state),
    [accessories, devices, services, state],
  );

  const counts = useMemo<ShopFilterCounts>(
    () => ({
      all: devices.length + accessories.length + services.length,
      devices: devices.length,
      accessories: accessories.length,
      services: services.length,
    }),
    [accessories.length, devices.length, services.length],
  );

  const filteredDevices = useMemo(
    () => filterShopDevices(devices, state),
    [devices, state],
  );

  const filteredAccessories = useMemo(
    () => filterShopAccessories(accessories, state),
    [accessories, state],
  );

  const filteredServices = useMemo(() => {
    if (state.onlyDiscounted) return [];
    return filterShopServices(services, state);
  }, [services, state]);

  const isCatalogEmpty =
    devices.length === 0 && accessories.length === 0 && services.length === 0;

  if (isCatalogEmpty) {
    return (
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-2 sm:px-6 sm:pb-12 sm:pt-4">
        {topDiscoverySlot ? (
          <div className="mb-8 space-y-6 sm:mb-10 sm:space-y-8">
            {topDiscoverySlot}
          </div>
        ) : null}

        <div className="mm-bezel">
          <div className="mm-bezel-core">
            <EmptyState
              icon={<IconRepair size={22} />}
              title="Вітрина порожня"
              description="Товари та послуги з'являться тут, щойно адміністратор додасть їх у каталог."
            />
          </div>
        </div>

        {bottomConversionSlot ? (
          <div className="mt-10 space-y-6 sm:mt-14 sm:space-y-8">
            {bottomConversionSlot}
          </div>
        ) : null}
      </div>
    );
  }

  const showDevices =
    (state.tab === "all" || state.tab === "devices") &&
    filteredDevices.length > 0;
  const showAccessories =
    (state.tab === "all" || state.tab === "accessories") &&
    filteredAccessories.length > 0;
  const showServices =
    (state.tab === "all" || state.tab === "services") &&
    filteredServices.length > 0;

  const hasVisibleResults = showDevices || showAccessories || showServices;
  const filtersActive = hasActiveShopFilters(state);
  const isDiscoveryCollapsed = filtersActive || state.tab !== "all";
  const showInlineFilterStatusBar =
    filtersActive || (pathname === "/shop" && state.tab !== "all");

  const visibleResultsCount =
    (state.tab === "all" || state.tab === "devices"
      ? filteredDevices.length
      : 0) +
    (state.tab === "all" || state.tab === "accessories"
      ? filteredAccessories.length
      : 0) +
    (state.tab === "all" || state.tab === "services"
      ? filteredServices.length
      : 0);

  const breadcrumbLabel = isDiscoveryCollapsed
    ? getActiveBreadcrumbLabel(state)
    : "";

  const sectionTabLabel =
    state.tab === "devices"
      ? "Техніка"
      : state.tab === "accessories"
        ? "Аксесуари"
        : state.tab === "services"
          ? "Послуги"
          : null;

  const hasSubFilterBreadcrumb =
    sectionTabLabel !== null &&
    filtersActive &&
    breadcrumbLabel !== sectionTabLabel;

  return (
    <div className="mx-auto max-w-7xl px-4 pb-24 pt-1 sm:px-6 sm:pb-12 sm:pt-2">
      {!isDiscoveryCollapsed && topDiscoverySlot ? (
        <div className="mb-8 space-y-6 sm:mb-10 sm:space-y-8">
          {topDiscoverySlot}
        </div>
      ) : null}

      <section
        id="catalog"
        aria-label="Каталог товарів та послуг"
        className="scroll-mt-20"
      >
        {showInlineFilterStatusBar ? (
          <div className="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DDE4F0] bg-white px-3.5 py-2.5 shadow-2xs sm:px-4">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs sm:text-sm">
              {hasSubFilterBreadcrumb && sectionTabLabel ? (
                <>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg px-2 py-1 font-medium text-[#1338BE] transition-colors hover:bg-[#EEF3FF] hover:underline"
                  >
                    {sectionTabLabel}
                  </button>
                  <IconChevron size={13} className="shrink-0 text-[#64748B]" />
                </>
              ) : null}
              <span className="truncate px-1.5 py-1 font-semibold text-[#0B1220]">
                {breadcrumbLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#EDF1FA] px-2.5 py-1 text-xs font-semibold text-[#0B1220] tabular-nums">
                {visibleResultsCount}{" "}
                {pluralUk(
                  visibleResultsCount,
                  "пропозиція",
                  "пропозиції",
                  "пропозицій",
                )}
              </span>

              {filtersActive ? (
                <button
                  type="button"
                  onClick={handleReset}
                  className="btn-press inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-[#1338BE]/25 bg-[#EEF3FF] px-3.5 text-xs font-semibold text-[#1338BE] transition-colors hover:bg-[#1338BE] hover:text-white sm:min-h-[34px]"
                >
                  <IconClose size={12} />
                  <span>Скинути фільтри</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        <ShopFilters
          state={state}
          facets={facets}
          counts={counts}
          resultsCount={visibleResultsCount}
          onChange={handleFilterChange}
          onReset={handleReset}
        />

        {!hasVisibleResults ? (
          <div className="mm-bezel">
            <div className="mm-bezel-core">
              {filtersActive ? (
                <EmptyState
                  icon={<IconSearch size={20} />}
                  title="Нічого не знайдено за фільтрами"
                  description="Спробуйте змінити пошуковий запит, ціновий діапазон або скинути активні фільтри."
                  action={
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={handleReset}
                    >
                      Скинути фільтри
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<IconRepair size={20} />}
                  title="У цій категорії поки немає пропозицій"
                  description="Перегляньте весь каталог або зверніться до нашого сервісного центру."
                  action={
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={handleResetAll}
                    >
                      Показати весь каталог
                    </Button>
                  }
                />
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-10 sm:space-y-12">
            {/* Devices */}
            {showDevices && (
              <section aria-labelledby="shop-devices-heading">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
                  <div>
                    <h2
                      id="shop-devices-heading"
                      className="font-display text-xl font-bold tracking-tight text-[#0B1220] sm:text-2xl"
                    >
                      Техніка в наявності
                    </h2>
                    <p className="mt-0.5 text-xs text-[#475569] sm:text-sm">
                      Перевірена за 13 пунктами апаратної діагностики з гарантією
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EDF1FA] px-3 py-1 text-xs font-bold text-[#0B1220] tabular-nums">
                    {filteredDevices.length}{" "}
                    {pluralUk(
                      filteredDevices.length,
                      "пристрій",
                      "пристрої",
                      "пристроїв",
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredDevices.map((device) => (
                    <DeviceCard key={device.id} device={device} />
                  ))}
                </div>
              </section>
            )}

            {/* Accessories */}
            {showAccessories && (
              <section aria-labelledby="shop-accessories-heading">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
                  <div>
                    <h2
                      id="shop-accessories-heading"
                      className="font-display text-xl font-bold tracking-tight text-[#0B1220] sm:text-2xl"
                    >
                      Аксесуари
                    </h2>
                    <p className="mt-0.5 text-xs text-[#475569] sm:text-sm">
                      Зарядки GaN, кабелі, захисне скло, чохли та павербанки в наявності
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EDF1FA] px-3 py-1 text-xs font-bold text-[#0B1220] tabular-nums">
                    {filteredAccessories.length}{" "}
                    {pluralUk(
                      filteredAccessories.length,
                      "позиція",
                      "позиції",
                      "позицій",
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:gap-4 md:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                  {filteredAccessories.map((accessory) => (
                    <AccessoryCard key={accessory.id} accessory={accessory} />
                  ))}
                </div>
              </section>
            )}

            {/* Services */}
            {showServices && (
              <section aria-labelledby="shop-services-heading">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2 sm:mb-6">
                  <div>
                    <h2
                      id="shop-services-heading"
                      className="font-display text-xl font-bold tracking-tight text-[#0B1220] sm:text-2xl"
                    >
                      Послуги майстерні
                    </h2>
                    <p className="mt-0.5 text-xs text-[#475569] sm:text-sm">
                      Ремонт, діагностика, заміна АКБ, дисплеїв та роз&apos;ємів
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EDF1FA] px-3 py-1 text-xs font-bold text-[#0B1220] tabular-nums">
                    {filteredServices.length}{" "}
                    {pluralUk(
                      filteredServices.length,
                      "послуга",
                      "послуги",
                      "послуг",
                    )}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:gap-5 lg:grid-cols-3">
                  {filteredServices.map((service) => (
                    <ServiceCard key={service.id} service={service} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </section>

      {bottomConversionSlot ? (
        <div className="mt-10 space-y-6 sm:mt-14 sm:space-y-8">
          {bottomConversionSlot}
        </div>
      ) : null}
    </div>
  );
}
