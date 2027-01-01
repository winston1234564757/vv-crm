import type { DayFocusMode } from './day-focus';
import type { DebtWithBalance } from './debts';
import type { LifeTransactionRow } from './finance';
import {
  computeHabitStreak,
  isHabitLogCompleted,
  type HabitTierLevel,
} from './habits-elastic';
import type { Plan } from './plan';
import { addDaysIso } from './recurrence';
import { initialRhythm } from './week';
import type { LifeHabitLogRow, LifeHabitRow } from '@/lib/life/services/habits';

export type TodayHabitItem = {
  id: string;
  title: string;
  area: string;
  kind: LifeHabitRow['kind'];
  targetPerWeek: number;
  doneToday: boolean;
  todayTier: HabitTierLevel | null;
  weekCount: number;
  streakCount: number;
  streakUnit: 'days' | 'weeks';
  miniLabel: string;
  plusLabel: string;
  eliteLabel: string;
};

export type TodayHabitsSummary = {
  total: number;
  doneToday: number;
  items: TodayHabitItem[];
};

export type TodayDebtsSummary = {
  remainingMinor: number;
  principalMinor: number;
  paidMinor: number;
  paidPct: number;
  openCount: number;
};

type DayModeSource = {
  rhythm?: { shifts?: string[] } | null;
  dayChoices?: Array<{ day: string; mode?: string; focus?: string; label?: string }> | null;
};

export function resolveKyivGreeting(hour: number, name?: string | null): string {
  const cleanName = (name ?? '').trim();
  const suffix = cleanName ? `, ${cleanName}` : '';
  if (hour >= 5 && hour <= 11) return `Доброго ранку${suffix}`;
  if (hour >= 12 && hour <= 17) return `Добрий день${suffix}`;
  if (hour >= 18 && hour <= 22) return `Добрий вечір${suffix}`;
  return `Тихої ночі${suffix}`;
}

export function resolveInitialDayMode(source: DayModeSource, today: string): DayFocusMode {
  if (source.rhythm?.shifts?.includes(today)) {
    return 'heavy_shift';
  }
  const choice = source.dayChoices?.find((c) => c.day === today);
  if (!choice) return 'steady';
  if (choice.focus === 'rest') return 'rest';
  if (choice.focus === 'income' || choice.label === 'На зміні') return 'shop';
  if (choice.mode === 'deep') return 'deep';
  if (choice.mode === 'light') return 'heavy_shift';
  return 'steady';
}

export function buildDayModePlanPatch(
  plan: Plan,
  mode: DayFocusMode,
  today: string,
  appliedAt: number = Date.now(),
): Plan {
  const rhythm = plan.rhythm ?? initialRhythm;
  const nextShifts =
    mode === 'heavy_shift'
      ? Array.from(new Set([...rhythm.shifts, today])).sort().slice(-366)
      : rhythm.shifts.filter((d) => d !== today);

  const prevChoices = (plan.dayChoices ?? []).filter((c) => c.day !== today);
  const template = (plan.dayChoices ?? [])[0];
  const nextChoice = {
    day: today,
    appliedAt,
    mode:
      mode === 'heavy_shift' || mode === 'rest'
        ? ('light' as const)
        : mode === 'deep'
          ? ('deep' as const)
          : ('steady' as const),
    focus:
      mode === 'rest' || mode === 'heavy_shift'
        ? ('rest' as const)
        : mode === 'shop'
          ? ('income' as const)
          : ('balance' as const),
    label:
      mode === 'shop'
        ? 'На зміні'
        : mode === 'deep'
          ? 'Глибокий фокус'
          : mode === 'rest'
            ? 'Вихідний'
            : mode === 'heavy_shift'
              ? 'Важка зміна'
              : '',
    minutes: mode === 'shop' ? 60 : mode === 'rest' ? 15 : mode === 'deep' ? 180 : 120,
    busyMinutes: template?.busyMinutes ?? 0,
    endTime: template?.endTime ?? '19:00',
    receiptLimit: template?.receiptLimit ?? 8,
  };

  return {
    ...plan,
    rhythm: { ...rhythm, shifts: nextShifts },
    dayChoices: [nextChoice, ...prevChoices].slice(0, 366),
  };
}

