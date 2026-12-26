"use client";

import { MarketIcon } from "@/components/shop/MarketIcon";
import { useId, useRef, useSyncExternalStore, type TouchEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { IconClose } from "@/components/icons";
import {
  ShopDropdownSelect,
  ShopPillGroup,
  type CustomSelectOption,
} from "@/components/shop/ShopCustomSelect";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { fieldClass } from "@/components/ui/Input";
import { useOverlay } from "@/components/ui/useOverlay";
import type { ShopFilterState } from "@/lib/shop-filters";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";

const CHARGER_KIT_OPTIONS: CustomSelectOption[] = [
  { value: "block_only", label: "Блок живлення (без кабелю)" },
  { value: "kit", label: "Зарядний комплект (блок + кабель)" },
];

const emptySubscribe = () => () => {};

function useIsClient(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

interface MobileFilterSheetProps {
  isOpen: boolean;
  onClose: () => void;
  state: ShopFilterState;
  resultsCount: number;
  activeCount: number;
  brandOptions: CustomSelectOption[];
  deviceTypeOptions: CustomSelectOption[];
  conditionOptions: CustomSelectOption[];
  storageOptions?: CustomSelectOption[];
  ramOptions?: CustomSelectOption[];
  accessoryTypeOptions: CustomSelectOption[];
  accessoryBrandOptions?: CustomSelectOption[];
  connectorInOptions?: CustomSelectOption[];
  connectorOutOptions?: CustomSelectOption[];
  portsCountOptions?: CustomSelectOption[];
  powerWattsOptions?: CustomSelectOption[];
  capacityMahOptions?: CustomSelectOption[];
  cableLengthOptions?: CustomSelectOption[];
  compatBrandOptions?: CustomSelectOption[];
  compatModelOptions?: CustomSelectOption[];
  serviceCategoryOptions: CustomSelectOption[];
  onChange: (patch: Partial<ShopFilterState>) => void;
  onReset: () => void;
}

export function MobileFilterSheet({
  isOpen,
  onClose,
  state,
  resultsCount,
  activeCount,
  brandOptions,
  deviceTypeOptions,
  conditionOptions,
  storageOptions = [],
  ramOptions = [],
  accessoryTypeOptions,
  accessoryBrandOptions = [],
  connectorInOptions = [],
  connectorOutOptions = [],
  portsCountOptions = [],
  powerWattsOptions = [],
  capacityMahOptions = [],
  cableLengthOptions = [],
  compatBrandOptions = [],
  compatModelOptions = [],
  serviceCategoryOptions,
  onChange,
  onReset,
}: MobileFilterSheetProps) {
  const isClient = useIsClient();
  const titleId = useId();
  const panelRef = useOverlay(isOpen, onClose);
  const headerSwipeStartYRef = useRef<number | null>(null);

  const handleHeaderTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    headerSwipeStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleHeaderTouchEnd = (e: TouchEvent<HTMLDivElement>) => {
    if (headerSwipeStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? null;
    const startY = headerSwipeStartYRef.current;
    headerSwipeStartYRef.current = null;
    if (endY !== null && endY - startY >= 48) {
      onClose();
    }
  };

  if (!isClient) return null;

  const showDeviceFields = state.tab === "all" || state.tab === "devices";
  const showAccessoryFields =
    state.tab === "all" || state.tab === "accessories";
  const showServiceFields = state.tab === "all" || state.tab === "services";
  const showSaleField = state.tab !== "services";

  const isAllAcc = state.accType === "";
  const isCharger = state.accType === "charger";
  const isPowerbank = state.accType === "powerbank";
  const isCable = state.accType === "cable";
  const isCaseOrGlass =
    state.accType === "case" || state.accType === "screen_protector";
  const isAudio =
    state.accType === "headphones" || state.accType === "speaker";
  const isOther = state.accType === "other";

  const showCompatFields = isAllAcc || isCaseOrGlass;
  const showConnectorInField =
    (isCharger || isCable || isAudio || isOther) &&
    connectorInOptions.length > 0;
  const showConnectorOutField =
    (isCharger || isPowerbank || isCable || isOther) &&
    connectorOutOptions.length > 0;
  const showPortsField =
    (isCharger || isPowerbank) && portsCountOptions.length > 0;
  const showPowerField =
    (isCharger || isPowerbank || isCable) && powerWattsOptions.length > 0;
  const showCapacityField = isPowerbank && capacityMahOptions.length > 0;
  const showCableLengthField =
    (isCable || isOther) && cableLengthOptions.length > 0;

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

  const resultsLabel = `Показати ${resultsCount} ${pluralUk(
    resultsCount,
    "позицію",
    "позиції",
    "позицій",
  )}`;

  return createPortal(
    <AnimatePresence mode="popLayout">
      {isOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 z-[var(--z-drawer-backdrop)] bg-ink/45 md:hidden"
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.24, ease: [0.23, 1, 0.32, 1] }}
            className="mm-storefront fixed inset-x-0 bottom-0 z-[var(--z-drawer)] flex max-h-[90dvh] flex-col rounded-t-[1.5rem] border-t border-[#DDE4F0] bg-[#F6F8FC] shadow-[0_-16px_40px_rgba(11,29,107,0.22)] focus:outline-none md:hidden"
          >
            {/* Drag handle + Header */}
            <div
              onTouchStart={handleHeaderTouchStart}
              onTouchEnd={handleHeaderTouchEnd}
              className="shrink-0 border-b border-[#DDE4F0] bg-white px-4 pb-3 pt-2.5 rounded-t-[1.5rem]"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-2.5 h-1.5 w-12 rounded-full bg-[#C5D1E5]"
              />
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <h2
                    id={titleId}
                    className="font-display text-base font-bold tracking-tight text-[#0B1220]"
                  >
                    Фільтри<span className="sr-only"> та характеристики</span>
                  </h2>
                  {activeCount > 0 && (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-[#93C901] px-1.5 py-0.5 text-xs font-extrabold text-[#0B1220] tabular-nums">
                      {activeCount}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {activeCount > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={onReset}
                      className="min-h-[44px] px-3 text-xs font-semibold text-[#1338BE]"
                    >
                      Скинути
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Закрити фільтри"
                    className="btn-press flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-[#F6F8FC] text-[#475569] transition-colors hover:bg-[#EEF3FF] hover:text-[#1338BE]"
                  >
                    <IconClose size={18} />
                  </button>
                </div>
              </div>
            </div>

            {/* Scrollable Filter Controls */}
            <div className="flex-1 space-y-5 overflow-y-auto overscroll-contain p-4">
              {/* Price Range */}
              <div className="space-y-2 rounded-2xl border border-[#DDE4F0] bg-white p-3.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#475569]">
                  Ціна, ₴
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    aria-label="Мінімальна ціна"
                    value={state.minPrice}
                    onChange={(e) => onChange({ minPrice: e.target.value })}
                    placeholder="Від, ₴"
                    className={cn(fieldClass, "h-10 border-[#DDE4F0] tabular-nums")}
                  />
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    aria-label="Максимальна ціна"
                    value={state.maxPrice}
                    onChange={(e) => onChange({ maxPrice: e.target.value })}
                    placeholder="До, ₴"
                    className={cn(fieldClass, "h-10 border-[#DDE4F0] tabular-nums")}
                  />
                </div>
              </div>

              {/* Sale / Discount toggle */}
              {showSaleField && (
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDE4F0] bg-white p-3.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0B1220]">
                    <MarketIcon name="offer" size={16} className="text-[#1338BE]" />
                    <span>Лише товари зі знижкою</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={state.onlyDiscounted}
                    aria-label="Зі знижкою"
                    onClick={() =>
                      onChange({ onlyDiscounted: !state.onlyDiscounted })
                    }
                    className={cn(
                      "btn-press inline-flex h-8 cursor-pointer items-center rounded-full border px-3 text-xs font-bold transition-colors",
                      state.onlyDiscounted
                        ? "border-[#1338BE] bg-[#1338BE] text-white"
                        : "border-[#DDE4F0] bg-[#F6F8FC] text-[#475569]",
                    )}
                  >
                    {state.onlyDiscounted ? "Увімкнено" : "Усі"}
                  </button>
                </div>
              )}

              {/* Device Filters */}
              {showDeviceFields && (
                <div className="space-y-3.5 rounded-2xl border border-[#DDE4F0] bg-white p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#1338BE]">
                    Характеристики техніки
                  </p>

                  <ShopPillGroup
                    label="Тип техніки"
                    allLabel="Усі"
                    value={state.deviceType}
                    options={deviceTypeOptions}
                    onChange={(deviceType) => onChange({ deviceType })}
                  />

                  <ShopPillGroup
                    label="Бренд"
                    allLabel="Усі бренди"
                    value={state.brand}
                    options={brandOptions}
                    onChange={(brand) => onChange({ brand })}
                  />

                  <ShopPillGroup
                    label="Косметичний стан"
                    allLabel="Будь-який"
                    value={state.condition}
                    options={conditionOptions}
                    onChange={(condition) => onChange({ condition })}
                  />

                  {storageOptions.length > 0 && (
                    <ShopPillGroup
                      label="Пам'ять (GB / TB)"
                      value={state.storage ?? ""}
                      options={storageOptions}
                      onChange={(storage) => onChange({ storage })}
                    />
                  )}

                  {ramOptions.length > 0 && (
                    <ShopPillGroup
                      label="Оперативна пам'ять (RAM)"
                      value={state.ram ?? ""}
                      options={ramOptions}
                      onChange={(ram) => onChange({ ram })}
                    />
                  )}
                </div>
              )}

              {/* Accessory Filters (All Specs!) */}
              {showAccessoryFields && (
                <div className="space-y-4 rounded-2xl border border-[#DDE4F0] bg-white p-3.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#1338BE]">
                    Характеристики аксесуарів
                  </p>

                  <ShopPillGroup
                    label="Категорія аксесуара"
                    allLabel="Усі"
                    value={state.accType}
                    options={accessoryTypeOptions}
                    onChange={handleAccTypeChange}
                  />

                  {accessoryBrandOptions.length > 0 && (
                    <ShopPillGroup
                      label="Бренд аксесуара"
                      value={state.accBrand ?? ""}
                      options={accessoryBrandOptions}
                      onChange={(accBrand) => onChange({ accBrand })}
                    />
                  )}

                  {isCharger && (
                    <ShopPillGroup
                      label="Комплектація зарядки"
                      value={state.chargerKit ?? ""}
                      options={CHARGER_KIT_OPTIONS}
                      onChange={(chargerKit) => onChange({ chargerKit })}
                    />
                  )}

                  {showCompatFields && compatBrandOptions.length > 0 && (
                    <ShopPillGroup
                      label="Сумісний бренд телефона"
                      value={state.compatBrand ?? ""}
                      options={compatBrandOptions}
                      onChange={(compatBrand) =>
                        onChange({ compatBrand, compat: "" })
                      }
                    />
                  )}

                  {showCompatFields && compatModelOptions.length > 0 && (
                    <ShopDropdownSelect
                      label="Модель телефона (для чохлів і скла)"
                      placeholder="Оберіть модель телефона..."
                      value={state.compat}
                      options={compatModelOptions}
                      searchable
                      searchPlaceholder="Напр. Galaxy A55, Redmi Note 13…"
                      onChange={(compat) => onChange({ compat })}
                    />
                  )}

                  {showConnectorInField && (
                    <ShopPillGroup
                      label={connectorInLabel}
                      value={state.connectorIn ?? ""}
                      options={connectorInOptions}
                      onChange={(connectorIn) => onChange({ connectorIn })}
                    />
                  )}

                  {showConnectorOutField && (
                    <ShopPillGroup
                      label={connectorOutLabel}
                      value={state.connectorOut ?? ""}
                      options={connectorOutOptions}
                      onChange={(connectorOut) => onChange({ connectorOut })}
                    />
                  )}

                  {showPortsField && (
                    <ShopPillGroup
                      label="Кількість вихідних портів"
                      value={state.portsCount ?? ""}
                      options={portsCountOptions}
                      onChange={(portsCount) => onChange({ portsCount })}
                    />
                  )}

                  {showPowerField && (
                    <ShopPillGroup
                      label="Потужність зарядки (W)"
                      value={state.powerTier ?? ""}
                      options={powerWattsOptions}
                      onChange={(powerTier) => onChange({ powerTier })}
                    />
                  )}

                  {showCapacityField && (
                    <ShopPillGroup
                      label="Ємність павербанка (mAh)"
                      value={state.capacityMah ?? ""}
                      options={capacityMahOptions}
                      onChange={(capacityMah) => onChange({ capacityMah })}
                    />
                  )}

                  {showCableLengthField && (
                    <ShopPillGroup
                      label="Довжина кабелю"
                      value={state.cableLength ?? ""}
                      options={cableLengthOptions}
                      onChange={(cableLength) => onChange({ cableLength })}
                    />
                  )}

                  <div className="pt-1 border-t border-[#E6ECF5]">
                    <Checkbox
                      label="Показувати лише в наявності"
                      checked={state.inStockOnly}
                      onChange={(e) =>
                        onChange({ inStockOnly: e.target.checked })
                      }
                    />
                  </div>
                </div>
              )}

              {/* Service Filters */}
              {showServiceFields && serviceCategoryOptions.length > 0 && (
                <div className="space-y-3 rounded-2xl border border-[#DDE4F0] bg-white p-3.5">
                  <ShopPillGroup
                    label="Категорія послуг"
                    allLabel="Усі послуги"
                    value={state.svcCategory}
                    options={serviceCategoryOptions}
                    onChange={(svcCategory) => onChange({ svcCategory })}
                  />
                </div>
              )}
            </div>

            {/* Sticky Bottom CTA */}
            <div className="shrink-0 border-t border-[#DDE4F0] bg-white px-4 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onClose}
                className="btn-press flex h-12 w-full items-center justify-center rounded-full bg-[#1338BE] px-6 text-sm font-bold text-white shadow-[0_10px_24px_-8px_rgba(19,56,190,0.5)] transition-colors hover:bg-[#0B5FFF] cursor-pointer"
              >
                {resultsLabel}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}
