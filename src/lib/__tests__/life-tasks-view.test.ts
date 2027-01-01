import { describe, expect, it } from 'vitest';
import {
  groupTasksByProjectTree,
  groupTasksForEisenhower,
  groupTasksForKanban,
} from '@/lib/life/domain/tasks-view';
import type { LifeProjectRow, LifeTaskRow } from '@/lib/life/domain/tasks';

function makeTask(overrides: Partial<LifeTaskRow>): LifeTaskRow {
  return {
    id: 't-1',
    user_id: 'u-1',
    project_id: null,
    parent_task_id: null,
    title: 'Задача',
    notes: null,
    status: 'todo',
    priority: 1,
    due_date: null,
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
  };
}

function makeProject(id: string, name: string): LifeProjectRow {
  return {
    id,
    user_id: 'u-1',
    name,
    color: '#1646CB',
    sort_order: 0,
    archived_at: null,
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    deleted_at: null,
  };
}

describe('tasks-view F3 domain helpers', () => {
  it('groups open root tasks into 4 Kanban columns respecting waiting_on and blockers', () => {
    const today = '2027-01-01';
    const tasks = [
      makeTask({ id: 'overdue', due_date: '2026-12-30' }),
      makeTask({ id: 'today', due_date: '2027-01-01' }),
      makeTask({ id: 'future', due_date: '2027-01-05' }),
      makeTask({ id: 'nodate', due_date: null }),
      makeTask({ id: 'waiting', due_date: '2027-01-01', waiting_on: 'Постачальник' }),
      makeTask({ id: 'blocked', due_date: '2027-01-01', depends_on_task_id: 'overdue' }),
      makeTask({ id: 'sub', parent_task_id: 'today' }),
    ];

    const cols = groupTasksForKanban(tasks, today);
    expect(cols.todayUrgent.map((t) => t.id)).toEqual(['overdue', 'today']);
    expect(cols.scheduled.map((t) => t.id)).toEqual(['future']);
    expect(cols.backlog.map((t) => t.id)).toEqual(['nodate']);
    expect(cols.waitingBlocked.map((t) => t.id)).toEqual(['waiting', 'blocked']);
  });

  it('classifies open root tasks into 4 Eisenhower quadrants including quick between-clients tasks', () => {
    const today = '2027-01-01';
    const tasks = [
      makeTask({ id: 'urgent-imp', priority: 3, due_date: '2027-01-01' }),
      makeTask({ id: 'imp-later', priority: 3, due_date: '2027-01-10' }),
      makeTask({ id: 'quick', priority: 1, estimated_minutes: 10, interruptible: true }),
      makeTask({ id: 'later', priority: 0, due_date: null }),
    ];

    const matrix = groupTasksForEisenhower(tasks, today);
    expect(matrix.doNow.map((t) => t.id)).toEqual(['urgent-imp']);
    expect(matrix.schedule.map((t) => t.id)).toEqual(['imp-later']);
    expect(matrix.quickWins.map((t) => t.id)).toEqual(['quick']);
    expect(matrix.later.map((t) => t.id)).toEqual(['later']);
  });

  it('builds project tree with subtask counts and standalone bucket', () => {
    const projects = [makeProject('p1', 'МобіМаркет')];
    const tasks = [
      makeTask({ id: 't1', project_id: 'p1', status: 'done' }),
      makeTask({ id: 't2', project_id: 'p1', status: 'todo' }),
      makeTask({ id: 't2-sub', project_id: 'p1', parent_task_id: 't2', status: 'todo' }),
      makeTask({ id: 't3', project_id: null, status: 'todo' }),
    ];

    const tree = groupTasksByProjectTree(tasks, projects);
    expect(tree).toHaveLength(2);
    expect(tree[0].project?.id).toBe('p1');
    expect(tree[0].doneCount).toBe(1);
    expect(tree[0].totalCount).toBe(2);
    expect(tree[0].tasks.find((n) => n.task.id === 't2')?.subtasks).toHaveLength(1);
    expect(tree[1].project).toBeNull();
    expect(tree[1].tasks).toHaveLength(1);
  });
});
