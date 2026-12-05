"use client";

import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  eachDayOfInterval,
  eachHourOfInterval,
  eachMonthOfInterval,
  eachWeekOfInterval,
  format,
  parseISO,
  startOfWeek,
} from "date-fns";
import { uk } from "date-fns/locale";
import { Meter } from "@/components/charts/Meter";
import { computeMarginPct } from "@/lib/sales-kpi";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { parseDayParam } from "@/lib/utils/period";
import type { SalesExtendedAnalytics } from "@/lib/data-sales";
import { periodRange, type Period } from "./period";

const CATEGORY_LABELS: Record<string, string> = {
  device: "Техніка",
  accessory: "Аксесуари",
  part: "Запчастини",
  service: "Послуги",
  repair: "Ремонти",
};

const PAYMENT_LABELS: Record<string, string> = {
  cash: "Готівка",
  card: "Картка (термінал / переказ)",
  transfer: "Переказ",
};

interface TrendPoint {
  label: string;
  revenue: number;
  profit: number;
}

function TrendTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: TrendPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;
  const margin = computeMarginPct(pt.profit, pt.revenue);
  return (
    <div className="rounded-[var(--radius-md)] border border-inverse-border bg-inverse-elevated px-3 py-2 text-xs shadow-xl">
      <p className="font-semibold text-inverse-ink">{pt.label}</p>
      <div className="mt-1 space-y-0.5 tabular">
        <p className="flex justify-between gap-4 text-inverse-muted">
          <span>Оборот:</span>
          <span className="font-semibold text-inverse-ink">{uah(pt.revenue)}</span>
        </p>
        <p className="flex justify-between gap-4 text-inverse-muted">
          <span>Прибуток:</span>
          <span className="font-semibold text-success">{uah(pt.profit)}</span>
        </p>
        <p className="flex justify-between gap-4 text-inverse-muted">
          <span>Маржа:</span>
          <span className="text-inverse-ink">{margin}%</span>
        </p>
      </div>
    </div>
  );
}

