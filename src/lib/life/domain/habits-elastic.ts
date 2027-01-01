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

export type HabitStreakResult = {
  count: number;
  unit: 'days' | 'weeks';
  currentWeekDone: number;
  weeklyTarget: number;
};

export function computeHabitStreak(
  habit: { weekly_target?: number | null; target_value?: number | null },
  logs: readonly { logged_on: string; tier_level?: number | null; value?: number | null }[],
  today: string,
): HabitStreakResult {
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

/**
 * Shared habit log lookback start date aligned to ISO Monday (~26 full weeks back).
 * Reused across /life, /life/habits, /life/plans, /life/progress & /life/analytics
 * so streak counts never diverge or break mid-ISO-week across routes.
 */
export function habitStreakWindowStart(today: string): string {
  return isoWeekMonday(addDaysIso(today, -182));
}

/** Selects the longest active streak normalizing weeks (count * 7) against daily counts. */
export function selectBestHabitStreak(streaks: readonly HabitStreakResult[]): HabitStreakResult {
  const empty: HabitStreakResult = {
    count: 0,
    unit: 'days',
    currentWeekDone: 0,
    weeklyTarget: 7,
  };
  let best = empty;
  let bestDays = 0;
  for (const item of streaks) {
    const days = item.unit === 'weeks' ? item.count * 7 : item.count;
    if (days > bestDays) {
      best = item;
      bestDays = days;
    }
  }
  return best;
}

function normalizeAreaAlias(area: string | null | undefined): string {
  const raw = (area ?? 'personal').trim().toLowerCase();
  if (raw === 'money' || raw === 'finance') return 'finance';
  return raw || 'personal';
}

/** Counts completed V2 habit logs in the current ISO week for a given life area (normalizing money/finance). */
export function countCompletedHabitsForWeekByArea(
  habits: readonly { id: string; area?: string | null }[],
  logs: readonly { habit_id: string; logged_on: string; tier_level?: number | null; value?: number | null }[],
  today: string,
  targetArea: string,
): number {
  const target = normalizeAreaAlias(targetArea);
  const matchingIds = new Set(
    habits.filter((h) => normalizeAreaAlias(h.area) === target).map((h) => h.id),
  );
  if (matchingIds.size === 0) return 0;

  const weekStart = isoWeekMonday(today);
  const weekEnd = addDaysIso(weekStart, 6);
  const uniqueHabitDays = new Set<string>();
  for (const log of logs) {
    if (!matchingIds.has(log.habit_id)) continue;
    if (log.logged_on < weekStart || log.logged_on > weekEnd) continue;
    if (!isHabitLogCompleted(log)) continue;
    uniqueHabitDays.add(`${log.habit_id}:${log.logged_on}`);
  }
  return uniqueHabitDays.size;
}
