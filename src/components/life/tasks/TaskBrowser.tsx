'use client';

import { useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Circle,
  Clock,
  Columns3,
  FolderKanban,
  GitBranch,
  Grid2x2,
  ListTodo,
  Play,
  Plus,
  Search,
  Square,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  deleteTaskCollectionAction,
  logTaskMinutesAction,
  patchTaskInlineAction,
  quickCreateTaskInlineAction,
  saveTaskCollectionAction,
} from '@/app/life/(app)/tasks/actions';
import { useLifeMode } from '@/components/life/LifeModeContext';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitStartFocusTimer, emitStopFocusTimer } from '@/components/life/ui/GlobalFocusTimer';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import { partitionTasksForMode, selectDayFocus } from '@/lib/life/domain/day-focus';
import {
  defaultTaskDraftForMode,
  formatDurationUk,
  inferTaskTier,
  OS_MODE_META,
  type ComplexityTier,
} from '@/lib/life/domain/hierarchy';
import {
  BUILTIN_SMART_COLLECTIONS,
  filterTasksByCollection,
  type SmartTaskCollection,
} from '@/lib/life/domain/task-collections';
import {
  groupTasksByProjectTree,
  groupTasksForEisenhower,
  groupTasksForKanban,
  isTaskBlockedByOpen,
} from '@/lib/life/domain/tasks-view';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import type { Plan } from '@/lib/life/domain/plan';
import type { LifeTaskTemplateRow } from '@/lib/life/domain/task-templates';
import type { LifeProjectRow, LifeTaskRow, LifeTaskStatus } from '@/lib/life/domain/tasks';
import { ProjectManager } from './ProjectManager';
import { TaskDetailDrawer } from './TaskDetailDrawer';
import { TaskTemplatesPanel } from './TaskTemplatesPanel';
import { MonolithProgressStrip, TierBadge, TierDurationPicker } from './TierDurationPicker';

type ViewMode = 'list' | 'kanban' | 'matrix' | 'tree' | 'focus' | 'templates';
type CollectionKey = 'all' | 'done' | string;

type Props = {
  snapshot?: { body: Plan; revision: number } | null;
  initialTime: number;
  projects: LifeProjectRow[];
  tasks: LifeTaskRow[];
  collections?: SmartTaskCollection[];
  templates?: LifeTaskTemplateRow[];
  aimAreaEntries?: readonly (readonly [string, string | null])[];
  timezone: string;
  today: string;
  projectId?: string;
  status?: LifeTaskStatus | '';
};

function formatShortDue(due: string | null, today: string): { label: string; tone: 'overdue' | 'today' | 'normal' } | null {
  if (!due) return null;
  if (due < today) return { label: due.split('-').reverse().slice(0, 2).join('.'), tone: 'overdue' };
  if (due === today) return { label: 'Сьогодні', tone: 'today' };
  if (due === addDaysIso(today, 1)) return { label: 'Завтра', tone: 'normal' };
  return { label: due.split('-').reverse().slice(0, 2).join('.'), tone: 'normal' };
}

function DotRail({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const filled = Math.round((pct / 100) * 12);
  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      {Array.from({ length: 12 }, (_, idx) => (
        <span
          key={idx}
          className="h-[5px] w-[5px] rounded-full"
          style={{ backgroundColor: idx < filled ? '#141518' : 'rgba(20,21,24,0.14)' }}
        />
      ))}
    </div>
  );
}

