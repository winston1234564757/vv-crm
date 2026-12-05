import { SHOP_TIME_ZONE } from "./day";
import type { RangePreset } from "../profit";

export type PeriodGranularity = "day" | "week" | "month" | "year" | "all";

export interface PeriodState {
  granularity: PeriodGranularity;
  /** Будь-яка дата всередині обраного періоду (ігнорується для granularity === "all"). */
  anchor: Date;
}

export interface PeriodBounds {
  start: Date;
  end: Date;
}

export const PERIOD_LABELS: Record<PeriodGranularity, string> = {
  day: "День",
  week: "Тиждень",
  month: "Місяць",
  year: "Рік",
  all: "Весь час",
};

/** Повертає дату в локальному часі магазину у форматі YYYY-MM-DD. */
export function toDayParam(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Парсить YYYY-MM-DD у локальний початок дня (або повертає today). */
export function parseDayParam(value: string | null | undefined): Date {
  if (value && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    const parsed = new Date(y, m - 1, d, 12, 0, 0, 0);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

/** Повертає межі [start, end) для обраного періоду або null для "all". */
export function getPeriodBounds(state: PeriodState): PeriodBounds | null {
  if (state.granularity === "all") return null;

  const a = state.anchor;
  if (state.granularity === "day") {
    const start = new Date(a.getFullYear(), a.getMonth(), a.getDate(), 0, 0, 0, 0);
    const end = new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1, 0, 0, 0, 0);
    return { start, end };
  }

  if (state.granularity === "week") {
    // Тиждень з понеділка (1) по неділю (0 -> 7)
    const dayOfWeek = a.getDay() === 0 ? 7 : a.getDay();
    const diffToMonday = dayOfWeek - 1;
    const start = new Date(a.getFullYear(), a.getMonth(), a.getDate() - diffToMonday, 0, 0, 0, 0);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7, 0, 0, 0, 0);
    return { start, end };
  }

  if (state.granularity === "year") {
    const start = new Date(a.getFullYear(), 0, 1, 0, 0, 0, 0);
    const end = new Date(a.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
    return { start, end };
  }

  // month
  const start = new Date(a.getFullYear(), a.getMonth(), 1, 0, 0, 0, 0);
  const end = new Date(a.getFullYear(), a.getMonth() + 1, 1, 0, 0, 0, 0);
  return { start, end };
}

/** Перевіряє, чи потрапляє ISO-дата у межі періоду. */
export function isInPeriod(isoDate: string | null | undefined, bounds: PeriodBounds | null): boolean {
  if (!bounds) return true;
  if (!isoDate) return false;
  const ms = new Date(isoDate).getTime();
  if (Number.isNaN(ms)) return false;
  return ms >= bounds.start.getTime() && ms < bounds.end.getTime();
}

/** Чи можна зсунути період уперед (чи ми ще не в поточному дні/тижні/місяці/році). */
export function canShiftForward(state: PeriodState, now: Date = new Date()): boolean {
  if (state.granularity === "all") return false;
  const currentBounds = getPeriodBounds({ granularity: state.granularity, anchor: now });
  const selectedBounds = getPeriodBounds(state);
  if (!currentBounds || !selectedBounds) return false;
  return selectedBounds.end.getTime() < currentBounds.end.getTime();
}

/** Зсуває період на delta (-1 або +1) крок, не виходячи у майбутнє далі поточного періоду. */
export function shiftPeriod(
  state: PeriodState,
  delta: -1 | 1,
  now: Date = new Date(),
): PeriodState {
  if (state.granularity === "all") return state;
  if (delta > 0 && !canShiftForward(state, now)) return state;

  const a = state.anchor;
  let nextAnchor: Date;
  if (state.granularity === "day") {
    nextAnchor = new Date(a.getFullYear(), a.getMonth(), a.getDate() + delta, 12, 0, 0, 0);
  } else if (state.granularity === "week") {
    nextAnchor = new Date(a.getFullYear(), a.getMonth(), a.getDate() + delta * 7, 12, 0, 0, 0);
  } else if (state.granularity === "year") {
    nextAnchor = new Date(a.getFullYear() + delta, 0, 1, 12, 0, 0, 0);
  } else {
    nextAnchor = new Date(a.getFullYear(), a.getMonth() + delta, 1, 12, 0, 0, 0);
  }

  return { granularity: state.granularity, anchor: nextAnchor };
}

/** Форматує людинозрозумілу назву обраного періоду. */
export function formatPeriodLabel(state: PeriodState, now: Date = new Date()): string {
  if (state.granularity === "all") return "За весь час";

  const bounds = getPeriodBounds(state);
  if (!bounds) return "За весь час";

  if (state.granularity === "day") {
    const todayParam = toDayParam(now);
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const selectedParam = toDayParam(bounds.start);
    const shortDate = bounds.start.toLocaleDateString("uk-UA", {
      day: "numeric",
      month: "short",
      timeZone: SHOP_TIME_ZONE,
    });
    if (selectedParam === todayParam) return `Сьогодні, ${shortDate}`;
    if (selectedParam === toDayParam(yesterday)) return `Вчора, ${shortDate}`;
    return bounds.start.toLocaleDateString("uk-UA", {
      day: "numeric",
      month: "short",
      year: bounds.start.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
      timeZone: SHOP_TIME_ZONE,
    });
  }

  if (state.granularity === "week") {
    const endInclusive = new Date(bounds.end.getTime() - 1);
    const startStr = bounds.start.toLocaleDateString("uk-UA", {
      day: "numeric",
      month: "short",
      timeZone: SHOP_TIME_ZONE,
    });
    const endStr = endInclusive.toLocaleDateString("uk-UA", {
      day: "numeric",
      month: "short",
      timeZone: SHOP_TIME_ZONE,
    });
    return `${startStr} – ${endStr}`;
  }

  if (state.granularity === "year") {
    return `${bounds.start.getFullYear()} рік`;
  }

  // month
  const raw = bounds.start.toLocaleDateString("uk-UA", {
    month: "long",
    year: "numeric",
    timeZone: SHOP_TIME_ZONE,
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

// ─── Універсальний перемикач періодів (усі пресети + степпер) ───────────────

export type UniversalPreset = RangePreset | "custom";

export interface UniversalPeriodState {
  preset: UniversalPreset;
  /** Опорна дата для розрахунку вікна (за замовчуванням сьогодні). */
  anchor: Date;
  /** Кастомний початок (YYYY-MM-DD) для preset === "custom". */
  customFrom?: string;
  /** Кастомний кінець (YYYY-MM-DD) для preset === "custom". */
  customTo?: string;
}

export const UNIVERSAL_PRESET_ORDER: UniversalPreset[] = [
  "today",
  "7d",
  "30d",
  "month",
  "prev",
  "year",
  "all",
  "custom",
];

export const UNIVERSAL_PRESET_LABELS: Record<UniversalPreset, string> = {
  today: "Сьогодні",
  "7d": "7 днів",
  "30d": "30 днів",
  month: "Цей місяць",
  prev: "Минулий місяць",
  year: "Рік",
  all: "Увесь час",
  custom: "Період",
};

/** Межі [start, end) для будь-якого пресету відносно опорної дати `anchor`. */
export function getUniversalPeriodBounds(state: UniversalPeriodState): PeriodBounds | null {
  if (state.preset === "all") return null;

  const a = state.anchor;
  const today = new Date(a.getFullYear(), a.getMonth(), a.getDate(), 0, 0, 0, 0);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 0, 0, 0, 0);

  switch (state.preset) {
    case "today":
      return { start: today, end: tomorrow };
    case "7d": {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6, 0, 0, 0, 0);
      return { start, end: tomorrow };
    }
    case "30d": {
      const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29, 0, 0, 0, 0);
      return { start, end: tomorrow };
    }
    case "month":
      return {
        start: new Date(a.getFullYear(), a.getMonth(), 1, 0, 0, 0, 0),
        end: new Date(a.getFullYear(), a.getMonth() + 1, 1, 0, 0, 0, 0),
      };
    case "prev":
      return {
        start: new Date(a.getFullYear(), a.getMonth() - 1, 1, 0, 0, 0, 0),
        end: new Date(a.getFullYear(), a.getMonth(), 1, 0, 0, 0, 0),
      };
    case "year":
      return {
        start: new Date(a.getFullYear(), 0, 1, 0, 0, 0, 0),
        end: new Date(a.getFullYear() + 1, 0, 1, 0, 0, 0, 0),
      };
    case "custom": {
      const fromDate = state.customFrom ? parseDayParam(state.customFrom) : today;
      const toDate = state.customTo ? parseDayParam(state.customTo) : today;
      const start = new Date(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate(), 0, 0, 0, 0);
      const end = new Date(toDate.getFullYear(), toDate.getMonth(), toDate.getDate() + 1, 0, 0, 0, 0);
      if (start >= end) {
        return {
          start,
          end: new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1, 0, 0, 0, 0),
        };
      }
      return { start, end };
    }
  }
}

/** Чи можна крокувати вперед (→) для обраного пресету та опорної дати. */
export function canShiftUniversalForward(
  state: UniversalPeriodState,
  now: Date = new Date(),
): boolean {
  if (state.preset === "all") return false;
  const selectedBounds = getUniversalPeriodBounds(state);
  if (!selectedBounds) return false;

  const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0, 0);
  if (state.preset === "month" || state.preset === "prev") {
    const currentMonthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
    return selectedBounds.end.getTime() < currentMonthEnd.getTime();
  }
  if (state.preset === "year") {
    const currentYearEnd = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
    return selectedBounds.end.getTime() < currentYearEnd.getTime();
  }
  return selectedBounds.end.getTime() < todayEnd.getTime();
}

