"use client";

import { useMemo, useState } from "react";
import {
  inferAccessorySpecs,
  wattageConflict,
  isChargerCableKit,
  type GlassBrandGroup,
  type GlassModelSummaryRow,
} from "@/lib/accessories-specs";
import { cn } from "@/lib/utils/cn";

export interface SpecAwareAccessory {
  id: string;
  type: string;
  name: string;
  stock: number;
  min_stock: number;
  compatible_model?: string | null;
  connector_in?: string | null;
  connector_out?: string | null;
  ports_count?: number | null;
  power_watts?: number | null;
}

export interface SpecMatrixFilter {
  category: "cable" | "charger" | "powerbank" | "screen_protector";
  pairKey?: string;
  portsCount?: number;
  wattage?: number;
  chargerKitOnly?: boolean;
  glassCanonKey?: string;
  glassBrand?: GlassBrandGroup;
  glassOnlySold?: boolean;
  glassSkuIds?: string[];
  label: string;
}

interface PairGroup {
  key: string;
  connectorIn: string;
  connectorOut: string;
  portsCount: number | null;
  totalUnits: number;
  skuCount: number;
  wattBreakdown: { watts: number; units: number }[];
}

export function resolveAccessorySpecs(a: SpecAwareAccessory) {
  if (a.connector_in || a.connector_out || a.ports_count || a.power_watts) {
    return {
      connector_in: a.connector_in ?? null,
      connector_out: a.connector_out ?? null,
      ports_count: a.ports_count ?? null,
      power_watts: wattageConflict(a) === null ? a.power_watts ?? null : null,
    };
  }
  return inferAccessorySpecs(a.type, a.name);
}

export function matchesSpecMatrixFilter(
  a: SpecAwareAccessory,
  specFilter: SpecMatrixFilter | null,
  modelSoldCount = 0,
): boolean {
  if (!specFilter) return true;
  if (a.type !== specFilter.category) return false;

  if (specFilter.category === "screen_protector") {
    if (specFilter.glassSkuIds && !specFilter.glassSkuIds.includes(a.id)) {
      return false;
    }
    if (specFilter.glassOnlySold && modelSoldCount <= 0) {
      return false;
    }
    return true;
  }

  const s = resolveAccessorySpecs(a);
  const pairKey = `${s.connector_in || "Інше"} → ${s.connector_out || "Інше"}`;

  if (specFilter.pairKey && pairKey !== specFilter.pairKey) {
    return false;
  }
  if (
    specFilter.portsCount !== undefined &&
    (s.ports_count ?? 1) !== specFilter.portsCount
  ) {
    return false;
  }
  if (
    specFilter.wattage !== undefined &&
    (s.power_watts ?? 0) !== specFilter.wattage
  ) {
    return false;
  }
  if (specFilter.chargerKitOnly && !isChargerCableKit(a.type, a.name)) {
    return false;
  }
  return true;
}

