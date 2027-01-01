import { describe, expect, it } from 'vitest';
import {
  BUILTIN_SMART_COLLECTIONS,
  filterTasksByCollection,
  type TaskCollectionFilter,
} from '@/lib/life/domain/task-collections';
import type { LifeTaskRow } from '@/lib/life/domain/tasks';

const makeTask = (overrides: Partial<LifeTaskRow>): LifeTaskRow => ({
  id: 't-1',
  user_id: 'u-1',
  project_id: null,
  parent_task_id: null,
  title: 'Задача',
  notes: null,
  status: 'todo',
  priority: 1,
  due_date: '2027-01-01',
  remind_at: null,
  scheduled_start: null,
  scheduled_end: null,
  recurrence_rule: null,
  recurrence_series_id: null,
  recurrence_anchor_date: null,
  completed_at: null,
  sort_order: 0,
  estimated_minutes: null,
  interruptible: false,
  area: null,
  energy_level: null,
  waiting_on: null,
  depends_on_task_id: null,
  created_at: '2027-01-01T08:00:00Z',
  updated_at: '2027-01-01T08:00:00Z',
  deleted_at: null,
  ...overrides,
});

describe('smart task collections (Q&A 28.6 acceptance criteria)', () => {
  it('enforces "Між клієнтами": <=20 min, interruptible, not waiting, not blocked, null duration excluded (Review I13)', () => {
    const betweenClients = BUILTIN_SMART_COLLECTIONS.find((c) => c.id === 'between-clients');
    expect(betweenClients).toBeDefined();

    const blocker = makeTask({ id: 'blocker', status: 'todo' });
    const tasks: LifeTaskRow[] = [
      blocker,
      makeTask({ id: 'ok-10', title: 'Оновити цінник', estimated_minutes: 10, interruptible: true }),
      makeTask({ id: 'ok-20', title: 'Ревізія кабелів', estimated_minutes: 20, interruptible: true }),
      makeTask({ id: 'too-long-25', title: 'Велике замовлення', estimated_minutes: 25, interruptible: true }),
      makeTask({ id: 'no-estimate', title: 'Без оцінки часу', estimated_minutes: null, interruptible: true }),
      makeTask({ id: 'not-interruptible', title: 'Пайка шлейфа', estimated_minutes: 10, interruptible: false }),
      makeTask({ id: 'waiting', title: 'Чекаю накладну', estimated_minutes: 5, interruptible: true, waiting_on: 'Постачальник' }),
      makeTask({ id: 'blocked', title: 'Після блокера', estimated_minutes: 5, interruptible: true, depends_on_task_id: 'blocker' }),
    ];

    const matched = filterTasksByCollection(tasks, betweenClients!.filters, { today: '2027-01-01' });
    expect(matched.map((t) => t.id)).toEqual(['ok-10', 'ok-20']);
  });

  it('supports custom filters by area, energy level, waiting status, and priority', () => {
    const filter: TaskCollectionFilter = {
      status: 'todo',
      area: 'shop',
      maxEnergy: 1,
      minPriority: 2,
    };
    const tasks = [
      makeTask({ id: 'match', area: 'shop', energy_level: 1, priority: 2 }),
      makeTask({ id: 'high-energy', area: 'shop', energy_level: 3, priority: 3 }),
      makeTask({ id: 'wrong-area', area: 'home', energy_level: 1, priority: 3 }),
    ];
    expect(filterTasksByCollection(tasks, filter, { today: '2027-01-01' }).map((t) => t.id)).toEqual(['match']);
  });
});
