import type { DayFocusMode } from './day-focus';
import { addDaysIso } from './recurrence';

export type HabitTierLevel = 0 | 1 | 2 | 3;

export const HABIT_TIER_LABELS: Record<1 | 2 | 3, { short: string; label: string }> = {
  1: { short: 'М', label: 'Міні' },
  2: { short: 'Н', label: 'Норма' },
  3: { short: 'М+', label: 'Макс' },
};

export function resolveDefaultHabitTier(mode: DayFocusMode): 1 | 2 | 3 {
  if (mode === 'heavy_shift' || mode === 'rest') return 1;
  if (mode === 'deep') return 3;
  return 2;
}

export function evaluateHabitLogTier(
  habit: {
    kind: 'boolean' | 'count' | 'duration' | 'limit';
    mini_value?: number | null;
    plus_value?: number | null;
    elite_value?: number | null;
  },
  numericValue: number,
): HabitTierLevel {
  const val = Number(numericValue);
  if (!Number.isFinite(val) || val < 0) return 0;

  if (habit.kind === 'limit') {
    const elite = habit.elite_value ?? 0;
    const plus = habit.plus_value ?? elite;
    const mini = habit.mini_value ?? plus;
    if (val <= elite) return 3;
    if (val <= plus) return 2;
    if (val <= mini) return 1;
    return 0;
  }

  if (habit.kind === 'boolean') {
    return val > 0 ? 2 : 0;
  }

  const mini = habit.mini_value ?? null;
  const plus = habit.plus_value ?? null;
  const elite = habit.elite_value ?? null;

  if (elite !== null && val >= elite) return 3;
  if (plus !== null && val >= plus) return 2;
  if (mini !== null && val >= mini) return 1;
  if (mini === null && plus === null && elite === null) {
    return val > 0 ? 2 : 0;
  }
  return 0;
}

export function isHabitLogCompleted(log: {
  tier_level?: number | null;
  value?: number | null;
}): boolean {
  if (typeof log.tier_level === 'number') {
    return log.tier_level >= 1;
  }
  return Number(log.value ?? 0) > 0;
}

/** Returns ISO Monday (YYYY-MM-DD) for any YYYY-MM-DD date (UTC math avoids DST drift). */
export function isoWeekMonday(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = day === 0 ? -6 : 1 - day;
  return addDaysIso(isoDate, offsetToMonday);
}

export function computeHabitStreak(
  habit: { weekly_target?: number | null; target_value?: number | null },
  logs: readonly { logged_on: string; tier_level?: number | null; value?: number | null }[],
  today: string,
): {
  count: number;
  unit: 'days' | 'weeks';
  currentWeekDone: number;
  weeklyTarget: number;
} {
  const rawTarget =
    typeof habit.weekly_target === 'number' && habit.weekly_target >= 1 && habit.weekly_target <= 7
      ? Math.round(habit.weekly_target)
      : typeof habit.target_value === 'number' && habit.target_value >= 1 && habit.target_value <= 7
        ? Math.round(habit.target_value)
        : 7;
  const weeklyTarget = Math.max(1, Math.min(7, rawTarget));

  const completedDays = new Set<string>();
  for (const log of logs) {
    if (log.logged_on > today) continue;
    if (isHabitLogCompleted(log)) {
      completedDays.add(log.logged_on);
    }
  }

  const currentMonday = isoWeekMonday(today);
  let currentWeekDone = 0;
  for (let i = 0; i < 7; i += 1) {
    const day = addDaysIso(currentMonday, i);
    if (day > today) break;
    if (completedDays.has(day)) currentWeekDone += 1;
  }

  if (weeklyTarget === 7) {
    let cursor = completedDays.has(today) ? today : addDaysIso(today, -1);
    let streak = 0;
    while (completedDays.has(cursor) && streak < 3660) {
      streak += 1;
      cursor = addDaysIso(cursor, -1);
    }
    return {
      count: streak,
      unit: 'days',
      currentWeekDone,
      weeklyTarget,
    };
  }

  // Weekly-aware streak for weekly_target < 7:
  // Count consecutive completed ISO Mon-Sun weeks.
  // If current week already hit weeklyTarget, include it; otherwise start checking from previous week
  // so an unfinished current week never unfairly breaks a streak on rest days.
  let weeksStreak = 0;
  if (currentWeekDone >= weeklyTarget) {
    weeksStreak += 1;
  }

  let weekMonday = addDaysIso(currentMonday, -7);
  for (let guard = 0; guard < 260; guard += 1) {
    let doneInWeek = 0;
    for (let i = 0; i < 7; i += 1) {
      if (completedDays.has(addDaysIso(weekMonday, i))) doneInWeek += 1;
    }
    if (doneInWeek >= weeklyTarget) {
      weeksStreak += 1;
      weekMonday = addDaysIso(weekMonday, -7);
    } else {
      break;
    }
  }

  return {
    count: weeksStreak,
    unit: 'weeks',
    currentWeekDone,
    weeklyTarget,
  };
}

export function computeLimitSavingsMinor(
  habit: {
    kind: 'boolean' | 'count' | 'duration' | 'limit';
    mini_value?: number | null;
    plus_value?: number | null;
    cost_per_unit_minor?: number | null;
  },
  logs: readonly { logged_on: string; value: number }[],
  daysWindow: number,
  today: string,
): number {
  if (habit.kind !== 'limit') return 0;
  const unitCost = habit.cost_per_unit_minor ?? 0;
  if (unitCost <= 0) return 0;
  const baseline = habit.mini_value ?? habit.plus_value ?? 1;
  if (!(baseline > 0)) return 0;

  const fromDay = addDaysIso(today, -(Math.max(1, daysWindow) - 1));
  let totalMinor = 0;
  for (const log of logs) {
    if (log.logged_on < fromDay || log.logged_on > today) continue;
    const avoided = Math.max(0, baseline - Number(log.value ?? 0));
    totalMinor += Math.round(avoided * unitCost);
  }
  return totalMinor;
}