/**
 * Зсуває обраний пресет на 1 крок назад (-1) або вперед (+1):
 * - today -> ±1 день
 * - 7d -> ±7 днів
 * - 30d -> ±30 днів
 * - month / prev -> ±1 календарний місяць
 * - year -> ±1 рік
 * - custom -> ±довжина обраного інтервалу
 */
export function shiftUniversalPeriod(
  state: UniversalPeriodState,
  delta: -1 | 1,
  now: Date = new Date(),
): UniversalPeriodState {
  if (state.preset === "all") return state;
  if (delta > 0 && !canShiftUniversalForward(state, now)) return state;

  const a = state.anchor;
  switch (state.preset) {
    case "today":
      return {
        ...state,
        anchor: new Date(a.getFullYear(), a.getMonth(), a.getDate() + delta, 12, 0, 0, 0),
      };
    case "7d":
      return {
        ...state,
        anchor: new Date(a.getFullYear(), a.getMonth(), a.getDate() + delta * 7, 12, 0, 0, 0),
      };
    case "30d":
      return {
        ...state,
        anchor: new Date(a.getFullYear(), a.getMonth(), a.getDate() + delta * 30, 12, 0, 0, 0),
      };
    case "month":
      return {
        ...state,
        anchor: new Date(a.getFullYear(), a.getMonth() + delta, 1, 12, 0, 0, 0),
      };
    case "prev": {
      // "prev" показує місяць (anchor.getMonth() - 1). Зсув на delta переносить у
      // (anchor.getMonth() - 1 + delta) із переходом у режим "month", щоб вільно гортати далі.
      const viewedMonth = new Date(a.getFullYear(), a.getMonth() - 1 + delta, 1, 12, 0, 0, 0);
      return {
        ...state,
        preset: "month",
        anchor: viewedMonth,
      };
    }
    case "year":
      return {
        ...state,
        anchor: new Date(a.getFullYear() + delta, 0, 1, 12, 0, 0, 0),
      };
    case "custom": {
      const bounds = getUniversalPeriodBounds(state);
      if (!bounds) return state;
      const spanDays = Math.max(1, Math.round((bounds.end.getTime() - bounds.start.getTime()) / 86_400_000));
      const nextStart = new Date(
        bounds.start.getFullYear(),
        bounds.start.getMonth(),
        bounds.start.getDate() + delta * spanDays,
        12,
      );
      const nextEndInclusive = new Date(
        bounds.end.getFullYear(),
        bounds.end.getMonth(),
        bounds.end.getDate() - 1 + delta * spanDays,
        12,
      );
      return {
        ...state,
        anchor: nextEndInclusive,
        customFrom: toDayParam(nextStart),
        customTo: toDayParam(nextEndInclusive),
      };
    }
  }
}

