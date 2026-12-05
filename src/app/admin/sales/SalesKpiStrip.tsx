"use client";

import { computeDeltaPct } from "@/lib/sales-kpi";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import { cn } from "@/lib/utils/cn";
import type { SalesExtendedAnalytics } from "@/lib/data-sales";

function DeltaText({ delta }: { delta: number | null }) {
  if (delta === null) return null;
  const isUp = delta > 0;
  const isFlat = delta === 0;
  return (
    <span
      className={cn(
        "text-[11px] font-semibold tabular",
        isFlat ? "text-muted" : isUp ? "text-success" : "text-danger",
      )}
    >
      {isUp ? `+${delta}%` : `${delta}%`}
    </span>
  );
}

export function SalesKpiStrip({ data }: { data: SalesExtendedAnalytics }) {
  const revDelta = computeDeltaPct(data.revenue, data.prev?.revenue);
  const profitDelta = computeDeltaPct(data.grossProfit, data.prev?.grossProfit);
  const avgDelta = computeDeltaPct(data.avgCheck, data.prev?.avgCheck);
  const countDelta = computeDeltaPct(data.count, data.prev?.count);

  const deductionsTotal = data.totalDiscounts + data.terminalFees;
  const deductionsPct =
    data.revenue > 0 ? Math.round((deductionsTotal / data.revenue) * 1000) / 10 : 0;

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {/* 1. Оборот */}
      <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Оборот
          </span>
          <DeltaText delta={revDelta} />
        </div>
        <p className="mt-1 font-display text-2xl font-semibold tabular text-ink">
          {uah(data.revenue)}
        </p>
        <p className="mt-1 text-[11px] text-muted tabular">
          Продажі: {uah(data.salesRevenue)} · Ремонти: {uah(data.repairsRevenue)}
        </p>
      </div>

      {/* 2. Валовий прибуток + Маржа (OMTM) */}
      <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Валовий прибуток
          </span>
          <DeltaText delta={profitDelta} />
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <p
            className={cn(
              "font-display text-2xl font-semibold tabular",
              data.grossProfit >= 0 ? "text-success" : "text-danger",
            )}
          >
            {uah(data.grossProfit)}
          </p>
          <span className="text-xs font-semibold tabular text-ink">
            {data.marginPct}%
          </span>
        </div>
        <p className="mt-1 text-[11px] text-muted tabular">
          Собівартість: {uah(data.cogs)}
        </p>
      </div>

      {/* 3. Кількість операцій */}
      <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Операцій
          </span>
          <DeltaText delta={countDelta} />
        </div>
        <p className="mt-1 font-display text-2xl font-semibold tabular text-ink">
          {data.count.toLocaleString("uk-UA")}
        </p>
        <p className="mt-1 text-[11px] text-muted tabular">
          Чеків: {data.salesCount} · Ремонтів: {data.repairsCount} ·{" "}
          {data.warrantyCount} {pluralUk(data.warrantyCount, "гарантія", "гарантії", "гарантій")}
        </p>
      </div>

      {/* 4. Середній чек */}
      <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Середній чек
          </span>
          <DeltaText delta={avgDelta} />
        </div>
        <p className="mt-1 font-display text-2xl font-semibold tabular text-ink">
          {uah(data.avgCheck)}
        </p>
        <p className="mt-1 text-[11px] text-muted tabular">
          {data.prev ? `Раніше: ${uah(data.prev.avgCheck)}` : "За обраний період"}
        </p>
      </div>

      {/* 5. Знижки та комісії (Counter-Metric) */}
      <div className="rounded-[var(--radius-md)] border border-border bg-surface p-4 col-span-2 sm:col-span-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted">
            Знижки та термінал
          </span>
          <span className="text-[11px] font-semibold tabular text-warning">
            {deductionsPct}%
          </span>
        </div>
        <p className="mt-1 font-display text-2xl font-semibold tabular text-warning">
          −{uah(deductionsTotal)}
        </p>
        <p className="mt-1 text-[11px] text-muted tabular">
          Знижки: {uah(data.totalDiscounts)} · Термінал 1.3%: {uah(data.terminalFees)}
        </p>
      </div>
    </div>
  );
}