export function AccessoriesSpecsMatrix({
  accessories,
  glassModelSummaries,
  totalGlassSoldAllTime,
  activeCategoryFilter,
  specFilter,
  onSelectSpecFilter,
}: {
  accessories: SpecAwareAccessory[];
  glassModelSummaries: GlassModelSummaryRow[];
  totalGlassSoldAllTime: number;
  activeCategoryFilter: string;
  specFilter: SpecMatrixFilter | null;
  onSelectSpecFilter: (next: SpecMatrixFilter | null) => void;
}) {
  const [selectedGlassBrand, setSelectedGlassBrand] = useState<
    "all" | GlassBrandGroup
  >("all");
  const [showAllGlassModels, setShowAllGlassModels] = useState(false);

  const {
    cableGroups,
    totalCables,
    chargerGroups,
    chargerWattGroups,
    chargerKitUnits,
    totalChargers,
    powerbankGroups,
    totalPowerbanks,
    totalGlassesInStock,
    glassBrandStats,
  } = useMemo(() => {
    const buildGroups = (category: "cable" | "charger" | "powerbank") => {
      const map = new Map<
        string,
        {
          connectorIn: string;
          connectorOut: string;
          portsCount: number | null;
          totalUnits: number;
          skuCount: number;
          wattMap: Map<number, number>;
        }
      >();
      const wattTotals = new Map<number, number>();
      let totalUnits = 0;

      for (const item of accessories) {
        if (item.type !== category) continue;
        const s = resolveAccessorySpecs(item);
        const cIn = s.connector_in || "Інше";
        const cOut = s.connector_out || "Інше";
        const key = `${cIn} → ${cOut}`;

        totalUnits += item.stock;

        const existing = map.get(key) ?? {
          connectorIn: cIn,
          connectorOut: cOut,
          portsCount: s.ports_count,
          totalUnits: 0,
          skuCount: 0,
          wattMap: new Map<number, number>(),
        };

        existing.totalUnits += item.stock;
        existing.skuCount += 1;
        if (s.ports_count && !existing.portsCount) {
          existing.portsCount = s.ports_count;
        }
        if (s.power_watts && item.stock > 0) {
          existing.wattMap.set(
            s.power_watts,
            (existing.wattMap.get(s.power_watts) ?? 0) + item.stock,
          );
          wattTotals.set(
            s.power_watts,
            (wattTotals.get(s.power_watts) ?? 0) + item.stock,
          );
        }
        map.set(key, existing);
      }

      const groups: PairGroup[] = Array.from(map.entries())
        .map(([key, g]) => ({
          key,
          connectorIn: g.connectorIn,
          connectorOut: g.connectorOut,
          portsCount: g.portsCount,
          totalUnits: g.totalUnits,
          skuCount: g.skuCount,
          wattBreakdown: Array.from(g.wattMap.entries())
            .map(([watts, units]) => ({ watts, units }))
            .sort((a, b) => a.watts - b.watts),
        }))
        .sort((a, b) => b.totalUnits - a.totalUnits);

      const wattGroups = Array.from(wattTotals.entries())
        .map(([watts, units]) => ({ watts, units }))
        .sort((a, b) => a.watts - b.watts);

      return { groups, wattGroups, totalUnits };
    };

    const cables = buildGroups("cable");
    const chargers = buildGroups("charger");
    const powerbanks = buildGroups("powerbank");
    const chargerKitUnits = accessories
      .filter((a) => isChargerCableKit(a.type, a.name) && a.stock > 0)
      .reduce((s, a) => s + a.stock, 0);

    const totalGlasses = glassModelSummaries.reduce(
      (s, g) => s + g.totalStock,
      0,
    );

    const brands: GlassBrandGroup[] = [
      "iPhone",
      "Xiaomi / Redmi / Poco",
      "Samsung",
      "Інші",
    ];
    const bStats = brands.map((brand) => {
      const items = glassModelSummaries.filter((g) => g.brand === brand);
      return {
        brand,
        stock: items.reduce((s, i) => s + i.totalStock, 0),
        sold: items.reduce((s, i) => s + i.totalSold, 0),
        skuIds: items.flatMap((i) => i.skuIds),
      };
    });

    return {
      cableGroups: cables.groups,
      totalCables: cables.totalUnits,
      chargerGroups: chargers.groups,
      chargerWattGroups: chargers.wattGroups,
      chargerKitUnits,
      totalChargers: chargers.totalUnits,
      powerbankGroups: powerbanks.groups,
      totalPowerbanks: powerbanks.totalUnits,
      totalGlassesInStock: totalGlasses,
      glassBrandStats: bStats,
    };
  }, [accessories, glassModelSummaries]);

  const filteredGlassSummaries = useMemo(() => {
    if (selectedGlassBrand === "all") return glassModelSummaries;
    return glassModelSummaries.filter((g) => g.brand === selectedGlassBrand);
  }, [glassModelSummaries, selectedGlassBrand]);

  const visibleGlassSummaries = showAllGlassModels
    ? filteredGlassSummaries
    : filteredGlassSummaries.slice(0, 12);

  const conflicts = accessories.filter(item => wattageConflict(item) !== null &&
    (activeCategoryFilter === "all" || activeCategoryFilter === item.type));
  const showCables =
    activeCategoryFilter === "all" || activeCategoryFilter === "cable";
  const showChargers =
    activeCategoryFilter === "all" || activeCategoryFilter === "charger";
  const showPowerbanks =
    activeCategoryFilter === "all" || activeCategoryFilter === "powerbank";
  const showGlasses =
    activeCategoryFilter === "all" ||
    activeCategoryFilter === "screen_protector";

  if (!showCables && !showChargers && !showPowerbanks && !showGlasses) {
    return null;
  }

  return (
    <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4 space-y-4">
      {conflicts.length > 0 && (
        <details className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
          <summary className="cursor-pointer font-semibold">Звірте потужність з упаковкою · {conflicts.length}</summary>
          <p className="mt-2">Назва й поле потужності відрізняються. До перевірки магазин приховує спірне значення.</p>
          <ul className="divide-y divide-amber-200">
            {conflicts.map(item => <li key={item.id} className="py-2">
              {item.name}
              <strong className="block">У назві {wattageConflict(item)} Вт · у CRM {item.power_watts} Вт</strong>
            </li>)}
          </ul>
        </details>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
        <div>
          <h3 className="font-display text-base font-semibold tracking-tight text-ink">
            Аналітика та баланс складу (кабелі, блоки, павербанки, захисне скло)
          </h3>
          <p className="text-xs text-muted">
            Натисни на будь-яку картку роз&apos;єму, потужності або моделі скла, щоб відфільтрувати таблицю нижче
          </p>
        </div>

        {specFilter && (
          <button
            type="button"
            onClick={() => onSelectSpecFilter(null)}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-md)] border border-accent bg-accent-subtle px-3 py-1.5 text-xs font-semibold text-accent-ink hover:bg-accent hover:text-on-accent transition-colors cursor-pointer"
          >
            <span>Фільтр: {specFilter.label}</span>
            <span>×</span>
          </button>
        )}
      </div>

      {(showCables || showChargers || showPowerbanks) && (
        <div
          className={cn(
            "grid grid-cols-1 gap-4",
            activeCategoryFilter === "all" && "xl:grid-cols-3",
          )}
        >
          {/* ── 1. КАБЕЛІ (Вхід → Вихід) ── */}
          {showCables && (
            <div className="rounded-[var(--radius-md)] border border-border bg-elevated p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-accent" />
                  <span className="text-sm font-bold text-ink">Кабелі за типом</span>
                </div>
                <span className="rounded-[var(--radius-xs)] bg-accent-subtle px-2 py-0.5 text-xs font-bold tabular text-accent-ink">
                  Всього: {totalCables} шт
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {cableGroups.map((g) => {
                  const isSelected =
                    specFilter?.category === "cable" && specFilter.pairKey === g.key;
                  const isLow = g.totalUnits <= 2;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() =>
                        onSelectSpecFilter(
                          isSelected
                            ? null
                            : {
                                category: "cable",
                                pairKey: g.key,
                                label: `Кабелі ${g.key}`,
                              },
                        )
                      }
                      className={cn(
                        "btn-press flex flex-col justify-between gap-1.5 rounded-[var(--radius-md)] border p-2.5 text-left transition-all cursor-pointer",
                        isSelected
                          ? "border-accent bg-accent text-on-accent shadow-xs"
                          : "border-border bg-surface hover:border-accent/60 hover:bg-hover",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span
                          className={cn(
                            "text-xs font-bold tracking-tight",
                            isSelected ? "text-on-accent" : "text-ink",
                          )}
                        >
                          {g.connectorIn} → {g.connectorOut}
                        </span>
                        <span
                          className={cn(
                            "rounded-[var(--radius-xs)] px-2 py-0.5 font-display text-sm font-bold tabular",
                            isSelected
                              ? "bg-on-accent/20 text-on-accent"
                              : g.totalUnits === 0
                                ? "bg-danger-subtle text-danger"
                                : isLow
                                  ? "bg-warning-subtle text-warning"
                                  : "bg-success-subtle text-success",
                          )}
                        >
                          {g.totalUnits} шт
                        </span>
                      </div>

                      <div
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-1 text-[11px]",
                          isSelected ? "text-on-accent/85" : "text-muted",
                        )}
                      >
                        <span>{g.skuCount} поз.</span>
                        {g.wattBreakdown.length > 0 && (
                          <span className="tabular font-medium">
                            {g.wattBreakdown.map((w) => `${w.watts}W:${w.units}`).join(" · ")}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── 2. ЗАРЯДНІ БЛОКИ (Вихідні порти + Потужність W) ── */}
          {showChargers && (
            <div className="rounded-[var(--radius-md)] border border-border bg-elevated p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-info" />
                  <span className="text-sm font-bold text-ink">
                    Блоки живлення (порти й W)
                  </span>
                </div>
                <span className="rounded-[var(--radius-xs)] bg-info-subtle px-2 py-0.5 text-xs font-bold tabular text-info">
                  Всього: {totalChargers} шт
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {chargerGroups.map((g) => {
                  const isSelected =
                    specFilter?.category === "charger" && specFilter.pairKey === g.key;
                  const isLow = g.totalUnits <= 2;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() =>
                        onSelectSpecFilter(
                          isSelected
                            ? null
                            : {
                                category: "charger",
                                pairKey: g.key,
                                label: `Блоки ${g.connectorOut}`,
                              },
                        )
                      }
                      className={cn(
                        "btn-press flex flex-col justify-between gap-1.5 rounded-[var(--radius-md)] border p-2.5 text-left transition-all cursor-pointer",
                        isSelected
                          ? "border-info bg-info text-on-accent shadow-xs"
                          : "border-border bg-surface hover:border-info/60 hover:bg-hover",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        <div>
                          <span
                            className={cn(
                              "block text-xs font-bold tracking-tight",
                              isSelected ? "text-on-accent" : "text-ink",
                            )}
                          >
                            {g.connectorOut}
                          </span>
                          <span
                            className={cn(
                              "text-[10px] font-semibold",
                              isSelected ? "text-on-accent/80" : "text-muted",
                            )}
                          >
                            {g.connectorIn} ·{" "}
                            {g.portsCount
                              ? `${g.portsCount} ${g.portsCount === 1 ? "порт" : "порти"}`
                              : "1 порт"}
                          </span>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-[var(--radius-xs)] px-2 py-0.5 font-display text-sm font-bold tabular",
                            isSelected
                              ? "bg-on-accent/20 text-on-accent"
                              : g.totalUnits === 0
                                ? "bg-danger-subtle text-danger"
                                : isLow
                                  ? "bg-warning-subtle text-warning"
                                  : "bg-info-subtle text-info",
                          )}
                        >
                          {g.totalUnits} шт
                        </span>
                      </div>

                      {g.wattBreakdown.length > 0 && (
                        <div
                          className={cn(
                            "border-t pt-1 text-[11px] font-semibold tabular",
                            isSelected
                              ? "border-on-accent/20 text-on-accent"
                              : "border-border-subtle text-muted",
                          )}
                        >
                          {g.wattBreakdown.map((w) => `${w.watts}W: ${w.units} шт`).join(" · ")}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Швидкий зріз блоків суто за потужністю (W) та комплектацією */}
              {(chargerWattGroups.length > 0 || chargerKitUnits > 0) && (
                <div className="border-t border-border-subtle pt-2.5 space-y-1.5">
                  <span className="block text-[11px] font-semibold text-muted">
                    За потужністю блоків:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {chargerWattGroups.map((wg) => {
                      const isWattSelected =
                        specFilter?.category === "charger" &&
                        specFilter.wattage === wg.watts &&
                        !specFilter.pairKey;
                      return (
                        <button
                          key={wg.watts}
                          type="button"
                          onClick={() =>
                            onSelectSpecFilter(
                              isWattSelected
                                ? null
                                : {
                                    category: "charger",
                                    wattage: wg.watts,
                                    label: `Блоки ${wg.watts}W`,
                                  },
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-semibold tabular transition-colors cursor-pointer",
                            isWattSelected
                              ? "border-info bg-info text-on-accent"
                              : "border-border bg-surface text-ink hover:border-info/50 hover:bg-info-subtle",
                          )}
                        >
                          <span>{wg.watts}W</span>
                          <span
                            className={cn(
                              "rounded px-1 text-[11px]",
                              isWattSelected
                                ? "bg-on-accent/20 text-on-accent"
                                : "bg-info-subtle text-info",
                            )}
                          >
                            {wg.units} шт
                          </span>
                        </button>
                      );
                    })}
                    {chargerKitUnits > 0 && (() => {
                      const isKitSelected =
                        specFilter?.category === "charger" &&
                        specFilter.chargerKitOnly === true;
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectSpecFilter(
                              isKitSelected
                                ? null
                                : {
                                    category: "charger",
                                    chargerKitOnly: true,
                                    label: "Комплект (блок + кабель)",
                                  },
                            )
                          }
                          className={cn(
                            "inline-flex items-center gap-1 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-semibold tabular transition-colors cursor-pointer",
                            isKitSelected
                              ? "border-warning bg-warning text-on-accent"
                              : "border-border bg-surface text-ink hover:border-warning/50 hover:bg-warning-subtle",
                          )}
                        >
                          <span>Комплект (блок + кабель)</span>
                          <span
                            className={cn(
                              "rounded px-1 text-[11px]",
                              isKitSelected
                                ? "bg-on-accent/20 text-on-accent"
                                : "bg-warning-subtle text-warning",
                            )}
                          >
                            {chargerKitUnits} шт
                          </span>
                        </button>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── 3. ПАВЕРБАНКИ (Порти + Виходи + Потужність W) ── */}
          {showPowerbanks && (
            <div className="rounded-[var(--radius-md)] border border-border bg-elevated p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-full bg-warning" />
                  <span className="text-sm font-bold text-ink">
                    Павербанки (порти й W)
                  </span>
                </div>
                <span className="rounded-[var(--radius-xs)] bg-warning-subtle px-2 py-0.5 text-xs font-bold tabular text-warning">
                  Всього: {totalPowerbanks} шт
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {powerbankGroups.map((g) => {
                  const isSelected =
                    specFilter?.category === "powerbank" && specFilter.pairKey === g.key;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() =>
                        onSelectSpecFilter(
                          isSelected
                            ? null
                            : {
                                category: "powerbank",
                                pairKey: g.key,
                                label: `Павербанки ${g.connectorOut}`,
                              },
                        )
                      }
                      className={cn(
                        "btn-press flex items-center justify-between gap-2 rounded-[var(--radius-md)] border p-2.5 text-left transition-all cursor-pointer",
                        isSelected
                          ? "border-warning bg-warning text-on-accent shadow-xs"
                          : "border-border bg-surface hover:border-warning/60 hover:bg-hover",
                      )}
                    >
                      <div className="min-w-0">
                        <span
                          className={cn(
                            "block truncate text-xs font-bold",
                            isSelected ? "text-on-accent" : "text-ink",
                          )}
                        >
                          {g.connectorOut}
                        </span>
                        <span
                          className={cn(
                            "text-[11px] font-medium tabular",
                            isSelected ? "text-on-accent/85" : "text-muted",
                          )}
                        >
                          {g.portsCount
                            ? `${g.portsCount} ${g.portsCount === 1 ? "порт" : "порти"}`
                            : "3 порти"}
                          {g.wattBreakdown.length > 0 &&
                            ` · ${g.wattBreakdown.map((w) => `${w.watts}W: ${w.units} шт`).join(", ")}`}
                        </span>
                      </div>

                      <span
                        className={cn(
                          "shrink-0 rounded-[var(--radius-xs)] px-2.5 py-1 font-display text-sm font-bold tabular",
                          isSelected
                            ? "bg-on-accent/20 text-on-accent"
                            : g.totalUnits === 0
                              ? "bg-danger-subtle text-danger"
                              : "bg-warning-subtle text-warning",
                        )}
                      >
                        {g.totalUnits} шт
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── 4. ЗАХИСНЕ СКЛО: ІСТОРІЯ ПРОДАЖІВ ТА БАЛАНС ПО МОДЕЛЯХ ── */}
      {showGlasses && glassModelSummaries.length > 0 && (
        <div className="rounded-[var(--radius-md)] border border-border bg-elevated p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="size-2.5 rounded-full bg-success" />
              <span className="text-sm font-bold text-ink">
                Захисне скло: продажі за весь час та залишок по моделях
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[var(--radius-xs)] bg-success-subtle px-2.5 py-0.5 text-xs font-bold tabular text-success">
                Продано за весь час: {totalGlassSoldAllTime} шт
              </span>
              <span className="rounded-[var(--radius-xs)] bg-surface border border-border px-2.5 py-0.5 text-xs font-bold tabular text-ink">
                На складі зараз: {totalGlassesInStock} шт
              </span>
            </div>
          </div>

          {/* Фільтр-вкладки за брендом телефона */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedGlassBrand("all")}
                className={cn(
                  "rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  selectedGlassBrand === "all"
                    ? "border-ink bg-ink text-inverse-ink"
                    : "border-border bg-surface text-ink hover:bg-hover",
                )}
              >
                Усі бренди ({glassModelSummaries.length} мод.)
              </button>

              {glassBrandStats.map((bs) => {
                if (bs.stock === 0 && bs.sold === 0) return null;
                const active = selectedGlassBrand === bs.brand;
                return (
                  <button
                    key={bs.brand}
                    type="button"
                    onClick={() => {
                      setSelectedGlassBrand(active ? "all" : bs.brand);
                      onSelectSpecFilter({
                        category: "screen_protector",
                        glassSkuIds: bs.skuIds,
                        label: `Скло ${bs.brand}`,
                      });
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      active
                        ? "border-success bg-success text-on-accent"
                        : "border-border bg-surface text-ink hover:border-success/50 hover:bg-success-subtle",
                    )}
                  >
                    <span>{bs.brand}</span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.2 text-[11px] tabular",
                        active
                          ? "bg-on-accent/20 text-on-accent"
                          : "bg-success-subtle text-success",
                      )}
                    >
                      продано {bs.sold} · є {bs.stock}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                const isOnlySold =
                  specFilter?.category === "screen_protector" &&
                  specFilter.glassOnlySold;
                onSelectSpecFilter(
                  isOnlySold
                    ? null
                    : {
                        category: "screen_protector",
                        glassOnlySold: true,
                        label: "Скло з продажами",
                      },
                );
              }}
              className={cn(
                "rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                specFilter?.glassOnlySold
                  ? "border-accent bg-accent text-on-accent"
                  : "border-border bg-surface text-accent-ink hover:bg-accent-subtle",
              )}
            >
              Показати в таблиці тільки ті, що продавались
            </button>
          </div>

          {/* Сітка моделей скла (відсортована за кількістю продажів за весь час) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {visibleGlassSummaries.map((g) => {
              const isSelected =
                specFilter?.category === "screen_protector" &&
                specFilter.glassCanonKey === g.canonKey;
              const needRestock = g.totalSold > 0 && g.totalStock <= 1;

              return (
                <button
                  key={g.canonKey}
                  type="button"
                  onClick={() =>
                    onSelectSpecFilter(
                      isSelected
                        ? null
                        : {
                            category: "screen_protector",
                            glassCanonKey: g.canonKey,
                            glassSkuIds: g.skuIds,
                            label: `Скло ${g.modelLabel}`,
                          },
                    )
                  }
                  className={cn(
                    "btn-press flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border p-2.5 text-left transition-all cursor-pointer",
                    isSelected
                      ? "border-success bg-success text-on-accent shadow-xs"
                      : needRestock
                        ? "border-warning/60 bg-surface hover:border-warning"
                        : "border-border bg-surface hover:border-success/60 hover:bg-hover",
                  )}
                >
                  <div className="flex items-start justify-between gap-2 w-full">
                    <span
                      title={g.modelLabel}
                      className={cn(
                        "line-clamp-2 text-xs font-bold leading-snug",
                        isSelected ? "text-on-accent" : "text-ink",
                      )}
                    >
                      {g.modelLabel}
                    </span>

                    <span
                      className={cn(
                        "shrink-0 rounded-[var(--radius-xs)] px-2 py-0.5 text-xs font-bold tabular",
                        isSelected
                          ? "bg-on-accent/20 text-on-accent"
                          : g.totalSold >= 3
                            ? "bg-success-subtle text-success"
                            : g.totalSold > 0
                              ? "bg-accent-subtle text-accent-ink"
                              : "bg-hover text-muted",
                      )}
                    >
                      Продано: {g.totalSold}
                    </span>
                  </div>

                  <div
                    className={cn(
                      "flex items-center justify-between border-t pt-1.5 text-[11px] font-semibold tabular",
                      isSelected
                        ? "border-on-accent/20 text-on-accent/90"
                        : "border-border-subtle text-muted",
                    )}
                  >
                    <span>{g.brand}</span>
                    <span
                      className={cn(
                        needRestock && !isSelected && "text-warning font-bold",
                      )}
                    >
                      Запас: {g.totalStock} шт
                      {needRestock ? " ⚠️" : ""}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {filteredGlassSummaries.length > 12 && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => setShowAllGlassModels((v) => !v)}
                className="rounded-[var(--radius-sm)] border border-border bg-surface px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-hover transition-colors cursor-pointer"
              >
                {showAllGlassModels
                  ? "Згорнути список моделей ▲"
                  : `Показати всі ${filteredGlassSummaries.length} моделей скла ▼`}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
