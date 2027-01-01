import { describe, expect, it } from 'vitest';
import { taskCreateSchema, taskUpdateSchema } from '@/lib/life/validation/tasks';
import { aimCreateSchema, mapLegacyPlanItemsToAims } from '@/lib/life/services/aims';
import { habitCreateSchema } from '@/lib/life/services/habits';
import { taskCollectionCreateSchema } from '@/lib/life/services/task-collections';
import { buildNextRecurringTaskRow } from '@/lib/life/services/tasks';
import type { LifeTaskRow } from '@/lib/life/domain/tasks';

describe('V2 task validation fields', () => {
  const validId = '11111111-1111-4111-8111-111111111111';
  const depId = '22222222-2222-4222-8222-222222222222';

  it('accepts valid V2 fields on create and update', () => {
    const created = taskCreateSchema.parse({
      id: validId,
      title: 'Оновити вітрину',
      estimated_minutes: 10,
      interruptible: true,
      area: 'shop',
      energy_level: 1,
      waiting_on: null,
      depends_on_task_id: depId,
    });
    expect(created.estimated_minutes).toBe(10);
    expect(created.interruptible).toBe(true);
    expect(created.area).toBe('shop');

    const updated = taskUpdateSchema.parse({
      waiting_on: 'Постачальник надішле прайс',
      energy_level: 2,
    });
    expect(updated.waiting_on).toBe('Постачальник надішле прайс');
  });

  it('rejects out-of-range estimated_minutes and invalid energy_level', () => {
    expect(
      taskCreateSchema.safeParse({ id: validId, title: 'Тест', estimated_minutes: 0 }).success,
    ).toBe(false);
    expect(
      taskCreateSchema.safeParse({ id: validId, title: 'Тест', energy_level: 4 }).success,
    ).toBe(false);
  });
});

describe('mapLegacyPlanItemsToAims fallback', () => {
  it('maps legacy life_plans items into normalized LifeAimRow and AimProjectLink arrays', () => {
    const { aims, links } = mapLegacyPlanItemsToAims('u-1', [
      {
        id: 'd-1',
        kind: 'dream',
        title: 'Свобода від боргів',
        parent: '',
        area: 'finance',
        horizon: '3',
        projects: ['p-1'],
        done: false,
        note: 'Спокій і подушка',
      },
      {
        id: 'g-1',
        kind: 'goal',
        title: 'Закрити кредитну карту',
        parent: 'd-1',
        area: 'finance',
        horizon: '1',
        projects: ['p-1', 'p-2'],
        done: false,
        note: '',
      },
    ]);

    expect(aims).toHaveLength(2);
    expect(aims[0].kind).toBe('dream');
    expect(aims[0].horizon_years).toBe(3);
    expect(aims[0].cover_preset).toBe('cobalt-depth');
    expect(aims[1].parent_id).toBe('d-1');
    expect(links).toEqual([
      { aim_id: 'd-1', project_id: 'p-1' },
      { aim_id: 'g-1', project_id: 'p-1' },
      { aim_id: 'g-1', project_id: 'p-2' },
    ]);
  });

  it('infers distinct sphere themes and gradient presets from synthetic Ukrainian titles when legacy items lack area', () => {
    const { aims } = mapLegacyPlanItemsToAims('u-1', [
      { id: 'd-debt', kind: 'dream', title: 'Сформувати фінансову подушку' },
      { id: 'd-car', kind: 'dream', title: 'Оновити авто в гаражі' },
      { id: 'g-income', kind: 'goal', title: 'Стабільний щомісячний дохід у грн' },
      { id: 'g-body', kind: 'goal', title: 'Повернути фізичну форму і спорт' },
    ]);

    expect(aims.map((a) => a.area)).toEqual(['finance', 'car', 'finance', 'health']);
    expect(aims[0].cover_preset).toBe('cobalt-depth');
    expect(aims[1].cover_preset).toBe('ocean-slate');
  });

  it('enforces live SQL CHECK constraints on aims, habits, and task collections', () => {
    expect(aimCreateSchema.safeParse({ kind: 'goal', title: 'a'.repeat(151) }).success).toBe(false);
    expect(aimCreateSchema.safeParse({ kind: 'goal', title: 'Тест', area: 'unknown' }).success).toBe(false);
    expect(
      aimCreateSchema.safeParse({ kind: 'goal', title: 'Тест', cover_url: 'javascript:alert(1)' }).success,
    ).toBe(false);
    expect(
      aimCreateSchema.safeParse({
        kind: 'goal',
        title: 'Ціль року',
        area: 'finance',
        cover_url: 'https://example.com/cover.png',
      }).success,
    ).toBe(true);

    expect(taskCollectionCreateSchema.safeParse({ name: 'a'.repeat(61), filters: {} }).success).toBe(false);
    expect(
      taskCollectionCreateSchema.safeParse({
        name: 'Швидкі',
        filters: { interruptible: true, query: 'вітрина' },
      }).success,
    ).toBe(true);

    expect(
      habitCreateSchema.safeParse({ title: 'Вода 2 л', kind: 'boolean', area: 'health', target_value: 7 }).success,
    ).toBe(true);
  });

  it('preserves V2 complexity_tier, aim_id, duration, interruptible and area on next recurring task while resetting logged_minutes (Review Recurring)', () => {
    const completed: LifeTaskRow = {
      id: 't-prev',
      user_id: 'u-1',
      project_id: 'p-1',
      parent_task_id: null,
      title: 'Ревізія складу',
      notes: 'Перевірити залишки',
      status: 'done',
      priority: 2,
      due_date: '2027-01-01',
      remind_at: null,
      scheduled_start: null,
      scheduled_end: null,
      recurrence_rule: { freq: 'weekly', interval: 1 },
      recurrence_series_id: 's-1',
      recurrence_anchor_date: '2027-01-01',
      completed_at: '2027-01-01T12:00:00Z',
      sort_order: 3,
      estimated_minutes: 240,
      interruptible: false,
      area: 'shop',
      energy_level: 3,
      waiting_on: 'Постачальник',
      depends_on_task_id: 't-dep',
      complexity_tier: 3,
      logged_minutes: 180,
      aim_id: 'a-1',
      created_at: '2026-12-20T00:00:00Z',
      updated_at: '2027-01-01T12:00:00Z',
      deleted_at: null,
    };

    const next = buildNextRecurringTaskRow({
      updated: completed,
      userId: 'u-1',
      nextDue: '2027-01-08',
      effectiveRule: { freq: 'weekly', interval: 1 },
      effectiveSeries: 's-1',
      effectiveAnchor: '2027-01-01',
      now: '2027-01-01T12:00:00Z',
    });

    expect(next.v2Row.complexity_tier).toBe(3);
    expect(next.v2Row.aim_id).toBe('a-1');
    expect(next.v2Row.estimated_minutes).toBe(240);
    expect(next.v2Row.interruptible).toBe(false);
    expect(next.v2Row.area).toBe('shop');
    expect(next.v2Row.energy_level).toBe(3);
    expect(next.v2Row.logged_minutes).toBe(0);
    expect(next.v2Row.waiting_on).toBeNull();
  });
});