/** Форматує підпис активного вікна для відображення всередині степпера ← [Підпис] →. */
export function formatUniversalPeriodLabel(
  state: UniversalPeriodState,
  now: Date = new Date(),
): string {
  if (state.preset === "all") return "За весь час";
  const bounds = getUniversalPeriodBounds(state);
  if (!bounds) return "За весь час";

  if (state.preset === "today") {
    return formatPeriodLabel({ granularity: "day", anchor: bounds.start }, now);
  }

  if (state.preset === "month" || state.preset === "prev") {
    const raw = bounds.start.toLocaleDateString("uk-UA", {
      month: "long",
      year: "numeric",
      timeZone: SHOP_TIME_ZONE,
    });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  if (state.preset === "year") {
    return `${bounds.start.getFullYear()} рік`;
  }

  // 7d, 30d, custom -> діапазон дат "17 лист. – 23 лист."
  const endInclusive = new Date(bounds.end.getTime() - 1);
  const crossYear =
    bounds.start.getFullYear() !== now.getFullYear() ||
    endInclusive.getFullYear() !== now.getFullYear();

  const startStr = bounds.start.toLocaleDateString("uk-UA", {
    day: "numeric",
    month: "short",
    year: crossYear ? "2-digit" : undefined,
    timeZone: SHOP_TIME_ZONE,
  });
  const endStr = endInclusive.toLocaleDateString("uk-UA", {
    day: "numeric",
    month: "short",
    year: crossYear ? "2-digit" : undefined,
    timeZone: SHOP_TIME_ZONE,
  });
  return `${startStr} – ${endStr}`;
}
