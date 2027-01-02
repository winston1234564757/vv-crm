import { describe, expect, it } from 'vitest';
import {
  evaluateDayRules,
  normalizeDayRule,
  STARTER_DAY_RULES,
  type DayRuleRow,
} from '@/lib/life/domain/day-rules';
import {
  buildActivityHeatmap,
  buildProgressAchievements,
  computePeriodAnalytics,
  computeSphereLevels,
} from '@/lib/life/domain/insights';
import {
  computePriorityMirror,
  normalizeLifeProfile,
} from '@/lib/life/domain/profile';

describe('Life OS V2 F6 — Progress, Analytics, Day Rules & Profile domain', () => {
  it('builds exact 112-day activity heatmap supporting Monday or Sunday week start and invalid timestamps', () => {
    const heatmap = buildActivityHeatmap({
      today: '2027-01-02', // Saturday
      weekStartsOn: 1,
      tasks: [
        { completed_at: '2027-01-02T10:00:00Z', status: 'done', deleted_at: null },
        { completed_at: '2027-01-02T12:00:00Z', status: 'done', deleted_at: null },
        { completed_at: '2027-01-01T14:00:00Z', status: 'done', deleted_at: null },
        { completed_at: 'not-a-valid-timestamp', status: 'done', deleted_at: null },
      ],
      habitLogs: [
        { logged_on: '2027-01-02', tier_level: 2, value: 1 },
        { logged_on: '2027-01-02', tier_level: 0, value: 5 }, // busted limit -> does not count
      ],
      measurements: [{ day: '2027-01-02', training_minutes: 40 }],
      timezone: 'Europe/Kyiv',
    });

    expect(heatmap.cells).toHaveLength(112);
    const [y, m, d] = heatmap.cells[0].day.split('-').map(Number);
    expect(new Date(Date.UTC(y, m - 1, d)).getUTCDay()).toBe(1);

    const todayCell = heatmap.cells.find((c) => c.day === '2027-01-02');
    expect(todayCell).toBeDefined();
    expect(todayCell!.count).toBe(4);
    expect(todayCell!.level).toBeGreaterThanOrEqual(3);

    const sundayHeatmap = buildActivityHeatmap({
      today: '2027-01-02',
      weekStartsOn: 7,
      tasks: [],
      habitLogs: [],
      measurements: [],
      timezone: 'Europe/Kyiv',
    });
    expect(sundayHeatmap.cells).toHaveLength(112);
    const [sy, sm, sd] = sundayHeatmap.cells[0].day.split('-').map(Number);
    expect(new Date(Date.UTC(sy, sm - 1, sd)).getUTCDay()).toBe(0);
  });

  it('computes 7/30/90-day analytics excluding transfers/future dates, weighting weekly_target, and preserving manual steps over zero sync', () => {
    const result = computePeriodAnalytics({
      today: '2027-01-02',
      days: 7,
      timezone: 'Europe/Kyiv',
      tasks: [
        { status: 'done', completed_at: '2027-01-01T10:00:00Z', logged_minutes: 120, area: 'shop', deleted_at: null },
        { status: 'done', completed_at: '2026-12-30T10:00:00Z', logged_minutes: 60, area: 'health', deleted_at: null },
        { status: 'done', completed_at: '2026-12-22T10:00:00Z', logged_minutes: 30, area: 'shop', deleted_at: null }, // prev 7d
        { status: 'done', completed_at: 'bad-iso', logged_minutes: 99, area: 'shop', deleted_at: null },
      ],
      habits: [{ id: 'h1', kind: 'boolean', area: 'health', weekly_target: 3 }],
      habitLogs: [
        { habit_id: 'h1', logged_on: '2027-01-02', tier_level: 2, value: 1 },
        { habit_id: 'h1', logged_on: '2027-01-01', tier_level: 1, value: 1 },
        { habit_id: 'h1', logged_on: '2026-12-29', tier_level: 2, value: 1 },
        { habit_id: 'h1', logged_on: '2026-12-24', tier_level: 2, value: 1 }, // prev 7d
      ],
      transactions: [
        { kind: 'income', amount_minor: 500000, occurred_on: '2027-01-01', deleted_at: null },
        { kind: 'expense', amount_minor: 150000, occurred_on: '2027-01-02', deleted_at: null },
        { kind: 'transfer', amount_minor: 999999, occurred_on: '2027-01-02', deleted_at: null },
        { kind: 'expense', amount_minor: 888888, occurred_on: '2027-01-05', deleted_at: null }, // future
        { kind: 'expense', amount_minor: 200000, occurred_on: '2026-12-22', deleted_at: null }, // prev 7d
      ],
      measurements: [
        { day: '2027-01-01', steps: 9000, sleep_minutes: 450, training_minutes: 45, source: 'health_connect' },
        { day: '2027-01-02', steps: 7000, sleep_minutes: 430, training_minutes: 0, source: 'manual' },
        { day: '2027-01-02', steps: 0, sleep_minutes: null, training_minutes: 0, source: 'health_connect' },
      ],
    });

    expect(result.tasksDone).toBe(2);
    expect(result.tasksPrevDone).toBe(1);
    expect(result.tasksDeltaPct).toBe(100);
    expect(result.loggedMinutes).toBe(180);
    expect(result.habitConsistencyPct).toBe(100); // 3 logs / weekly_target 3 in 7 days = 100%
    expect(result.incomeMinor).toBe(500000);
    expect(result.expenseMinor).toBe(150000);
    expect(result.netMinor).toBe(350000);
    expect(result.savingsRatePct).toBe(70);
    expect(result.avgSteps).toBe(8000); // manual 7000 preserved over health_connect 0
    expect(result.avgSleepMinutes).toBe(440);
    expect(result.dailyBars).toHaveLength(7);
  });

  it('builds progress achievements ignoring future wins and invalid timestamps', () => {
    const achievements = buildProgressAchievements({
      today: '2027-01-02',
      timezone: 'Europe/Kyiv',
      aims: [
        { id: 'a1', title: 'Закрити ціль', kind: 'goal', done_at: '2027-01-01T10:00:00Z', deleted_at: null },
        { id: 'a2', title: 'Битий запис', kind: 'goal', done_at: 'invalid', deleted_at: null },
      ],
      tasks: [
        {
          id: 't1',
          title: 'Великий моноліт',
          status: 'done',
          completed_at: '2027-01-02T09:00:00Z',
          estimated_minutes: 180,
          logged_minutes: 180,
          deleted_at: null,
        },
      ],
      areaEvents: [
        { id: 'w1', area: 'personal', kind: 'win', title: 'Минула перемога', occurred_on: '2027-01-01', deleted_at: null },
        { id: 'w2', area: 'personal', kind: 'win', title: 'Майбутня подія', occurred_on: '2027-01-09', deleted_at: null },
      ],
      bestStreakCount: 0,
      bestStreakUnit: 'days',
      bestStreakTitle: '',
      totalSavingsMinor: 125000,
    });

    expect(achievements.some((a) => a.id === 'win-w1')).toBe(true);
    expect(achievements.some((a) => a.id === 'win-w2')).toBe(false);
    expect(achievements.some((a) => a.id === 'aim-a2')).toBe(false);
    expect(achievements.some((a) => a.id === 'streak-best')).toBe(false);
    const savings = achievements.find((a) => a.id === 'savings-limit');
    expect(savings?.detail).toContain('1');
  });

  it('computes honest sphere levels across all 9 spheres without negative penalties', () => {
    const levels = computeSphereLevels({
      tasks: [
        { status: 'done', area: 'shop', deleted_at: null },
        { status: 'done', area: 'shop', deleted_at: null },
        { status: 'done', area: 'health', deleted_at: null },
      ],
      habits: [{ id: 'h1', area: 'health' }],
      habitLogs: [
        { habit_id: 'h1', logged_on: '2027-01-02', tier_level: 2, value: 1 },
        { habit_id: 'h1', logged_on: '2027-01-01', tier_level: 3, value: 1 },
      ],
      areaEvents: [{ area: 'car', completed_at: '2027-01-01T10:00:00Z', deleted_at: null }],
    });

    expect(levels).toHaveLength(9);
    const health = levels.find((l) => l.key === 'health')!;
    const personal = levels.find((l) => l.key === 'personal')!;
    expect(health.points).toBeGreaterThan(personal.points);
    expect(personal.level).toBe(1);
  });

  it('normalizes priority safely (preserving 0, rejecting null/NaN) and evaluates day rules deterministically including 0/negative money', () => {
    expect(STARTER_DAY_RULES.length).toBeGreaterThanOrEqual(4);

    const nullPrio = normalizeDayRule({
      id: 'r-null',
      user_id: 'u1',
      title: 'Null priority',
      enabled: true,
      priority: null,
      conditions: { trigger: 'morning', sleepUnderMinutes: Number.NaN },
      action: { recommendMode: 'steady', habitTier: 2, message: '' },
    });
    expect(nullPrio.priority).toBe(10);
    expect(nullPrio.conditions.sleepUnderMinutes).toBeNull();

    const zeroPrio = normalizeDayRule({
      id: 'r-zero',
      user_id: 'u1',
      title: 'Zero priority',
      enabled: true,
      priority: 0,
      conditions: { trigger: 'morning', freeMoneyUnderMinor: 100 },
      action: { recommendMode: 'heavy_shift', habitTier: 1, message: 'Бережний бюджет' },
    });
    expect(zeroPrio.priority).toBe(0);

    const rules: DayRuleRow[] = [
      {
        ...zeroPrio,
        id: 'b-rule',
        priority: 1,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
      },
      {
        ...zeroPrio,
        id: 'a-rule',
        priority: 1,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
      },
    ];

    const matchedZeroMoney = evaluateDayRules(rules, {
      trigger: 'morning',
      sleepMinutes: 480,
      overdueTasks: 0,
      freeMoneyMinor: 0,
      heavyShift: false,
    });
    // Deterministic id tie-breaker when priority and created_at are identical
    expect(matchedZeroMoney.winner?.id).toBe('a-rule');

    const matchedNegMoney = evaluateDayRules(rules, {
      trigger: 'morning',
      sleepMinutes: 480,
      overdueTasks: 0,
      freeMoneyMinor: -50000,
      heavyShift: false,
    });
    expect(matchedNegMoney.winner?.id).toBe('a-rule');
  });

  it('normalizes life_profile deduplicating chips/visions and guards invalid dates in Priority Mirror', () => {
    const profile = normalizeLifeProfile({
      portrait: { displayName: 'Тест', values: ['Свобода', 'свобода', 'Спокій'] },
      principles: [{ id: 'p1', title: 'Не карати себе за втому', detail: 'Міні-крок краще за нуль' }],
      observations: [{ id: 'o1', text: 'Вранці фокус сильніший', status: 'pending', createdAt: '2027-01-01' }],
      visions: [
        { area: 'health', priority: true, horizon1y: 'Тонус', horizon3y: 'Енергія' },
        { area: 'health', priority: false, horizon1y: 'Дублікат', horizon3y: '' },
      ],
    });

    expect(profile.portrait.values).toEqual(['Свобода', 'Спокій']);
    expect(profile.visions).toHaveLength(1);
    expect(profile.priorityAreas).toEqual(['health']);

    const mirror = computePriorityMirror({
      priorityAreas: ['health', 'finance'],
      today: '2027-01-02',
      timezone: 'Europe/Kyiv',
      tasks: [
        { status: 'done', area: 'health', completed_at: '2027-01-01T10:00:00Z', deleted_at: null },
        { status: 'done', area: 'health', completed_at: 'not-a-date', deleted_at: null },
        { status: 'done', area: 'shop', completed_at: '2027-01-01T11:00:00Z', deleted_at: null },
      ],
      habits: [{ id: 'h1', area: 'health' }],
      habitLogs: [{ habit_id: 'h1', logged_on: '2027-01-02', tier_level: 2, value: 1 }],
      areaEvents: [],
    });

    const healthRow = mirror.find((r) => r.area === 'health')!;
    const financeRow = mirror.find((r) => r.area === 'finance')!;
    expect(healthRow.totalActions).toBe(2);
    expect(healthRow.aligned).toBe(true);
    expect(financeRow.totalActions).toBe(0);
    expect(financeRow.aligned).toBe(false);
  });
});
