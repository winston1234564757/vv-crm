import { sortTasksForList, type LifeProjectRow, type LifeTaskRow } from './tasks';

export function isTaskBlockedByOpen(
  task: Pick<LifeTaskRow, 'depends_on_task_id'>,
  taskById: ReadonlyMap<string, Pick<LifeTaskRow, 'status'>>,
): boolean {
  if (!task.depends_on_task_id) return false;
  const dep = taskById.get(task.depends_on_task_id);
  return Boolean(dep && dep.status !== 'done');
}

export function isTaskWaitingOnSomeone(task: Pick<LifeTaskRow, 'waiting_on'>): boolean {
  return Boolean(task.waiting_on && task.waiting_on.trim().length > 0);
}

export type KanbanColumns = {
  todayUrgent: LifeTaskRow[];
  scheduled: LifeTaskRow[];
  backlog: LifeTaskRow[];
  waitingBlocked: LifeTaskRow[];
};

/**
 * Groups open root tasks into 4 actionable Kanban columns.
 */
export function groupTasksForKanban(
  tasks: readonly LifeTaskRow[],
  today: string,
): KanbanColumns {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const roots = sortTasksForList(
    tasks.filter((t) => !t.deleted_at && !t.parent_task_id && t.status === 'todo'),
  );

  const cols: KanbanColumns = {
    todayUrgent: [],
    scheduled: [],
    backlog: [],
    waitingBlocked: [],
  };

  for (const task of roots) {
    if (isTaskWaitingOnSomeone(task) || isTaskBlockedByOpen(task, byId)) {
      cols.waitingBlocked.push(task);
    } else if (task.due_date !== null && task.due_date <= today) {
      cols.todayUrgent.push(task);
    } else if (task.due_date !== null && task.due_date > today) {
      cols.scheduled.push(task);
    } else {
      cols.backlog.push(task);
    }
  }

  return cols;
}

export type EisenhowerMatrix = {
  doNow: LifeTaskRow[];
  schedule: LifeTaskRow[];
  quickWins: LifeTaskRow[];
  later: LifeTaskRow[];
};

/**
 * Splits open root tasks into 4 Eisenhower quadrants tailored for solo shop-owner flow:
 * 1) Do Now (urgent/today or priority 3 + due soon)
 * 2) Schedule (important / priority >= 2 or future due date)
 * 3) Quick Wins ("Між клієнтами": <=10 min or interruptible)
 * 4) Later / Backlog (everything else)
 */
export function groupTasksForEisenhower(
  tasks: readonly LifeTaskRow[],
  today: string,
): EisenhowerMatrix {
  const roots = sortTasksForList(
    tasks.filter((t) => !t.deleted_at && !t.parent_task_id && t.status === 'todo'),
  );

  const matrix: EisenhowerMatrix = {
    doNow: [],
    schedule: [],
    quickWins: [],
    later: [],
  };

  for (const task of roots) {
    const isUrgent = task.due_date !== null && task.due_date <= today;
    const isImportant = task.priority >= 2;
    const isQuick =
      Boolean(task.interruptible) ||
      (typeof task.estimated_minutes === 'number' && task.estimated_minutes <= 10);

    if ((isUrgent && isImportant) || (isUrgent && !isQuick)) {
      matrix.doNow.push(task);
    } else if (isImportant || (task.due_date !== null && task.due_date > today && !isQuick)) {
      matrix.schedule.push(task);
    } else if (isQuick) {
      matrix.quickWins.push(task);
    } else {
      matrix.later.push(task);
    }
  }

  return matrix;
}

export type ProjectTreeTaskNode = {
  task: LifeTaskRow;
  subtasks: LifeTaskRow[];
};

export type ProjectTreeBranch = {
  key: string;
  project: LifeProjectRow | null;
  doneCount: number;
  totalCount: number;
  tasks: ProjectTreeTaskNode[];
};

/**
 * Builds project branches with nested 1-level subtasks and progress counters.
 */
export function groupTasksByProjectTree(
  tasks: readonly LifeTaskRow[],
  projects: readonly LifeProjectRow[],
): ProjectTreeBranch[] {
  const activeTasks = tasks.filter((t) => !t.deleted_at && t.status !== 'cancelled');
  const subtasksByParent = new Map<string, LifeTaskRow[]>();
  const roots: LifeTaskRow[] = [];

  for (const task of activeTasks) {
    if (task.parent_task_id) {
      const list = subtasksByParent.get(task.parent_task_id) ?? [];
      list.push(task);
      subtasksByParent.set(task.parent_task_id, list);
    } else {
      roots.push(task);
    }
  }

  const byProject = new Map<string, LifeTaskRow[]>();
  for (const task of roots) {
    const key = task.project_id ?? '__standalone__';
    const list = byProject.get(key) ?? [];
    list.push(task);
    byProject.set(key, list);
  }

  const branches: ProjectTreeBranch[] = [];
  const activeProjects = projects.filter((p) => !p.deleted_at && !p.archived_at);

  for (const project of activeProjects) {
    const list = byProject.get(project.id) ?? [];
    if (list.length === 0) continue;
    const sorted = sortTasksForList(list);
    branches.push({
      key: project.id,
      project,
      doneCount: sorted.filter((t) => t.status === 'done').length,
      totalCount: sorted.length,
      tasks: sorted.map((task) => ({
        task,
        subtasks: sortTasksForList(subtasksByParent.get(task.id) ?? []),
      })),
    });
  }

  const standalone = byProject.get('__standalone__') ?? [];
  if (standalone.length > 0) {
    const sorted = sortTasksForList(standalone);
    branches.push({
      key: '__standalone__',
      project: null,
      doneCount: sorted.filter((t) => t.status === 'done').length,
      totalCount: sorted.length,
      tasks: sorted.map((task) => ({
        task,
        subtasks: sortTasksForList(subtasksByParent.get(task.id) ?? []),
      })),
    });
  }

  return branches;
}
