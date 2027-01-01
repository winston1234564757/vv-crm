import { dateInTimeZone } from './dates';
import { inferTaskTier, isWorkTask } from './hierarchy';
import type { LifeTaskRow } from './tasks';

export type DayFocusMode = 'steady' | 'shop' | 'rest' | 'heavy_shift' | 'deep';

export type DayFocusReason =
  | 'ACTIVE'
  | 'SHOP_WINDOW'
  | 'OVERDUE'
  | 'MISSED'
  | 'TODAY'
  | 'BACKLOG'
  | 'QUIET';

export type DayFocusTask = Pick<LifeTaskRow, 'id' | 'title'> &
  Partial<
    Pick<
      LifeTaskRow,
      | 'status'
      | 'priority'
      | 'sort_order'
      | 'due_date'
      | 'scheduled_start'
      | 'scheduled_end'
      | 'parent_task_id'
      | 'project_id'
      | 'created_at'
      | 'deleted_at'
      | 'estimated_minutes'
      | 'interruptible'
      | 'area'
      | 'energy_level'
      | 'waiting_on'
      | 'depends_on_task_id'
      | 'complexity_tier'
      | 'logged_minutes'
      | 'aim_id'
    >
  >;

export type UrgentPaymentAlert = {
  day: string | null;
  freeMinor: number;
  overdueCount: number;
};

export type DayFocusCandidate = {
  task: DayFocusTask;
  parent?: DayFocusTask;
  reason: Exclude<DayFocusReason, 'QUIET'>;
};

export type StuckOption = {
  kind: 'micro_step_5m' | 'quick_alt_10m' | 'conscious_pause_15m';
  label: string;
  minutes: number;
  taskId: string | null;
};

export type DayFocusInput = {
  tasks: DayFocusTask[];
  stoppedProjectIds: ReadonlySet<string>;
  archivedProjectIds: ReadonlySet<string>;
  now: Date;
  timezone: string;
  mode: DayFocusMode;
  availableMinutes: number;
  urgentPayment?: UrgentPaymentAlert | null;
  projectAreaById?: ReadonlyMap<string, string | null>;
  aimAreaById?: ReadonlyMap<string, string | null>;
};

export type DayFocusResult = {
  primary: DayFocusCandidate | null;
  alternatives: DayFocusCandidate[];
  upcoming: DayFocusTask | null;
  reason: DayFocusReason;
  quiet: boolean;
  hiddenCount: number;
  hiddenLabel: string | null;
  urgentPayment: UrgentPaymentAlert | null;
  stuckOptions: [StuckOption, StuckOption, StuckOption];
};

const BASE_REASON_ORDER: readonly Exclude<DayFocusReason, 'QUIET'>[] = [
  'ACTIVE',
  'SHOP_WINDOW',
  'OVERDUE',
  'MISSED',
  'TODAY',
  'BACKLOG',
];

