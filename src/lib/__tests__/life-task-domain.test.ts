import { describe, expect, it } from 'vitest';
import { groupTodayTasks, sortTasksForList, type LifeTaskRow } from '@/lib/life/domain/tasks';

function task(overrides: Partial<LifeTaskRow> = {}): LifeTaskRow {
  return {
    id: '00000000-0000-4000-8000-000000000000',
    user_id: 'u1',
    project_id: null,
    parent_task_id: null,
    title: 'Задача',
    notes: null,
    status: 'todo',
    priority: 0,
    due_date: null,
    remind_at: null,
    scheduled_start: null,
    scheduled_end: null,
    recurrence_rule: null,
    recurrence_series_id: null,
    recurrence_anchor_date: null,
    completed_at: null,
    sort_order: 0,
    created_at: '2026-12-26T10:00:00.000Z',
    updated_at: '2026-12-26T10:00:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

describe('sortTasksForList', () => {
  it('orders by status, due_date asc null last, priority desc, sort_order asc, created_at asc', () => {
    const input = [
      task({ id: 'c', title: 'cancelled', status: 'cancelled', priority: 3 }),
      task({ id: 'd', title: 'done', status: 'done' }),
      task({ id: 'n', title: 'todo-no-date', due_date: null, priority: 3, sort_order: 1 }),
      task({ id: 'l', title: 'todo-later', due_date: '2026-12-27', priority: 3 }),
      task({ id: 'tl', title: 'today-low', due_date: '2026-12-26', priority: 1 }),
      task({ id: 'th2', title: 'today-high-sort2', due_date: '2026-12-26', priority: 2, sort_order: 2 }),
      task({ id: 'th1', title: 'today-high-sort1', due_date: '2026-12-26', priority: 2, sort_order: 1 }),
      task({
        id: 'th0',
        title: 'today-high-sort1-earlier',
        due_date: '2026-12-26',
        priority: 2,
        sort_order: 1,
        created_at: '2026-12-26T09:00:00.000Z',
      }),
    ];

    expect(sortTasksForList(input).map((item) => item.id)).toEqual([
      'th0',
      'th1',
      'th2',
      'tl',
      'l',
      'n',
      'd',
      'c',
    ]);
    // Does not mutate the input array.
    expect(input[0]?.id).toBe('c');
  });
});

describe('groupTodayTasks', () => {
  it('groups todo tasks into overdue/due/no_date, skips future and non-todo, and sorts each group', () => {
    const date = '2026-12-26';
    const tasks = [
      task({ id: 'overdue-a', due_date: '2026-12-24', priority: 2 }),
      task({ id: 'overdue-b', due_date: '2026-12-25', priority: 2 }),
      task({ id: 'overdue-c', due_date: '2026-12-25', priority: 1 }),
      task({ id: 'due-f', due_date: date, priority: 2, scheduled_start: '2026-12-26T15:00:00.000Z' }),
      task({ id: 'due-g', due_date: date, priority: 2, scheduled_start: '2026-12-26T09:00:00.000Z' }),
      task({ id: 'due-d', due_date: date, priority: 1, scheduled_start: '2026-12-26T12:00:00.000Z' }),
      task({ id: 'due-e', due_date: date, priority: 1, scheduled_start: null }),
      task({ id: 'nodate-h', due_date: null, priority: 3, sort_order: 2 }),
      task({ id: 'nodate-i', due_date: null, priority: 3, sort_order: 1 }),
      task({ id: 'future', due_date: '2026-12-27', priority: 3 }),
      task({ id: 'done', status: 'done', due_date: date, priority: 3 }),
      task({ id: 'cancelled', status: 'cancelled', due_date: null, priority: 3 }),
    ];

    const grouped = groupTodayTasks(tasks, date);
    expect(grouped.tasks_overdue.map((item) => item.id)).toEqual(['overdue-a', 'overdue-b', 'overdue-c']);
    expect(grouped.tasks_due.map((item) => item.id)).toEqual(['due-g', 'due-f', 'due-d', 'due-e']);
    expect(grouped.tasks_no_date.map((item) => item.id)).toEqual(['nodate-i', 'nodate-h']);
  });
});
