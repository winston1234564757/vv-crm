"use client";

import { useMemo, useState } from "react";
import {
  IconChevronDown,
  IconCheck,
  IconWarning,
  IconDevice,
  IconClose,
  IconReport,
  IconRocket,
} from "@/components/icons";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import { deviceType } from "@/lib/domain-labels";
import { stageOf } from "./device-columns";
import {
  type DeviceWithRepairs,
  type AgingBucket,
  totalCostOf,
  profitOf,
  roiOf,
  daysOnShelf,
  agingBucketOf,
  formatDeviceListingText,
} from "./device-types";

interface DevicesAnalyticsPanelProps {
  devices: DeviceWithRepairs[];
  activeAging: string;
  activeType: string;
  activeBrand: string;
  activeStage: string;
  onSelectAging: (bucket: string) => void;
  onSelectType: (type: string) => void;
  onSelectBrand: (brand: string) => void;
  onSelectStage: (stage: string) => void;
  onQuickPriceEdit: (device: DeviceWithRepairs) => void;
  onResetFilters: () => void;
}

export function DevicesAnalyticsPanel({
  devices,
  activeAging,
  activeType,
  activeBrand,
  activeStage,
  onSelectAging,
  onSelectType,
  onSelectBrand,
  onSelectStage,
  onQuickPriceEdit,
  onResetFilters,
}: DevicesAnalyticsPanelProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const nowMs = Date.now();
    const inStock = devices.filter((d) => stageOf(d).stage === "in_stock");
    const sold = devices.filter((d) => d.status === "sold");

    // 1. Aging buckets for in_stock devices
    const buckets: Record<
      AgingBucket,
      { count: number; cost: number; retail: number; margin: number }
    > = {
      fresh: { count: 0, cost: 0, retail: 0, margin: 0 },
      normal: { count: 0, cost: 0, retail: 0, margin: 0 },
      stale: { count: 0, cost: 0, retail: 0, margin: 0 },
    };

    // 2. Category breakdown for in_stock
    const byType = new Map<
      string,
      { type: string; label: string; count: number; cost: number; retail: number; margin: number }
    >();

    // 3. Brand breakdown for in_stock
    const byBrand = new Map<
      string,
      { brand: string; count: number; cost: number; retail: number; margin: number; staleCount: number }
    >();

    for (const d of inStock) {
      const days = daysOnShelf(d, nowMs);
      const b = agingBucketOf(days);
      const cost = totalCostOf(d);
      const margin = profitOf(d);

      buckets[b].count += 1;
      buckets[b].cost += cost;
      buckets[b].retail += d.price;
      buckets[b].margin += margin;

      const tKey = d.type || "other";
      const tLabel = deviceType[tKey]?.label ?? tKey;
      const prevT = byType.get(tKey) ?? {
        type: tKey,
        label: tLabel,
        count: 0,
        cost: 0,
        retail: 0,
        margin: 0,
      };
      prevT.count += 1;
      prevT.cost += cost;
      prevT.retail += d.price;
      prevT.margin += margin;
      byType.set(tKey, prevT);

      const brandName = (d.brand || "Інше").trim();
      const prevB = byBrand.get(brandName) ?? {
        brand: brandName,
        count: 0,
        cost: 0,
        retail: 0,
        margin: 0,
        staleCount: 0,
      };
      prevB.count += 1;
      prevB.cost += cost;
      prevB.retail += d.price;
      prevB.margin += margin;
      if (b === "stale") prevB.staleCount += 1;
      byBrand.set(brandName, prevB);
    }

    // 4. Actionable Stale / Low-ROI Candidates in stock
    const actionCandidates = inStock
      .map((d) => ({
        device: d,
        days: daysOnShelf(d, nowMs),
        cost: totalCostOf(d),
        margin: profitOf(d),
        roi: roiOf(d),
      }))
      .filter((x) => x.days >= 45 || x.roi < 30)
      .sort((a, b) => b.days - a.days || a.roi - b.roi);

    // 5. Realized sold stats
    let soldCost = 0;
    let soldRevenue = 0;
    let soldProfit = 0;
    const soldByBrand = new Map<string, { brand: string; count: number; profit: number; revenue: number }>();

    for (const d of sold) {
      const c = totalCostOf(d);
      const p = profitOf(d);
      soldCost += c;
      soldRevenue += d.price;
      soldProfit += p;

      const bName = (d.brand || "Інше").trim();
      const prev = soldByBrand.get(bName) ?? { brand: bName, count: 0, profit: 0, revenue: 0 };
      prev.count += 1;
      prev.profit += p;
      prev.revenue += d.price;
      soldByBrand.set(bName, prev);
    }

    const soldRoi = soldCost > 0 ? Math.round((soldProfit / soldCost) * 100) : 0;
    const totalInStockCost =
      buckets.fresh.cost + buckets.normal.cost + buckets.stale.cost;

    return {
      inStockCount: inStock.length,
      totalInStockCost,
      buckets,
      types: Array.from(byType.values()).sort((a, b) => b.cost - a.cost),
      brands: Array.from(byBrand.values()).sort((a, b) => b.cost - a.cost),
      actionCandidates,
      soldCount: sold.length,
      soldCost,
      soldRevenue,
      soldProfit,
      soldRoi,
      topSoldBrands: Array.from(soldByBrand.values())
        .sort((a, b) => b.profit - a.profit)
        .slice(0, 6),
    };
  }, [devices]);

  const hasActiveFilter =
    activeAging !== "all" || activeType !== "all" || activeBrand !== "all";

  const handleCopyAd = async (d: DeviceWithRepairs) => {
    const text = formatDeviceListingText(d);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(d.id);
      setTimeout(() => setCopiedId((prev) => (prev === d.id ? null : prev)), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const freshPct =
    stats.totalInStockCost > 0
      ? Math.round((stats.buckets.fresh.cost / stats.totalInStockCost) * 100)
      : 0;
  const normalPct =
    stats.totalInStockCost > 0
      ? Math.round((stats.buckets.normal.cost / stats.totalInStockCost) * 100)
      : 0;
  const stalePct =
    stats.totalInStockCost > 0
      ? Math.max(0, 100 - freshPct - normalPct)
      : 0;

  return (
    <div className="mb-5 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface shadow-xs">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 bg-surface-subtle/50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            className="flex items-center gap-2 text-left text-sm font-bold text-ink transition-colors hover:text-accent cursor-pointer"
          >
            <IconReport size={16} />
            <span>Аналітика вітрини, замороженого капіталу та продажів</span>
            <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted border border-border">
              {isExpanded ? (
                <>
                  Згорнути <IconChevronDown size={14} className="rotate-180 transition-transform" />
                </>
              ) : (
                <>
                  Розгорнути <IconChevronDown size={14} />
                </>
              )}
            </span>
          </button>

          {/* Quick summary pills */}
          <div className="hidden xl:flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500/10 px-2.5 py-1 font-semibold text-emerald-800 border border-emerald-500/20 tabular-nums">
              🟢 Свіжі ≤14 дн: {stats.buckets.fresh.count} шт ({stats.buckets.fresh.cost.toLocaleString("uk-UA")} ₴)
            </span>
            {stats.buckets.stale.count > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-rose-500/10 px-2.5 py-1 font-semibold text-rose-800 border border-rose-500/20 tabular-nums">
                🔴 Залежані 45+ дн: {stats.buckets.stale.count} шт ({stats.buckets.stale.cost.toLocaleString("uk-UA")} ₴)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-md bg-sky-500/10 px-2.5 py-1 font-semibold text-sky-800 border border-sky-500/20 tabular-nums">
              💰 Зароблено з {stats.soldCount} проданих: +{stats.soldProfit.toLocaleString("uk-UA")} ₴ (ROI +{stats.soldRoi}%)
            </span>
          </div>
        </div>

        {hasActiveFilter && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg bg-danger-bg px-3 py-1.5 text-xs font-bold text-danger border border-danger-border transition-colors hover:bg-danger/15 cursor-pointer"
          >
            <IconClose size={13} />
            Скинути фільтри
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="p-4 space-y-5">
          {/* Row 1: Capital Liquidity & Aging Filter Cards + Category Breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left 7 cols: Aging / Capital Health */}
            <div className="lg:col-span-7 rounded-xl border border-border bg-surface-subtle/30 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <IconWarning size={15} className="text-amber-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                    1. Вік техніки на полиці (Ліквідність капіталу)
                  </h3>
                </div>
                <span className="text-[11px] font-semibold text-muted tabular-nums">
                  Вкладено у вітрину: {stats.totalInStockCost.toLocaleString("uk-UA")} ₴
                </span>
              </div>

              {/* Capital distribution progress bar */}
              {stats.totalInStockCost > 0 && (
                <div className="space-y-1">
                  <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface border border-border/60">
                    {freshPct > 0 && (
                      <div
                        style={{ width: `${freshPct}%` }}
                        className="bg-emerald-500 transition-all"
                        title={`Свіжі (до 14 дн): ${freshPct}% капіталу`}
                      />
                    )}
                    {normalPct > 0 && (
                      <div
                        style={{ width: `${normalPct}%` }}
                        className="bg-amber-500 transition-all"
                        title={`У нормі (15–44 дн): ${normalPct}% капіталу`}
                      />
                    )}
                    {stalePct > 0 && (
                      <div
                        style={{ width: `${stalePct}%` }}
                        className="bg-rose-500 transition-all"
                        title={`Залежані (45+ дн): ${stalePct}% капіталу`}
                      />
                    )}
                  </div>
                  <div className="flex justify-between text-[11px] text-muted tabular-nums">
                    <span>🟢 Свіжі: {freshPct}% грошей</span>
                    <span>🟡 15–44 дн: {normalPct}% грошей</span>
                    <span className="font-semibold text-rose-700">
                      🔴 Заморожено 45+ дн: {stalePct}% грошей ({stats.buckets.stale.cost.toLocaleString("uk-UA")} ₴)
                    </span>
                  </div>
                </div>
              )}

              {/* 3 Interactive Aging Cards */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    {
                      key: "fresh" as const,
                      title: "🟢 Свіжий прихід",
                      sub: "до 14 днів на полиці",
                      data: stats.buckets.fresh,
                      activeCls: "border-emerald-600 bg-emerald-600 text-white shadow-sm",
                      idleCls:
                        "border-emerald-500/30 bg-emerald-500/[0.06] text-ink hover:border-emerald-500/60",
                      badgeCls: "text-emerald-700",
                    },
                    {
                      key: "normal" as const,
                      title: "🟡 Робочий темп",
                      sub: "15–44 дні на полиці",
                      data: stats.buckets.normal,
                      activeCls: "border-amber-600 bg-amber-600 text-white shadow-sm",
                      idleCls:
                        "border-amber-500/30 bg-amber-500/[0.06] text-ink hover:border-amber-500/60",
                      badgeCls: "text-amber-700",
                    },
                    {
                      key: "stale" as const,
                      title: "🔴 Залежані (Неліквід)",
                      sub: "45+ днів без продажу",
                      data: stats.buckets.stale,
                      activeCls: "border-rose-600 bg-rose-600 text-white shadow-sm",
                      idleCls:
                        "border-rose-500/35 bg-rose-500/[0.07] text-ink hover:border-rose-500/70",
                      badgeCls: "text-rose-700",
                    },
                  ] as const
                ).map((card) => {
                  const isSelected = activeAging === card.key;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => {
                        if (activeStage !== "in_stock" && !isSelected) {
                          onSelectStage("in_stock");
                        }
                        onSelectAging(isSelected ? "all" : card.key);
                      }}
                      className={cn(
                        "flex flex-col justify-between rounded-xl border p-3 text-left transition-all cursor-pointer",
                        isSelected ? card.activeCls : card.idleCls,
                      )}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold">{card.title}</span>
                          <span
                            className={cn(
                              "rounded-md px-2 py-0.5 text-xs font-extrabold tabular-nums",
                              isSelected
                                ? "bg-white/20 text-white"
                                : "bg-surface border border-border/70 " + card.badgeCls,
                            )}
                          >
                            {card.data.count} шт
                          </span>
                        </div>
                        <p
                          className={cn(
                            "mt-0.5 text-[11px]",
                            isSelected ? "text-white/80" : "text-muted",
                          )}
                        >
                          {card.sub}
                        </p>
                      </div>
                      <div className="mt-2.5 flex items-baseline justify-between border-t border-current/10 pt-2 text-[11px] tabular-nums">
                        <span className={isSelected ? "text-white/90" : "text-muted"}>
                          Вкладено: <b className={isSelected ? "text-white" : "text-ink"}>{card.data.cost.toLocaleString("uk-UA")} ₴</b>
                        </span>
                        <span className={cn("font-bold", isSelected ? "text-white" : card.badgeCls)}>
                          +{card.data.margin.toLocaleString("uk-UA")} ₴
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right 5 cols: Category & Brand Matrix */}
            <div className="lg:col-span-5 rounded-xl border border-border bg-surface-subtle/30 p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <IconDevice size={15} className="text-accent" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                    2. Структура вітрини (Категорії та Бренди)
                  </h3>
                </div>
                <span className="text-[11px] text-muted">Клік фільтрує список</span>
              </div>

              {/* Category cards */}
              <div className="grid grid-cols-3 gap-2">
                {stats.types.map((t) => {
                  const isSelected = activeType === t.type;
                  return (
                    <button
                      key={t.type}
                      type="button"
                      onClick={() => onSelectType(isSelected ? "all" : t.type)}
                      className={cn(
                        "flex flex-col rounded-xl border p-2.5 text-left transition-all cursor-pointer",
                        isSelected
                          ? "border-accent bg-accent text-white shadow-sm"
                          : "border-border bg-surface hover:border-accent/50",
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="flex items-center gap-1.5 text-xs font-bold truncate">
                          <IconDevice size={14} className="shrink-0" />
                          {t.label}
                        </span>
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5 text-xs font-extrabold tabular-nums",
                            isSelected ? "bg-white/20 text-white" : "bg-surface-subtle text-ink",
                          )}
                        >
                          {t.count}
                        </span>
                      </div>
                      <div
                        className={cn(
                          "mt-1.5 text-[11px] tabular-nums",
                          isSelected ? "text-white/85" : "text-muted",
                        )}
                      >
                        На {t.retail.toLocaleString("uk-UA")} ₴ ·{" "}
                        <b className={isSelected ? "text-white" : "text-emerald-700"}>
                          +{t.margin.toLocaleString("uk-UA")} ₴
                        </b>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Brand pills */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {stats.brands.map((b) => {
                  const isSelected = activeBrand === b.brand;
                  return (
                    <button
                      key={b.brand}
                      type="button"
                      onClick={() => onSelectBrand(isSelected ? "all" : b.brand)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all cursor-pointer tabular-nums",
                        isSelected
                          ? "border-accent bg-accent text-white shadow-xs"
                          : "border-border bg-surface text-ink hover:border-accent/50",
                      )}
                    >
                      <span>{b.brand}</span>
                      <span
                        className={cn(
                          "rounded px-1.5 py-0.2 text-[11px] font-bold",
                          isSelected ? "bg-white/20 text-white" : "bg-surface-subtle text-muted",
                        )}
                      >
                        {b.count} шт
                      </span>
                      <span
                        className={cn(
                          "text-[11px]",
                          isSelected ? "text-white/85" : "text-emerald-700",
                        )}
                      >
                        +{b.margin.toLocaleString("uk-UA")} ₴
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Actionable Candidates for Push / Repricing + Realized Archive Economics */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left 7 cols: Actionable Stale / Low-ROI Devices */}
            <div className="lg:col-span-7 rounded-xl border border-amber-500/30 bg-amber-500/[0.04] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <IconWarning size={15} className="text-amber-600" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                    3. Потребують пушу або переоцінки ({stats.actionCandidates.length}{" "}
                    {pluralUk(stats.actionCandidates.length, "пристрій", "пристрої", "пристроїв")})
                  </h3>
                </div>
                <span className="text-[11px] text-muted">
                  Лежать 45+ днів або ROI &lt; 30% · скопіюй пост у Telegram/OLX або онови ціну
                </span>
              </div>

              {stats.actionCandidates.length === 0 ? (
                <p className="text-xs text-muted py-2">
                  Усі пристрої на вітрині свіжі та мають високу рентабельність.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-56 overflow-y-auto pr-1">
                  {stats.actionCandidates.map(({ device: d, days, cost, margin, roi }) => {
                    const isCopied = copiedId === d.id;
                    return (
                      <div
                        key={d.id}
                        className="flex flex-col justify-between rounded-xl border border-border bg-surface p-2.5 shadow-2xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-ink">
                                {d.brand} {d.model}
                              </span>
                              {d.storage && (
                                <span className="shrink-0 text-[11px] text-muted">{d.storage}</span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                              <span className="text-muted">
                                Вкл: <b className="text-ink">{cost.toLocaleString("uk-UA")} ₴</b>
                              </span>
                              <span>→</span>
                              <span className="font-bold text-ink">
                                {d.price.toLocaleString("uk-UA")} ₴
                              </span>
                              <span
                                className={cn(
                                  "font-semibold",
                                  roi < 25 ? "text-amber-700" : "text-emerald-700",
                                )}
                              >
                                (+{margin.toLocaleString("uk-UA")} ₴ · {roi}% ROI)
                              </span>
                            </div>
                          </div>

                          <span
                            className={cn(
                              "shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums border",
                              days >= 45
                                ? "bg-rose-500/10 text-rose-800 border-rose-500/25"
                                : "bg-amber-500/10 text-amber-800 border-amber-500/25",
                            )}
                          >
                            {days} дн.
                          </span>
                        </div>

                        <div className="mt-2 flex items-center justify-end gap-1.5 border-t border-border/50 pt-2">
                          <button
                            type="button"
                            onClick={() => handleCopyAd(d)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                              isCopied
                                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-800"
                                : "border-border bg-surface-subtle text-ink hover:border-accent/50",
                            )}
                            title="Скопіювати готовий текст оголошення для Telegram / OLX"
                          >
                            {isCopied ? (
                              <>
                                <IconCheck size={12} />
                                Скопійовано!
                              </>
                            ) : (
                              <>
                                📋 Пост у ТГ/OLX
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickPriceEdit(d)}
                            className="inline-flex items-center gap-1 rounded-md border border-accent/30 bg-accent/10 px-2 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white cursor-pointer"
                            title="Швидко змінити роздрібну ціну"
                          >
                            ₴ Ціна
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right 5 cols: Realized Sold Economics */}
            <div className="lg:col-span-5 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-3.5 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <IconRocket size={15} className="text-emerald-700" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink">
                      4. Реалізований результат ({stats.soldCount} продано)
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectStage(activeStage === "archived" ? "in_stock" : "archived")
                    }
                    className="text-[11px] font-bold text-accent underline-offset-2 hover:underline cursor-pointer"
                  >
                    {activeStage === "archived" ? "← Повернутись до вітрини" : "Відкрити архів →"}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-border bg-surface p-2.5">
                    <div className="text-[11px] text-muted">Виторг (58 шт)</div>
                    <div className="mt-0.5 text-sm font-extrabold text-ink tabular-nums">
                      {stats.soldRevenue.toLocaleString("uk-UA")} ₴
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-surface p-2.5">
                    <div className="text-[11px] text-muted">Чистий прибуток</div>
                    <div className="mt-0.5 text-sm font-extrabold text-emerald-700 tabular-nums">
                      +{stats.soldProfit.toLocaleString("uk-UA")} ₴
                    </div>
                  </div>
                  <div className="rounded-lg border border-border bg-surface p-2.5">
                    <div className="text-[11px] text-muted">Середній ROI</div>
                    <div className="mt-0.5 text-sm font-extrabold text-emerald-700 tabular-nums">
                      +{stats.soldRoi}%
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-muted">
                    Топ брендів за чистим прибутком (за весь час):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {stats.topSoldBrands.map((b) => (
                      <button
                        key={b.brand}
                        type="button"
                        onClick={() => {
                          onSelectStage("archived");
                          onSelectBrand(activeBrand === b.brand ? "all" : b.brand);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:border-emerald-500/50 cursor-pointer tabular-nums"
                      >
                        <span className="font-bold">{b.brand}</span>
                        <span className="text-[11px] text-muted">({b.count} шт)</span>
                        <span className="font-bold text-emerald-700">
                          +{b.profit.toLocaleString("uk-UA")} ₴
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