export function TaskBrowser({
  snapshot,
  tasks,
  projects,
  collections = [...BUILTIN_SMART_COLLECTIONS],
  templates = [],
  aimAreaEntries = [],
  timezone,
  today,
  projectId,
  status,
  initialTime,
}: Props) {
  const [view, setView] = useState<ViewMode>('list');
  const [collectionKey, setCollectionKey] = useState<CollectionKey>(
    status === 'done' ? 'done' : 'all',
  );
  const [projectFilter, setProjectFilter] = useState(projectId ?? '');
  const [query, setQuery] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [projectsDrawerOpen, setProjectsDrawerOpen] = useState(false);
  const [newCollectionOpen, setNewCollectionOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');

  // Quick 1-line composer state (defaults adapt to global OS mode)
  const { mode: osMode } = useLifeMode();
  const modeDefaults = defaultTaskDraftForMode(osMode);
  const composerRef = useRef<HTMLInputElement>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDue, setDraftDue] = useState<string | null>(today);
  const [draftTierOverride, setDraftTierOverride] = useState<ComplexityTier | null>(null);
  const [draftMinutesOverride, setDraftMinutesOverride] = useState<number | null | undefined>(undefined);
  const [draftInterruptibleOverride, setDraftInterruptibleOverride] = useState<boolean | null>(null);
  const [draftProjectId, setDraftProjectId] = useState<string>(projectId ?? '');
  const [draftPriority, setDraftPriority] = useState<number>(1);
  const [treeProjectDraft, setTreeProjectDraft] = useState<Record<string, string>>({});
  const [showTuckedTasks, setShowTuckedTasks] = useState(false);

  const draftTier: ComplexityTier = draftTierOverride ?? modeDefaults.complexity_tier;
  const draftMinutes: number | null =
    draftMinutesOverride === undefined ? modeDefaults.estimated_minutes : draftMinutesOverride;
  const draftInterruptible: boolean =
    draftInterruptibleOverride === null ? modeDefaults.interruptible : draftInterruptibleOverride;

  // Focus view timer state
  const [focusSkipIds, setFocusSkipIds] = useState<string[]>([]);
  const [focusTimerEnd, setFocusTimerEnd] = useState<number | null>(null);
  const [focusRemaining, setFocusRemaining] = useState<number>(0);

  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'positive'; text: string } | null>(null);

  useEffect(() => {
    if (!focusTimerEnd) return;
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((focusTimerEnd - Date.now()) / 1000));
      setFocusRemaining(rem);
      if (rem === 0) {
        setFocusTimerEnd(null);
        window.clearInterval(id);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [focusTimerEnd]);

  // Support #task-composer-title jump from LifeShell '+' button
  useEffect(() => {
    const focusComposer = () => {
      if (location.hash !== '#task-composer-title') return;
      history.replaceState(history.state, '', location.pathname + location.search);
      composerRef.current?.focus();
    };
    focusComposer();
    window.addEventListener('hashchange', focusComposer);
    return () => window.removeEventListener('hashchange', focusComposer);
  }, []);

  const activeProjects = useMemo(
    () => projects.filter((p) => !p.deleted_at && !p.archived_at),
    [projects],
  );
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const projectAreaById = useMemo(
    () => new Map(projects.map((p) => [p.id, p.area ?? null])),
    [projects],
  );
  const taskById = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const subtasksByParent = useMemo(() => {
    const map = new Map<string, LifeTaskRow[]>();
    for (const t of tasks) {
      if (t.deleted_at || !t.parent_task_id || t.status === 'cancelled') continue;
      const list = map.get(t.parent_task_id) ?? [];
      list.push(t);
      map.set(t.parent_task_id, list);
    }
    return map;
  }, [tasks]);

  const rootOpenTasks = useMemo(
    () => tasks.filter((t) => !t.deleted_at && !t.parent_task_id && t.status === 'todo'),
    [tasks],
  );
  const todayCount = useMemo(
    () => rootOpenTasks.filter((t) => t.due_date !== null && t.due_date <= today).length,
    [rootOpenTasks, today],
  );
  const betweenClientsCount = useMemo(() => {
    const col = collections.find((c) => c.id === 'between-clients');
    if (!col) return 0;
    return filterTasksByCollection(tasks, col.filters, { today }).filter((t) => !t.parent_task_id).length;
  }, [collections, tasks, today]);

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === collectionKey) ?? null,
    [collections, collectionKey],
  );

  // Filtered root tasks according to active smart collection + project + search
  const visibleTasks = useMemo(() => {
    let base: LifeTaskRow[];
    if (activeCollection) {
      base = filterTasksByCollection(tasks, activeCollection.filters, { today });
    } else if (collectionKey === 'done') {
      base = tasks.filter((t) => !t.deleted_at && t.status === 'done');
    } else {
      base = tasks.filter((t) => !t.deleted_at && t.status === 'todo');
    }

    const q = query.trim().toLocaleLowerCase('uk');
    return base.filter((t) => {
      if (t.parent_task_id) return false;
      if (projectFilter && t.project_id !== projectFilter) return false;
      if (q) {
        const projName = t.project_id ? projectById.get(t.project_id)?.name ?? '' : '';
        const hay = `${t.title} ${t.notes ?? ''} ${t.waiting_on ?? ''} ${projName}`.toLocaleLowerCase('uk');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, activeCollection, collectionKey, today, projectFilter, query, projectById]);

  const aimAreaById = useMemo(
    () => new Map<string, string | null>(aimAreaEntries),
    [aimAreaEntries],
  );

  const modePartition = useMemo(() => {
    if (collectionKey !== 'all') {
      return { visible: visibleTasks, tucked: [] as LifeTaskRow[], tuckedLabel: null as string | null };
    }
    return partitionTasksForMode({
      tasks: visibleTasks,
      mode: osMode,
      today,
      nowMs: initialTime,
      projectAreaById,
      aimAreaById,
    });
  }, [visibleTasks, collectionKey, osMode, today, initialTime, projectAreaById, aimAreaById]);

  const listGroups = useMemo(() => {
    if (collectionKey === 'done') {
      return [{ key: 'done', title: 'Виконані', items: visibleTasks }];
    }
    const source = modePartition.visible;
    const overdue: LifeTaskRow[] = [];
    const dueToday: LifeTaskRow[] = [];
    const upcoming: LifeTaskRow[] = [];
    const noDate: LifeTaskRow[] = [];
    for (const t of source) {
      if (!t.due_date) noDate.push(t);
      else if (t.due_date < today) overdue.push(t);
      else if (t.due_date === today) dueToday.push(t);
      else upcoming.push(t);
    }
    return [
      { key: 'overdue', title: 'Прострочені', items: overdue },
      { key: 'today', title: 'Сьогодні', items: dueToday },
      { key: 'upcoming', title: 'Далі', items: upcoming },
      { key: 'nodate', title: 'Без дати', items: noDate },
    ].filter((g) => g.items.length > 0);
  }, [visibleTasks, modePartition.visible, collectionKey, today]);

  const kanban = useMemo(() => groupTasksForKanban(visibleTasks, today), [visibleTasks, today]);
  const matrix = useMemo(() => groupTasksForEisenhower(visibleTasks, today), [visibleTasks, today]);
  const projectTree = useMemo(
    () => groupTasksByProjectTree(tasks.filter((t) => !projectFilter || t.project_id === projectFilter), projects),
    [tasks, projects, projectFilter],
  );

  // Unified Focus Engine for "Фокус" view
  const focusResult = useMemo(() => {
    const candidates = tasks.filter((t) => !focusSkipIds.includes(t.id));
    const log = snapshot?.body.projectLog ?? [];
    const stoppedProjectIds = new Set<string>();
    const archivedProjectIds = new Set<string>();
    for (const p of projects) {
      if (p.archived_at !== null) archivedProjectIds.add(p.id);
      const latest = log.find(
        (e) => e.project === p.id && (e.kind === 'pause' || e.kind === 'resume' || e.kind === 'finish'),
      );
      if (latest && (latest.kind === 'pause' || latest.kind === 'finish')) {
        stoppedProjectIds.add(p.id);
      }
    }
    const effectiveFocusMode = collectionKey === 'between-clients' ? 'shop' : osMode;
    return selectDayFocus({
      tasks: candidates,
      stoppedProjectIds,
      archivedProjectIds,
      now: new Date(initialTime),
      timezone,
      mode: effectiveFocusMode,
      availableMinutes: effectiveFocusMode === 'shop' ? 20 : 60,
      projectAreaById,
      aimAreaById,
    });
  }, [tasks, focusSkipIds, snapshot, initialTime, timezone, projects, collectionKey, osMode, projectAreaById, aimAreaById]);

  const focusPrimaryTask = focusResult.primary
    ? taskById.get(focusResult.primary.task.id) ?? null
    : null;
  const focusReasonLabels: Record<string, string> = {
    ACTIVE: 'Вже у роботі',
    SHOP_WINDOW: 'Між клієнтами',
    OVERDUE: 'Прострочена',
    MISSED: 'Пропущений слот',
    TODAY: 'На сьогодні',
    BACKLOG: 'З черги',
    QUIET: 'Спокійний день',
  };

  const selectedTask = selectedTaskId ? taskById.get(selectedTaskId) ?? null : null;

  function handleQuickSubmit() {
    const title = draftTitle.trim();
    if (!title || isPending) return;
    setFeedback(null);
    startTransition(async () => {
      const res = await quickCreateTaskInlineAction({
        title,
        dueDate: draftDue,
        projectId: draftProjectId || null,
        priority: draftPriority,
        complexityTier: draftTier,
        estimatedMinutes: draftMinutes ?? (draftInterruptible ? 10 : null),
        interruptible: draftInterruptible,
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося створити задачу.' });
        return;
      }
      setDraftTitle('');
      setDraftTierOverride(null);
      setDraftMinutesOverride(undefined);
      setDraftInterruptibleOverride(null);
    });
  }

  function handleLogTaskMinutes(task: LifeTaskRow, deltaMinutes: number) {
    startTransition(async () => {
      const res = await logTaskMinutesAction(task.id, deltaMinutes);
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося додати час.' });
        return;
      }
      const applied = res.appliedDelta ?? deltaMinutes;
      if (applied === 0) {
        emitLifeToast({
          message: 'Досягнуто ліміт обліку часу задачі (168 год)',
          tone: 'default',
        });
        return;
      }
      emitLifeToast({
        message: `+${formatDurationUk(applied)} у «${task.title}»`,
        tone: 'ok',
        undoLabel: 'Скасувати',
        onUndo: async () => {
          await logTaskMinutesAction(task.id, -applied);
        },
      });
    });
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleQuickSubmit();
    }
  }

  function handleToggleDone(task: LifeTaskRow) {
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    startTransition(async () => {
      const res = await patchTaskInlineAction(task.id, {
        status: nextStatus,
      });
      if (res.ok && nextStatus === 'done') {
        emitLifeToast({
          message: `Готово: «${task.title}»`,
          tone: 'ok',
          undoLabel: 'Повернути',
          onUndo: async () => {
            await patchTaskInlineAction(task.id, { status: 'todo' });
          },
        });
      }
    });
  }

  function handleInlinePatch(taskId: string, patch: Parameters<typeof patchTaskInlineAction>[1]) {
    startTransition(async () => {
      const res = await patchTaskInlineAction(taskId, patch);
      if (!res.ok && res.error) setFeedback({ tone: 'error', text: res.error });
    });
  }

  function handleSaveCollection() {
    const name = newCollectionName.trim();
    if (!name || isPending) return;
    startTransition(async () => {
      const res = await saveTaskCollectionAction({
        name,
        filters: {
          status: collectionKey === 'done' ? 'done' : 'todo',
          ...(projectFilter ? { projectId: projectFilter } : {}),
          ...(query.trim() ? { query: query.trim() } : {}),
          ...(activeCollection?.filters ?? {}),
        },
      });
      if (!res.ok) {
        setFeedback({ tone: 'error', text: res.error ?? 'Не вдалося зберегти добірку.' });
        return;
      }
      setNewCollectionName('');
      setNewCollectionOpen(false);
      emitLifeToast({ message: `Добірку «${name}» збережено`, tone: 'ok' });
    });
  }

  function renderTaskRow(task: LifeTaskRow, options?: { hideProject?: boolean; compact?: boolean }) {
    const proj = task.project_id ? projectById.get(task.project_id) : null;
    const subs = subtasksByParent.get(task.id) ?? [];
    const doneSubs = subs.filter((s) => s.status === 'done').length;
    const dueMeta = formatShortDue(task.due_date, today);
    const blocked = isTaskBlockedByOpen(task, taskById);
    const isExpanded = Boolean(expandedParents[task.id]);
    const tier = inferTaskTier(task);
    const showMonolith =
      !options?.compact &&
      (tier === 3 || (task.estimated_minutes ?? 0) >= 90 || (task.logged_minutes ?? 0) > 0);

    return (
      <li key={task.id} className="group py-2.5 first:pt-0.5 last:pb-0.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 flex-1 items-start gap-2.5">
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleToggleDone(task)}
              aria-label={task.status === 'done' ? 'Повернути в роботу' : 'Позначити виконаною'}
              className="mt-0.5 shrink-0 text-[#141518]"
            >
              {task.status === 'done' ? (
                <CheckCircle2 className="h-[19px] w-[19px] text-[#0A7A53]" aria-hidden="true" />
              ) : (
                <Circle
                  className={`h-[19px] w-[19px] transition-colors ${
                    task.priority === 3
                      ? 'text-[#B62539]'
                      : 'text-[#c5c5c0] group-hover:text-[#141518]'
                  }`}
                  aria-hidden="true"
                />
              )}
            </button>

            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setSelectedTaskId(task.id)}
                className={`block max-w-full text-left text-[14.5px] font-medium leading-snug ${
                  task.status === 'done'
                    ? 'text-[var(--life-text-subtle)] line-through'
                    : 'text-[#141518] hover:opacity-75'
                }`}
              >
                {task.title}
              </button>

              <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[var(--life-text-muted)] tabular-nums">
                {!options?.hideProject && proj && (
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: proj.color || '#1646CB' }}
                    />
                    <span className="truncate max-w-[140px]">{proj.name}</span>
                  </span>
                )}

                {dueMeta && (
                  <span
                    className={
                      dueMeta.tone === 'overdue'
                        ? 'font-semibold text-[#B62539]'
                        : dueMeta.tone === 'today'
                          ? 'font-semibold text-[#1646CB]'
                          : ''
                    }
                  >
                    {dueMeta.label}
                  </span>
                )}

                {tier !== 2 && <TierBadge tier={tier} />}

                {task.estimated_minutes ? (
                  <span className="inline-flex items-center gap-1 text-[var(--life-text-muted)]">
                    {formatDurationUk(task.estimated_minutes)}
                  </span>
                ) : null}

                {task.waiting_on && (
                  <span className="rounded-full bg-[#EFEFEC] px-2 py-0.5 text-[11px] font-medium text-[#141518]">
                    Очікую: {task.waiting_on}
                  </span>
                )}

                {blocked && (
                  <span className="rounded-full bg-[#FFD6C4] px-2 py-0.5 text-[11px] font-medium text-[#583425]">
                    Заблоковано
                  </span>
                )}

                {subs.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedParents((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                    }
                    className="inline-flex items-center gap-0.5 font-medium text-[#141518] hover:opacity-75"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                    {doneSubs}/{subs.length}
                  </button>
                )}
              </div>

              {showMonolith && (
                <MonolithProgressStrip
                  compact
                  loggedMinutes={task.logged_minutes ?? 0}
                  estimatedMinutes={task.estimated_minutes}
                  status={task.status}
                  disabled={isPending}
                  onLogDelta={(delta) => handleLogTaskMinutes(task, delta)}
                  onStartTimer={(mins) => {
                    emitStartFocusTimer({
                      title: task.title,
                      minutes: mins,
                      today,
                      taskId: task.id,
                    });
                    emitLifeToast({
                      message: `Таймер на ${formatDurationUk(mins)} для «${task.title}»`,
                      tone: 'default',
                    });
                  }}
                  onComplete={() => handleToggleDone(task)}
                />
              )}
            </div>
          </div>

          {/* Quiet inline quick-actions on desktop hover */}
          {!options?.compact && task.status === 'todo' && (
            <div className="hidden shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 sm:flex">
              {task.due_date !== today && (
                <button
                  type="button"
                  onClick={() => handleInlinePatch(task.id, { due_date: today })}
                  className="rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[#141518] hover:bg-[#141518] hover:text-white"
                >
                  Сьогодні
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  handleInlinePatch(task.id, {
                    interruptible: !task.interruptible,
                    ...(!task.interruptible && !task.estimated_minutes ? { estimated_minutes: 10 } : {}),
                  })
                }
                aria-label="Позначити між клієнтами"
                className={`grid h-7 w-7 place-items-center rounded-full transition-colors ${
                  task.interruptible
                    ? 'bg-[#FFDF91] text-[#141518]'
                    : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                }`}
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        {isExpanded && subs.length > 0 && (
          <ul className={`${ui.treeBranch} mt-2.5 space-y-1.5`}>
            {subs.map((sub) => (
              <li key={sub.id} className="flex items-center gap-2 text-[13px]">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleDone(sub)}
                  className="shrink-0"
                >
                  {sub.status === 'done' ? (
                    <CheckCircle2 className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
                  ) : (
                    <Circle className="h-4 w-4 text-[#c5c5c0]" aria-hidden="true" />
                  )}
                </button>
                <span
                  className={
                    sub.status === 'done'
                      ? 'text-[var(--life-text-subtle)] line-through'
                      : 'text-[#141518]'
                  }
                >
                  {sub.title}
                </span>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <div data-life-area="tasks" className="mx-auto min-w-0 max-w-[1160px] space-y-5 pb-8">
      {/* Clean Craft Header */}
      <header className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <h1 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
            Задачі
          </h1>
          <p className="text-[13.5px] text-[var(--life-text-muted)] tabular-nums">
            {rootOpenTasks.length} відкритих · {todayCount} на сьогодні · {betweenClientsCount} між клієнтами
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2.5 md:w-auto">
          <SegmentedControl<ViewMode>
            ariaLabel="Подання задач"
            value={view}
            onChange={setView}
            options={[
              { value: 'list', label: 'Список', icon: <ListTodo className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'kanban', label: 'Канбан', icon: <Columns3 className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'matrix', label: 'Матриця', icon: <Grid2x2 className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'tree', label: 'Дерево', icon: <GitBranch className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'focus', label: 'Фокус', icon: <Target className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'templates', label: 'Шаблони', icon: <Zap className="h-3.5 w-3.5" aria-hidden="true" /> },
            ]}
          />

          {/* THE SINGLE FILLED PRIMARY BUTTON ON DESKTOP */}
          <button
            type="button"
            onClick={() => composerRef.current?.focus()}
            className="hidden min-h-[42px] items-center gap-1.5 rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.45)] transition-colors hover:bg-[#23252a] sm:inline-flex"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Задача
          </button>
        </div>
      </header>

      {/* 1-Line Quick Command Composer (1 field + Enter + inline chips) */}
      <section className={ui.studioTile} aria-label="Швидке додавання задачі">
        <div className="flex items-center gap-2.5">
          <Plus className="h-5 w-5 shrink-0 text-[var(--life-text-subtle)]" aria-hidden="true" />
          <input
            ref={composerRef}
            id="task-composer-title"
            type="text"
            value={draftTitle}
            disabled={isPending}
            onChange={(e) => setDraftTitle(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Нова задача… натисни Enter, щоб одразу додати"
            className="min-h-10 min-w-0 flex-1 bg-transparent text-[15.5px] font-medium text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
          />
          {draftTitle.trim().length > 0 && (
            <button
              type="button"
              disabled={isPending}
              onClick={handleQuickSubmit}
              className="min-h-9 shrink-0 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA]"
            >
              Додати
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2.5 border-t border-[var(--life-separator)]/70 pt-3">
          <TierDurationPicker
            compact
            tier={draftTier}
            minutes={draftMinutes}
            disabled={isPending}
            onSelectTier={(nextTier, recMinutes, nextInterruptible) => {
              setDraftTierOverride(nextTier);
              setDraftMinutesOverride(recMinutes);
              setDraftInterruptibleOverride(nextInterruptible);
            }}
            onSelectMinutes={(nextMins, inferred) => {
              setDraftMinutesOverride(nextMins);
              if (inferred) {
                setDraftTierOverride(inferred);
                setDraftInterruptibleOverride(inferred === 1);
              }
            }}
          />

          <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto [scrollbar-width:none] sm:flex-wrap sm:overflow-visible">
            {/* Due presets */}
            {[
              { label: 'Сьогодні', value: today },
              { label: 'Завтра', value: addDaysIso(today, 1) },
              { label: 'Без дати', value: null },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setDraftDue(opt.value)}
                className={`min-h-8 shrink-0 rounded-full px-3 text-[12px] font-medium transition-colors ${
                  draftDue === opt.value
                    ? 'bg-[#141518] text-[#FCFCFA]'
                    : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                }`}
              >
                {opt.label}
              </button>
            ))}

            {activeProjects.length > 0 && (
              <select
                aria-label="Проєкт для нової задачі"
                value={draftProjectId}
                onChange={(e) => setDraftProjectId(e.target.value)}
                className="min-h-8 shrink-0 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[#141518] focus:outline-none"
              >
                <option value="">Без проєкту</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setDraftPriority((p) => (p === 3 ? 1 : 3))}
              className={`min-h-8 shrink-0 rounded-full px-3 text-[12px] font-medium transition-colors ${
                draftPriority === 3
                  ? 'bg-[#FFD6C4] text-[#583425]'
                  : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
              }`}
            >
              {draftPriority === 3 ? 'Терміново' : 'Звичайний'}
            </button>

            <span className="ml-auto hidden items-center gap-1.5 text-[11.5px] text-[var(--life-text-subtle)] sm:inline-flex">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: OS_MODE_META[osMode].accentDot }}
              />
              Режим: {OS_MODE_META[osMode].shortLabel}
            </span>
          </div>
        </div>
      </section>

      {feedback && (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-[14px] px-4 py-2.5 text-[13px] font-medium ${
            feedback.tone === 'error'
              ? 'bg-[var(--life-error-tint)] text-[var(--life-error)]'
              : 'bg-[#C9F0C4] text-[#141518]'
          }`}
        >
          {feedback.text}
        </p>
      )}

      {/* Smart Collections + Search + Projects Manager trigger (hidden in Focus & Templates modes) */}
      {view !== 'focus' && view !== 'templates' && (
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
            <button
              type="button"
              onClick={() => setCollectionKey('all')}
              className={`min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                collectionKey === 'all'
                  ? 'bg-[#141518] text-[#FCFCFA]'
                  : 'bg-white text-[var(--life-text-muted)] shadow-[0_1px_2px_rgba(20,21,24,0.04)] hover:text-[#141518]'
              }`}
            >
              Усі ({rootOpenTasks.length})
            </button>

            {collections.map((col) => {
              const active = collectionKey === col.id;
              const isQuick = col.id === 'between-clients';
              return (
                <div key={col.id} className="inline-flex shrink-0 items-center">
                  <button
                    type="button"
                    onClick={() => setCollectionKey(col.id)}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                      active
                        ? isQuick
                          ? 'bg-[#FFDF91] text-[#141518] font-semibold'
                          : 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-white text-[var(--life-text-muted)] shadow-[0_1px_2px_rgba(20,21,24,0.04)] hover:text-[#141518]'
                    }`}
                  >
                    {isQuick && <Zap className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />}
                    {col.name}
                    {isQuick && betweenClientsCount > 0 ? ` · ${betweenClientsCount}` : ''}
                  </button>
                  {!col.builtin && (
                    <button
                      type="button"
                      aria-label={`Видалити добірку ${col.name}`}
                      onClick={() =>
                        startTransition(async () => {
                          await deleteTaskCollectionAction(col.id);
                          if (active) setCollectionKey('all');
                        })
                      }
                      className="ml-1 grid h-7 w-7 place-items-center rounded-full text-[var(--life-text-subtle)] hover:text-[#B62539]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => setCollectionKey('done')}
              className={`min-h-9 shrink-0 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                collectionKey === 'done'
                  ? 'bg-[#C9F0C4] text-[#141518] font-semibold'
                  : 'bg-white text-[var(--life-text-muted)] shadow-[0_1px_2px_rgba(20,21,24,0.04)] hover:text-[#141518]'
              }`}
            >
              Виконані
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-44 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--life-text-subtle)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Пошук задач…"
                className="min-h-9 w-full rounded-full bg-white pl-8 pr-3 text-[13px] text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.04)] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
              />
            </div>

            {activeProjects.length > 0 && (
              <select
                aria-label="Фільтр по проєкту"
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="min-h-9 rounded-full bg-white px-3 text-[12.5px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.04)]"
              >
                <option value="">Усі проєкти</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => setProjectsDrawerOpen(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[12.5px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.04)] hover:bg-[var(--life-surface-subtle)]"
            >
              <FolderKanban className="h-3.5 w-3.5" aria-hidden="true" />
              Проєкти
            </button>

            <button
              type="button"
              onClick={() => setNewCollectionOpen((v) => !v)}
              className="min-h-9 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
            >
              + Добірка
            </button>
          </div>
        </div>
      )}

      {newCollectionOpen && (
        <div className="flex flex-wrap items-center gap-2 rounded-[16px] bg-white p-3 shadow-[0_1px_3px_rgba(20,21,24,0.06)]">
          <input
            type="text"
            value={newCollectionName}
            onChange={(e) => setNewCollectionName(e.target.value)}
            placeholder="Назва власної добірки для поточних фільтрів…"
            className="min-h-9 min-w-0 flex-1 rounded-[10px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
          />
          <button
            type="button"
            disabled={!newCollectionName.trim() || isPending}
            onClick={handleSaveCollection}
            className="min-h-9 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA]"
          >
            Зберегти
          </button>
        </div>
      )}

      {/* VIEW 6: TEMPLATES BETWEEN CLIENTS */}
      {view === 'templates' && (
        <TaskTemplatesPanel templates={templates} projects={projects} today={today} />
      )}

      {/* VIEW 1: CLEAN GROUPED LIST */}
      {view === 'list' && (
        <div className="space-y-4">
          {listGroups.length === 0 && modePartition.tucked.length === 0 ? (
            <EmptyState
              icon={<ListTodo className="h-5 w-5" aria-hidden="true" />}
              title={
                collectionKey === 'between-clients'
                  ? 'Немає швидких задач між клієнтами'
                  : 'У цій вибірці задач немає'
              }
              description={
                collectionKey === 'between-clients'
                  ? 'Познач кілька коротких справ (5–20 хв) рівнем ⚡ Швидка, і вони завжди будуть під рукою у паузах.'
                  : 'Введи задачу в рядок вище й натисни Enter.'
              }
            />
          ) : (
            <>
              {listGroups.length === 0 && modePartition.tucked.length > 0 ? (
                <section className={ui.studioTile}>
                  <p className="text-[14px] font-medium text-[#141518]">
                    Для режиму «{OS_MODE_META[osMode].label}» відкритих задач зараз немає.
                  </p>
                  <p className="mt-1 text-[12.5px] text-[var(--life-text-muted)]">
                    Решта задач згорнуті нижче — відкрий їх у 1 клік або перемкни режим OS у сайдбарі.
                  </p>
                </section>
              ) : (
                listGroups.map((group) => (
                  <section key={group.key} className={ui.studioTile}>
                    <div className="mb-3 flex items-baseline justify-between gap-2">
                      <h2
                        className={`text-[15px] font-semibold tracking-[-0.015em] ${
                          group.key === 'overdue' ? 'text-[#B62539]' : 'text-[#141518]'
                        }`}
                      >
                        {group.title}
                      </h2>
                      <span className="text-[12px] font-medium text-[var(--life-text-subtle)] tabular-nums">
                        {group.items.length}
                      </span>
                    </div>
                    <ul className="divide-y divide-[var(--life-separator)]/70">
                      {group.items.map((task) => renderTaskRow(task))}
                    </ul>
                  </section>
                ))
              )}

              {modePartition.tucked.length > 0 && modePartition.tuckedLabel && (
                <section className="rounded-[20px] bg-white/70 p-4 shadow-[0_0_0_1px_rgba(20,21,24,0.05)]">
                  <button
                    type="button"
                    onClick={() => setShowTuckedTasks((v) => !v)}
                    aria-expanded={showTuckedTasks}
                    className="flex min-h-9 w-full items-center justify-between gap-2 text-left text-[13.5px] font-semibold text-[var(--life-text-muted)] hover:text-[#141518]"
                  >
                    <span>
                      {modePartition.tuckedLabel} ({modePartition.tucked.length})
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 transition-transform ${showTuckedTasks ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {showTuckedTasks && (
                    <ul className="mt-3 divide-y divide-[var(--life-separator)]/70 border-t border-[var(--life-separator)]/60 pt-2">
                      {modePartition.tucked.map((task) => renderTaskRow(task))}
                    </ul>
                  )}
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* VIEW 2: ACTIONABLE 4-COLUMN KANBAN */}
      {view === 'kanban' && (
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {(
            [
              {
                key: 'todayUrgent',
                title: 'Сьогодні й термінові',
                badgeBg: '#FFD6C4',
                items: kanban.todayUrgent,
                quickMove: { label: '→ Завтра', patch: { due_date: addDaysIso(today, 1) } },
              },
              {
                key: 'scheduled',
                title: 'Заплановані',
                badgeBg: '#C8DFFE',
                items: kanban.scheduled,
                quickMove: { label: '→ Сьогодні', patch: { due_date: today } },
              },
              {
                key: 'backlog',
                title: 'Без дати',
                badgeBg: '#EFEFEC',
                items: kanban.backlog,
                quickMove: { label: '→ Сьогодні', patch: { due_date: today } },
              },
              {
                key: 'waitingBlocked',
                title: 'Очікую / Блок',
                badgeBg: '#DFD4FF',
                items: kanban.waitingBlocked,
                quickMove: { label: 'Зняти очікування', patch: { waiting_on: null } },
              },
            ] as const
          ).map((col) => (
            <div key={col.key} className={`${ui.studioTile} flex flex-col gap-3`}>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex rounded-full px-2.5 py-0.5 text-[12px] font-semibold text-[#141518]"
                  style={{ backgroundColor: col.badgeBg }}
                >
                  {col.title}
                </span>
                <span className="text-[12px] font-semibold text-[var(--life-text-subtle)] tabular-nums">
                  {col.items.length}
                </span>
              </div>

              {col.items.length === 0 ? (
                <p className="py-4 text-center text-[12.5px] text-[var(--life-text-subtle)]">
                  Порожньо
                </p>
              ) : (
                <div className="space-y-2">
                  {col.items.map((task) => (
                    <article
                      key={task.id}
                      className="rounded-[16px] bg-[var(--life-surface-subtle)] p-3 transition-colors hover:bg-[var(--life-surface-muted)]"
                    >
                      <div className="flex items-start gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleDone(task)}
                          aria-label="Завершити"
                          className="mt-0.5 shrink-0 text-[#c5c5c0] hover:text-[#141518]"
                        >
                          <Circle className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="min-w-0 flex-1 text-left text-[13.5px] font-medium leading-snug text-[#141518]"
                        >
                          {task.title}
                        </button>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 pl-6 text-[11.5px] text-[var(--life-text-muted)]">
                        <span>
                          {task.estimated_minutes ? `${task.estimated_minutes} хв` : ''}
                          {task.waiting_on ? ` · ${task.waiting_on}` : ''}
                        </span>
                        {col.key === 'waitingBlocked' && task.depends_on_task_id && !task.waiting_on ? (
                          <button
                            type="button"
                            onClick={() => setSelectedTaskId(task.depends_on_task_id ?? null)}
                            className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#141518] hover:bg-[#141518] hover:text-white"
                          >
                            Відкрити блокер →
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleInlinePatch(task.id, col.quickMove.patch)}
                            className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-[#141518] hover:bg-[#141518] hover:text-white"
                          >
                            {col.quickMove.label}
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* VIEW 3: BORDERLESS VIBRANT EISENHOWER BENTO MATRIX */}
      {view === 'matrix' && (
        <section className="grid gap-4 md:grid-cols-2">
          {(
            [
              {
                key: 'doNow',
                title: 'Зробити зараз',
                subtitle: 'Термінові або заплановані на сьогодні',
                bg: '#FFD6C4',
                items: matrix.doNow,
              },
              {
                key: 'schedule',
                title: 'Запланувати у фокус',
                subtitle: 'Важливі справи з датою або високим пріоритетом',
                bg: '#C8DFFE',
                items: matrix.schedule,
              },
              {
                key: 'quickWins',
                title: 'Між клієнтами (≤10 хв)',
                subtitle: 'Короткі справи для пауз у роботі',
                bg: '#FFDF91',
                items: matrix.quickWins,
              },
              {
                key: 'later',
                title: 'Колись / Без тиску',
                subtitle: 'Можна спокійно переглянути пізніше',
                bg: '#EFEFEC',
                items: matrix.later,
              },
            ] as const
          ).map((quad) => (
            <article
              key={quad.key}
              className={`${ui.entityTile} flex flex-col gap-3`}
              style={{ '--tile-bg': quad.bg } as React.CSSProperties}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                    {quad.title}
                  </h2>
                  <p className="text-[12.5px] text-[#141518]/70">{quad.subtitle}</p>
                </div>
                <span className="rounded-full bg-white/65 px-2.5 py-0.5 text-[12px] font-bold text-[#141518] tabular-nums">
                  {quad.items.length}
                </span>
              </div>

              {quad.items.length === 0 ? (
                <p className="py-3 text-[13px] text-[#141518]/60">Тут чисто, нічого не тисне.</p>
              ) : (
                <ul className="space-y-1.5">
                  {quad.items.map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-2.5 rounded-[14px] bg-white/75 px-3 py-2.5"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleDone(task)}
                          className="shrink-0 text-[#141518]/45 hover:text-[#141518]"
                        >
                          <Circle className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="min-w-0 flex-1 truncate text-left text-[13.5px] font-medium text-[#141518]"
                        >
                          {task.title}
                        </button>
                      </div>
                      {task.estimated_minutes && (
                        <span className="shrink-0 text-[11.5px] font-medium text-[#141518]/65 tabular-nums">
                          {task.estimated_minutes} хв
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </article>
          ))}
        </section>
      )}

      {/* VIEW 4: PROJECT TREE WITH VERTICAL BRANCHES */}
      {view === 'tree' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {projectTree.map((branch) => {
            const pId = branch.project?.id ?? '';
            const inputVal = treeProjectDraft[branch.key] ?? '';
            return (
              <section key={branch.key} className={`${ui.studioTile} flex flex-col justify-between gap-4`}>
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-3.5 w-3.5 rounded-full"
                        style={{ backgroundColor: branch.project?.color || '#7f858f' }}
                      />
                      <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                        {branch.project ? branch.project.name : 'Окремі задачі без проєкту'}
                      </h2>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                        {branch.doneCount}/{branch.totalCount}
                      </span>
                      <DotRail done={branch.doneCount} total={branch.totalCount} />
                    </div>
                  </div>

                  <ul className={`${ui.treeBranch} divide-y divide-[var(--life-separator)]/70`}>
                    {branch.tasks.map(({ task }) => renderTaskRow(task, { hideProject: true, compact: true }))}
                  </ul>
                </div>

                <div className="flex items-center gap-2 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 py-1.5">
                  <Plus className="h-3.5 w-3.5 shrink-0 text-[var(--life-text-subtle)]" aria-hidden="true" />
                  <input
                    type="text"
                    value={inputVal}
                    onChange={(e) =>
                      setTreeProjectDraft((prev) => ({ ...prev, [branch.key]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || !inputVal.trim()) return;
                      e.preventDefault();
                      const title = inputVal.trim();
                      startTransition(async () => {
                        const res = await quickCreateTaskInlineAction({
                          title,
                          projectId: pId || null,
                        });
                        if (res.ok) {
                          setTreeProjectDraft((prev) => ({ ...prev, [branch.key]: '' }));
                        }
                      });
                    }}
                    placeholder="+ Додати задачу у гілку… Enter"
                    className="min-h-8 min-w-0 flex-1 bg-transparent text-[13px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
                  />
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* VIEW 5: SINGLE-TASK FOCUS MODE (Powered by unified selectDayFocus) */}
      {view === 'focus' && (
        <section className="mx-auto max-w-2xl space-y-4">
          {focusResult.primary ? (
            <article
              className={ui.dreamCard}
              style={{
                background: 'linear-gradient(148deg, #1C1614 0%, #3A251B 55%, #633824 100%)',
                minBlockSize: 280,
              }}
            >
              <div className="relative z-10 flex items-center justify-between gap-2 text-[13px] text-white/75">
                <span className="inline-flex items-center gap-1.5">
                  <Target className="h-4 w-4" aria-hidden="true" />
                  Фокус зараз · {focusReasonLabels[focusResult.primary.reason] ?? 'Пріоритет'}
                </span>
                {focusPrimaryTask?.estimated_minutes && (
                  <span className="rounded-full bg-white/15 px-3 py-0.5 text-[12px] font-semibold text-white tabular-nums">
                    ~{focusPrimaryTask.estimated_minutes} хв
                  </span>
                )}
              </div>

              <div className="relative z-10 my-5">
                <button
                  type="button"
                  onClick={() => setSelectedTaskId(focusResult.primary!.task.id)}
                  className="text-left"
                >
                  <h2 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight text-white">
                    {focusResult.primary.task.title}
                  </h2>
                </button>
                {focusPrimaryTask?.notes && (
                  <p className="mt-2 line-clamp-3 text-[14px] text-white/75">
                    {focusPrimaryTask.notes}
                  </p>
                )}
              </div>

              {/* Built-in Pomodoro / 5-min anti-procrastination timer */}
              <div className="relative z-10 space-y-3">
                {focusTimerEnd ? (
                  <div className="flex items-center justify-between gap-3 rounded-[16px] bg-white/14 px-4 py-3">
                    <div className="flex items-center gap-2 text-[1.5rem] font-bold text-white tabular-nums">
                      <Clock className="h-5 w-5" aria-hidden="true" />
                      {Math.floor(focusRemaining / 60)}:{String(focusRemaining % 60).padStart(2, '0')}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusTimerEnd(null);
                        setFocusRemaining(0);
                        emitStopFocusTimer();
                      }}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/20 px-3.5 text-[13px] font-medium text-white"
                    >
                      <Square className="h-3.5 w-3.5" aria-hidden="true" />
                      Стоп
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {[5, 15, 25].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          setFocusRemaining(mins * 60);
                          setFocusTimerEnd(Date.now() + mins * 60 * 1000);
                          emitStartFocusTimer({
                            title: focusResult.primary!.task.title,
                            minutes: mins,
                            today,
                            taskId: focusResult.primary!.task.id,
                          });
                        }}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/12 px-3.5 text-[13px] font-medium text-white hover:bg-white/22"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Таймер {mins} хв
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isPending || !focusPrimaryTask}
                    onClick={() => {
                      if (focusPrimaryTask) handleToggleDone(focusPrimaryTask);
                    }}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-white px-5 text-[14px] font-semibold text-[#141518] hover:bg-white/90"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
                    Готово!
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFocusSkipIds((prev) => [...prev, focusResult.primary!.task.id])
                    }
                    className="min-h-11 rounded-full bg-white/12 px-4 text-[13.5px] font-medium text-white hover:bg-white/20"
                  >
                    Показати іншу справу
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTaskId(focusResult.primary!.task.id)}
                    className="min-h-11 rounded-full bg-white/10 px-4 text-[13.5px] font-medium text-white/85 hover:bg-white/18"
                  >
                    Деталі й підзадачі
                  </button>
                </div>
              </div>
            </article>
          ) : (
            <EmptyState
              icon={<CalendarDays className="h-5 w-5" aria-hidden="true" />}
              title="На фокус зараз немає відкритих задач"
              description="Усі справи на сьогодні вже зроблено: можна спокійно перепочити або переглянути список."
              action={
                focusSkipIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setFocusSkipIds([])}
                    className="min-h-10 rounded-full bg-[#141518] px-4 text-sm font-medium text-[#FCFCFA]"
                  >
                    Повернути пропущені
                  </button>
                ) : undefined
              }
            />
          )}

          {focusResult.alternatives.length > 0 && (
            <section className={ui.studioTile}>
              <h3 className="mb-2.5 text-[14px] font-semibold text-[#141518]">
                Альтернативи, якщо хочеться перемкнутися
              </h3>
              <ul className="divide-y divide-[var(--life-separator)]/70">
                {focusResult.alternatives.map((alt) => {
                  const fullAlt = taskById.get(alt.task.id);
                  return fullAlt ? renderTaskRow(fullAlt, { compact: true }) : null;
                })}
              </ul>
            </section>
          )}
        </section>
      )}

      {/* Right SlideOver (desktop) / BottomSheet (mobile) for Task Details */}
      <TaskDetailDrawer
        task={selectedTask}
        allTasks={tasks}
        projects={projects}
        today={today}
        timezone={timezone}
        onClose={() => setSelectedTaskId(null)}
      />

      {/* Projects Manager in Craft DrawerSheet */}
      <DrawerSheet
        open={projectsDrawerOpen}
        onClose={() => setProjectsDrawerOpen(false)}
        title="Проєкти"
        subtitle="Створення, архів та кольори проєктів"
      >
        <ProjectManager projects={projects} />
      </DrawerSheet>
    </div>
  );
}
