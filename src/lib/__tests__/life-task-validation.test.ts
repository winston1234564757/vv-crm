import { describe, expect, it } from 'vitest';
import {
  idSchema,
  projectCreateSchema,
  projectUpdateSchema,
  recurrenceRuleSchema,
  taskCreateSchema,
  taskQuerySchema,
  taskStatusSchema,
  taskUpdateSchema,
} from '@/lib/life/validation/tasks';

const TASK_ID = '11111111-1111-4111-8111-111111111111';
const PROJECT_ID = '22222222-2222-4222-8222-222222222222';
const PARENT_ID = '33333333-3333-4333-8333-333333333333';
const ISO_Z = '2026-12-26T10:00:00.000Z';
const ISO_OFFSET = '2026-12-26T10:00:00+02:00';
const ISO_LATER = '2026-12-26T12:00:00.000Z';
const ISO_EARLIER = '2026-12-26T07:00:00.000Z';

describe('idSchema', () => {
  it('accepts uuid and rejects non-uuid', () => {
    expect(idSchema.safeParse(TASK_ID).success).toBe(true);
    expect(idSchema.safeParse('not-a-uuid').success).toBe(false);
    expect(idSchema.safeParse('').success).toBe(false);
  });
});

describe('projectCreateSchema', () => {
  it('parses minimal project and trims name', () => {
    const parsed = projectCreateSchema.parse({ id: PROJECT_ID, name: '  Дім  ' });
    expect(parsed).toEqual({ id: PROJECT_ID, name: 'Дім' });
  });

  it('requires valid id and non-empty name up to 200 chars', () => {
    expect(projectCreateSchema.safeParse({ name: 'Дім' }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: 'bad', name: 'Дім' }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: '' }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: '   ' }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'a'.repeat(200) }).success).toBe(true);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'a'.repeat(201) }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID }).success).toBe(false);
  });

  it('accepts nullable/optional color and integer sort_order', () => {
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Дім', color: null }).success).toBe(true);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Дім', color: '#1338BE' }).success).toBe(true);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Дім', color: undefined }).success).toBe(true);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Дім', sort_order: 3 }).success).toBe(true);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Дім', sort_order: 1.5 }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Дім', sort_order: '3' }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Дім', color: 42 }).success).toBe(false);
  });

  it('validates complexity_tier and area on project create and update', () => {
    const created = projectCreateSchema.parse({
      id: PROJECT_ID,
      name: 'Магазин',
      complexity_tier: 1,
      area: 'shop',
    });
    expect(created).toEqual({ id: PROJECT_ID, name: 'Магазин', complexity_tier: 1, area: 'shop' });
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Магазин', complexity_tier: 4 }).success).toBe(false);
    expect(projectCreateSchema.safeParse({ id: PROJECT_ID, name: 'Магазин', area: 'invalid_area' }).success).toBe(false);
    expect(projectUpdateSchema.parse({ complexity_tier: 3, area: null })).toEqual({
      complexity_tier: 3,
      area: null,
    });
  });
});

describe('projectUpdateSchema', () => {
  it('accepts any non-empty subset of editable fields', () => {
    expect(projectUpdateSchema.safeParse({ name: '  Дім  ' }).success).toBe(true);
    expect(projectUpdateSchema.parse({ name: '  Дім  ' }).name).toBe('Дім');
    expect(projectUpdateSchema.safeParse({ archived: true }).success).toBe(true);
    expect(projectUpdateSchema.safeParse({ archived: false }).success).toBe(true);
    expect(projectUpdateSchema.safeParse({ color: null }).success).toBe(true);
    expect(projectUpdateSchema.safeParse({ sort_order: 2 }).success).toBe(true);
  });

  it('rejects empty and unknown-only payloads and strips unknown keys', () => {
    expect(projectUpdateSchema.safeParse({}).success).toBe(false);
    expect(projectUpdateSchema.safeParse({ unknown: true }).success).toBe(false);
    expect(projectUpdateSchema.safeParse({ name: undefined }).success).toBe(false);
    const parsed = projectUpdateSchema.parse({ name: 'Дім', archived_at: '2026-12-26T10:00:00.000Z' });
    expect(parsed).toEqual({ name: 'Дім' });
    expect('archived_at' in parsed).toBe(false);
  });

  it('rejects invalid field values', () => {
    expect(projectUpdateSchema.safeParse({ name: '' }).success).toBe(false);
    expect(projectUpdateSchema.safeParse({ name: '   ' }).success).toBe(false);
    expect(projectUpdateSchema.safeParse({ name: 'a'.repeat(201) }).success).toBe(false);
    expect(projectUpdateSchema.safeParse({ archived: 'true' }).success).toBe(false);
    expect(projectUpdateSchema.safeParse({ sort_order: 1.2 }).success).toBe(false);
  });
});

