import { describe, expect, it } from 'vitest';
import {
  filterTemplatesForMode,
  normalizeTemplateSteps,
  STARTER_TASK_TEMPLATES,
  type LifeTaskTemplateRow,
} from '@/lib/life/domain/task-templates';
import { isMissingTaskTemplatesTableError } from '@/lib/life/services/task-templates';

describe('task-templates domain helpers', () => {
  it('provides 6-8 universal Ukrainian starter templates across all 3 tiers without private data', () => {
    expect(STARTER_TASK_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    expect(STARTER_TASK_TEMPLATES.length).toBeLessThanOrEqual(8);

    const tiers = new Set(STARTER_TASK_TEMPLATES.map((t) => t.complexity_tier));
    expect(tiers).toEqual(new Set([1, 2, 3]));

    for (const tpl of STARTER_TASK_TEMPLATES) {
      expect(tpl.title.trim().length).toBeGreaterThan(0);
      expect(tpl.estimated_minutes).toBeGreaterThanOrEqual(1);
      expect(tpl.estimated_minutes).toBeLessThanOrEqual(1440);
      expect(tpl.preferred_modes.length).toBeGreaterThan(0);
    }
  });

  it('filters and prioritizes templates for shop and heavy_shift modes', () => {
    const sample: LifeTaskTemplateRow[] = [
      {
        id: 't1',
        user_id: 'u1',
        title: 'Перевірити повідомлення',
        complexity_tier: 1,
        estimated_minutes: 5,
        interruptible: true,
        area: 'shop',
        project_id: null,
        steps: [],
        preferred_modes: ['shop', 'steady', 'heavy_shift'],
        sort_order: 2,
        archived_at: null,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
        deleted_at: null,
      },
      {
        id: 't2',
        user_id: 'u1',
        title: 'Ревізія вітрини',
        complexity_tier: 3,
        estimated_minutes: 60,
        interruptible: false,
        area: 'shop',
        project_id: null,
        steps: ['Крок 1', 'Крок 2'],
        preferred_modes: ['steady', 'deep'],
        sort_order: 0,
        archived_at: null,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
        deleted_at: null,
      },
      {
        id: 't3',
        user_id: 'u1',
        title: 'Відкриття зміни',
        complexity_tier: 2,
        estimated_minutes: 15,
        interruptible: false,
        area: 'shop',
        project_id: null,
        steps: ['Каса', 'Світло'],
        preferred_modes: ['shop', 'steady'],
        sort_order: 1,
        archived_at: null,
        created_at: '2027-01-01T00:00:00Z',
        updated_at: '2027-01-01T00:00:00Z',
        deleted_at: null,
      },
    ];

    expect(filterTemplatesForMode(sample, 'shop').map((t) => t.id)).toEqual(['t1', 't3']);
    expect(filterTemplatesForMode(sample, 'heavy_shift').map((t) => t.id)).toEqual(['t1']);
    expect(filterTemplatesForMode(sample, 'rest')).toEqual([]);
  });

  it('normalizes multiline step strings cleanly with trimming and bounds', () => {
    expect(normalizeTemplateSteps('  Крок 1 \n\n  Крок 2  \r\n')).toEqual(['Крок 1', 'Крок 2']);
    expect(normalizeTemplateSteps('')).toEqual([]);
    const tooMany = Array.from({ length: 40 }, (_, i) => `Крок ${i + 1}`).join('\n');
    expect(normalizeTemplateSteps(tooMany)).toHaveLength(30);
  });

  it('matches only genuine missing-table Postgres codes in isMissingTaskTemplatesTableError (Review I6)', () => {
    expect(isMissingTaskTemplatesTableError({ code: '42P01', message: 'relation does not exist' })).toBe(true);
    expect(isMissingTaskTemplatesTableError({ code: 'PGRST205', message: 'not found in schema cache' })).toBe(true);
    expect(
      isMissingTaskTemplatesTableError({
        code: '23514',
        message: 'new row for relation "life_task_templates" violates check constraint',
      }),
    ).toBe(false);
    expect(
      isMissingTaskTemplatesTableError({
        code: '42501',
        message: 'permission denied for table life_task_templates',
      }),
    ).toBe(false);
  });
});
