import type { DayFocusMode } from './day-focus';
import type { DebtWithBalance } from './debts';
import type { LifeTransactionRow } from './finance';
import { addDaysIso } from './recurrence';
import type { LifeHabitLogRow, LifeHabitRow } from '@/lib/life/services/habits';

export type TodayHabitItem = {
  id: string;
  title: string;
  area: string;
  targetPerWeek: number;
  doneToday: boolean;
  weekCount: number;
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

  for (const log of logs) {
    if (!(Number(log.value) > 0)) continue;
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
    const target =
      habit.target_value !== null && habit.target_value > 0
        ? Math.round(habit.target_value)
        : 7;
    return {
      id: habit.id,
      title: habit.title,
      area: habit.area,
      targetPerWeek: Math.min(7, Math.max(1, target)),
      doneToday: days?.has(today) ?? false,
      weekCount: days?.size ?? 0,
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
