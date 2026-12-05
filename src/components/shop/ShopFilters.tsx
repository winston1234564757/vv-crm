"use client";

import { useEffect, useMemo, useState } from "react";
import { IconAccessory, IconClose, IconDevice, IconFilter, IconGrid, IconSale, IconSearch, IconRepair } from "@/components/icons";
import { useCart } from "@/components/shop/CartProvider";
import { MobileFilterSheet } from "@/components/shop/MobileFilterSheet";
import {
  ShopDropdownSelect,
  ShopPillGroup,
  type CustomSelectOption,
} from "@/components/shop/ShopCustomSelect";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { fieldClass } from "@/components/ui/Input";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import {
  accessoryType,
  deviceCondition,
  deviceType,
  labelOf,
  serviceCategory,
} from "@/lib/domain-labels";
import {
  countActiveSheetFilters,
  hasActiveShopFilters,
  type DeviceSortOrder,
  type ShopFacets,
  type ShopFilterState,
  type ShopTab,
} from "@/lib/shop-filters";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import type { ShopDeviceCondition } from "@/types/shop";

export interface ShopFilterCounts {
  all: number;
  devices: number;
  accessories: number;
  services: number;
}

export interface ShopFiltersProps {
  state: ShopFilterState;
  facets: ShopFacets;
  counts: ShopFilterCounts;
  resultsCount: number;
  onChange: (patch: Partial<ShopFilterState>) => void;
  onReset: () => void;
}

interface ActiveChip {
  key: string;
  label: string;
  onClear: () => void;
}

const SORT_OPTIONS: CustomSelectOption[] = [
  { value: "newest", label: "Спочатку новіші" },
  { value: "price_asc", label: "Спочатку дешевші" },
  { value: "price_desc", label: "Спочатку дорожчі" },
];

const POWER_TIER_OPTIONS: CustomSelectOption[] = [
  { value: "up_to_18", label: "До 18W" },
  { value: "20_30", label: "20W – 30W" },
  { value: "33_65", label: "33W – 65W" },
  { value: "67_plus", label: "67W – 240W" },
];

const POWER_TIER_LABELS: Record<string, string> = {
  up_to_18: "До 18W",
  "20_30": "20W–30W",
  "33_65": "33W–65W",
  "67_plus": "67W+",
};

const CHARGER_KIT_OPTIONS: CustomSelectOption[] = [
  { value: "block_only", label: "Блок живлення (без кабелю)" },
  { value: "kit", label: "Зарядний комплект (блок + кабель)" },
];

const SERVICE_CATEGORY_ORDER = Object.keys(serviceCategory);

