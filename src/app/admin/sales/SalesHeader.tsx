"use client";

import Link from "next/link";
import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { IconPlus } from "@/components/icons";
import { cn } from "@/lib/utils/cn";
import { pluralUk } from "@/lib/utils/plural";
import {
  canShiftUniversalForward,
  formatUniversalPeriodLabel,
  parseDayParam,
  shiftUniversalPeriod,
  toDayParam,
} from "@/lib/utils/period";
import {
  PERIOD_TABS,
  periodToUniversalState,
  universalPresetToSalesPeriod,
  type Period,
} from "./period";

export type SalesView = "journal" | "reports" | "drilldown";

const VIEW_TABS: Array<{ value: SalesView; label: string }> = [
  { value: "journal", label: "📋 Журнал та KPI" },
  { value: "reports", label: "📊 Звіти та маржа" },
  { value: "drilldown", label: "🔍 Товарна аналітика" },
];

export function SalesHeader({
  total,
  view,
  period,
  customFrom,
  customTo,
  dateParam,
}: {
  total: number;
  view: SalesView;
  period: Period;
  customFrom: string;
  customTo: string;
  dateParam?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const anchor = parseDayParam(dateParam);
  const universalState = periodToUniversalState(period, anchor, customFrom, customTo);
  const canStepForward = canShiftUniversalForward(universalState);
  const windowLabel = formatUniversalPeriodLabel(universalState);

  function updateParams(patch: Record<string, string | null>) {
    const p = new URLSearchParams(searchParams.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "") p.delete(k);
      else p.set(k, v);
    }
    p.delete("page");
    startTransition(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
  }

  function handleShift(delta: -1 | 1) {
    const next = shiftUniversalPeriod(universalState, delta);
    const nextPeriod = universalPresetToSalesPeriod(next.preset);
    if (next.preset === "custom") {
      updateParams({
        period: "custom",
        from: next.customFrom ?? null,
        to: next.customTo ?? null,
        date: null,
      });
      return;
    }

    const todayStr = toDayParam(new Date());
    const nextStr = toDayParam(next.anchor);
    const isAtCurrent =
      nextStr === todayStr ||
      (next.preset === "month" &&
        next.anchor.getFullYear() === new Date().getFullYear() &&
        next.anchor.getMonth() === new Date().getMonth()) ||
      (next.preset === "year" && next.anchor.getFullYear() === new Date().getFullYear());

    updateParams({
      period: nextPeriod,
      date: isAtCurrent ? null : nextStr,
      from: null,
      to: null,
    });
  }

  return (
    <header className={cn("space-y-3 border-b border-border pb-4 transition-opacity", isPending && "opacity-70")}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-baseline gap-2.5">
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              Продажі
            </h1>
            <span className="rounded bg-elevated px-2 py-0.5 text-xs font-semibold tabular text-muted border border-border">
              {total.toLocaleString("uk-UA")} {pluralUk(total, "операція", "операції", "операцій")}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/sales/pos"
            className="btn-press inline-flex items-center gap-1.5 rounded-[var(--radius-md)] bg-accent px-3.5 py-2 text-xs font-semibold text-on-accent hover:bg-accent-hover transition-colors"
          >
            <IconPlus className="size-3.5" />
            <span>Новий продаж (POS)</span>
          </Link>
        </div>
      </div>

      {/* Робочі вкладки + вибір періоду + степпер в один компактний рядок */}
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-[var(--radius-md)] border border-border bg-elevated p-1 w-fit">
          {VIEW_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => updateParams({ view: t.value === "journal" ? null : t.value })}
              className={cn(
                "rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                view === t.value
                  ? "bg-surface text-ink shadow-xs"
                  : "text-muted hover:text-ink",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1 overflow-x-auto rounded-[var(--radius-md)] bg-hover p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {PERIOD_TABS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() =>
                  updateParams({
                    period: p.value,
                    date: null,
                    ...(p.value !== "custom" ? { from: null, to: null } : {}),
                  })
                }
                className={cn(
                  "shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  period === p.value
                    ? "bg-surface text-ink font-semibold shadow-xs"
                    : "text-muted hover:text-ink",
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          {period === "custom" && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => updateParams({ from: e.target.value || null })}
                className="h-7 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-xs text-ink outline-none focus:border-accent"
              />
              <span className="text-muted">—</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => updateParams({ to: e.target.value || null })}
                className="h-7 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-xs text-ink outline-none focus:border-accent"
              />
            </div>
          )}

          {period !== "all" && (
            <div className="inline-flex shrink-0 items-center gap-0.5 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-1 text-xs">
              <button
                type="button"
                onClick={() => handleShift(-1)}
                aria-label="Попередній проміжок"
                className="rounded px-2 py-1 text-muted transition-colors hover:bg-surface hover:text-ink cursor-pointer"
              >
                ←
              </button>
              <span className="min-w-[116px] px-1.5 text-center font-semibold text-ink tabular whitespace-nowrap">
                {windowLabel}
              </span>
              <button
                type="button"
                disabled={!canStepForward}
                onClick={() => handleShift(1)}
                aria-label="Наступний проміжок"
                className="rounded px-2 py-1 text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
              >
                →
              </button>
              {dateParam && (
                <button
                  type="button"
                  onClick={() => updateParams({ date: null })}
                  title="Повернутися до поточного періоду"
                  className="ml-0.5 rounded bg-accent-subtle px-2 py-1 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white cursor-pointer"
                >
                  Скинути
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
