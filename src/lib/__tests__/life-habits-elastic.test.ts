import { describe, expect, it } from 'vitest';
import {
  computeHabitStreak,
  computeLimitSavingsMinor,
  evaluateHabitLogTier,
  isHabitLogCompleted,
  resolveDefaultHabitTier,
} from '@/lib/life/domain/habits-elastic';

describe('habits-elastic domain engine (Review Focus #4)', () => {
  it('maps each global OS mode to its recommended 1-click Elastic Habit tier', () => {
    expect(resolveDefaultHabitTier('heavy_shift')).toBe(1);
    expect(resolveDefaultHabitTier('rest')).toBe(1);
    expect(resolveDefaultHabitTier('steady')).toBe(2);
    expect(resolveDefaultHabitTier('shop')).toBe(2);
    expect(resolveDefaultHabitTier('deep')).toBe(3);
  });

  it('auto-computes tier_level for positive measurable habits and inverted limit habits', () => {
    const workout = {
      kind: 'duration' as const,
      mini_value: 10,
      plus_value: 20,
      elite_value: 45,
    };
    expect(evaluateHabitLogTier(workout, 5)).toBe(0);
    expect(evaluateHabitLogTier(workout, 10)).toBe(1);
    expect(evaluateHabitLogTier(workout, 25)).toBe(2);
    expect(evaluateHabitLogTier(workout, 45)).toBe(3);

    // Inverted limit habit: 0 units consumed = Макс (3), > mini_value = 0 (slip)
    const coffee = {
      kind: 'limit' as const,
      mini_value: 2,
      plus_value: 1,
      elite_value: 0,
    };
    expect(evaluateHabitLogTier(coffee, 0)).toBe(3);
    expect(evaluateHabitLogTier(coffee, 1)).toBe(2);
    expect(evaluateHabitLogTier(coffee, 2)).toBe(1);
    expect(evaluateHabitLogTier(coffee, 3)).toBe(0);

    // Completion strictly checks tier_level >= 1, so limit value=0 with tier=3 IS completed!
    expect(isHabitLogCompleted({ tier_level: 3, value: 0 })).toBe(true);
    expect(isHabitLogCompleted({ tier_level: 0, value: 3 })).toBe(false);
    expect(isHabitLogCompleted({ tier_level: undefined, value: 1 })).toBe(true);
    expect(isHabitLogCompleted({ tier_level: undefined, value: 0 })).toBe(false);
  });

  it('computes savings in minor units for limit habits with cost_per_unit_minor', () => {
    const habit = {
      kind: 'limit' as const,
      mini_value: 2,
      cost_per_unit_minor: 7500, // 75 UAH per unit
    };
    const logs = [
      { logged_on: '2027-01-01', value: 0 }, // avoided 2 units -> 15000
      { logged_on: '2026-12-31', value: 1 }, // avoided 1 unit  -> 7500
      { logged_on: '2026-12-30', value: 3 }, // over limit      -> 0
    ];
    expect(computeLimitSavingsMinor(habit, logs, 7, '2027-01-01')).toBe(22500);
  });

  it('computes consecutive daily streak when weekly_target === 7 across mixed Mini/Norma/Max tiers', () => {
    const habit = { weekly_target: 7 };
    const logs = [
      { logged_on: '2027-01-01', tier_level: 1 as const, value: 1 },
      { logged_on: '2026-12-31', tier_level: 3 as const, value: 1 },
      { logged_on: '2026-12-30', tier_level: 2 as const, value: 1 },
      { logged_on: '2026-12-29', tier_level: 0 as const, value: 4 },
    ];
    expect(computeHabitStreak(habit, logs, '2027-01-01')).toEqual({
      count: 3,
      unit: 'days',
      currentWeekDone: 3,
      weeklyTarget: 7,
    });
  });

  it('computes weekly-aware ISO Mon-Sun streak when weekly_target < 7 without breaking on rest days', () => {
    // 2027-01-01 is Friday (ISO week Mon 2026-12-28 .. Sun 2027-01-03)
    // Previous ISO week: Mon 2026-12-21 .. Sun 2026-12-27
    // Two weeks ago:     Mon 2026-12-14 .. Sun 2026-12-20
    const habit = { weekly_target: 3 };
    const logs = [
      // Current week: 1 done so far (still reachable with Sat/Sun left -> doesn't break streak!)
      { logged_on: '2026-12-30', tier_level: 2 as const, value: 1 },
      // Previous week: 3 done (Mon, Wed, Sat)
      { logged_on: '2026-12-21', tier_level: 1 as const, value: 1 },
      { logged_on: '2026-12-23', tier_level: 2 as const, value: 1 },
      { logged_on: '2026-12-26', tier_level: 3 as const, value: 1 },
      // Two weeks ago: 3 done (Tue, Thu, Sun)
      { logged_on: '2026-12-15', tier_level: 2 as const, value: 1 },
      { logged_on: '2026-12-17', tier_level: 2 as const, value: 1 },
      { logged_on: '2026-12-20', tier_level: 1 as const, value: 1 },
    ];

    expect(computeHabitStreak(habit, logs, '2027-01-01')).toEqual({
      count: 2,
      unit: 'weeks',
      currentWeekDone: 1,
      weeklyTarget: 3,
    });
  });
});
