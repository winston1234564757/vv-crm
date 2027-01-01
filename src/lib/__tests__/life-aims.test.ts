import { describe, expect, it } from 'vitest';
import {
  DREAM_GRADIENT_PRESETS,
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
});
