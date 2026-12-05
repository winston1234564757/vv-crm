"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Building2,
  Check,
  Loader2,
  MapPin,
  Package,
  RotateCcw,
  X,
} from "lucide-react";
import { FieldLabel, Input, fieldClass, fieldTone } from "@/components/ui/Input";
import {
  POPULAR_NOVA_POSHTA_CITIES,
  type NovaPoshtaCity,
  type NovaPoshtaWarehouse,
  type NovaPoshtaWarehouseKind,
} from "@/lib/services/nova-poshta";
import { cn } from "@/lib/utils/cn";

type WarehouseFilter = "all" | NovaPoshtaWarehouseKind;

export interface NovaPoshtaPickerProps {
  cityRef: string;
  cityLabel: string;
  warehouseRef: string;
  warehouseLabel: string;
  deliveryAddress: string;
  onCitySelect: (city: NovaPoshtaCity | null) => void;
  onWarehouseSelect: (warehouse: NovaPoshtaWarehouse | null) => void;
  onManualAddressChange: (address: string) => void;
  error?: string;
}

export function NovaPoshtaPicker({
  cityRef,
  cityLabel,
  warehouseRef,
  warehouseLabel,
  deliveryAddress,
  onCitySelect,
  onWarehouseSelect,
  onManualAddressChange,
  error,
}: NovaPoshtaPickerProps) {
  const cityInputId = useId();
  const warehouseInputId = useId();
  const cityListId = useId();
  const warehouseListId = useId();
  const errorId = useId();

  const cityContainerRef = useRef<HTMLDivElement>(null);
  const warehouseContainerRef = useRef<HTMLDivElement>(null);

  // Manual fallback mode when NP API is unavailable or user prefers manual input
  const [manualMode, setManualMode] = useState(false);
  const [apiNotice, setApiNotice] = useState<string | null>(null);

  // City combobox state (search text while typing; when cityRef is set, cityLabel is shown)
  const [citySearch, setCitySearch] = useState("");
  const [cityOpen, setCityOpen] = useState(false);
  const [cities, setCities] = useState<NovaPoshtaCity[]>([
    ...POPULAR_NOVA_POSHTA_CITIES,
  ]);
  const [citiesLoading, setCitiesLoading] = useState(false);
  const [cityActiveIdx, setCityActiveIdx] = useState(-1);

  // Warehouse combobox state
  const [warehouseSearch, setWarehouseSearch] = useState("");
  const [warehouseOpen, setWarehouseOpen] = useState(false);
  const [warehouses, setWarehouses] = useState<NovaPoshtaWarehouse[]>([]);
  const [warehousesLoading, setWarehousesLoading] = useState(false);
  const [warehouseFilter, setWarehouseFilter] = useState<WarehouseFilter>("all");
  const [warehouseActiveIdx, setWarehouseActiveIdx] = useState(-1);

  const cityInputValue = cityRef ? cityLabel : citySearch;
  const warehouseInputValue = warehouseRef ? warehouseLabel : warehouseSearch;

  // Close dropdowns on outside click
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (cityContainerRef.current && !cityContainerRef.current.contains(target)) {
        setCityOpen(false);
      }
      if (
        warehouseContainerRef.current &&
        !warehouseContainerRef.current.contains(target)
      ) {
        setWarehouseOpen(false);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  // Fetch cities when user types >= 2 chars and hasn't locked an existing selection
  useEffect(() => {
    if (manualMode || cityRef) return;
    const trimmed = citySearch.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCitiesLoading(true);
      try {
        const res = await fetch(
          `/api/shop/nova-poshta?action=cities&q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const data = (await res.json()) as {
          items?: NovaPoshtaCity[];
          error?: string;
          fallbackRequired?: boolean;
        };

        if (!res.ok || data.fallbackRequired) {
          setApiNotice(
            data.error ?? "Не вдалося завантажити міста. Введіть адресу вручну.",
          );
          setManualMode(true);
          return;
        }

        setApiNotice(null);
        setCities(data.items ?? []);
        setCityActiveIdx(0);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setApiNotice("Помилка з'єднання з Новою Поштою. Введіть адресу вручну.");
          setManualMode(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCitiesLoading(false);
        }
      }
    }, 280);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [citySearch, cityRef, manualMode]);

  // Fetch warehouses when cityRef changes or user searches inside selected city
  useEffect(() => {
    if (manualMode || !cityRef) return;

    const searchParam = warehouseRef ? "" : warehouseSearch.trim();
    const controller = new AbortController();
    const delay = searchParam.length > 0 ? 280 : 0;

    const timer = window.setTimeout(async () => {
      setWarehousesLoading(true);
      try {
        const params = new URLSearchParams({
          action: "warehouses",
          cityRef,
        });
        if (searchParam) {
          params.set("q", searchParam);
        }

        const res = await fetch(`/api/shop/nova-poshta?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          items?: NovaPoshtaWarehouse[];
          error?: string;
          fallbackRequired?: boolean;
        };

        if (!res.ok || data.fallbackRequired) {
          setApiNotice(
            data.error ??
              "Не вдалося завантажити відділення. Введіть адресу вручну.",
          );
          setManualMode(true);
          return;
        }

        setApiNotice(null);
        setWarehouses(data.items ?? []);
        setWarehouseActiveIdx(0);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setApiNotice("Помилка з'єднання з Новою Поштою. Введіть адресу вручну.");
          setManualMode(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setWarehousesLoading(false);
        }
      }
    }, delay);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [cityRef, warehouseSearch, warehouseRef, manualMode]);

  const displayedCities = useMemo(() => {
    if (cityRef || citySearch.trim().length < 2) {
      return [...POPULAR_NOVA_POSHTA_CITIES];
    }
    return cities;
  }, [cityRef, citySearch, cities]);

  const filteredWarehouses = useMemo(() => {
    if (!cityRef) return [];
    if (warehouseFilter === "all") return warehouses;
    return warehouses.filter((w) => w.kind === warehouseFilter);
  }, [cityRef, warehouses, warehouseFilter]);

  function handleSelectCity(city: NovaPoshtaCity) {
    setCitySearch("");
    setCityOpen(false);
    setCityActiveIdx(-1);
    setWarehouseSearch("");
    setWarehouseFilter("all");
    onCitySelect(city);
    // Automatically open warehouse list for smooth 2-step flow
    window.setTimeout(() => setWarehouseOpen(true), 50);
  }

  function handleClearCity() {
    setCitySearch("");
    setWarehouseSearch("");
    setCities([...POPULAR_NOVA_POSHTA_CITIES]);
    setWarehouses([]);
    setCityOpen(true);
    onCitySelect(null);
  }

  function handleSelectWarehouse(warehouse: NovaPoshtaWarehouse) {
    setWarehouseSearch("");
    setWarehouseOpen(false);
    setWarehouseActiveIdx(-1);
    onWarehouseSelect(warehouse);
  }

  function handleClearWarehouse() {
    setWarehouseSearch("");
    setWarehouseOpen(true);
    onWarehouseSelect(null);
  }

  function handleCityKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!cityOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      setCityOpen(true);
      return;
    }
    if (!cityOpen) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCityActiveIdx((prev) =>
        displayedCities.length === 0 ? -1 : (prev + 1) % displayedCities.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCityActiveIdx((prev) =>
        displayedCities.length === 0
          ? -1
          : (prev - 1 + displayedCities.length) % displayedCities.length,
      );
    } else if (
      event.key === "Enter" &&
      cityActiveIdx >= 0 &&
      displayedCities[cityActiveIdx]
    ) {
      event.preventDefault();
      handleSelectCity(displayedCities[cityActiveIdx]);
    } else if (event.key === "Escape") {
      setCityOpen(false);
    }
  }

  function handleWarehouseKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (
      !warehouseOpen &&
      (event.key === "ArrowDown" || event.key === "ArrowUp")
    ) {
      setWarehouseOpen(true);
      return;
    }
    if (!warehouseOpen) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setWarehouseActiveIdx((prev) =>
        filteredWarehouses.length === 0
          ? -1
          : (prev + 1) % filteredWarehouses.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setWarehouseActiveIdx((prev) =>
        filteredWarehouses.length === 0
          ? -1
          : (prev - 1 + filteredWarehouses.length) % filteredWarehouses.length,
      );
    } else if (
      event.key === "Enter" &&
      warehouseActiveIdx >= 0 &&
      filteredWarehouses[warehouseActiveIdx]
    ) {
      event.preventDefault();
      handleSelectWarehouse(filteredWarehouses[warehouseActiveIdx]);
    } else if (event.key === "Escape") {
      setWarehouseOpen(false);
    }
  }

  if (manualMode) {
    return (
      <div className="space-y-2.5">
        {apiNotice && (
          <div className="rounded-[var(--radius-md)] border border-warning/30 bg-warning/10 px-3 py-2 text-xs text-ink">
            {apiNotice}
          </div>
        )}

        <Input
          label="Місто та номер відділення / поштомату"
          required
          name="delivery_address"
          value={deliveryAddress}
          onChange={(event) => onManualAddressChange(event.target.value)}
          placeholder="Наприклад: м. Київ, Відділення №12"
          error={error}
          autoComplete="street-address"
        />

        <button
          type="button"
          onClick={() => {
            setManualMode(false);
            setApiNotice(null);
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-accent hover:underline"
        >
          <RotateCcw className="h-3 w-3" />
          Повернутися до вибору зі списку Нової Пошти
        </button>
      </div>
    );
  }

  const showCityError = Boolean(error && !cityRef);
  const showWarehouseError = Boolean(error && cityRef && !warehouseRef);

  return (
    <div className="space-y-3">
      {/* 1. City selector */}
      <div ref={cityContainerRef} className="relative">
        <FieldLabel htmlFor={cityInputId} required>
          Місто / населений пункт
        </FieldLabel>

        <div className="relative">
          <MapPin
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id={cityInputId}
            name={!cityRef ? "delivery_address" : undefined}
            type="text"
            role="combobox"
            aria-expanded={cityOpen}
            aria-controls={cityListId}
            aria-autocomplete="list"
            aria-invalid={showCityError ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            autoComplete="off"
            value={cityInputValue}
            onFocus={() => setCityOpen(true)}
            onKeyDown={handleCityKeyDown}
            onChange={(event) => {
              const val = event.target.value;
              setCitySearch(val);
              setCityOpen(true);
              if (cityRef) {
                onCitySelect(null);
                setWarehouseSearch("");
              }
            }}
            placeholder="Почніть вводити назву міста (напр. Київ)..."
            className={cn(
              fieldClass,
              fieldTone(showCityError),
              "pl-10 pr-9",
            )}
          />

          {citiesLoading ? (
            <Loader2
              className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-muted"
              aria-hidden="true"
            />
          ) : cityInputValue ? (
            <button
              type="button"
              onClick={handleClearCity}
              aria-label="Очистити місто"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {cityOpen && (
          <div
            id={cityListId}
            role="listbox"
            className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-[var(--radius-lg)] border border-border bg-surface p-1.5 shadow-lg"
          >
            {(cityRef || citySearch.trim().length < 2) && (
              <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-muted uppercase">
                Популярні міста
              </div>
            )}

            {citiesLoading && displayedCities.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted">
                Пошук населених пунктів...
              </div>
            ) : displayedCities.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted">
                Населений пункт не знайдено. Перевірте назву або введіть вручну.
              </div>
            ) : (
              displayedCities.map((city, idx) => {
                const selected = city.ref === cityRef;
                const active = idx === cityActiveIdx;
                return (
                  <button
                    key={city.ref}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setCityActiveIdx(idx)}
                    onClick={() => handleSelectCity(city)}
                    className={cn(
                      "flex w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-md)] px-3 py-2 text-left text-xs transition-colors",
                      active || selected
                        ? "bg-accent-subtle text-ink"
                        : "text-ink hover:bg-hover",
                    )}
                  >
                    <span className="min-w-0 truncate font-medium">
                      {city.present}
                    </span>
                    {selected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-accent" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* 2. Warehouse / Postomat selector */}
      <div ref={warehouseContainerRef} className="relative">
        <FieldLabel htmlFor={warehouseInputId} required>
          Відділення або поштомат Нової Пошти
        </FieldLabel>

        <div className="relative">
          <Building2
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            id={warehouseInputId}
            name={cityRef ? "delivery_address" : undefined}
            type="text"
            role="combobox"
            aria-expanded={warehouseOpen}
            aria-controls={warehouseListId}
            aria-autocomplete="list"
            aria-invalid={showWarehouseError ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            autoComplete="off"
            disabled={!cityRef}
            value={warehouseInputValue}
            onFocus={() => {
              if (cityRef) setWarehouseOpen(true);
            }}
            onKeyDown={handleWarehouseKeyDown}
            onChange={(event) => {
              const val = event.target.value;
              setWarehouseSearch(val);
              setWarehouseOpen(true);
              if (warehouseRef) {
                onWarehouseSelect(null);
              }
            }}
            placeholder={
              cityRef
                ? "Введіть номер відділення або вулицю..."
                : "Спочатку оберіть місто вище"
            }
            className={cn(
              fieldClass,
              fieldTone(showWarehouseError),
              "pl-10 pr-9",
            )}
          />

          {warehousesLoading ? (
            <Loader2
              className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 animate-spin text-muted"
              aria-hidden="true"
            />
          ) : warehouseInputValue && cityRef ? (
            <button
              type="button"
              onClick={handleClearWarehouse}
              aria-label="Очистити відділення"
              className="absolute top-1/2 right-2.5 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-hover hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {warehouseOpen && cityRef && (
          <div
            id={warehouseListId}
            role="listbox"
            className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-lg"
          >
            {/* Filter tabs */}
            <div className="flex items-center gap-1 border-b border-border bg-hover/40 px-2 py-1.5">
              {(
                [
                  { id: "all", label: "Усі" },
                  { id: "branch", label: "Відділення" },
                  { id: "postomat", label: "Поштомати" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setWarehouseFilter(tab.id);
                    setWarehouseActiveIdx(0);
                  }}
                  className={cn(
                    "cursor-pointer rounded-[var(--radius-sm)] px-2.5 py-1 text-[11px] font-medium transition-colors",
                    warehouseFilter === tab.id
                      ? "bg-accent text-on-accent"
                      : "text-muted hover:bg-hover hover:text-ink",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="max-h-64 overflow-y-auto p-1.5">
              {warehousesLoading && filteredWarehouses.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-muted">
                  Завантаження відділень...
                </div>
              ) : filteredWarehouses.length === 0 ? (
                <div className="px-3 py-5 text-center text-xs text-muted">
                  Нічого не знайдено. Спробуйте інший номер або вулицю.
                </div>
              ) : (
                filteredWarehouses.map((warehouse, idx) => {
                  const selected = warehouse.ref === warehouseRef;
                  const active = idx === warehouseActiveIdx;
                  const isPostomat = warehouse.kind === "postomat";

                  return (
                    <button
                      key={warehouse.ref}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setWarehouseActiveIdx(idx)}
                      onClick={() => handleSelectWarehouse(warehouse)}
                      className={cn(
                        "flex w-full cursor-pointer items-start justify-between gap-2.5 rounded-[var(--radius-md)] px-3 py-2 text-left transition-colors",
                        active || selected
                          ? "bg-accent-subtle text-ink"
                          : "text-ink hover:bg-hover",
                      )}
                    >
                      <span className="flex min-w-0 items-start gap-2">
                        <span
                          className={cn(
                            "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded",
                            isPostomat
                              ? "bg-info-subtle text-info"
                              : "bg-hover text-muted",
                          )}
                        >
                          {isPostomat ? (
                            <Package className="h-3 w-3" />
                          ) : (
                            <Building2 className="h-3 w-3" />
                          )}
                        </span>
                        <span className="min-w-0">
                          <span className="block text-xs font-medium leading-snug text-ink">
                            {warehouse.description}
                          </span>
                          {warehouse.maxWeightKg && (
                            <span className="mt-0.5 block text-[11px] text-muted">
                              До {warehouse.maxWeightKg} кг
                            </span>
                          )}
                        </span>
                      </span>
                      {selected && (
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Selected delivery summary badge */}
      {cityRef && warehouseRef && deliveryAddress && (
        <div className="flex items-start justify-between gap-2 rounded-[var(--radius-md)] border border-success/25 bg-success-subtle px-3 py-2 text-xs text-ink">
          <div className="min-w-0">
            <span className="block text-[10px] font-semibold tracking-wider text-muted uppercase">
              Обрана адреса доставки
            </span>
            <span className="mt-0.5 block font-medium leading-snug">
              {deliveryAddress}
            </span>
          </div>
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
        </div>
      )}

      {error && (
        <p id={errorId} className="text-xs text-danger">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setManualMode(true)}
          className="cursor-pointer text-[11px] text-muted transition-colors hover:text-ink hover:underline"
        >
          Не знайшли відділення? Ввести адресу вручну
        </button>
      </div>
    </div>
  );
}