function MarginBreakdownCard({
  title,
  rows,
  total,
  profits,
  labels,
  empty,
}: {
  title: string;
  rows: Array<{ key: string; value: number }>;
  total: number;
  profits?: Record<string, number>;
  labels?: Record<string, string>;
  empty: string;
}) {
  const sorted = rows.filter((r) => r.value > 0);
  return (
    <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted mb-3">
        {title}
      </h3>
      {sorted.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted">{empty}</p>
      ) : (
        <div className="space-y-3">
          {sorted.map((r) => {
            const pct = total > 0 ? Math.round((r.value / total) * 100) : 0;
            const prof = profits ? profits[r.key] ?? 0 : null;
            const margin = prof !== null ? computeMarginPct(prof, r.value) : null;
            return (
              <div key={r.key}>
                <div className="flex items-baseline justify-between gap-2 mb-1">
                  <span className="text-xs font-medium text-ink truncate">
                    {labels?.[r.key] ?? r.key}
                  </span>
                  <div className="flex items-baseline gap-2 shrink-0 text-xs tabular">
                    <span className="font-semibold text-ink">{uah(r.value)}</span>
                    {prof !== null && (
                      <span className="text-[11px] font-semibold text-success">
                        +{uah(prof)} ({margin}%)
                      </span>
                    )}
                    <span className="text-[11px] text-muted">{pct}%</span>
                  </div>
                </div>
                <Meter value={pct} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

type ChartScale = "auto" | "day" | "week" | "month";

export function SalesReportsTab({
  data,
  period,
  customFrom,
  customTo,
  dateParam,
}: {
  data: SalesExtendedAnalytics;
  period: Period;
  customFrom?: string;
  customTo?: string;
  dateParam?: string;
}) {
  const [scale, setScale] = useState<ChartScale>("auto");

  const chartData = useMemo<TrendPoint[]>(() => {
    const anchorDate = parseDayParam(dateParam);
    const { from: rawFrom, to, bucket } = periodRange(period, customFrom, customTo, anchorDate);
    const floored = data.flooredFrom ? parseISO(data.flooredFrom) : null;
    const from = floored && (!rawFrom || floored > rawFrom) ? floored : rawFrom;

    const revByKey = new Map<string, number>();
    for (const t of data.trend) {
      const d = parseISO(t.bucket);
      const key = format(
        d,
        bucket === "hour" ? "yyyy-MM-dd HH" : bucket === "day" ? "yyyy-MM-dd" : "yyyy-MM",
      );
      revByKey.set(key, Number(t.value));
    }

    const profByKey = new Map<string, number>();
    for (const p of data.profitTrend) {
      profByKey.set(p.bucket, Number(p.profit));
    }

    if (!from || !to || from > to) {
      return data.trend.map((t) => {
        const d = parseISO(t.bucket);
        const key = format(d, "yyyy-MM");
        return {
          label: format(d, "MM.yyyy"),
          revenue: Number(t.value),
          profit: profByKey.get(key) ?? 0,
        };
      });
    }

    if (bucket === "hour") {
      const points = eachHourOfInterval({ start: from, end: to });
      return points.map((d) => {
        const key = format(d, "yyyy-MM-dd HH");
        return {
          label: format(d, "HH:00"),
          revenue: revByKey.get(key) ?? 0,
          profit: profByKey.get(key) ?? 0,
        };
      });
    }

    if (bucket === "month") {
      const points = eachMonthOfInterval({ start: from, end: to });
      return points.map((d) => {
        const key = format(d, "yyyy-MM");
        return {
          label: format(d, "LLL yy", { locale: uk }),
          revenue: revByKey.get(key) ?? 0,
          profit: profByKey.get(key) ?? 0,
        };
      });
    }

    // bucket === "day": можемо агрегувати по днях, тижнях або місяцях залежно від scale
    const days = eachDayOfInterval({ start: from, end: to });
    const effectiveScale =
      scale === "auto"
        ? days.length > 60
          ? "week"
          : "day"
        : scale;

    if (effectiveScale === "week") {
      const weeks = eachWeekOfInterval({ start: from, end: to }, { weekStartsOn: 1 });
      const weekMap = new Map<string, { label: string; revenue: number; profit: number }>();
      for (const w of weeks) {
        const wKey = format(w, "yyyy-MM-dd");
        weekMap.set(wKey, {
          label: format(w, "dd.MM"),
          revenue: 0,
          profit: 0,
        });
      }
      for (const d of days) {
        const dKey = format(d, "yyyy-MM-dd");
        const wStart = startOfWeek(d, { weekStartsOn: 1 });
        const wKey = format(wStart, "yyyy-MM-dd");
        const entry = weekMap.get(wKey);
        if (entry) {
          entry.revenue += revByKey.get(dKey) ?? 0;
          entry.profit += profByKey.get(dKey) ?? 0;
        }
      }
      return Array.from(weekMap.values());
    }

    if (effectiveScale === "month") {
      const months = eachMonthOfInterval({ start: from, end: to });
      const monthMap = new Map<string, { label: string; revenue: number; profit: number }>();
      for (const m of months) {
        const mKey = format(m, "yyyy-MM");
        monthMap.set(mKey, {
          label: format(m, "LLL yy", { locale: uk }),
          revenue: 0,
          profit: 0,
        });
      }
      for (const d of days) {
        const dKey = format(d, "yyyy-MM-dd");
        const mKey = format(d, "yyyy-MM");
        const entry = monthMap.get(mKey);
        if (entry) {
          entry.revenue += revByKey.get(dKey) ?? 0;
          entry.profit += profByKey.get(dKey) ?? 0;
        }
      }
      return Array.from(monthMap.values());
    }

    return days.map((d) => {
      const key = format(d, "yyyy-MM-dd");
      return {
        label: format(d, "dd.MM"),
        revenue: revByKey.get(key) ?? 0,
        profit: profByKey.get(key) ?? 0,
      };
    });
  }, [data.trend, data.profitTrend, data.flooredFrom, period, customFrom, customTo, dateParam, scale]);

  const sellerLabels = useMemo(
    () => Object.fromEntries(data.bySeller.map((r) => [r.key, r.key.split("@")[0]])),
    [data.bySeller],
  );

  const hasTrend = chartData.some((p) => p.revenue > 0 || p.profit > 0);

  return (
    <div className="space-y-4">
      {/* Двосерійний AreaChart: Оборот vs Прибуток */}
      <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
              Динаміка обороту та прибутку
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {period !== "today" && period !== "year" && period !== "all" && (
              <div className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-border bg-surface-elevated p-0.5 text-[11px]">
                {(
                  [
                    { value: "day", label: "По днях" },
                    { value: "week", label: "По тижнях" },
                    { value: "month", label: "По місяцях" },
                  ] as const
                ).map((opt) => {
                  const active = (scale === "auto" ? "day" : scale) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setScale(opt.value)}
                      className={cn(
                        "rounded px-2 py-0.5 font-medium transition-colors cursor-pointer",
                        active
                          ? "bg-surface text-ink font-semibold shadow-2xs"
                          : "text-muted hover:text-ink",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="flex items-center gap-4 text-[11px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-accent" /> Оборот
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-success" /> Валовий прибуток
              </span>
            </div>
          </div>
        </div>

        {!hasTrend ? (
          <p className="py-12 text-center text-xs text-muted">
            За обраний період продажів не зафіксовано
          </p>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesRevGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-accent)" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="var(--color-accent)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="salesProfGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--color-success)" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="var(--color-success)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "var(--color-muted)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--color-muted)" }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                  tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                />
                <Tooltip content={<TrendTooltip />} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--color-accent)"
                  strokeWidth={2}
                  fill="url(#salesRevGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  stroke="var(--color-success)"
                  strokeWidth={2}
                  fill="url(#salesProfGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Розбивки з маржинальністю */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <MarginBreakdownCard
          title="За категоріями (Оборот · Прибуток · Маржа)"
          rows={data.byCategory}
          total={data.itemsTotal}
          profits={data.categoryProfits}
          labels={CATEGORY_LABELS}
          empty="Немає позицій за період"
        />
        <MarginBreakdownCard
          title="За продавцями (Оборот · Прибуток · Маржа)"
          rows={data.bySeller}
          total={data.revenue}
          profits={data.sellerProfits}
          labels={sellerLabels}
          empty="Немає продажів за період"
        />
        <MarginBreakdownCard
          title="За методом оплати"
          rows={data.byPayment}
          total={data.byPayment.reduce((s, r) => s + r.value, 0)}
          labels={PAYMENT_LABELS}
          empty="Немає оплат за період"
        />
      </div>
    </div>
  );
}