describe('taskStatusSchema and recurrenceRuleSchema', () => {
  it('validates task statuses', () => {
    expect(taskStatusSchema.safeParse('todo').success).toBe(true);
    expect(taskStatusSchema.safeParse('done').success).toBe(true);
    expect(taskStatusSchema.safeParse('cancelled').success).toBe(true);
    expect(taskStatusSchema.safeParse('archived').success).toBe(false);
  });

  it('validates recurrence rule shape', () => {
    expect(recurrenceRuleSchema.safeParse({ freq: 'daily', interval: 1 }).success).toBe(true);
    expect(recurrenceRuleSchema.safeParse({ freq: 'yearly', interval: 99 }).success).toBe(true);
    expect(recurrenceRuleSchema.safeParse({ freq: 'weekly', interval: 0 }).success).toBe(false);
    expect(recurrenceRuleSchema.safeParse({ freq: 'monthly', interval: 100 }).success).toBe(false);
    expect(recurrenceRuleSchema.safeParse({ freq: 'monthly', interval: 1.5 }).success).toBe(false);
    expect(recurrenceRuleSchema.safeParse({ freq: 'hourly', interval: 1 }).success).toBe(false);
    expect(recurrenceRuleSchema.safeParse({ freq: 'daily' }).success).toBe(false);
    expect(recurrenceRuleSchema.safeParse({ freq: 'daily', interval: 1, extra: true }).success).toBe(false);
  });
});

