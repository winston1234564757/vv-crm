"use client";

import { cn } from "@/lib/utils/cn";
import {
  canShiftForward,
  formatPeriodLabel,
  PERIOD_LABELS,
  shiftPeriod,
  type PeriodGranularity,
  type PeriodState,
} from "@/lib/utils/period";

interface PeriodNavigatorProps {
  value: PeriodState;
  onChange: (next: PeriodState) => void;
  /** Які рівні гранулярності показувати. За замовчуванням усі 4. */
  granularities?: PeriodGranularity[];
  /** Додатковий клас для контейнера. */
  className?: string;
}

const DEFAULT_GRANULARITIES: PeriodGranularity[] = ["day", "week", "month", "year", "all"];

/**
 * Єдиний перемикач днів, тижнів, місяців та всього часу на проєкті.
 * Поєднує вибір гранулярності (День / Тиждень / Місяць / Весь час)
 * і крокову навігацію (← період →) для перегляду будь-якого минулого інтервалу.
 */
export function PeriodNavigator({
  value,
  onChange,
  granularities = DEFAULT_GRANULARITIES,
  className,
}: PeriodNavigatorProps) {
  const canForward = canShiftForward(value);
  const label = formatPeriodLabel(value);

  const selectGranularity = (g: PeriodGranularity) => {
    if (g === value.granularity) return;
    onChange({ granularity: g, anchor: new Date() });
  };

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-2", className)}>
      <div
        role="tablist"
        aria-label="Період"
        className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-1 text-xs"
      >
        {granularities.map((g) => (
          <button
            key={g}
            type="button"
            role="tab"
            aria-selected={value.granularity === g}
            onClick={() => selectGranularity(g)}
            className={cn(
              "rounded px-2.5 py-1.5 font-medium transition-colors cursor-pointer whitespace-nowrap",
              value.granularity === g
                ? "bg-surface text-ink shadow-xs"
                : "text-muted hover:text-ink",
            )}
          >
            {PERIOD_LABELS[g]}
          </button>
        ))}
      </div>

      {value.granularity !== "all" && (
        <div className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-1 text-xs">
          <button
            type="button"
            onClick={() => onChange(shiftPeriod(value, -1))}
            aria-label="Попередній період"
            className="rounded px-2 py-1 text-muted transition-colors hover:bg-surface hover:text-ink cursor-pointer"
          >
            ←
          </button>
          <span className="min-w-[116px] px-1.5 text-center font-medium text-ink tabular">
            {label}
          </span>
          <button
            type="button"
            disabled={!canForward}
            onClick={() => onChange(shiftPeriod(value, 1))}
            aria-label="Наступний період"
            className="rounded px-2 py-1 text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            →
          </button>
        </div>
      )}
    </div>
  );
}
