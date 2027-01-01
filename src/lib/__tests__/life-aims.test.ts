import { describe, expect, it } from 'vitest';
import {
  DREAM_GRADIENT_PRESETS,
  computeAimHabitBadges,
  computeAimProgressMap,
  buildYearTree,
  type LifeAimRow,
} from '@/lib/life/domain/aims';

const aim = (overrides: Partial<LifeAimRow>): LifeAimRow => ({
  id: 'a-1',
  user_id: 'u-1',
  kind: 'goal',
  parent_id: null,
  title: 'Ціль',
  description: '',
  motivation: '',
  area: 'personal',
  horizon_years: 1,
  cover_preset: 'cobalt-depth',
  cover_url: null,
  target_date: null,
  target_value: null,
  current_value: 0,
  unit: '',
  estimated_cost_minor: null,
  sinking_fund_id: null,
  sort_order: 0,
  done_at: null,
  archived_at: null,
  created_at: '2027-01-01T00:00:00Z',
  updated_at: '2027-01-01T00:00:00Z',
  deleted_at: null,
  ...overrides,
});

describe('life aims domain (Q&A 28.5, 92.1–92.2)', () => {
  it('provides 12 curated OKLCH gradient presets with safe contrast metadata', () => {
    expect(DREAM_GRADIENT_PRESETS.length).toBe(12);
    expect(new Set(DREAM_GRADIENT_PRESETS.map((p) => p.id)).size).toBe(12);
    for (const preset of DREAM_GRADIENT_PRESETS) {
      expect(preset.gradient).toContain('oklch(');
      expect(preset.label.length).toBeGreaterThan(2);
    }
  });

  it('computes independent goal progress when one project is linked to two goals without double-counting tasks', () => {
    const dream = aim({ id: 'd-1', kind: 'dream', title: 'Фінансова свобода', horizon_years: 3 });
    const goalNumeric = aim({ id: 'g-1', kind: 'goal', parent_id: 'd-1', title: 'Погасити борги', target_value: 100_000, current_value: 40_000, unit: '₴' });
    const goalTaskBased = aim({ id: 'g-2', kind: 'goal', parent_id: 'd-1', title: 'Налагодити закупівлі' });

    const links = [
      { aim_id: 'g-1', project_id: 'p-shared' },
      { aim_id: 'g-2', project_id: 'p-shared' },
    ];
    const tasks = [
      { id: 't-1', project_id: 'p-shared', parent_task_id: null, status: 'done' as const },
      { id: 't-2', project_id: 'p-shared', parent_task_id: null, status: 'todo' as const },
    ];

    const progress = computeAimProgressMap([dream, goalNumeric, goalTaskBased], links, tasks);

    expect(progress['g-1']).toBe(40); // uses its own numeric metric
    expect(progress['g-2']).toBe(50); // 1 of 2 root tasks done
    expect(progress['d-1']).toBe(45); // average of child goals (40 + 50) / 2
  });

  it('builds a clean year tree grouping goals under dreams plus standalone goals and orphan projects', () => {
    const dream = aim({ id: 'd-1', kind: 'dream', title: 'Мережа магазинів', horizon_years: 5 });
    const goalChild = aim({ id: 'g-1', kind: 'goal', parent_id: 'd-1', title: 'Запустити сайт' });
    const goalSolo = aim({ id: 'g-2', kind: 'goal', parent_id: null, title: 'Тонус тіла' });

    const tree = buildYearTree(
      [dream, goalChild, goalSolo],
      [{ aim_id: 'g-1', project_id: 'p-1' }],
      [
        { id: 'p-1', name: 'Інтернет-магазин', archived_at: null },
        { id: 'p-solo', name: 'Ремонт полиць', archived_at: null },
      ],
    );

    expect(tree.dreams).toHaveLength(1);
    expect(tree.dreams[0].goals[0].projects.map((p) => p.id)).toEqual(['p-1']);
    expect(tree.standaloneGoals.map((g) => g.aim.id)).toEqual(['g-2']);
    expect(tree.standaloneProjects.map((p) => p.id)).toEqual(['p-solo']);
  });

  it('tracks direct Tier 1 Goal tasks via aim_id and deduplicates tasks linked to both aim_id and a project (Review Focus #5)', () => {
    const goalMonth = aim({
      id: 'g-month',
      kind: 'goal',
      title: 'Ціль-місяць',
      complexity_tier: 1,
      sprint_weeks: 4,
    });
    const goalMixed = aim({
      id: 'g-mixed',
      kind: 'goal',
      title: 'Спринт із проєктом і прямою задачею',
      complexity_tier: 2,
      sprint_weeks: 12,
    });

    const links = [{ aim_id: 'g-mixed', project_id: 'p-1' }];
    const tasks = [
      // Direct tasks on Tier 1 goal (no project)
      { id: 't-direct-1', project_id: null, aim_id: 'g-month', parent_task_id: null, status: 'done' as const },
      { id: 't-direct-2', project_id: null, aim_id: 'g-month', parent_task_id: null, status: 'todo' as const },
      // Task linked BOTH directly via aim_id AND indirectly via project_id -> must be counted ONCE
      { id: 't-both', project_id: 'p-1', aim_id: 'g-mixed', parent_task_id: null, status: 'done' as const },
      { id: 't-proj-only', project_id: 'p-1', aim_id: null, parent_task_id: null, status: 'todo' as const },
    ];

    const progress = computeAimProgressMap([goalMonth, goalMixed], links, tasks);
    expect(progress['g-month']).toBe(50);
    // 1 done out of 2 unique tasks -> 50% (would be 67% if t-both were double-counted!)
    expect(progress['g-mixed']).toBe(50);
  });

  it('builds display-only consistency badges for habits linked to goals without altering progress %', () => {
    const badges = computeAimHabitBadges(
      [
        {
          id: 'h-1',
          title: 'Тренування',
          linked_aim_id: 'g-1',
          weekly_target: 3,
          target_value: null,
        },
        {
          id: 'h-2',
          title: 'Без цілі',
          linked_aim_id: null,
          weekly_target: 7,
          target_value: null,
        },
      ],
      [
        { habit_id: 'h-1', logged_on: '2027-01-01', tier_level: 2, value: 1 },
        { habit_id: 'h-1', logged_on: '2026-12-30', tier_level: 1, value: 1 },
      ],
      '2027-01-01',
    );

    expect(badges.get('g-1')).toEqual([
      {
        habitId: 'h-1',
        title: 'Тренування',
        streakCount: 0,
        streakUnit: 'weeks',
        weekDone: 2,
        weeklyTarget: 3,
      },
    ]);
    expect(badges.size).toBe(1);
  });
});
