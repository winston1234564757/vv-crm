import { dateInTimeZone } from './dates';
import type { LifeTaskRow } from './tasks';

export type FocusTask = Pick<LifeTaskRow, 'id' | 'title'> & Partial<Pick<LifeTaskRow,
  'status' | 'priority' | 'sort_order' | 'due_date' | 'scheduled_start' | 'scheduled_end' |
  'parent_task_id' | 'project_id' | 'created_at' | 'deleted_at'>>;

const order = ['ACTIVE', 'OVERDUE', 'MISSED', 'TODAY', 'BACKLOG'] as const;
type Reason = typeof order[number];
export type Suggestion = { task: FocusTask; parent?: FocusTask; reason: Reason };

function compare(a: Suggestion, b: Suggestion) {
  const priority = (x: Suggestion) => Math.max(x.task.priority ?? 0, x.parent?.priority ?? 0);
  const text = (x: string, y: string) => x < y ? -1 : x > y ? 1 : 0;
  return order.indexOf(a.reason) - order.indexOf(b.reason)
    || priority(b) - priority(a)
    || (a.task.sort_order ?? 0) - (b.task.sort_order ?? 0)
    || text(a.task.created_at ?? '', b.task.created_at ?? '')
    || text(a.task.id, b.task.id);
}

// Keep in sync with NextAction.kt via tests/fixtures/life-os/next-action.json.
export function nextActions(tasks: FocusTask[], archived: ReadonlySet<string>, now: Date, zone: string) {
  const day = dateInTimeZone(zone, now);
  const time = now.getTime();
  const open = [...new Map(tasks.map(t => [t.id, t])).values()]
    .filter(t => (t.status ?? 'todo') === 'todo' && !t.deleted_at && t.title.trim()
      && !(t.project_id && archived.has(t.project_id)));
  const children = new Map<string, FocusTask[]>();
  for (const t of open) {
    if (!t.parent_task_id) continue;
    const siblings = children.get(t.parent_task_id) ?? [];
    siblings.push(t);
    children.set(t.parent_task_id, siblings);
  }

  const future: { task: FocusTask; start: number }[] = [];
  function reason(t: FocusTask): Reason | null {
    let missed = false;
    if (t.scheduled_start != null || t.scheduled_end != null) {
      const start = Date.parse(t.scheduled_start ?? '');
      const end = Date.parse(t.scheduled_end ?? '');
      if (!(start < end)) return null;
      if (start > time) {
        if (dateInTimeZone(zone, new Date(start)) === day) future.push({task: t, start});
        return null;
      }
      if (time < end) return 'ACTIVE';
      missed = true;
    }
    if (t.due_date && t.due_date > day) return null;
    if (t.due_date && t.due_date < day) return 'OVERDUE';
    if (missed) return 'MISSED';
    return t.due_date ? 'TODAY' : 'BACKLOG';
  }

  const ready: Suggestion[] = [];
  // One actionable step per project task. Don't offer a parent with waiting children.
  for (const root of open) {
    if (root.parent_task_id) continue;
    const rootReason = reason(root);
    if (!rootReason) continue;
    const steps = children.get(root.id);
    if (!steps) {
      ready.push({task: root, reason: rootReason});
      continue;
    }
    const candidates: Suggestion[] = [];
    for (const step of steps) {
      const stepReason = reason(step);
      if (stepReason) candidates.push({task: step, reason: stepReason, parent: root});
    }
    const first = candidates.sort(compare)[0];
    if (first) {
      if (order.indexOf(rootReason) < order.indexOf(first.reason)) first.reason = rootReason;
      ready.push(first);
    }
  }
  future.sort((a, b) => a.start - b.start || (a.task.id < b.task.id ? -1 : 1));
  return {ready: ready.sort(compare), upcoming: future[0]?.task};
}
