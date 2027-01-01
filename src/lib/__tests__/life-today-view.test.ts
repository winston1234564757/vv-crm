import { describe, expect, it } from 'vitest';
import {
  buildDayModePlanPatch,
  computeDebtsTodaySummary,
  computeHabitsTodaySummary,
  computeSevenDayExpenses,
  resolveInitialDayMode,
  resolveKyivGreeting,
} from '@/lib/life/domain/today-view';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import { emptyPlan } from '@/lib/life/domain/plan';
import type { DebtWithBalance } from '@/lib/life/domain/debts';
import type { LifeTransactionRow } from '@/lib/life/domain/finance';
import type { LifeHabitLogRow, LifeHabitRow } from '@/lib/life/services/habits';

describe('today-view domain helpers', () => {
  it('picks natural Ukrainian greeting by Kyiv hour and optional name', () => {
    expect(resolveKyivGreeting(8, 'Віктор')).toBe('Доброго ранку, Віктор');
    expect(resolveKyivGreeting(14)).toBe('Добрий день');
    expect(resolveKyivGreeting(20, '  ')).toBe('Добрий вечір');
    expect(resolveKyivGreeting(2, 'Віктор')).toBe('Тихої ночі, Віктор');
  });

  it('computes 7-day expenses strictly up to today and ignores income, deleted, and future rows', () => {
    const txs = [
      { id: '1', kind: 'expense', amount_minor: 15000, occurred_on: '2027-01-01', deleted_at: null },
      { id: '2', kind: 'expense', amount_minor: 5000, occurred_on: '2027-01-01', deleted_at: null },
      { id: '3', kind: 'income', amount_minor: 90000, occurred_on: '2027-01-01', deleted_at: null },
      { id: '4', kind: 'expense', amount_minor: 40000, occurred_on: '2027-01-10', deleted_at: null },
      { id: '5', kind: 'expense', amount_minor: 12000, occurred_on: '2026-12-26', deleted_at: null },
      { id: '6', kind: 'expense', amount_minor: 8000, occurred_on: '2026-12-28', deleted_at: '2026-12-29T00:00:00Z' },
    ] as unknown as LifeTransactionRow[];

    expect(computeSevenDayExpenses(txs, '2027-01-01')).toEqual([
      12000, 0, 0, 0, 0, 0, 20000,
    ]);
  });

  it('summarizes V2 habits for today and last 7 days using live SQL logged_on/value columns', () => {
    const habits = [
      { id: 'h1', title: 'Зарядка', area: 'health', kind: 'boolean', target_value: 5 },
      { id: 'h2', title: 'Читання', area: 'growth', kind: 'boolean', target_value: null },
    ] as unknown as LifeHabitRow[];
    const logs = [
      { id: 'l1', habit_id: 'h1', logged_on: '2027-01-01', value: 1 },
      { id: 'l2', habit_id: 'h1', logged_on: '2026-12-31', value: 1 },
      { id: 'l3', habit_id: 'h2', logged_on: '2027-01-01', value: 0 },
    ] as unknown as LifeHabitLogRow[];

    const summary = computeHabitsTodaySummary(habits, logs, '2027-01-01');
    expect(summary.total).toBe(2);
    expect(summary.doneToday).toBe(1);
    expect(summary.items[0]).toMatchObject({ id: 'h1', doneToday: true, weekCount: 2, targetPerWeek: 5 });
    expect(summary.items[1]).toMatchObject({ id: 'h2', doneToday: false, weekCount: 0, targetPerWeek: 7 });
  });

  it('summarizes open owe debts accurately in integer minor units', () => {
    const debts = [
      { id: 'd1', direction: 'owe', status: 'open', principal_minor: 100000, remaining_minor: 40000 },
      { id: 'd2', direction: 'owe', status: 'open', principal_minor: 100000, remaining_minor: 60000 },
      { id: 'd3', direction: 'owed', status: 'open', principal_minor: 50000, remaining_minor: 50000 },
      { id: 'd4', direction: 'owe', status: 'closed', principal_minor: 50000, remaining_minor: 0 },
    ] as unknown as DebtWithBalance[];

    const summary = computeDebtsTodaySummary(debts);
    expect(summary).toEqual({
      remainingMinor: 100000,
      principalMinor: 200000,
      paidMinor: 100000,
      paidPct: 50,
      openCount: 2,
    });
  });

  it('resolves initial day mode from heavy shift or today dayChoices', () => {
    expect(
      resolveInitialDayMode(
        { rhythm: { shifts: ['2027-01-01'] }, dayChoices: [] },
        '2027-01-01',
      ),
    ).toBe('heavy_shift');

    expect(
      resolveInitialDayMode(
        {
          rhythm: { shifts: [] },
          dayChoices: [{ day: '2027-01-01', mode: 'light', focus: 'rest', label: 'Вихідний' }],
        },
        '2027-01-01',
      ),
    ).toBe('rest');

    expect(
      resolveInitialDayMode(
        {
          rhythm: { shifts: [] },
          dayChoices: [{ day: '2027-01-01', mode: 'steady', focus: 'income', label: 'На зміні' }],
        },
        '2027-01-01',
      ),
    ).toBe('shop');
  });

  it('round-trips all 5x5 OS mode transitions without shift/dayChoices residue (Review Focus #2)', () => {
    const modes: DayFocusMode[] = ['steady', 'shop', 'deep', 'heavy_shift', 'rest'];
    const today = '2027-01-01';

    for (const fromMode of modes) {
      const first = buildDayModePlanPatch(emptyPlan, fromMode, today, 1_700_000_000_000);
      expect(resolveInitialDayMode(first, today)).toBe(fromMode);

      for (const toMode of modes) {
        const second = buildDayModePlanPatch(first, toMode, today, 1_700_000_060_000);
        expect(resolveInitialDayMode(second, today)).toBe(toMode);

        if (toMode !== 'heavy_shift') {
          expect(second.rhythm?.shifts ?? []).not.toContain(today);
        } else {
          expect(second.rhythm?.shifts ?? []).toContain(today);
        }

        if (toMode === 'deep') {
          expect(second.dayChoices?.[0]?.mode).toBe('deep');
          expect(second.dayChoices?.[0]?.label).toBe('Глибокий фокус');
        }
      }
    }
  });
});