describe('taskCreateSchema', () => {
  it('parses minimal payload and trims title without injecting defaults', () => {
    const parsed = taskCreateSchema.parse({ id: TASK_ID, title: '  Купити хліб  ' });
    expect(parsed).toEqual({ id: TASK_ID, title: 'Купити хліб' });
    expect('priority' in parsed).toBe(false);
    expect('status' in parsed).toBe(false);
    expect('due_date' in parsed).toBe(false);
  });

  it('rejects missing id, bad id and invalid titles', () => {
    expect(taskCreateSchema.safeParse({ title: 'Задача' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: 'bad', title: 'Задача' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: '' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: '   ' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'a'.repeat(500) }).success).toBe(true);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'a'.repeat(501) }).success).toBe(false);
  });

  it('validates priority, due_date, uuid references and notes', () => {
    for (const priority of [0, 1, 2, 3]) {
      expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', priority }).success).toBe(true);
    }
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', priority: -1 }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', priority: 4 }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', priority: 1.5 }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', priority: '2' }).success).toBe(false);

    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', due_date: '2026-12-26' }).success).toBe(true);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', due_date: null }).success).toBe(true);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', due_date: '2026-02-30' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', due_date: '26.12.2026' }).success).toBe(false);
    expect(
      taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', due_date: '2026-12-26T00:00:00.000Z' }).success,
    ).toBe(false);

    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', project_id: PROJECT_ID }).success).toBe(true);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', project_id: null }).success).toBe(true);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', project_id: 'bad' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', parent_task_id: PARENT_ID }).success).toBe(
      true,
    );
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', parent_task_id: 'bad' }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', notes: 'Деталі' }).success).toBe(true);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', notes: null }).success).toBe(true);
  });

  it('validates complexity_tier, logged_minutes and aim_id on task create and update', () => {
    const aimId = '44444444-4444-4444-8444-444444444444';
    const created = taskCreateSchema.parse({
      id: TASK_ID,
      title: 'Велика 4-годинна задача',
      complexity_tier: 3,
      estimated_minutes: 240,
      logged_minutes: 60,
      aim_id: aimId,
    });
    expect(created).toEqual({
      id: TASK_ID,
      title: 'Велика 4-годинна задача',
      complexity_tier: 3,
      estimated_minutes: 240,
      logged_minutes: 60,
      aim_id: aimId,
    });
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', complexity_tier: 4 }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', logged_minutes: -1 }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', logged_minutes: 20000 }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ id: TASK_ID, title: 'Задача', aim_id: 'bad' }).success).toBe(false);
    expect(taskUpdateSchema.parse({ complexity_tier: 1, logged_minutes: 90, aim_id: null })).toEqual({
      complexity_tier: 1,
      logged_minutes: 90,
      aim_id: null,
    });
  });

  it('validates ISO datetimes with offset or Z', () => {
    const base = { id: TASK_ID, title: 'Задача' };
    const companion = (field: 'remind_at' | 'scheduled_start' | 'scheduled_end') => {
      if (field === 'scheduled_start') return { scheduled_end: ISO_LATER };
      if (field === 'scheduled_end') return { scheduled_start: ISO_EARLIER };
      return {};
    };

    for (const field of ['remind_at', 'scheduled_start', 'scheduled_end'] as const) {
      const extra = companion(field);
      expect(taskCreateSchema.safeParse({ ...base, ...extra, [field]: ISO_Z }).success).toBe(true);
      expect(taskCreateSchema.safeParse({ ...base, ...extra, [field]: ISO_OFFSET }).success).toBe(true);
      expect(taskCreateSchema.safeParse({ ...base, ...extra, [field]: null }).success).toBe(
        field === 'remind_at',
      );
      expect(
        taskCreateSchema.safeParse({ ...base, ...extra, [field]: '2026-12-26T10:00:00' }).success,
      ).toBe(false);
      expect(taskCreateSchema.safeParse({ ...base, ...extra, [field]: '2026-12-26' }).success).toBe(false);
      expect(taskCreateSchema.safeParse({ ...base, ...extra, [field]: 'not-a-date' }).success).toBe(false);
    }
  });

  it('validates recurrence rule with due_date requirement', () => {
    const base = { id: TASK_ID, title: 'Задача' };
    expect(
      taskCreateSchema.safeParse({
        ...base,
        due_date: '2026-12-26',
        recurrence_rule: { freq: 'weekly', interval: 2 },
      }).success,
    ).toBe(true);
    expect(taskCreateSchema.safeParse({ ...base, recurrence_rule: null }).success).toBe(true);
    expect(
      taskCreateSchema.safeParse({ ...base, recurrence_rule: { freq: 'weekly', interval: 2 } }).success,
    ).toBe(false);
    expect(
      taskCreateSchema.safeParse({
        ...base,
        due_date: null,
        recurrence_rule: { freq: 'daily', interval: 1 },
      }).success,
    ).toBe(false);
    expect(
      taskCreateSchema.safeParse({
        ...base,
        due_date: '2026-12-26',
        recurrence_rule: { freq: 'weekly', interval: 0 },
      }).success,
    ).toBe(false);
  });

  it('validates scheduled time block pair and ordering', () => {
    const base = { id: TASK_ID, title: 'Задача' };
    expect(taskCreateSchema.safeParse({ ...base, scheduled_start: ISO_Z }).success).toBe(false);
    expect(taskCreateSchema.safeParse({ ...base, scheduled_end: ISO_LATER }).success).toBe(false);
    expect(
      taskCreateSchema.safeParse({ ...base, scheduled_start: ISO_LATER, scheduled_end: ISO_Z }).success,
    ).toBe(false);
    expect(
      taskCreateSchema.safeParse({ ...base, scheduled_start: ISO_Z, scheduled_end: ISO_Z }).success,
    ).toBe(false);
    expect(
      taskCreateSchema.safeParse({ ...base, scheduled_start: ISO_Z, scheduled_end: ISO_LATER }).success,
    ).toBe(true);
    expect(
      taskCreateSchema.safeParse({
        ...base,
        scheduled_start: '2026-12-26T10:00:00+02:00',
        scheduled_end: '2026-12-26T10:30:00+02:00',
      }).success,
    ).toBe(true);
    expect(taskCreateSchema.safeParse({ ...base, scheduled_start: null, scheduled_end: null }).success).toBe(true);
  });

  it('strips generated-only fields from create input', () => {
    const parsed = taskCreateSchema.parse({
      id: TASK_ID,
      title: 'Задача',
      recurrence_anchor_date: '2026-12-26',
      recurrence_series_id: TASK_ID,
      completed_at: ISO_Z,
      status: 'done',
    });
    expect(parsed).toEqual({ id: TASK_ID, title: 'Задача' });
  });
});

