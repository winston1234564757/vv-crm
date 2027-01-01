import type { RecurrenceRule } from './recurrence';
import type { ProjectPassport } from './project-passport';
import type { PostponementReason } from './postponement';

export type LifeTaskStatus = 'todo' | 'done' | 'cancelled';

export type LifeTaskRow = {
  id: string;
  user_id: string;
  project_id: string | null;
  parent_task_id: string | null;
  title: string;
  notes: string | null;
  status: LifeTaskStatus;
  priority: number;
  due_date: string | null;
  postponement_count?: number;
  postponement_reason?: PostponementReason | null;
  remind_at: string | null;
  scheduled_start: string | null;
  scheduled_end: string | null;
  recurrence_rule: RecurrenceRule | null;
  recurrence_series_id: string | null;
  recurrence_anchor_date: string | null;
  completed_at: string | null;
  sort_order: number;
  estimated_minutes?: number | null;
  interruptible?: boolean;
  area?: string | null;
  energy_level?: 1 | 2 | 3 | null;
  waiting_on?: string | null;
  depends_on_task_id?: string | null;
  complexity_tier?: 1 | 2 | 3;
  logged_minutes?: number;
  aim_id?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeProjectRow = {
  id: string;
  user_id: string;
  name: string;
  passport?: ProjectPassport | null;
  color: string | null;
  complexity_tier?: 1 | 2 | 3;
  area?: string | null;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export const TASK_COLUMNS =
  'id, user_id, project_id, parent_task_id, title, notes, status, priority, due_date, remind_at, scheduled_start, scheduled_end, recurrence_rule, recurrence_series_id, recurrence_anchor_date, completed_at, sort_order, created_at, updated_at, deleted_at, postponement_count, postponement_reason';

export const TASK_V2_COLUMNS =
  `${TASK_COLUMNS}, estimated_minutes, interruptible, area, energy_level, waiting_on, depends_on_task_id, complexity_tier, logged_minutes, aim_id`;

export const PROJECT_COLUMNS =
  'id, user_id, name, color, sort_order, archived_at, created_at, updated_at, deleted_at, passport';

export const PROJECT_V2_COLUMNS =
  `${PROJECT_COLUMNS}, complexity_tier, area`;

const STATUS_ORDER: Record<LifeTaskStatus, number> = { todo: 0, done: 1, cancelled: 2 };

function compareStrings(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareNullableAsc(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return compareStrings(a, b);
}

/** todo -> done -> cancelled, then due_date asc (null last), priority desc, sort_order asc, created_at asc. */
export function sortTasksForList<
  T extends Pick<LifeTaskRow, 'status' | 'due_date' | 'priority' | 'sort_order' | 'created_at'>,
>(tasks: T[]): T[] {
  return [...tasks].sort((a, b) => {
    const statusDiff = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
    if (statusDiff !== 0) return statusDiff;
    const dueDiff = compareNullableAsc(a.due_date, b.due_date);
    if (dueDiff !== 0) return dueDiff;
    const priorityDiff = b.priority - a.priority;
    if (priorityDiff !== 0) return priorityDiff;
    const orderDiff = a.sort_order - b.sort_order;
    if (orderDiff !== 0) return orderDiff;
    return compareStrings(a.created_at, b.created_at);
  });
}

function compareTodayTasks(a: LifeTaskRow, b: LifeTaskRow): number {
  const priorityDiff = b.priority - a.priority;
  if (priorityDiff !== 0) return priorityDiff;
  const dueDiff = compareNullableAsc(a.due_date, b.due_date);
  if (dueDiff !== 0) return dueDiff;
  const scheduledDiff = compareNullableAsc(a.scheduled_start, b.scheduled_start);
  if (scheduledDiff !== 0) return scheduledDiff;
  const orderDiff = a.sort_order - b.sort_order;
  if (orderDiff !== 0) return orderDiff;
  return compareStrings(a.created_at, b.created_at);
}

/**
 * Only `todo` tasks are grouped:
 * overdue = due_date < date, due = due_date === date, no_date = due_date null.
 * Tasks due after `date` are not part of today's groups.
 */
export function groupTodayTasks(
  tasks: LifeTaskRow[],
  date: string,
): { tasks_due: LifeTaskRow[]; tasks_overdue: LifeTaskRow[]; tasks_no_date: LifeTaskRow[] } {
  const tasks_due: LifeTaskRow[] = [];
  const tasks_overdue: LifeTaskRow[] = [];
  const tasks_no_date: LifeTaskRow[] = [];

  for (const task of tasks) {
    if (task.status !== 'todo') continue;
    if (task.due_date === null) {
      tasks_no_date.push(task);
    } else if (task.due_date < date) {
      tasks_overdue.push(task);
    } else if (task.due_date === date) {
      tasks_due.push(task);
    }
  }

  return {
    tasks_due: tasks_due.sort(compareTodayTasks),
    tasks_overdue: tasks_overdue.sort(compareTodayTasks),
    tasks_no_date: tasks_no_date.sort(compareTodayTasks),
  };
}
