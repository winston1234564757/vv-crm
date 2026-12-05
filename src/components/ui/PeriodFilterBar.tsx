"use client";

import { useCallback, useMemo, useState } from "react";
import { cn } from "@/lib/utils/cn";
import {
  canShiftUniversalForward,
  formatUniversalPeriodLabel,
  getUniversalPeriodBounds,
  isInPeriod,
  shiftUniversalPeriod,
  toDayParam,
  UNIVERSAL_PRESET_LABELS,
  UNIVERSAL_PRESET_ORDER,
  type PeriodBounds,
  type UniversalPeriodState,
  type UniversalPreset,
} from "@/lib/utils/period";

export interface UsePeriodFilterResult {
  state: UniversalPeriodState;
  setState: (next: UniversalPeriodState) => void;
  setPreset: (preset: UniversalPreset) => void;
  shift: (delta: -1 | 1) => void;
  resetToCurrent: () => void;
  setCustomRange: (from: string, to: string) => void;
  bounds: PeriodBounds | null;
  label: string;
  canStepForward: boolean;
  isShifted: boolean;
  matchesDate: (isoDate: string | null | undefined) => boolean;
}

/**
 * Універсальний хук клієнтської фільтрації за часовим проміжком.
 * За замовчуванням відкриває "month" («Цей місяць»).
 */
export function usePeriodFilter(defaultPreset: UniversalPreset = "month"): UsePeriodFilterResult {
  const [state, setState] = useState<UniversalPeriodState>(() => {
    const now = new Date();
    const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      preset: defaultPreset,
      anchor: now,
      customFrom: toDayParam(firstOfMonth),
      customTo: toDayParam(now),
    };
  });

  const bounds = useMemo(() => getUniversalPeriodBounds(state), [state]);
  const label = useMemo(() => formatUniversalPeriodLabel(state), [state]);
  const canStepForward = useMemo(() => canShiftUniversalForward(state), [state]);
  const isShifted = canStepForward;

  const setPreset = useCallback((preset: UniversalPreset) => {
    setState((prev) => {
      const now = new Date();
      if (preset === "custom") {
        const curBounds = getUniversalPeriodBounds(prev);
        const start = curBounds ? curBounds.start : new Date(now.getFullYear(), now.getMonth(), 1);
        const endInc = curBounds ? new Date(curBounds.end.getTime() - 1) : now;
        return {
          preset: "custom",
          anchor: now,
          customFrom: toDayParam(start),
          customTo: toDayParam(endInc),
        };
      }
      return {
        ...prev,
        preset,
        anchor: now,
      };
    });
  }, []);

  const shift = useCallback((delta: -1 | 1) => {
    setState((prev) => shiftUniversalPeriod(prev, delta));
  }, []);

  const resetToCurrent = useCallback(() => {
    setState((prev) => ({
      ...prev,
      anchor: new Date(),
    }));
  }, []);

  const setCustomRange = useCallback((from: string, to: string) => {
    setState((prev) => ({
      ...prev,
      preset: "custom",
      customFrom: from,
      customTo: to,
    }));
  }, []);

  const matchesDate = useCallback(
    (isoDate: string | null | undefined) => isInPeriod(isoDate, bounds),
    [bounds],
  );

  return {
    state,
    setState,
    setPreset,
    shift,
    resetToCurrent,
    setCustomRange,
    bounds,
    label,
    canStepForward,
    isShifted,
    matchesDate,
  };
}

interface PeriodFilterBarProps {
  filter: UsePeriodFilterResult;
  presets?: UniversalPreset[];
  className?: string;
  compact?: boolean;
  /** Додатковий лічильник праворуч (наприклад, "Знайдено: 24"). */
  summaryText?: string;
}

/**
 * Універсальна панель перемикання часового проміжку зі степпером ← [Проміжок] →
 * для таблиць, графіків, сторінок, модалок та драверів.
 */
export function PeriodFilterBar({
  filter,
  presets = UNIVERSAL_PRESET_ORDER,
  className,
  compact = false,
  summaryText,
}: PeriodFilterBarProps) {
  const { state, setPreset, shift, resetToCurrent, setCustomRange, label, canStepForward, isShifted } =
    filter;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface p-2",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        <div
          role="tablist"
          aria-label="Часовий проміжок"
          className="flex min-w-0 items-center gap-1 overflow-x-auto rounded-[var(--radius-sm)] bg-hover p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {presets.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={state.preset === p}
              onClick={() => setPreset(p)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-[var(--radius-xs)] font-medium transition-colors cursor-pointer",
                compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1.5 text-xs",
                state.preset === p
                  ? "bg-surface text-ink shadow-xs font-semibold"
                  : "text-muted hover:text-ink",
              )}
            >
              {UNIVERSAL_PRESET_LABELS[p]}
            </button>
          ))}
        </div>

        {state.preset === "custom" && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <input
              type="date"
              value={state.customFrom ?? ""}
              max={state.customTo || undefined}
              onChange={(e) => setCustomRange(e.target.value, state.customTo ?? e.target.value)}
              aria-label="Дата від"
              className="h-7 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-xs text-ink tabular focus:outline-none focus:ring-2 focus:ring-accent"
            />
            <span className="text-muted">—</span>
            <input
              type="date"
              value={state.customTo ?? ""}
              min={state.customFrom || undefined}
              onChange={(e) => setCustomRange(state.customFrom ?? e.target.value, e.target.value)}
              aria-label="Дата до"
              className="h-7 rounded-[var(--radius-sm)] border border-border bg-surface px-2 text-xs text-ink tabular focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {summaryText && (
          <span className="text-xs font-medium text-muted tabular hidden sm:inline">
            {summaryText}
          </span>
        )}

        {state.preset !== "all" && (
          <div className="inline-flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-border bg-surface-elevated p-0.5 text-xs">
            <button
              type="button"
              onClick={() => shift(-1)}
              aria-label="Попередній проміжок"
              className="rounded px-2 py-1 text-muted transition-colors hover:bg-surface hover:text-ink cursor-pointer"
            >
              ←
            </button>
            <span
              className={cn(
                "px-2 text-center font-semibold text-ink tabular whitespace-nowrap",
                compact ? "min-w-[100px] text-[11px]" : "min-w-[116px] text-xs",
              )}
            >
              {label}
            </span>
            <button
              type="button"
              disabled={!canStepForward}
              onClick={() => shift(1)}
              aria-label="Наступний проміжок"
              className="rounded px-2 py-1 text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
            >
              →
            </button>
            {isShifted && state.preset !== "prev" && state.preset !== "custom" && (
              <button
                type="button"
                onClick={resetToCurrent}
                title="Повернутися до поточного періоду"
                className="ml-0.5 rounded bg-accent-subtle px-1.5 py-0.5 text-[10px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white cursor-pointer"
              >
                Сьогодні
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