describe('taskUpdateSchema', () => {
  it('accepts any non-empty subset including nullable clears', () => {
    expect(taskUpdateSchema.safeParse({ title: 'Нова назва' }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ status: 'done' }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ status: 'cancelled' }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ recurrence_rule: null }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ due_date: null }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ scheduled_start: null, scheduled_end: null }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ scheduled_start: ISO_Z }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ scheduled_end: ISO_LATER }).success).toBe(true);
    expect(taskUpdateSchema.safeParse({ priority: 0, notes: null, project_id: null }).success).toBe(true);
  });

  it('allows non-null recurrence without due_date in PATCH', () => {
    expect(
      taskUpdateSchema.safeParse({ recurrence_rule: { freq: 'daily', interval: 1 } }).success,
    ).toBe(true);
    expect(taskUpdateSchema.safeParse({ recurrence_rule: { freq: 'daily', interval: 0 } }).success).toBe(false);
  });

  it('rejects empty and unknown-only payloads and strips unknown keys', () => {
    expect(taskUpdateSchema.safeParse({}).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ unknown: true }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ title: undefined }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ id: TASK_ID }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ completed_at: ISO_Z }).success).toBe(false);
    const parsed = taskUpdateSchema.parse({
      title: 'Задача',
      unknown: 1,
      recurrence_anchor_date: '2026-12-26',
      recurrence_series_id: TASK_ID,
      completed_at: ISO_Z,
    });
    expect(parsed).toEqual({ title: 'Задача' });
  });

  it('validates scheduled pair only when both keys are present', () => {
    expect(
      taskUpdateSchema.safeParse({ scheduled_start: ISO_Z, scheduled_end: null }).success,
    ).toBe(false);
    expect(
      taskUpdateSchema.safeParse({ scheduled_start: null, scheduled_end: ISO_LATER }).success,
    ).toBe(false);
    expect(
      taskUpdateSchema.safeParse({ scheduled_start: ISO_LATER, scheduled_end: ISO_Z }).success,
    ).toBe(false);
    expect(
      taskUpdateSchema.safeParse({ scheduled_start: ISO_Z, scheduled_end: ISO_Z }).success,
    ).toBe(false);
    expect(
      taskUpdateSchema.safeParse({ scheduled_start: ISO_Z, scheduled_end: ISO_LATER }).success,
    ).toBe(true);
    expect(
      taskUpdateSchema.safeParse({ scheduled_start: null, scheduled_end: ISO_LATER }).success,
    ).toBe(false);
  });

  it('rejects invalid field values', () => {
    expect(taskUpdateSchema.safeParse({ status: 'archived' }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ title: '' }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ title: 'a'.repeat(501) }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ priority: 4 }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ due_date: '2026-02-30' }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ remind_at: '2026-12-26T10:00:00' }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ project_id: 'bad' }).success).toBe(false);
    expect(taskUpdateSchema.safeParse({ parent_task_id: 'bad' }).success).toBe(false);
  });
});

describe('taskQuerySchema', () => {
  it('accepts empty query and valid filters', () => {
    expect(taskQuerySchema.safeParse({}).success).toBe(true);
    expect(taskQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31' }).success).toBe(true);
    expect(taskQuerySchema.safeParse({ status: 'todo' }).success).toBe(true);
    expect(taskQuerySchema.safeParse({ status: 'done' }).success).toBe(true);
    expect(taskQuerySchema.safeParse({ status: 'cancelled' }).success).toBe(true);
    expect(taskQuerySchema.safeParse({ project_id: PROJECT_ID }).success).toBe(true);
    expect(taskQuerySchema.safeParse({ parent_task_id: PARENT_ID }).success).toBe(true);
    expect(
      taskQuerySchema.safeParse({ from: '2026-12-01', to: '2026-12-31', status: 'todo', project_id: PROJECT_ID })
        .success,
    ).toBe(true);
  });

  it('rejects invalid dates, statuses and uuids', () => {
    expect(taskQuerySchema.safeParse({ from: '2026-02-30' }).success).toBe(false);
    expect(taskQuerySchema.safeParse({ to: '31.12.2026' }).success).toBe(false);
    expect(taskQuerySchema.safeParse({ to: '2026-12-31T00:00:00.000Z' }).success).toBe(false);
    expect(taskQuerySchema.safeParse({ status: 'archived' }).success).toBe(false);
    expect(taskQuerySchema.safeParse({ project_id: 'bad' }).success).toBe(false);
    expect(taskQuerySchema.safeParse({ parent_task_id: 'bad' }).success).toBe(false);
  });
});
