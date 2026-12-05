import {
  startOfDay,
  endOfDay,
  subDays,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfYear,
  endOfYear,
} from "date-fns";
import type { SalesBucket } from "@/lib/data-sales";
import type { UniversalPeriodState, UniversalPreset } from "@/lib/utils/period";

export type Period =
  | "today"
  | "7d"
  | "30d"
  | "month"
  | "prev_month"
  | "year"
  | "all"
  | "custom";

export const PERIOD_TABS: Array<{ value: Period; label: string }> = [
  { value: "today", label: "Сьогодні" },
  { value: "7d", label: "7 днів" },
  { value: "30d", label: "30 днів" },
  { value: "month", label: "Цей місяць" },
  { value: "prev_month", label: "Минулий місяць" },
  { value: "year", label: "Рік" },
  { value: "all", label: "Увесь час" },
  { value: "custom", label: "Період" },
];

export const DEFAULT_PERIOD: Period = "month";

export function parsePeriod(value: string | undefined): Period {
  return PERIOD_TABS.some((t) => t.value === value) ? (value as Period) : DEFAULT_PERIOD;
}

export function periodToUniversalState(
  period: Period,
  anchor: Date,
  customFrom?: string,
  customTo?: string,
): UniversalPeriodState {
  const preset: UniversalPreset = period === "prev_month" ? "prev" : period;
  return {
    preset,
    anchor,
    customFrom,
    customTo,
  };
}

export function universalPresetToSalesPeriod(preset: UniversalPreset): Period {
  return preset === "prev" ? "prev_month" : preset;
}

/** Range + trend granularity for a period. `from`/`to` null means "all time". */
export function periodRange(
  period: Period,
  customFrom?: string,
  customTo?: string,
  anchorDate?: Date,
): { from: Date | null; to: Date | null; bucket: SalesBucket } {
  const now = anchorDate ?? new Date();
  switch (period) {
    case "today":
      return { from: startOfDay(now), to: endOfDay(now), bucket: "hour" };
    case "7d":
      return { from: startOfDay(subDays(now, 6)), to: endOfDay(now), bucket: "day" };
    case "30d":
      return { from: startOfDay(subDays(now, 29)), to: endOfDay(now), bucket: "day" };
    case "month":
      return { from: startOfMonth(now), to: endOfMonth(now), bucket: "day" };
    case "prev_month": {
      const prev = subMonths(now, 1);
      return { from: startOfMonth(prev), to: endOfMonth(prev), bucket: "day" };
    }
    case "year":
      return { from: startOfYear(now), to: endOfYear(now), bucket: "month" };
    case "custom": {
      const f = customFrom
        ? startOfDay(new Date(`${customFrom}T12:00:00`))
        : startOfDay(subDays(now, 6));
      const t = customTo
        ? endOfDay(new Date(`${customTo}T12:00:00`))
        : endOfDay(now);
      const days = Math.max(1, Math.round((t.getTime() - f.getTime()) / 86_400_000));
      return { from: f, to: t, bucket: days <= 2 ? "hour" : days > 90 ? "month" : "day" };
    }
    case "all":
    default:
      return { from: null, to: null, bucket: "month" };
  }
}
