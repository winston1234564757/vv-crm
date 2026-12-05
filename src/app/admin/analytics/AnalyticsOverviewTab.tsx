"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { uk } from "date-fns/locale";
import { BentoCell, CardStat } from "@/components/ui/BentoCell";
import { Badge } from "@/components/ui/Badge";
import { Meter } from "@/components/charts/Meter";
import { ProfitChart, type ChartMode, type ChartPoint } from "@/app/admin/ProfitChart";
import type { AnalyticsData } from "@/lib/data-analytics";
import type { InsightTone } from "@/lib/analytics-insights";
import {
  aggregateSeries,
  CATEGORY_LABELS,
  RANGE_LABELS,
  type GroupBy,
} from "@/lib/profit";
import { uah, signedPct } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import { cn } from "@/lib/utils/cn";
import { URGENCY_CONFIG } from "@/components/dashboard/widget-types";

const AGING_TONE: Record<string, string> = {
  "0_14": "text-success",
  "15_30": "text-ink",
  "31_60": "text-warning",
  "60_plus": "text-danger",
};

const INSIGHT_BADGE_TONE: Record<InsightTone, "danger" | "warning" | "success" | "info"> = {
  danger: "danger",
  warning: "warning",
  success: "success",
  info: "info",
};

export function AnalyticsOverviewTab({ data }: { data: AnalyticsData }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [todayView, setTodayView] = useState<"hourly" | "trend">("hourly");
  const [periodGroupBy, setPeriodGroupBy] = useState<GroupBy>("day");

  const {
    pnl,
    inventory,
    insights,
    opexByCategory,
    paymentMix,
    discountSummary,
    refundsSummary,
    anomalies,
    bridge,
    treasury,
    operationsHealth,
  } = data;
  const { profit, expenses, netProfit, netMargin, comparison, series, hourlySeries } = pnl;

  // Побудова серії графіка за правилами HeroToday
  let chartData: ChartPoint[] = [];
  let chartMode: ChartMode = "day";
  let chartHint = "";

  if (data.preset === "today") {
    if (todayView === "hourly" && hourlySeries.length > 0) {
      chartMode = "hourly";
      chartData = hourlySeries.map((h) => ({
        key: h.label,
        label: h.label,
        revenue: h.revenue,
        profit: h.profit,
        margin: h.margin,
        count: h.count,
      }));
      chartHint = "погодинна динаміка 00:00–23:00";
    } else {
      chartMode = "day";
      chartData = series.map((d) => ({
        key: d.day,
        label: d.day,
        revenue: d.revenue,
        profit: d.profit,
        margin: d.margin,
      }));
      chartHint = `тренд за ${series.length} ${pluralUk(series.length, "день", "дні", "днів")}`;
    }
  } else if (data.preset === "all") {
    chartMode = periodGroupBy;
    const aggregated = aggregateSeries(series, periodGroupBy);
    chartData = aggregated.map((a) => ({
      key: a.key,
      label: a.label,
      revenue: a.revenue,
      profit: a.profit,
      margin: a.margin,
    }));
    chartHint =
      periodGroupBy === "day"
        ? `за ${aggregated.length} ${pluralUk(aggregated.length, "день", "дні", "днів")}`
        : periodGroupBy === "week"
          ? `за ${aggregated.length} ${pluralUk(aggregated.length, "тиждень", "тижні", "тижнів")}`
          : `за ${aggregated.length} ${pluralUk(aggregated.length, "місяць", "місяці", "місяців")}`;
  } else if (periodGroupBy === "week" && series.length >= 7) {
    chartMode = "week";
    const aggregated = aggregateSeries(series, "week");
    chartData = aggregated.map((a) => ({
      key: a.key,
      label: a.label,
      revenue: a.revenue,
      profit: a.profit,
      margin: a.margin,
    }));
    chartHint = `по тижнях (${aggregated.length})`;
  } else {
    chartMode = "day";
    chartData = series.map((d) => ({
      key: d.day,
      label: d.day,
      revenue: d.revenue,
      profit: d.profit,
      margin: d.margin,
    }));
    chartHint = `динаміка за ${series.length} ${pluralUk(series.length, "день", "дні", "днів")}`;
  }

  const netDelta = comparison?.netProfitDeltaPct ?? null;
  const revDelta = comparison?.revenueDeltaPct ?? null;

  const capitalRows = [
    {
      label: "Техніка на вітрині",
      value: inventory.devicesInStockValue,
      meta: `${inventory.devicesInStockCount} шт`,
    },
    {
      label: "Техніка в сервісі",
      value: inventory.devicesInServiceValue,
      meta: `${inventory.devicesInServiceCount} шт`,
    },
    {
      label: "В дорозі (транзит)",
      value: inventory.transitDevicesValue + inventory.transitPartsValue,
      meta: `${inventory.transitDevicesCount} пристр. · ${inventory.transitPartsUnits} запч.`,
    },
    {
      label: "Запчастини на складі",
      value: inventory.partsValue,
      meta: `${inventory.partsUnits} од.`,
    },
    {
      label: "Аксесуари",
      value: inventory.accessoriesValue,
      meta: `${inventory.accessoriesUnits} од.`,
    },
  ];

  const urgentStockouts = data.stockoutForecast
    .filter((i) => i.restock_urgency === "CRITICAL" || i.restock_urgency === "LOW")
    .slice(0, 5);

  const topModels = data.modelAnalytics.slice(0, 4);
  const maxModelScore = Math.max(...topModels.map((m) => m.demand_score), 1);

  const insightsColsClass =
    insights.length === 1
      ? "grid-cols-1"
      : insights.length === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : insights.length === 4
          ? "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4"
          : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  return (
    <div className="space-y-4">
      {/* СМУГА БАГАТОАСПЕКТНИХ ІНСАЙТІВ */}
      {insights.length > 0 && (
        <div className={cn("grid gap-3", insightsColsClass)}>
          {insights.map((ins) => (
            <div
              key={ins.id}
              className="card flex flex-col justify-between rounded-[var(--radius-lg)] border border-border bg-surface p-4"
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <Badge tone={INSIGHT_BADGE_TONE[ins.tone]}>{ins.aspect}</Badge>
                  <span className="font-display text-base font-bold text-ink tabular">
                    {ins.metric}
                  </span>
                </div>
                <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                  <p className="text-xs font-semibold text-ink">{ins.title}</p>
                  {ins.target && (
                    <span className="text-[10px] font-medium text-faint tabular">{ins.target}</span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{ins.description}</p>
              </div>
              <Link
                href={ins.href}
                className="mt-3 inline-block text-xs font-medium text-accent-ink hover:underline"
              >
                {ins.ctaLabel}
              </Link>
            </div>
          ))}
        </div>
      )}

      {/* 12-КОЛОНКОВА БЕНТО-СІТКА */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
        {/* РЯД 1: HERO (8) + ЗАМОРОЖЕНИЙ КАПІТАЛ (4) */}
        <BentoCell span={8} tone="inverse" className="min-h-[21rem] gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              Чистий операційний прибуток · {RANGE_LABELS[data.preset]}
            </p>

            {data.preset === "today" ? (
              hourlySeries.length > 0 ? (
                <div className="flex items-center gap-0.5 rounded-lg bg-white/10 p-0.5 text-[11px]">
                  {(["hourly", "trend"] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setTodayView(v)}
                      className={cn(
                        "cursor-pointer rounded px-2.5 py-1 transition-all",
                        todayView === v
                          ? "bg-[var(--color-accent-on-inverse)] font-bold text-[var(--color-inverse-surface)]"
                          : "text-white/60 hover:text-white",
                      )}
                    >
                      {v === "hourly" ? "Погодинно" : "14 днів"}
                    </button>
                  ))}
                </div>
              ) : null
            ) : data.preset === "all" ? (
              <div className="flex items-center gap-0.5 rounded-lg bg-white/10 p-0.5 text-[11px]">
                {(["day", "week", "month"] as GroupBy[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setPeriodGroupBy(v)}
                    className={cn(
                      "cursor-pointer rounded px-2.5 py-1 transition-all",
                      periodGroupBy === v
                        ? "bg-[var(--color-accent-on-inverse)] font-bold text-[var(--color-inverse-surface)]"
                        : "text-white/60 hover:text-white",
                    )}
                  >
                    {v === "day" ? "Дні" : v === "week" ? "Тижні" : "Місяці"}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-0.5 rounded-lg bg-white/10 p-0.5 text-[11px]">
                {(["day", "week"] as GroupBy[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setPeriodGroupBy(v)}
                    className={cn(
                      "cursor-pointer rounded px-2.5 py-1 transition-all",
                      periodGroupBy === v
                        ? "bg-[var(--color-accent-on-inverse)] font-bold text-[var(--color-inverse-surface)]"
                        : "text-white/60 hover:text-white",
                    )}
                  >
                    {v === "day" ? "Дні" : "Тижні"}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <p className="font-display text-[2.5rem] font-semibold leading-none tracking-tight text-white tabular">
                {uah(netProfit)}
              </p>
              {netDelta !== null && (
                <span
                  className={cn(
                    "text-sm font-medium tabular",
                    netDelta > 0
                      ? "text-success-on-inverse"
                      : netDelta < 0
                        ? "text-danger-on-inverse"
                        : "text-white/50",
                  )}
                >
                  {netDelta > 0 ? "▲" : netDelta < 0 ? "▼" : "="} {signedPct(netDelta)} до попереднього
                </span>
              )}
            </div>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-white/60 tabular">
              <span>
                виторг <strong className="text-white">{uah(profit.revenue)}</strong>
                {revDelta !== null && <span className="ml-1 opacity-75">({signedPct(revDelta)})</span>}
              </span>
              <span className="text-white/25">·</span>
              <span>
                валовий <strong className="text-white">{uah(profit.profit)}</strong> ({profit.margin}%)
              </span>
              <span className="text-white/25">·</span>
              <span>
                витрати <strong className="text-white">{uah(expenses)}</strong>
              </span>
              <span className="text-white/25">·</span>
              <span>
                чиста маржа <strong className="text-accent-on-inverse">{netMargin}%</strong>
              </span>
            </p>
          </div>

          {chartData.length >= 2 ? (
            <div className="-mx-2 h-[10.5rem] min-h-[10.5rem] flex-1">
              <ProfitChart
                series={chartData}
                mode={chartMode}
                onPointClick={(key) => {
                  if (chartMode === "day") {
                    startTransition(() => router.push(`/admin/days/${key}`));
                  }
                }}
              />
            </div>
          ) : (
            <div className="flex min-h-[8rem] flex-1 items-center justify-center text-xs text-white/40">
              Недостатньо даних для побудови графіка за обраний період
            </div>
          )}

          <p className="text-[11px] text-white/45">
            {chartData.length >= 2 ? (
              <>
                <span className="text-white/65">{chartHint}</span>
                {chartMode === "day" && (
                  <>
                    <span className="mx-1.5 text-white/25">·</span>
                    <span>натисни на точку, щоб відкрити детальний звіт дня</span>
                  </>
                )}
              </>
            ) : (
              "Графік з’явиться, коли назбирається щонайменше 2 точки"
            )}
          </p>
        </BentoCell>

        <BentoCell
          span={4}
          title="Скарбниця та фонди"
          action={
            <Link href="/admin/finance" className="text-xs font-medium text-accent-ink hover:underline">
              Фінанси →
            </Link>
          }
        >
          {treasury ? (
            <>
              <CardStat value={uah(treasury.totalTreasury)} unit="у касах і сейфах">
                {treasury.safeHalfDriftCount > 0 ? (
                  <Badge tone="danger">Розбіжність сейфу: {treasury.safeHalfDriftCount}</Badge>
                ) : (
                  <Badge tone="success">Каси звірені</Badge>
                )}
              </CardStat>

              <div className="mt-2 space-y-2.5 border-t border-border pt-3 text-xs">
                <div className="flex items-center justify-between tabular">
                  <span className="text-muted">Готівка (у шухлядах і сейфах)</span>
                  <span className="font-semibold text-ink">{uah(treasury.totalCashOnHand)}</span>
                </div>
                <div className="flex items-center justify-between tabular">
                  <span className="text-muted">Безготівка (термінал / рахунок)</span>
                  <span className="font-semibold text-ink">{uah(treasury.totalCashless)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-border/60 pt-2 tabular">
                  <span className="text-muted">Фонд реінвесту</span>
                  <span className="font-semibold text-ink">{uah(treasury.reinvestFund)}</span>
                </div>
                <div className="flex items-center justify-between tabular">
                  <span className="text-muted">Доступний прибуток власників</span>
                  <span className="font-semibold text-success">{uah(treasury.profitFund)}</span>
                </div>
              </div>

              {treasury.launchPaidTotal > 0 && (
                <div className="mt-auto border-t border-border pt-3">
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                    <Link
                      href="/admin/store-launch"
                      className="font-medium text-ink hover:text-accent-ink hover:underline"
                    >
                      Окупність запуску
                    </Link>
                    <span className="font-semibold text-accent-ink tabular">
                      {treasury.launchPaybackPct}%
                    </span>
                  </div>
                  <Meter value={Math.min(100, treasury.launchPaybackPct)} />
                  <p className="mt-1.5 text-[11px] text-faint tabular">
                    Прибуток {uah(treasury.cumulativeNetProfit)} із {uah(treasury.launchPaidTotal)} інвестицій
                  </p>
                </div>
              )}
            </>
          ) : (
            <p className="py-6 text-center text-xs text-muted">Дані скарбниці недоступні</p>
          )}
        </BentoCell>

        {/* РЯД 2: P&L ПО КАТЕГОРІЯХ (6) + AGING ТЕХНІКИ (6) */}
        <BentoCell
          span={6}
          title="P&L по напрямках"
          action={
            <span className="text-xs text-muted tabular">
              {profit.units} {pluralUk(profit.units, "одиниця", "одиниці", "одиниць")}
            </span>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th className="pb-2 font-medium">Напрямок</th>
                  <th className="pb-2 text-right font-medium">Од.</th>
                  <th className="pb-2 text-right font-medium">Виторг</th>
                  <th className="pb-2 text-right font-medium">Собіварт.</th>
                  <th className="pb-2 text-right font-medium">Прибуток</th>
                  <th className="pb-2 text-right font-medium">Маржа</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 tabular">
                {profit.byCategory.map((c) => (
                  <tr key={c.category} className="transition-colors hover:bg-hover/60">
                    <td className="py-2.5 font-medium text-ink">{CATEGORY_LABELS[c.category]}</td>
                    <td className="py-2.5 text-right text-muted">{c.units}</td>
                    <td className="py-2.5 text-right text-ink">{uah(c.revenue)}</td>
                    <td className="py-2.5 text-right text-muted">{uah(c.cost)}</td>
                    <td
                      className={cn(
                        "py-2.5 text-right font-semibold",
                        c.profit < 0 ? "text-danger" : "text-ink",
                      )}
                    >
                      {uah(c.profit)}
                    </td>
                    <td
                      className={cn(
                        "py-2.5 text-right font-medium",
                        c.margin < 0
                          ? "text-danger"
                          : c.margin >= 40
                            ? "text-success"
                            : "text-muted",
                      )}
                    >
                      {c.margin}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border-strong font-semibold text-ink tabular">
                  <td className="pt-2.5">Валовий підсумок</td>
                  <td className="pt-2.5 text-right text-muted">{profit.units}</td>
                  <td className="pt-2.5 text-right">{uah(profit.revenue)}</td>
                  <td className="pt-2.5 text-right text-muted">{uah(profit.cost)}</td>
                  <td className="pt-2.5 text-right">{uah(profit.profit)}</td>
                  <td className="pt-2.5 text-right text-accent-ink">{profit.margin}%</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted">
            <span>
              Операційні витрати: <strong className="text-ink tabular">{uah(expenses)}</strong>
            </span>
            <span>
              Чистий результат:{" "}
              <strong className={cn("tabular", netProfit < 0 ? "text-danger" : "text-success")}>
                {uah(netProfit)}
              </strong>
            </span>
          </div>
        </BentoCell>

        <BentoCell
          span={6}
          title="Заморожений капітал, транзит і борги"
          action={
            <Link href="/admin/devices" className="text-xs font-medium text-accent-ink hover:underline">
              Склад →
            </Link>
          }
        >
          <CardStat value={uah(inventory.totalCapital)} unit="за собівартістю">
            <span>
              {inventory.devicesInStockCount +
                inventory.devicesInServiceCount +
                inventory.transitDevicesCount}{" "}
              {pluralUk(
                inventory.devicesInStockCount +
                  inventory.devicesInServiceCount +
                  inventory.transitDevicesCount,
                "пристрій",
                "пристрої",
                "пристроїв",
              )}
            </span>
          </CardStat>

          <div className="mt-2 space-y-2.5 border-t border-border pt-3">
            {capitalRows.map((row) => {
              const pct =
                inventory.totalCapital > 0
                  ? Math.round((row.value / inventory.totalCapital) * 100)
                  : 0;
              return (
                <div key={row.label}>
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <span className="text-xs font-medium text-ink">
                      {row.label}
                      <span className="ml-1.5 font-normal text-faint">· {row.meta}</span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-ink tabular">
                      {uah(row.value)}
                      <span className="ml-1.5 font-normal text-muted">{pct}%</span>
                    </span>
                  </div>
                  <Meter value={pct} />
                </div>
              );
            })}
          </div>

          <div className="mt-auto grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs tabular">
            <div>
              <p className="text-[11px] text-muted">Борг постачальникам (запч.)</p>
              <p className={cn("font-semibold", inventory.deferredPartsDebt > 0 ? "text-warning" : "text-ink")}>
                {uah(inventory.deferredPartsDebt)}
                {inventory.deferredPartsCount > 0 && (
                  <span className="ml-1 text-[11px] font-normal text-faint">
                    ({inventory.deferredPartsCount} поз.)
                  </span>
                )}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-muted">Списання за період</p>
              <p className={cn("font-semibold", inventory.writeOffsValue > 0 ? "text-danger" : "text-ink")}>
                {uah(inventory.writeOffsValue)}
                {inventory.writeOffsCount > 0 && (
                  <span className="ml-1 text-[11px] font-normal text-faint">
                    ({inventory.writeOffsCount})
                  </span>
                )}
              </p>
            </div>
          </div>
        </BentoCell>

        {/* РЯД 3: AGING ТЕХНІКИ (6) + ОПЕРАЦІЙНЕ ЗДОРОВ'Я (6) */}
        <BentoCell
          span={6}
          title="Aging техніки на складі"
          action={
            <Link href="/admin/analytics?tab=inventory" className="text-xs font-medium text-accent-ink hover:underline">
              Повний Aging →
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {inventory.agingBuckets.map((b) => (
              <div key={b.key} className="rounded-[var(--radius-md)] bg-hover px-3 py-2.5">
                <p className="text-[11px] text-muted">{b.label}</p>
                <p className={cn("mt-1 font-display text-lg font-bold tabular", AGING_TONE[b.key])}>
                  {b.count}
                </p>
                <p className="text-[11px] text-faint tabular">{uah(b.value)}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 border-t border-border pt-3">
            <h3 className="mb-2 text-xs font-semibold text-muted">Найдовше чекають продажу</h3>
            {inventory.staleDevices.length === 0 ? (
              <p className="py-4 text-center text-xs text-muted">На вітрині зараз немає пристроїв</p>
            ) : (
              <div className="divide-y divide-border/60">
                {inventory.staleDevices.slice(0, 5).map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">
                        {d.brand} {d.model}
                      </p>
                      <p className="text-[11px] text-faint tabular">
                        {d.imei ? `IMEI …${d.imei.slice(-4)}` : "Без IMEI"} · Вітрина {uah(d.price)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right tabular">
                      <span
                        className={cn(
                          "inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold",
                          d.daysInStock > 60
                            ? "bg-danger-subtle text-danger"
                            : d.daysInStock > 30
                              ? "bg-warning-subtle text-warning"
                              : "bg-hover text-muted",
                        )}
                      >
                        {d.daysInStock} дн
                      </span>
                      <p className="mt-0.5 text-[11px] text-muted">{uah(d.capital)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </BentoCell>

        <BentoCell
          span={6}
          title="Операційне здоров’я: Сервіс і Замовлення"
          action={
            <div className="flex items-center gap-3 text-xs font-medium">
              <Link href="/admin/repairs" className="text-accent-ink hover:underline">
                Ремонти →
              </Link>
              <Link href="/admin/orders" className="text-accent-ink hover:underline">
                Замовлення →
              </Link>
            </div>
          }
        >
          {operationsHealth ? (
            <div className="flex flex-1 flex-col justify-between gap-4">
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Сервісний цех (активний зріз)
                </p>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <div className="rounded-[var(--radius-md)] bg-hover px-3 py-2">
                    <p className="text-[11px] text-muted">У роботі</p>
                    <p className="mt-0.5 font-display text-lg font-bold text-ink tabular">
                      {operationsHealth.activeRepairsCount}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] bg-hover px-3 py-2">
                    <p className="text-[11px] text-muted">Прострочено</p>
                    <p
                      className={cn(
                        "mt-0.5 font-display text-lg font-bold tabular",
                        operationsHealth.overdueRepairsCount > 0 ? "text-danger" : "text-success",
                      )}
                    >
                      {operationsHealth.overdueRepairsCount}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] bg-hover px-3 py-2">
                    <p className="text-[11px] text-muted">Зависли &gt;14 дн</p>
                    <p
                      className={cn(
                        "mt-0.5 font-display text-lg font-bold tabular",
                        operationsHealth.stalledRepairsCount > 0 ? "text-warning" : "text-ink",
                      )}
                    >
                      {operationsHealth.stalledRepairsCount}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-md)] bg-hover px-3 py-2">
                    <p className="text-[11px] text-muted">Дебіторка виданих</p>
                    <p
                      className={cn(
                        "mt-0.5 font-display text-base font-bold tabular",
                        operationsHealth.unpaidRepairsDebt > 0 ? "text-warning" : "text-success",
                      )}
                    >
                      {uah(operationsHealth.unpaidRepairsDebt)}
                    </p>
                    {operationsHealth.unpaidRepairsCount > 0 && (
                      <p className="text-[10px] text-faint tabular">
                        {operationsHealth.unpaidRepairsCount}{" "}
                        {pluralUk(operationsHealth.unpaidRepairsCount, "ремонт", "ремонти", "ремонтів")}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              <div className="border-t border-border pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  Замовлення під клієнта (client_orders)
                </p>
                <div className="space-y-1.5 text-xs tabular">
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Активних замовлень (чекають завершення)</span>
                    <span className="font-semibold text-ink">
                      {operationsHealth.activeOrdersCount} · готові до видачі:{" "}
                      <span className="text-success">{operationsHealth.readyOrdersCount}</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Сума активних замовлень</span>
                    <span className="font-semibold text-ink">{uah(operationsHealth.activeOrdersValue)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted">Утримано передоплат (зобов’язання)</span>
                    <span className="font-semibold text-accent-ink">
                      {uah(operationsHealth.activeOrdersDeposits)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-muted">Операційний зріз недоступний</p>
          )}
        </BentoCell>

        {/* РЯД 3: СТРУКТУРА OPEX (4) + МІКС ОПЛАТ І ЗНИЖКИ (4) + МІСТОК ПРИБУТОК->ГРОШІ (4) */}
        <BentoCell
          span={4}
          title="Структура витрат (OPEX)"
          action={
            <Link href="/admin/finance" className="text-xs font-medium text-accent-ink hover:underline">
              Витрати →
            </Link>
          }
        >
          <CardStat value={uah(expenses)} unit="за період">
            <span>
              {opexByCategory.length}{" "}
              {pluralUk(opexByCategory.length, "категорія", "категорії", "категорій")}
            </span>
          </CardStat>

          {opexByCategory.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted">За період витрат не зафіксовано</p>
          ) : (
            <div className="mt-2 space-y-2.5 border-t border-border pt-3">
              {opexByCategory.slice(0, 5).map((cat) => (
                <div key={cat.id}>
                  <div className="mb-1 flex items-baseline justify-between text-xs">
                    <span className="truncate font-medium text-ink">{cat.name}</span>
                    <span className="shrink-0 text-ink tabular">
                      {uah(cat.amount)}
                      <span className="ml-1.5 text-muted">{cat.pct}%</span>
                    </span>
                  </div>
                  <Meter value={cat.pct} />
                </div>
              ))}
            </div>
          )}
        </BentoCell>

        <BentoCell span={4} title="Оплати, знижки та повернення">
          {paymentMix.length === 0 ? (
            <p className="py-4 text-center text-xs text-muted">Немає оплат за період</p>
          ) : (
            <div className="space-y-2">
              {paymentMix.map((pm) => (
                <div key={pm.method}>
                  <div className="mb-1 flex items-baseline justify-between text-xs">
                    <span className="font-medium text-ink">{pm.label}</span>
                    <span className="text-ink tabular">
                      {uah(pm.amount)}
                      <span className="ml-1.5 text-muted">{pm.pct}%</span>
                    </span>
                  </div>
                  <Meter value={pm.pct} />
                </div>
              ))}
            </div>
          )}

          <div className="mt-auto space-y-1.5 border-t border-border pt-3 text-xs tabular">
            <div className="flex items-center justify-between">
              <span className="text-muted">Знижок надано</span>
              <span className="font-semibold text-warning">
                −{uah(discountSummary.discountTotal)} ({discountSummary.avgDiscountPct}%)
              </span>
            </div>
            {discountSummary.discountTotal > 0 && (
              <p className="text-[11px] text-faint">
                Промо: {uah(discountSummary.promoDiscountTotal)} · База: {uah(discountSummary.loyaltyDiscountTotal)} · Ручні: {uah(discountSummary.manualDiscountTotal)}
              </p>
            )}
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>Глибина чека (UPT)</span>
              <span className="font-medium text-ink">{discountSummary.avgUpt.toFixed(2)} од./чек</span>
            </div>
            <div className="flex items-center justify-between border-t border-border/60 pt-1.5 text-[11px]">
              <span className="text-muted">Повернення продажів</span>
              <span className={cn("font-semibold", refundsSummary.ratePct >= 3 ? "text-danger" : "text-ink")}>
                {refundsSummary.count} шт · {uah(refundsSummary.amount)} ({refundsSummary.ratePct}%)
              </span>
            </div>
            {refundsSummary.topReasons[0] && (
              <p className="text-[11px] text-faint">
                Топ причина: {refundsSummary.topReasons[0].reason}
              </p>
            )}
          </div>
        </BentoCell>

        <BentoCell
          span={4}
          title="Місток: Прибуток → Гроші"
          action={
            <Link href="/admin/finance" className="text-xs font-medium text-accent-ink hover:underline">
              Деталі →
            </Link>
          }
        >
          {!bridge ? (
            <p className="py-4 text-center text-xs text-muted">Немає даних для містка</p>
          ) : (
            <div className="space-y-2 text-xs tabular">
              <div className="flex items-center justify-between font-medium text-ink">
                <span>Зароблено чистими (від епохи)</span>
                <span>{uah(bridge.netProfit)}</span>
              </div>
              <div className="divide-y divide-border/60 border-t border-border pt-1">
                {bridge.lines
                  .filter((l) => l.amount !== 0)
                  .slice(0, 4)
                  .map((l) => (
                    <div key={l.key} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate text-muted">{l.label}</span>
                      <span
                        className={cn(
                          "shrink-0 font-medium",
                          l.amount > 0 ? "text-success" : "text-danger",
                        )}
                      >
                        {l.amount > 0 ? `+${uah(l.amount)}` : uah(l.amount)}
                      </span>
                    </div>
                  ))}
              </div>
              <div className="flex items-center justify-between border-t border-border-strong pt-2 font-semibold text-ink">
                <span>Приріст у касах і сейфах</span>
                <span className="text-accent-ink">{uah(bridge.actual)}</span>
              </div>
            </div>
          )}
        </BentoCell>

        {/* РЯД 4: АНТИ-АНОМАЛІЇ (6) + КРИТИЧНІ ЗАЛИШКИ (6) */}
        <BentoCell
          span={6}
          title="Анти-аномалії продажів"
          action={
            <Link href="/admin/sales" className="text-xs font-medium text-accent-ink hover:underline">
              Усі чеки →
            </Link>
          }
        >
          {anomalies.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-6 text-center text-xs text-muted">
              Збиткових чеків або знижок ≥15% за період не виявлено
            </div>
          ) : (
            <div className="divide-y divide-border/60 text-xs">
              {anomalies.map((a) => (
                <div key={a.saleId} className="flex items-center justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge tone={a.profit < 0 ? "danger" : "warning"}>{a.reason}</Badge>
                      <span className="text-[11px] text-faint tabular">
                        {format(new Date(a.createdAt), "d MMM, HH:mm", { locale: uk })}
                      </span>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular">
                    <span className="font-medium text-ink">{uah(a.totalAmount)}</span>
                    <span
                      className={cn(
                        "ml-2 font-semibold",
                        a.profit < 0 ? "text-danger" : "text-muted",
                      )}
                    >
                      {a.profit < 0 ? uah(a.profit) : `+${uah(a.profit)}`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </BentoCell>

        <BentoCell
          span={6}
          title="Сигнали складу (Stockout)"
          action={
            <Link href="/admin/analytics?tab=inventory" className="text-xs font-medium text-accent-ink hover:underline">
              Усі позиції →
            </Link>
          }
        >
          {urgentStockouts.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-6 text-center text-xs text-muted">
              Критичних позицій на вичерпання немає
            </div>
          ) : (
            <div className="space-y-2">
              {urgentStockouts.map((item) => {
                const conf = URGENCY_CONFIG[item.restock_urgency] ?? URGENCY_CONFIG.OK;
                return (
                  <div
                    key={item.item_id}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] px-3 py-2 text-xs"
                    style={{ backgroundColor: conf.bg }}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ink">{item.item_name}</p>
                      <p className="text-[11px] text-muted tabular">
                        Сток: {item.current_stock} · Попит: {item.avg_daily_demand}/д · Залишилось ~
                        {item.days_until_stockout} дн
                      </p>
                    </div>
                    <span
                      className="shrink-0 text-[10px] font-semibold uppercase tracking-wide"
                      style={{ color: conf.color }}
                    >
                      {conf.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </BentoCell>

        {/* РЯД 5: КЛІЄНТИ ЗА ПЕРІОД (6) + ТОП МОДЕЛЕЙ (6) */}
        <BentoCell
          span={6}
          title="Клієнти за період"
          action={
            <Link href="/admin/analytics?tab=clients" className="text-xs font-medium text-accent-ink hover:underline">
              Сегменти та B2B →
            </Link>
          }
        >
          <CardStat value={`${data.customerReturnRate}%`} unit="повторних">
            <span>{data.newCustomers} нових</span>
          </CardStat>
          <div className="mt-auto space-y-2 border-t border-border pt-3 text-xs text-muted tabular">
            <div className="flex justify-between">
              <span>Ідентифіковано активних клієнтів</span>
              <span className="font-medium text-ink">{data.totalIdentifiedCustomers}</span>
            </div>
            <div className="flex justify-between">
              <span>Зробили ≥ 2 візитів за період</span>
              <span className="font-medium text-ink">{data.repeatCustomers}</span>
            </div>
          </div>
        </BentoCell>

        <BentoCell span={6} title="Топ моделей (попит)">
          {topModels.length === 0 ? (
            <div className="flex flex-1 items-center justify-center py-6 text-center text-xs text-muted">
              Недостатньо даних по моделях за період
            </div>
          ) : (
            <div className="space-y-3">
              {topModels.map((m, i) => {
                const pct = Math.round((m.demand_score / maxModelScore) * 100);
                return (
                  <div key={`${m.brand}-${m.model}-${i}`}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="truncate font-medium text-ink">
                        {m.brand} {m.model}
                      </span>
                      <span className="shrink-0 text-muted tabular">
                        {m.repair_count} рем. · {m.sold_count} прод.
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Meter value={pct} className="flex-1" />
                      <span className="w-10 text-right text-xs font-semibold text-accent-ink tabular">
                        {m.avg_margin}%
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </BentoCell>

        {/* РЯД 7: ГІД ВЛАСНИКА — ЯК ЧИТАТИ АНАЛІТИКУ */}
        <BentoCell span={12}>
          <details className="group text-xs">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-semibold text-ink">
              <span>Як читати аналітику: правила фінансової правди vv-crm</span>
              <span className="text-[11px] font-normal text-accent-ink group-open:hidden">
                Розгорнути довідник ↓
              </span>
              <span className="hidden text-[11px] font-normal text-muted group-open:inline">
                Згорнути ↑
              </span>
            </summary>
            <div className="mt-3 grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="font-semibold text-ink">Чому Прибуток ≠ Гроші в касі</p>
                <p className="mt-1 leading-relaxed text-muted">
                  Закупівля товару не є витратою в P&amp;L — вона переходить у Заморожений капітал на складі. Прибуток фіксується лише в момент продажу або видачі ремонту, а рух готівки показує блок «Місток».
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink">Визнання ремонтів і дебіторка</p>
                <p className="mt-1 leading-relaxed text-muted">
                  Ремонт потрапляє у виторг і прибуток тільки після видачі клієнту. Аванси до видачі та депозити за замовленнями лишаються зобов’язаннями в касі. Видані без повної оплати формують дебіторку.
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink">Реальна собівартість техніки</p>
                <p className="mt-1 leading-relaxed text-muted">
                  Для кожного пристрою враховується не лише ціна викупу/закупівлі, а й витрачені на передпродажне відновлення запчастини та роботи (cost_price + repair_cost).
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink">Орієнтири норми для власника</p>
                <p className="mt-1 leading-relaxed text-muted">
                  Ціль чистої маржі ≥ 15%, OPEX &lt; 30% від виторгу, Return Rate &lt; 3%, Aging техніки &gt; 30 дн не вище 20% вітрини, розбіжність половин сейфу = 0 ₴.
                </p>
              </div>
            </div>
          </details>
        </BentoCell>
      </div>
    </div>
  );
}