export function computeSevenDayExpenses(
  transactions: readonly LifeTransactionRow[],
  today: string,
): number[] {
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso(today, i - 6));
  const indexByDay = new Map<string, number>(days.map((d, idx) => [d, idx]));
  const totals = [0, 0, 0, 0, 0, 0, 0];

  for (const tx of transactions) {
    if (tx.deleted_at !== null) continue;
    if (tx.kind !== 'expense') continue;
    if (tx.occurred_on > today) continue;
    const idx = indexByDay.get(tx.occurred_on);
    if (idx !== undefined) {
      totals[idx] += tx.amount_minor;
    }
  }

  return totals;
}

export function computeHabitsTodaySummary(
  habits: readonly LifeHabitRow[],
  logs: readonly LifeHabitLogRow[],
  today: string,
): TodayHabitsSummary {
  const weekStart = addDaysIso(today, -6);
  const doneDaysByHabit = new Map<string, Set<string>>();
  const todayTierByHabit = new Map<string, HabitTierLevel>();
  const logsByHabit = new Map<string, LifeHabitLogRow[]>();

  for (const log of logs) {
    const bucket = logsByHabit.get(log.habit_id) ?? [];
    bucket.push(log);
    logsByHabit.set(log.habit_id, bucket);

    if (log.logged_on === today) {
      const tier: HabitTierLevel =
        typeof log.tier_level === 'number'
          ? log.tier_level
          : Number(log.value) > 0
            ? 2
            : 0;
      todayTierByHabit.set(log.habit_id, tier);
    }

    if (!isHabitLogCompleted(log)) continue;
    if (log.logged_on < weekStart || log.logged_on > today) continue;
    let set = doneDaysByHabit.get(log.habit_id);
    if (!set) {
      set = new Set<string>();
      doneDaysByHabit.set(log.habit_id, set);
    }
    set.add(log.logged_on);
  }

  const items: TodayHabitItem[] = habits.map((habit) => {
    const days = doneDaysByHabit.get(habit.id);
    const habitLogs = logsByHabit.get(habit.id) ?? [];
    const streak = computeHabitStreak(habit, habitLogs, today);
    const rawTarget =
      typeof habit.weekly_target === 'number' && habit.weekly_target >= 1 && habit.weekly_target <= 7
        ? habit.weekly_target
        : habit.target_value !== null && habit.target_value > 0
          ? Math.round(habit.target_value)
          : 7;
    const todayTier = todayTierByHabit.get(habit.id) ?? null;

    return {
      id: habit.id,
      title: habit.title,
      area: habit.area,
      kind: habit.kind ?? 'boolean',
      targetPerWeek: Math.min(7, Math.max(1, rawTarget)),
      doneToday: days?.has(today) ?? false,
      todayTier,
      weekCount: days?.size ?? 0,
      streakCount: streak.count,
      streakUnit: streak.unit,
      miniLabel: habit.mini_label ?? '',
      plusLabel: habit.plus_label ?? '',
      eliteLabel: habit.elite_label ?? '',
    };
  });

  return {
    total: items.length,
    doneToday: items.filter((item) => item.doneToday).length,
    items,
  };
}

export function computeDebtsTodaySummary(
  debts: readonly DebtWithBalance[],
): TodayDebtsSummary {
  const openOwe = debts.filter((d) => d.direction === 'owe' && d.status === 'open');
  let remainingMinor = 0;
  let principalMinor = 0;

  for (const debt of openOwe) {
    remainingMinor += Math.max(0, debt.remaining_minor);
    principalMinor += Math.max(0, debt.principal_minor);
  }

  const paidMinor = Math.max(0, principalMinor - remainingMinor);
  const paidPct =
    principalMinor > 0 ? Math.min(100, Math.round((paidMinor / principalMinor) * 100)) : 0;

  return {
    remainingMinor,
    principalMinor,
    paidMinor,
    paidPct,
    openCount: openOwe.length,
  };
}

export function getKyivHour(now: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? '12');
  return Number.isFinite(h) ? h % 24 : 12;
}