function compareText(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function effectivePriority(candidate: DayFocusCandidate): number {
  return Math.max(candidate.task.priority ?? 0, candidate.parent?.priority ?? 0);
}

function deepBucket(candidate: DayFocusCandidate): number {
  if (candidate.reason === 'ACTIVE') return 0;
  if (candidate.reason === 'OVERDUE' && effectivePriority(candidate) >= 3) return 1;
  const tier = inferTaskTier(candidate.task);
  if (tier === 3) return 2;
  if (tier === 2) return 3;
  return 4;
}

function compareCandidates(a: DayFocusCandidate, b: DayFocusCandidate, mode: DayFocusMode): number {
  if (mode === 'deep') {
    const bucketDiff = deepBucket(a) - deepBucket(b);
    if (bucketDiff !== 0) return bucketDiff;
  }

  const reasonDiff = BASE_REASON_ORDER.indexOf(a.reason) - BASE_REASON_ORDER.indexOf(b.reason);
  if (reasonDiff !== 0) return reasonDiff;

  const prioDiff = effectivePriority(b) - effectivePriority(a);
  if (prioDiff !== 0) return prioDiff;

  if (mode === 'deep') {
    const inProgressDiff =
      Number((b.task.logged_minutes ?? 0) > 0) - Number((a.task.logged_minutes ?? 0) > 0);
    if (inProgressDiff !== 0) return inProgressDiff;
    const deepDiff = Number(a.task.interruptible === true) - Number(b.task.interruptible === true);
    if (deepDiff !== 0) return deepDiff;
    const durDiff = (b.task.estimated_minutes ?? 0) - (a.task.estimated_minutes ?? 0);
    if (durDiff !== 0) return durDiff;
  }

  if (mode === 'shop') {
    const durA = a.task.estimated_minutes ?? Number.POSITIVE_INFINITY;
    const durB = b.task.estimated_minutes ?? Number.POSITIVE_INFINITY;
    if (durA !== durB) return durA - durB;
  }

  const orderDiff = (a.task.sort_order ?? 0) - (b.task.sort_order ?? 0);
  if (orderDiff !== 0) return orderDiff;

  const createdDiff = compareText(a.task.created_at ?? '', b.task.created_at ?? '');
  if (createdDiff !== 0) return createdDiff;

  return compareText(a.task.id, b.task.id);
}

function isBlockedOrWaiting(task: DayFocusTask, allById: ReadonlyMap<string, DayFocusTask>): boolean {
  if (task.waiting_on && task.waiting_on.trim().length > 0) return true;
  if (task.depends_on_task_id) {
    const blocker = allById.get(task.depends_on_task_id);
    if (blocker && (blocker.status ?? 'todo') !== 'done') return true;
  }
  return false;
}

export function fitsShopWindow(task: DayFocusTask, availableMinutes: number): boolean {
  const tier = inferTaskTier(task);
  const mins = task.estimated_minutes;
  if (tier === 1) {
    if (typeof mins === 'number' && mins > 0) return mins <= availableMinutes;
    return task.interruptible === true;
  }
  return (
    task.interruptible === true &&
    typeof mins === 'number' &&
    mins > 0 &&
    mins <= availableMinutes
  );
}

function isTaskActiveBlockAt(task: DayFocusTask, nowMs: number | undefined): boolean {
  if (nowMs === undefined || !task.scheduled_start || !task.scheduled_end) return false;
  const startMs = Date.parse(task.scheduled_start);
  const endMs = Date.parse(task.scheduled_end);
  return Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= nowMs && nowMs < endMs;
}

function isCriticalTodayOrOverdue(candidate: DayFocusCandidate): boolean {
  if (effectivePriority(candidate) < 3) return false;
  return (
    candidate.reason === 'OVERDUE' ||
    candidate.reason === 'MISSED' ||
    candidate.reason === 'TODAY'
  );
}

export function partitionTasksForMode<T extends DayFocusTask>(input: {
  tasks: readonly T[];
  mode: DayFocusMode;
  today: string;
  nowMs?: number;
  projectAreaById?: ReadonlyMap<string, string | null>;
  aimAreaById?: ReadonlyMap<string, string | null>;
}): {
  visible: T[];
  tucked: T[];
  tuckedLabel: string | null;
} {
  const { tasks, mode, today, nowMs, projectAreaById, aimAreaById } = input;
  if (mode === 'steady') {
    return { visible: [...tasks], tucked: [], tuckedLabel: null };
  }

  const visible: T[] = [];
  const tucked: T[] = [];

  if (mode === 'shop') {
    for (const task of tasks) {
      if (isTaskActiveBlockAt(task, nowMs) || fitsShopWindow(task, 20)) visible.push(task);
      else tucked.push(task);
    }
    return {
      visible,
      tucked,
      tuckedLabel: tucked.length > 0 ? 'Поза зміною' : null,
    };
  }

  if (mode === 'deep') {
    for (const task of tasks) {
      const tier = inferTaskTier(task);
      const isOverdueFire =
        (task.priority ?? 0) >= 3 && task.due_date != null && task.due_date < today;
      if (isTaskActiveBlockAt(task, nowMs) || tier >= 2 || isOverdueFire) visible.push(task);
      else tucked.push(task);
    }
    return {
      visible,
      tucked,
      tuckedLabel: tucked.length > 0 ? 'Дрібні задачі' : null,
    };
  }

  if (mode === 'heavy_shift') {
    for (const task of tasks) {
      const isCritical =
        (task.priority ?? 0) >= 3 && task.due_date != null && task.due_date <= today;
      if (isTaskActiveBlockAt(task, nowMs) || isCritical) visible.push(task);
      else tucked.push(task);
    }
    return {
      visible,
      tucked,
      tuckedLabel: tucked.length > 0 ? 'Поза мінімумом' : null,
    };
  }

  // rest mode: tuck only explicitly shop-scoped work; untagged personal tasks remain visible
  for (const task of tasks) {
    if (isWorkTask(task, projectAreaById, aimAreaById)) tucked.push(task);
    else visible.push(task);
  }
  return {
    visible,
    tucked,
    tuckedLabel: tucked.length > 0 ? 'Робоче · приховано у вихідний' : null,
  };
}

export function selectDayFocus(input: DayFocusInput): DayFocusResult {
  const {
    tasks,
    stoppedProjectIds,
    archivedProjectIds,
    now,
    timezone,
    mode,
    availableMinutes,
    urgentPayment = null,
  } = input;

  const today = dateInTimeZone(timezone, now);
  const nowMs = now.getTime();
  const deduped = [...new Map(tasks.map((t) => [t.id, t])).values()];
  const allById = new Map(deduped.map((t) => [t.id, t]));

  const open = deduped.filter((t) => {
    if ((t.status ?? 'todo') !== 'todo') return false;
    if (t.deleted_at) return false;
    if (!t.title.trim()) return false;
    if (t.project_id && (stoppedProjectIds.has(t.project_id) || archivedProjectIds.has(t.project_id))) {
      return false;
    }
    return true;
  });

  const childrenByParent = new Map<string, DayFocusTask[]>();
  for (const task of open) {
    if (!task.parent_task_id) continue;
    const list = childrenByParent.get(task.parent_task_id) ?? [];
    list.push(task);
    childrenByParent.set(task.parent_task_id, list);
  }

  const futureBlocks: { task: DayFocusTask; start: number }[] = [];

  const evaluateReason = (task: DayFocusTask): Exclude<DayFocusReason, 'QUIET' | 'SHOP_WINDOW'> | null => {
    let missed = false;
    if (task.scheduled_start != null || task.scheduled_end != null) {
      const start = Date.parse(task.scheduled_start ?? '');
      const end = Date.parse(task.scheduled_end ?? '');
      if (!(start < end)) return null;
      if (start > nowMs) {
        if (dateInTimeZone(timezone, new Date(start)) === today) {
          futureBlocks.push({ task, start });
        }
        return null;
      }
      if (nowMs < end) return 'ACTIVE';
      missed = true;
    }
    if (task.due_date && task.due_date > today) return null;
    if (task.due_date && task.due_date < today) return 'OVERDUE';
    if (missed) return 'MISSED';
    return task.due_date ? 'TODAY' : 'BACKLOG';
  };

  const candidates: DayFocusCandidate[] = [];

  for (const root of open) {
    if (root.parent_task_id) continue;
    if (isBlockedOrWaiting(root, allById)) continue;

    const rootReason = evaluateReason(root);
    if (!rootReason) continue;

    const children = childrenByParent.get(root.id);
    if (!children || children.length === 0) {
      candidates.push({ task: root, reason: rootReason });
      continue;
    }

    const readySteps: DayFocusCandidate[] = [];
    for (const step of children) {
      if (isBlockedOrWaiting(step, allById)) continue;
      const stepReason = evaluateReason(step);
      if (!stepReason) continue;
      const promotedReason =
        BASE_REASON_ORDER.indexOf(rootReason) < BASE_REASON_ORDER.indexOf(stepReason)
          ? rootReason
          : stepReason;
      readySteps.push({ task: step, parent: root, reason: promotedReason });
    }

    readySteps.sort((a, b) => compareCandidates(a, b, mode));
    if (readySteps[0]) {
      candidates.push(readySteps[0]);
    }
  }

  futureBlocks.sort((a, b) => a.start - b.start || compareText(a.task.id, b.task.id));
  const upcoming = futureBlocks[0]?.task ?? null;

  const isQuietMode = mode === 'rest' || mode === 'heavy_shift';
  let activeCandidates = candidates;
  let hiddenCount = 0;
  let hiddenLabel: string | null = null;

  if (mode === 'shop') {
    const shopReady: DayFocusCandidate[] = [];
    for (const candidate of candidates) {
      if (candidate.reason === 'ACTIVE') {
        shopReady.push(candidate);
      } else if (fitsShopWindow(candidate.task, availableMinutes)) {
        shopReady.push({ ...candidate, reason: 'SHOP_WINDOW' });
      } else {
        hiddenCount += 1;
      }
    }
    activeCandidates = shopReady;
    if (hiddenCount > 0) hiddenLabel = 'Поза зміною';
  } else if (mode === 'deep') {
    const deepReady: DayFocusCandidate[] = [];
    const quickTucked: DayFocusCandidate[] = [];
    for (const candidate of candidates) {
      if (deepBucket(candidate) <= 3) deepReady.push(candidate);
      else quickTucked.push(candidate);
    }
    if (deepReady.length > 0) {
      activeCandidates = deepReady;
      hiddenCount = quickTucked.length;
      if (hiddenCount > 0) hiddenLabel = 'Дрібні задачі';
    }
  }

  activeCandidates.sort((a, b) => compareCandidates(a, b, mode));

  let primary: DayFocusCandidate | null = null;
  let alternatives: DayFocusCandidate[] = [];
  let reason: DayFocusReason = 'QUIET';

  if (mode === 'rest') {
    const active = activeCandidates.find((c) => c.reason === 'ACTIVE') ?? null;
    if (active) {
      primary = active;
      reason = 'ACTIVE';
    } else {
      primary = null;
      reason = 'QUIET';
    }
    alternatives = [];
    const restHidden = activeCandidates.length - (primary ? 1 : 0);
    if (restHidden > 0) {
      hiddenCount = restHidden;
      hiddenLabel = 'Поза відпочинком';
    }
  } else if (mode === 'heavy_shift') {
    const critical = activeCandidates.filter(
      (c) => c.reason === 'ACTIVE' || isCriticalTodayOrOverdue(c),
    );
    if (critical.length > 0) {
      primary = critical[0];
      reason = primary.reason;
      alternatives = critical.slice(1, 3);
    } else {
      primary = null;
      reason = 'QUIET';
      alternatives = [];
    }
    const shiftHidden = activeCandidates.length - critical.length;
    if (shiftHidden > 0) {
      hiddenCount = shiftHidden;
      hiddenLabel = 'Поза мінімумом';
    }
  } else if (activeCandidates.length > 0) {
    primary = activeCandidates[0];
    reason = primary.reason;
    alternatives = activeCandidates.slice(1, 4);
  }

  const quickAlt =
    alternatives.find(
      (c) =>
        typeof c.task.estimated_minutes === 'number' &&
        c.task.estimated_minutes > 0 &&
        c.task.estimated_minutes <= 10 &&
        c.task.interruptible === true,
    ) ??
    alternatives.find(
      (c) =>
        typeof c.task.estimated_minutes === 'number' &&
        c.task.estimated_minutes > 0 &&
        c.task.estimated_minutes <= 10,
    ) ??
    alternatives[0] ??
    null;

  const stuckOptions: [StuckOption, StuckOption, StuckOption] = [
    {
      kind: 'micro_step_5m',
      label: 'Зробити мікрокрок на 5 хв',
      minutes: 5,
      taskId: primary?.task.id ?? null,
    },
    {
      kind: 'quick_alt_10m',
      label: quickAlt ? `Швидка заміна: ${quickAlt.task.title}` : 'Швидка справа до 10 хв',
      minutes: quickAlt?.task.estimated_minutes ?? 10,
      taskId: quickAlt?.task.id ?? null,
    },
    {
      kind: 'conscious_pause_15m',
      label: 'Свідома пауза 15 хв без провини',
      minutes: 15,
      taskId: null,
    },
  ];

  return {
    primary,
    alternatives,
    upcoming,
    reason,
    quiet: isQuietMode,
    hiddenCount,
    hiddenLabel,
    urgentPayment,
    stuckOptions,
  };
}
