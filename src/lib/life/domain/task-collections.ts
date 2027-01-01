import type { LifeTaskRow, LifeTaskStatus } from './tasks';

export type DueBucketFilter = 'today' | 'overdue' | 'today_or_overdue' | 'upcoming' | 'no_date';

export type TaskCollectionFilter = {
  status?: LifeTaskStatus;
  maxMinutes?: number;
  minMinutes?: number;
  interruptible?: boolean;
  readyOnly?: boolean;
  waitingOnly?: boolean;
  area?: string;
  projectId?: string | null;
  maxEnergy?: 1 | 2 | 3;
  minPriority?: 0 | 1 | 2 | 3;
  dueBucket?: DueBucketFilter;
  query?: string;
};

export type SmartTaskCollection = {
  id: string;
  name: string;
  icon: string;
  color: string;
  builtin: boolean;
  filters: TaskCollectionFilter;
};

export const BUILTIN_SMART_COLLECTIONS: readonly SmartTaskCollection[] = [
  {
    id: 'between-clients',
    name: 'Між клієнтами',
    icon: 'zap',
    color: 'amber',
    builtin: true,
    filters: {
      status: 'todo',
      maxMinutes: 10,
      interruptible: true,
      readyOnly: true,
    },
  },
  {
    id: 'today-focus',
    name: 'Сьогодні й прострочені',
    icon: 'sun',
    color: 'cobalt',
    builtin: true,
    filters: {
      status: 'todo',
      dueBucket: 'today_or_overdue',
    },
  },
  {
    id: 'deep-work',
    name: 'Глибокий фокус',
    icon: 'target',
    color: 'indigo',
    builtin: true,
    filters: {
      status: 'todo',
      minMinutes: 25,
      interruptible: false,
      readyOnly: true,
    },
  },
  {
    id: 'waiting',
    name: 'Очікую відповіді',
    icon: 'clock',
    color: 'slate',
    builtin: true,
    filters: {
      status: 'todo',
      waitingOnly: true,
    },
  },
  {
    id: 'no-date',
    name: 'Без дати',
    icon: 'inbox',
    color: 'sage',
    builtin: true,
    filters: {
      status: 'todo',
      dueBucket: 'no_date',
    },
  },
] as const;

export type FilterCollectionContext = {
  today: string;
};

function isTaskBlocked(task: LifeTaskRow, taskMap: ReadonlyMap<string, LifeTaskRow>): boolean {
  if (!task.depends_on_task_id) return false;
  const blocker = taskMap.get(task.depends_on_task_id);
  return Boolean(blocker && blocker.status !== 'done');
}

function isTaskWaiting(task: LifeTaskRow): boolean {
  return Boolean(task.waiting_on && task.waiting_on.trim().length > 0);
}

function matchesDueBucket(task: LifeTaskRow, bucket: DueBucketFilter, today: string): boolean {
  switch (bucket) {
    case 'no_date':
      return task.due_date === null;
    case 'overdue':
      return task.due_date !== null && task.due_date < today;
    case 'today':
      return task.due_date === today;
    case 'today_or_overdue':
      return task.due_date !== null && task.due_date <= today;
    case 'upcoming':
      return task.due_date !== null && task.due_date > today;
  }
}

export function filterTasksByCollection(
  tasks: readonly LifeTaskRow[],
  filter: TaskCollectionFilter,
  context: FilterCollectionContext,
): LifeTaskRow[] {
  const active = tasks.filter((t) => !t.deleted_at);
  const taskMap = new Map(active.map((t) => [t.id, t]));

  return active.filter((task) => {
    if (filter.status !== undefined && task.status !== filter.status) return false;

    if (filter.maxMinutes !== undefined) {
      if (task.estimated_minutes == null || task.estimated_minutes > filter.maxMinutes) return false;
    }

    if (filter.minMinutes !== undefined) {
      if (task.estimated_minutes == null || task.estimated_minutes < filter.minMinutes) return false;
    }

    if (filter.interruptible !== undefined) {
      if (Boolean(task.interruptible) !== filter.interruptible) return false;
    }

    if (filter.readyOnly) {
      if (isTaskWaiting(task) || isTaskBlocked(task, taskMap)) return false;
    }

    if (filter.waitingOnly) {
      if (!isTaskWaiting(task)) return false;
    }

    if (filter.area !== undefined && task.area !== filter.area) return false;

    if (filter.projectId !== undefined && task.project_id !== filter.projectId) return false;

    if (filter.maxEnergy !== undefined) {
      if (task.energy_level == null || task.energy_level > filter.maxEnergy) return false;
    }

    if (filter.minPriority !== undefined && task.priority < filter.minPriority) return false;

    if (filter.dueBucket !== undefined && !matchesDueBucket(task, filter.dueBucket, context.today)) {
      return false;
    }

    const normalizedQuery = filter.query?.trim().toLowerCase();
    if (normalizedQuery) {
      const haystack = `${task.title} ${task.notes ?? ''}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }

    return true;
  });
}