export function ShopFilters({
  state,
  facets,
  counts,
  resultsCount,
  onChange,
  onReset,
}: ShopFiltersProps) {
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const { setOverlayOpen } = useCart();

  useEffect(() => {
    setOverlayOpen("filters", isMobileSheetOpen);
    return () => {
      setOverlayOpen("filters", false);
    };
  }, [isMobileSheetOpen, setOverlayOpen]);

  const filtersActive = hasActiveShopFilters(state);
  const sheetFiltersCount = countActiveSheetFilters(state);

  const tabs = useMemo<TabItem<ShopTab>[]>(
    () => [
      { value: "all", label: "Усі", icon: <IconGrid size={15} />, count: counts.all },
      {
        value: "devices",
        label: "Техніка",
        icon: <IconDevice size={15} />,
        count: counts.devices,
      },
      {
        value: "accessories",
        label: "Аксесуари",
        icon: <IconAccessory size={15} />,
        count: counts.accessories,
      },
      {
        value: "services",
        label: "Послуги",
        icon: <IconRepair size={15} />,
        count: counts.services,
      },
    ],
    [counts.accessories, counts.all, counts.devices, counts.services],
  );

  const brandOptions = useMemo<CustomSelectOption[]>(
    () => facets.brands.map((brand) => ({ value: brand, label: brand })),
    [facets.brands],
  );

  const deviceTypeOptions = useMemo<CustomSelectOption[]>(
    () =>
      facets.deviceTypes.map((type) => ({
        value: type,
        label: labelOf(deviceType, type).label,
      })),
    [facets.deviceTypes],
  );

  const conditionOptions = useMemo<CustomSelectOption[]>(
    () =>
      facets.conditions.map((cond) => ({
        value: cond,
        label: labelOf(deviceCondition, cond).label,
      })),
    [facets.conditions],
  );

  const storageOptions = useMemo<CustomSelectOption[]>(
    () => (facets.storages ?? []).map((s) => ({ value: s, label: s })),
    [facets.storages],
  );

  const ramOptions = useMemo<CustomSelectOption[]>(
    () => (facets.rams ?? []).map((r) => ({ value: r, label: `RAM ${r}` })),
    [facets.rams],
  );

  const accessoryTypeOptions = useMemo<CustomSelectOption[]>(
    () =>
      facets.accessoryTypes.map((type) => ({
        value: type,
        label: labelOf(accessoryType, type).label,
      })),
    [facets.accessoryTypes],
  );

  const accessoryBrandOptions = useMemo<CustomSelectOption[]>(
    () => (facets.accessoryBrands ?? []).map((b) => ({ value: b, label: b })),
    [facets.accessoryBrands],
  );

  const connectorInOptions = useMemo<CustomSelectOption[]>(
    () => (facets.connectorIns ?? []).map((c) => ({ value: c, label: c })),
    [facets.connectorIns],
  );

  const connectorOutOptions = useMemo<CustomSelectOption[]>(
    () => (facets.connectorOuts ?? []).map((c) => ({ value: c, label: c })),
    [facets.connectorOuts],
  );

  const portsCountOptions = useMemo<CustomSelectOption[]>(
    () =>
      (facets.portsCounts ?? []).map((cnt) => ({
        value: String(cnt),
        label: `${cnt} ${pluralUk(cnt, "порт", "порти", "портів")}`,
      })),
    [facets.portsCounts],
  );

  const powerWattsOptions = useMemo<CustomSelectOption[]>(() => {
    const exact = (facets.powerWattsList ?? []).map((w) => ({
      value: String(w),
      label: `${w}W`,
    }));
    return exact.length > 0 ? exact : POWER_TIER_OPTIONS;
  }, [facets.powerWattsList]);

  const capacityMahOptions = useMemo<CustomSelectOption[]>(
    () =>
      (facets.capacitiesMah ?? []).map((c) => ({
        value: String(c),
        label: `${c.toLocaleString("uk-UA")} mAh`,
      })),
    [facets.capacitiesMah],
  );

  const cableLengthOptions = useMemo<CustomSelectOption[]>(
    () => (facets.cableLengths ?? []).map((l) => ({ value: l, label: l })),
    [facets.cableLengths],
  );

  const compatBrandOptions = useMemo<CustomSelectOption[]>(
    () =>
      (facets.compatBrands ?? []).map((b) => ({
        value: b,
        label: b === "Інші" ? "Інші бренди" : `Для ${b}`,
      })),
    [facets.compatBrands],
  );

  const compatModelOptions = useMemo<CustomSelectOption[]>(
    () => (facets.compatModels ?? []).map((m) => ({ value: m, label: m })),
    [facets.compatModels],
  );

  const serviceCategoryOptions = useMemo<CustomSelectOption[]>(() => {
    const sorted = [...facets.serviceCategories].sort((a, b) => {
      const idxA = SERVICE_CATEGORY_ORDER.indexOf(a);
      const idxB = SERVICE_CATEGORY_ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });

    return sorted.map((category) => ({
      value: category,
      label: labelOf(serviceCategory, category).label,
    }));
  }, [facets.serviceCategories]);

  const activeChips = useMemo<ActiveChip[]>(() => {
    const chips: ActiveChip[] = [];

    if (state.brand !== "") {
      chips.push({
        key: "brand",
        label: `Бренд: ${state.brand}`,
        onClear: () => onChange({ brand: "" }),
      });
    }
    if (state.deviceType !== "") {
      chips.push({
        key: "deviceType",
        label: labelOf(deviceType, state.deviceType).label,
        onClear: () => onChange({ deviceType: "" }),
      });
    }
    if (state.condition !== "") {
      chips.push({
        key: "condition",
        label: `Стан: ${labelOf(deviceCondition, state.condition as ShopDeviceCondition).label}`,
        onClear: () => onChange({ condition: "" }),
      });
    }
    if ((state.storage ?? "") !== "") {
      chips.push({
        key: "storage",
        label: `Пам'ять: ${state.storage}`,
        onClear: () => onChange({ storage: "" }),
      });
    }
    if ((state.ram ?? "") !== "") {
      chips.push({
        key: "ram",
        label: `RAM: ${state.ram}`,
        onClear: () => onChange({ ram: "" }),
      });
    }
    if (state.accType !== "") {
      chips.push({
        key: "accType",
        label: labelOf(accessoryType, state.accType).label,
        onClear: () => onChange({ accType: "" }),
      });
    }
    if ((state.accBrand ?? "") !== "") {
      chips.push({
        key: "accBrand",
        label: `Бренд: ${state.accBrand}`,
        onClear: () => onChange({ accBrand: "" }),
      });
    }
    if ((state.compatBrand ?? "") !== "") {
      chips.push({
        key: "compatBrand",
        label: `Для ${state.compatBrand}`,
        onClear: () => onChange({ compatBrand: "" }),
      });
    }
    if (state.compat.trim() !== "") {
      chips.push({
        key: "compat",
        label: `Модель: ${state.compat.trim()}`,
        onClear: () => onChange({ compat: "" }),
      });
    }
    if ((state.connectorIn ?? "") !== "") {
      chips.push({
        key: "connectorIn",
        label: `Вхід: ${state.connectorIn}`,
        onClear: () => onChange({ connectorIn: "" }),
      });
    }
    if ((state.connectorOut ?? "") !== "") {
      chips.push({
        key: "connectorOut",
        label: `Вихід: ${state.connectorOut}`,
        onClear: () => onChange({ connectorOut: "" }),
      });
    }
    if ((state.portsCount ?? "") !== "") {
      chips.push({
        key: "portsCount",
        label: `${state.portsCount} ${pluralUk(Number(state.portsCount), "порт", "порти", "портів")}`,
        onClear: () => onChange({ portsCount: "" }),
      });
    }
    if ((state.powerTier ?? "") !== "") {
      const label =
        POWER_TIER_LABELS[state.powerTier] ?? `${state.powerTier}W`;
      chips.push({
        key: "powerTier",
        label: `Потужність: ${label}`,
        onClear: () => onChange({ powerTier: "" }),
      });
    }
    if ((state.capacityMah ?? "") !== "") {
      chips.push({
        key: "capacityMah",
        label: `${Number(state.capacityMah).toLocaleString("uk-UA")} mAh`,
        onClear: () => onChange({ capacityMah: "" }),
      });
    }
    if ((state.cableLength ?? "") !== "") {
      chips.push({
        key: "cableLength",
        label: `Довжина: ${state.cableLength}`,
        onClear: () => onChange({ cableLength: "" }),
      });
    }
    if ((state.chargerKit ?? "") !== "") {
      chips.push({
        key: "chargerKit",
        label:
          state.chargerKit === "kit"
            ? "Комплект: блок + кабель"
            : "Лише блок живлення",
        onClear: () => onChange({ chargerKit: "" }),
      });
    }
    if (state.minWatts.trim() !== "") {
      chips.push({
        key: "minWatts",
        label: `Від ${state.minWatts.trim()} Вт`,
        onClear: () => onChange({ minWatts: "" }),
      });
    }
    if (state.inStockOnly) {
      chips.push({
        key: "inStockOnly",
        label: "Лише в наявності",
        onClear: () => onChange({ inStockOnly: false }),
      });
    }
    if (state.onlyDiscounted) {
      chips.push({
        key: "onlyDiscounted",
        label: "Зі знижкою",
        onClear: () => onChange({ onlyDiscounted: false }),
      });
    }
    if (state.svcCategory !== "") {
      chips.push({
        key: "svcCategory",
        label: labelOf(serviceCategory, state.svcCategory).label,
        onClear: () => onChange({ svcCategory: "" }),
      });
    }
    if (state.minPrice.trim() !== "" || state.maxPrice.trim() !== "") {
      const from = state.minPrice.trim() || "0";
      const to = state.maxPrice.trim();
      chips.push({
        key: "price",
        label: to ? `${from}–${to} ₴` : `Від ${from} ₴`,
        onClear: () => onChange({ minPrice: "", maxPrice: "" }),
      });
    }

    return chips;
  }, [onChange, state]);

  const showDeviceFilters = state.tab === "all" || state.tab === "devices";
  const showAccessoryFilters = state.tab === "accessories" || state.tab === "all";
  const showServiceFilters = state.tab === "services";
  const showSaleFilter = showDeviceFilters || showAccessoryFilters;

  // Smart Adaptive контекстна видимість характеристик під обрану категорію аксесуара
  const isAllAcc = state.accType === "";
  const isCharger = state.accType === "charger";
  const isPowerbank = state.accType === "powerbank";
  const isCable = state.accType === "cable";
  const isCaseOrGlass =
    state.accType === "case" || state.accType === "screen_protector";
  const isAudio =
    state.accType === "headphones" || state.accType === "speaker";
  const isOther = state.accType === "other";

  const showCompatFilter = isAllAcc || isCaseOrGlass;
  const showConnectorInFilter =
    (isCharger || isCable || isAudio || isOther) &&
    connectorInOptions.length > 0;
  const showConnectorOutFilter =
    (isCharger || isPowerbank || isCable || isOther) &&
    connectorOutOptions.length > 0;
  const showPortsFilter =
    (isCharger || isPowerbank) && portsCountOptions.length > 0;
  const showPowerFilter =
    (isCharger || isPowerbank || isCable) && powerWattsOptions.length > 0;
  const showCapacityFilter = isPowerbank && capacityMahOptions.length > 0;
  const showCableLengthFilter =
    (isCable || isOther) && cableLengthOptions.length > 0;
  const showChargerKitFilter = isCharger;

  const hasAnyTechSpecPillBlock =
    showConnectorInFilter ||
    showConnectorOutFilter ||
    showPortsFilter ||
    showPowerFilter ||
    showCapacityFilter ||
    showCableLengthFilter ||
    showChargerKitFilter ||
    (isCaseOrGlass && compatBrandOptions.length > 0);

  const connectorInLabel = isCharger
    ? "Тип живлення (Вхід)"
    : isAudio
      ? "Тип підключення"
      : isOther
        ? "Вхідний роз'єм / Інтерфейс"
        : "Вхідний штекер (Вхід)";

  const connectorOutLabel = isCharger
    ? "Вихідні порти на блоці (Вихід)"
    : isPowerbank
      ? "Вихідні роз'єми та особливості"
      : isOther
        ? "Вихідний роз'єм"
        : "Вихідний штекер (Вихід)";

  const powerLabel = isPowerbank
    ? "Потужність швидкої зарядки (W)"
    : isCable
      ? "Максимальна потужність кабелю (W)"
      : "Потужність зарядки (W)";

  const handleAccTypeChange = (nextAccType: string) => {
    onChange({
      accType: nextAccType,
      accBrand: "",
      compatBrand: "",
      compat: "",
      connectorIn: "",
      connectorOut: "",
      portsCount: "",
      powerTier: "",
      capacityMah: "",
      cableLength: "",
      chargerKit: "",
      minWatts: "",
    });
  };

  const handleCompatBrandChange = (nextCompatBrand: string) => {
    onChange({
      compatBrand: nextCompatBrand,
      compat: "",
    });
  };

  return (
    <>
      {/* Mobile Compact Filter & Search Controls */}
      <section
        aria-label="Фільтри та пошук каталогу"
        className="mb-5 space-y-2.5 md:hidden"
      >
        {/* Horizontal scrollable category pills */}
        <div
          role="tablist"
          aria-label="Категорії вітрини"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab) => {
            const active = tab.value === state.tab;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChange({ tab: tab.value })}
                className={cn(
                  "btn-press inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold whitespace-nowrap transition-colors",
                  active
                    ? "border-[#1338BE] bg-[#1338BE] text-white shadow-xs"
                    : "border-[#DDE4F0] bg-white text-[#0B1220] hover:bg-[#EEF3FF]",
                )}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none tabular-nums",
                      active
                        ? "bg-[#93C901] text-[#0B1220]"
                        : "bg-[#F6F8FC] text-[#64748B]",
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Mobile Quick Accessory Category Strip (when on accessories tab) */}
        {state.tab === "accessories" && accessoryTypeOptions.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => handleAccTypeChange("")}
              className={cn(
                "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                state.accType === ""
                  ? "border-[#0B1D6B] bg-[#0B1D6B] text-[#93C901]"
                  : "border-[#DDE4F0] bg-white text-[#475569]",
              )}
            >
              Усі аксесуари
            </button>
            {accessoryTypeOptions.map((opt) => {
              const active = state.accType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() =>
                    handleAccTypeChange(active ? "" : opt.value)
                  }
                  className={cn(
                    "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                    active
                      ? "border-[#0B1D6B] bg-[#0B1D6B] text-[#93C901]"
                      : "border-[#DDE4F0] bg-white text-[#0B1220]",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Mobile Search input */}
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-faint">
            <IconSearch size={16} />
          </span>
          <input
            type="search"
            value={state.q}
            onChange={(e) => onChange({ q: e.target.value })}
            aria-label="Пошук по каталогу"
            placeholder="Модель, бренд, роз'єм, потужність..."
            className={cn(
              fieldClass,
              "h-11 rounded-xl border-[#DDE4F0] bg-white pl-10 text-base",
              state.q.trim() !== "" && "pr-11",
            )}
          />
          {state.q !== "" && (
            <button
              type="button"
              onClick={() => onChange({ q: "" })}
              aria-label="Очистити пошук"
              className="btn-press absolute inset-y-0 right-1 my-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-faint transition-colors hover:bg-hover hover:text-ink"
            >
              <IconClose size={15} />
            </button>
          )}
        </div>

        {/* Mobile Filter Trigger + Custom Sort Dropdown row */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsMobileSheetOpen(true)}
            aria-label={
              sheetFiltersCount > 0
                ? `Фільтри та характеристики (активно: ${sheetFiltersCount})`
                : "Відкрити фільтри та характеристики"
            }
            className={cn(
              "btn-press inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition-colors",
              sheetFiltersCount > 0
                ? "border-[#1338BE] bg-[#1338BE] text-white shadow-xs"
                : "border-[#DDE4F0] bg-white text-[#0B1220] hover:bg-[#EEF3FF]",
            )}
          >
            <IconFilter size={15} />
            <span>Характеристики</span>
            {sheetFiltersCount > 0 && (
              <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#93C901] px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-[#0B1220] tabular-nums">
                {sheetFiltersCount}
              </span>
            )}
          </button>

          <ShopDropdownSelect
            ariaLabel="Сортування"
            placeholder="Сортування"
            value={state.sort}
            options={SORT_OPTIONS}
            allowClear={false}
            onChange={(val) =>
              onChange({ sort: (val || "newest") as DeviceSortOrder })
            }
            className="flex-1"
          />
        </div>

        {/* Active Filter Removable Chips (Mobile) */}
        {activeChips.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {activeChips.map((chip) => (
              <button
                key={chip.key}
                type="button"
                onClick={chip.onClear}
                className="btn-press inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#1338BE]/30 bg-[#EEF3FF] px-3 text-xs font-semibold text-[#1338BE]"
              >
                <span>{chip.label}</span>
                <IconClose size={12} />
              </button>
            ))}
            <button
              type="button"
              onClick={onReset}
              className="btn-press inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full px-3 text-xs font-semibold text-[#1338BE] hover:bg-[#EEF3FF]"
            >
              Скинути все
            </button>
          </div>
        )}
      </section>

      {/* Desktop Full Filter Card with Custom Selectors & Spec Pills */}
      <section
        aria-label="Фільтри та пошук каталогу"
        className="mm-bezel mb-8 hidden md:block"
      >
        <div className="mm-bezel-core flex flex-col gap-4 p-5">
          {/* Top row: Category tabs + Search + Custom Sort */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs
              aria-label="Категорії вітрини"
              tabs={tabs}
              value={state.tab}
              onValueChange={(tab) => onChange({ tab })}
            />

            <div className="flex w-full min-w-0 flex-col gap-2.5 sm:flex-1 sm:flex-row sm:items-center sm:min-w-[280px]">
              <div className="relative flex-1 min-w-0">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-[#64748B]">
                  <IconSearch size={15} />
                </span>
                <input
                  type="search"
                  value={state.q}
                  onChange={(e) => onChange({ q: e.target.value })}
                  aria-label="Пошук по каталогу"
                  placeholder="Пошук моделі, бренду, роз'єму, потужності або послуги..."
                  className="h-10 w-full rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] pl-9 pr-9 text-base font-medium text-[#0B1220] placeholder:text-[#64748B] outline-none transition-colors focus:border-[#1338BE] focus:bg-white sm:text-xs"
                />
                {state.q !== "" && (
                  <button
                    type="button"
                    onClick={() => onChange({ q: "" })}
                    aria-label="Очистити пошук"
                    className="btn-press absolute inset-y-0 right-2 my-auto flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#64748B] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                  >
                    <IconClose size={14} />
                  </button>
                )}
              </div>

              <ShopDropdownSelect
                ariaLabel="Сортування"
                placeholder="Сортування"
                value={state.sort}
                options={SORT_OPTIONS}
                allowClear={false}
                onChange={(val) =>
                  onChange({ sort: (val || "newest") as DeviceSortOrder })
                }
                className="w-48 shrink-0"
              />

              {filtersActive && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onReset}
                  className="shrink-0 text-xs font-semibold text-[#1338BE] hover:bg-[#EEF3FF]"
                >
                  Скинути все
                </Button>
              )}
            </div>
          </div>

          {/* ── ФІЛЬТРИ ТЕХНІКИ (Кастомні дропдауни МобіМаркет) ── */}
          {showDeviceFilters && state.tab !== "accessories" && (
            <div className="space-y-3 border-t border-[#E6ECF5] pt-3.5">
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-6">
                <ShopDropdownSelect
                  ariaLabel="Фільтр за брендом"
                  placeholder="Усі бренди техніки"
                  value={state.brand}
                  options={brandOptions}
                  searchable
                  searchPlaceholder="Знайти бренд..."
                  onChange={(brand) => onChange({ brand })}
                />

                <ShopDropdownSelect
                  ariaLabel="Фільтр за типом техніки"
                  placeholder="Усі типи техніки"
                  value={state.deviceType}
                  options={deviceTypeOptions}
                  onChange={(deviceType) => onChange({ deviceType })}
                />

                <ShopDropdownSelect
                  ariaLabel="Фільтр за станом"
                  placeholder="Будь-який стан"
                  value={state.condition}
                  options={conditionOptions}
                  onChange={(condition) => onChange({ condition })}
                />

                {storageOptions.length > 0 && (
                  <ShopDropdownSelect
                    ariaLabel="Обсяг пам'яті"
                    placeholder="Пам'ять (GB/TB)"
                    value={state.storage ?? ""}
                    options={storageOptions}
                    onChange={(storage) => onChange({ storage })}
                  />
                )}

                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  aria-label="Мінімальна ціна"
                  value={state.minPrice}
                  onChange={(e) => onChange({ minPrice: e.target.value })}
                  placeholder="Ціна від, ₴"
                  className="h-10 rounded-xl border border-[#DDE4F0] bg-white px-3 text-base font-semibold text-[#0B1220] placeholder:font-normal placeholder:text-[#64748B] outline-none tabular-nums focus:border-[#1338BE] sm:text-xs"
                />

                <input
                  type="number"
                  min={0}
                  inputMode="numeric"
                  aria-label="Максимальна ціна"
                  value={state.maxPrice}
                  onChange={(e) => onChange({ maxPrice: e.target.value })}
                  placeholder="Ціна до, ₴"
                  className="h-10 rounded-xl border border-[#DDE4F0] bg-white px-3 text-base font-semibold text-[#0B1220] placeholder:font-normal placeholder:text-[#64748B] outline-none tabular-nums focus:border-[#1338BE] sm:text-xs"
                />
              </div>
            </div>
          )}

          {/* ── РОЗШИРЕНІ ФІЛЬТРИ АКСЕСУАРІВ (Smart Adaptive під кожну категорію) ── */}
          {state.tab === "accessories" && (
            <div className="space-y-4 border-t border-[#E6ECF5] pt-4">
              {/* Ряд 1: Швидкі пігулки категорій аксесуарів */}
              <ShopPillGroup
                label="Категорія аксесуара"
                allLabel="Усі категорії"
                value={state.accType}
                options={accessoryTypeOptions}
                onChange={handleAccTypeChange}
              />

              {/* Ряд 2: Адаптивні головні селектори (Бренд, Сумісність тільки для чохлів/скла, Ціна) */}
              <div
                className={cn(
                  "grid grid-cols-1 gap-2.5 sm:grid-cols-2",
                  showCompatFilter ? "lg:grid-cols-4" : "lg:grid-cols-3",
                )}
              >
                {accessoryBrandOptions.length > 0 && (
                  <ShopDropdownSelect
                    label="Бренд аксесуара"
                    placeholder="Усі бренди"
                    value={state.accBrand ?? ""}
                    options={accessoryBrandOptions}
                    onChange={(accBrand) => onChange({ accBrand })}
                  />
                )}

                {showCompatFilter && compatBrandOptions.length > 0 && (
                  <ShopDropdownSelect
                    label="Сумісний смартфон"
                    placeholder="Для всіх брендів"
                    value={state.compatBrand ?? ""}
                    options={compatBrandOptions}
                    onChange={handleCompatBrandChange}
                  />
                )}

                {showCompatFilter &&
                  (compatModelOptions.length > 0 ? (
                    <ShopDropdownSelect
                      label="Модель телефона"
                      placeholder="Оберіть модель..."
                      value={state.compat}
                      options={compatModelOptions}
                      searchable
                      searchPlaceholder="Напр. iPhone 15, Redmi..."
                      onChange={(compat) => onChange({ compat })}
                    />
                  ) : (
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                        Сумісна модель
                      </label>
                      <input
                        type="text"
                        aria-label="Сумісна модель"
                        value={state.compat}
                        onChange={(e) => onChange({ compat: e.target.value })}
                        placeholder="Напр. iPhone 15"
                        className="h-10 w-full rounded-xl border border-[#DDE4F0] bg-white px-3 text-base font-semibold text-[#0B1220] outline-none focus:border-[#1338BE] sm:text-xs"
                      />
                    </div>
                  ))}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#475569]">
                    Ціна (від – до, ₴)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label="Мінімальна ціна"
                      value={state.minPrice}
                      onChange={(e) => onChange({ minPrice: e.target.value })}
                      placeholder="Від"
                      className="h-10 w-full rounded-xl border border-[#DDE4F0] bg-white px-2.5 text-base font-semibold text-[#0B1220] outline-none tabular-nums focus:border-[#1338BE] sm:text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      inputMode="numeric"
                      aria-label="Максимальна ціна"
                      value={state.maxPrice}
                      onChange={(e) => onChange({ maxPrice: e.target.value })}
                      placeholder="До"
                      className="h-10 w-full rounded-xl border border-[#DDE4F0] bg-white px-2.5 text-base font-semibold text-[#0B1220] outline-none tabular-nums focus:border-[#1338BE] sm:text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Ряд 3: Контекстні пігулки характеристик обраної категорії */}
              {hasAnyTechSpecPillBlock && (
                <div className="grid grid-cols-1 gap-3.5 rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3.5 lg:grid-cols-2">
                  {showChargerKitFilter && (
                    <ShopPillGroup
                      label="Комплектація зарядки"
                      value={state.chargerKit ?? ""}
                      options={CHARGER_KIT_OPTIONS}
                      onChange={(chargerKit) => onChange({ chargerKit })}
                    />
                  )}

                  {isCaseOrGlass && compatBrandOptions.length > 0 && (
                    <ShopPillGroup
                      label="Швидкий вибір бренда смартфона"
                      value={state.compatBrand ?? ""}
                      options={compatBrandOptions}
                      onChange={handleCompatBrandChange}
                    />
                  )}

                  {showConnectorInFilter && (
                    <ShopPillGroup
                      label={connectorInLabel}
                      value={state.connectorIn ?? ""}
                      options={connectorInOptions}
                      onChange={(connectorIn) => onChange({ connectorIn })}
                    />
                  )}

                  {showConnectorOutFilter && (
                    <ShopPillGroup
                      label={connectorOutLabel}
                      value={state.connectorOut ?? ""}
                      options={connectorOutOptions}
                      onChange={(connectorOut) => onChange({ connectorOut })}
                    />
                  )}

                  {showPortsFilter && (
                    <ShopPillGroup
                      label="Кількість вихідних портів"
                      value={state.portsCount ?? ""}
                      options={portsCountOptions}
                      onChange={(portsCount) => onChange({ portsCount })}
                    />
                  )}

                  {showPowerFilter && (
                    <ShopPillGroup
                      label={powerLabel}
                      value={state.powerTier ?? ""}
                      options={powerWattsOptions}
                      onChange={(powerTier) => onChange({ powerTier })}
                    />
                  )}

                  {showCapacityFilter && (
                    <ShopPillGroup
                      label="Ємність павербанка (mAh)"
                      value={state.capacityMah ?? ""}
                      options={capacityMahOptions}
                      onChange={(capacityMah) => onChange({ capacityMah })}
                    />
                  )}

                  {showCableLengthFilter && (
                    <ShopPillGroup
                      label="Довжина кабелю"
                      value={state.cableLength ?? ""}
                      options={cableLengthOptions}
                      onChange={(cableLength) => onChange({ cableLength })}
                    />
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Швидкі перемикачі Акції / В наявності ── */}
          {showSaleFilter && (
            <div className="flex flex-wrap items-center gap-4 pt-0.5">
              <button
                type="button"
                aria-pressed={state.onlyDiscounted}
                onClick={() =>
                  onChange({ onlyDiscounted: !state.onlyDiscounted })
                }
                className={cn(
                  "btn-press inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors",
                  state.onlyDiscounted
                    ? "border-[#1338BE] bg-[#1338BE] text-white"
                    : "border-[#DDE4F0] bg-[#F6F8FC] text-[#0B1220] hover:bg-[#EEF3FF]",
                )}
              >
                <IconSale size={14} />
                <span>Лише зі знижкою</span>
              </button>

              {state.tab === "accessories" && (
                <Checkbox
                  label="Показувати лише в наявності"
                  checked={state.inStockOnly}
                  onChange={(e) => onChange({ inStockOnly: e.target.checked })}
                />
              )}
            </div>
          )}

          {/* ── ФІЛЬТРИ ПОСЛУГ ── */}
          {showServiceFilters && (
            <div className="grid grid-cols-2 gap-2.5 border-t border-[#E6ECF5] pt-3.5 sm:grid-cols-3 sm:gap-3">
              <div className="col-span-2 sm:col-span-1">
                <ShopDropdownSelect
                  ariaLabel="Фільтр за категорією послуги"
                  placeholder="Усі категорії послуг"
                  value={state.svcCategory}
                  options={serviceCategoryOptions}
                  onChange={(svcCategory) => onChange({ svcCategory })}
                />
              </div>

              <input
                type="number"
                min={0}
                inputMode="numeric"
                aria-label="Мінімальна ціна"
                value={state.minPrice}
                onChange={(e) => onChange({ minPrice: e.target.value })}
                placeholder="Ціна від, ₴"
                className="h-10 rounded-xl border border-[#DDE4F0] bg-white px-3 text-base font-semibold text-[#0B1220] outline-none tabular-nums focus:border-[#1338BE] sm:text-xs"
              />

              <input
                type="number"
                min={0}
                inputMode="numeric"
                aria-label="Максимальна ціна"
                value={state.maxPrice}
                onChange={(e) => onChange({ maxPrice: e.target.value })}
                placeholder="Ціна до, ₴"
                className="h-10 rounded-xl border border-[#DDE4F0] bg-white px-3 text-base font-semibold text-[#0B1220] outline-none tabular-nums focus:border-[#1338BE] sm:text-xs"
              />
            </div>
          )}

          {/* Активні чіпи вибраних фільтрів */}
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#E6ECF5] pt-3">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  className="btn-press inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-[#1338BE]/25 bg-[#EEF3FF] px-3 text-xs font-semibold text-[#1338BE] transition-colors hover:bg-[#1338BE] hover:text-white"
                >
                  <span>{chip.label}</span>
                  <IconClose size={11} />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <MobileFilterSheet
        isOpen={isMobileSheetOpen}
        onClose={() => setIsMobileSheetOpen(false)}
        state={state}
        resultsCount={resultsCount}
        activeCount={sheetFiltersCount}
        brandOptions={brandOptions}
        deviceTypeOptions={deviceTypeOptions}
        conditionOptions={conditionOptions}
        storageOptions={storageOptions}
        ramOptions={ramOptions}
        accessoryTypeOptions={accessoryTypeOptions}
        accessoryBrandOptions={accessoryBrandOptions}
        connectorInOptions={connectorInOptions}
        connectorOutOptions={connectorOutOptions}
        portsCountOptions={portsCountOptions}
        powerWattsOptions={powerWattsOptions}
        capacityMahOptions={capacityMahOptions}
        cableLengthOptions={cableLengthOptions}
        compatBrandOptions={compatBrandOptions}
        compatModelOptions={compatModelOptions}
        serviceCategoryOptions={serviceCategoryOptions}
        onChange={onChange}
        onReset={onReset}
      />
    </>
  );
}
