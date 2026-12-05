"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RANGE_PRESETS, RANGE_LABELS, type RangePreset } from "@/lib/profit";
import {
  canShiftUniversalForward,
  formatUniversalPeriodLabel,
  parseDayParam,
  shiftUniversalPeriod,
  toDayParam,
  type UniversalPeriodState,
} from "@/lib/utils/period";
import { cn } from "@/lib/utils/cn";

/**
 * Єдиний перемикач періоду на сторінках Дашборду та Фінансів.
 *
 * Поєднує вибір пресету (Сьогодні / 7 днів / 30 днів / Цей місяць / Минулий місяць / Рік / За весь час)
 * та кроковий степпер «← [Обраний проміжок] →», який зсуває вікно по днях, тижнях, місяцях або роках.
 */
export function RangeTabs({ preset }: { preset: RangePreset }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [refreshedAt, setRefreshedAt] = useState<string | null>(null);

  const dateParam = params.get("date");
  const anchor = parseDayParam(dateParam);

  const currentState: UniversalPeriodState = {
    preset,
    anchor,
  };

  const canStepForward = canShiftUniversalForward(currentState);
  const windowLabel = formatUniversalPeriodLabel(currentState);

  function select(next: RangePreset) {
    if (next === preset && !dateParam) return;
    const q = new URLSearchParams(params.toString());
    q.set("range", next);
    q.delete("date");
    startTransition(() => router.replace(`${pathname}?${q.toString()}`));
  }

  function shift(delta: -1 | 1) {
    const next = shiftUniversalPeriod(currentState, delta);
    const q = new URLSearchParams(params.toString());
    if (next.preset !== "custom") {
      q.set("range", next.preset);
    }
    const todayStr = toDayParam(new Date());
    const nextStr = toDayParam(next.anchor);
    const isAtCurrentAnchor =
      nextStr === todayStr ||
      (next.preset === "month" &&
        next.anchor.getFullYear() === new Date().getFullYear() &&
        next.anchor.getMonth() === new Date().getMonth()) ||
      (next.preset === "year" && next.anchor.getFullYear() === new Date().getFullYear());

    if (isAtCurrentAnchor) {
      q.delete("date");
    } else {
      q.set("date", nextStr);
    }
    startTransition(() => router.replace(`${pathname}?${q.toString()}`));
  }

  function resetToCurrent() {
    const q = new URLSearchParams(params.toString());
    q.delete("date");
    startTransition(() => router.replace(`${pathname}?${q.toString()}`));
  }

  function refresh() {
    startTransition(() => {
      router.refresh();
      setRefreshedAt(new Date().toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" }));
    });
  }

  return (
    <div className={cn("flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto", isPending && "opacity-60")}>
      <div
        role="tablist"
        aria-label="Період"
        className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto rounded-[var(--radius-md)] bg-hover p-1 [scrollbar-width:none] md:flex-none [&::-webkit-scrollbar]:hidden"
      >
        {RANGE_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={p === preset}
            onClick={() => select(p)}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] px-2 py-1 text-xs font-medium transition-colors cursor-pointer",
              p === preset ? "bg-surface text-ink font-semibold shadow-2xs" : "text-muted hover:text-ink",
            )}
          >
            {RANGE_LABELS[p]}
          </button>
        ))}
      </div>

      {preset !== "all" && (
        <div className="inline-flex shrink-0 items-center gap-0.5 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-0.5 text-xs">
          <button
            type="button"
            onClick={() => shift(-1)}
            aria-label="Попередній проміжок"
            className="rounded px-1.5 py-0.5 text-muted transition-colors hover:bg-surface hover:text-ink cursor-pointer"
          >
            ←
          </button>
          <span className="min-w-[96px] px-1 text-center font-semibold text-ink tabular whitespace-nowrap">
            {windowLabel}
          </span>
          <button
            type="button"
            disabled={!canStepForward}
            onClick={() => shift(1)}
            aria-label="Наступний проміжок"
            className="rounded px-1.5 py-0.5 text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            →
          </button>
          {dateParam && (
            <button
              type="button"
              onClick={resetToCurrent}
              title="Повернутися до поточного періоду"
              className="ml-0.5 rounded bg-accent-subtle px-1.5 py-0.5 text-[11px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white cursor-pointer"
            >
              Скинути
            </button>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={refresh}
        disabled={isPending}
        className="btn-press shrink-0 whitespace-nowrap rounded-[var(--radius-md)] border border-border px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-hover hover:text-ink disabled:pointer-events-none cursor-pointer"
      >
        {isPending ? "Оновлюю…" : "Оновити"}
      </button>

      {refreshedAt && !isPending && (
        <span className="hidden shrink-0 text-[11px] tabular text-faint sm:inline">
          о {refreshedAt}
        </span>
      )}
    </div>
  );
}
