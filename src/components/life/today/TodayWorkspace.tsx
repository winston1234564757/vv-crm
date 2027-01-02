'use client';

import { useEffect, useMemo, useRef, useState, useTransition, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  CloudSun,
  Coffee,
  Flame,
  Lightbulb,
  Minus,
  Play,
  Plus,
  ShoppingBasket,
  Sparkles,
  Square,
  Store,
  Target,
  Wallet,
  WalletCards,
  Zap,
} from 'lucide-react';
import {
  createQuickHabitAction,
  logWeeklyRhythmBlockAction,
  rescheduleTasksDateAction,
  toggleTodayHabitAction,
  undoWeeklyRhythmBlockAction,
} from '@/app/life/(app)/actions';
import { useLifeMode } from '@/components/life/LifeModeContext';
import {
  patchTaskInlineAction,
  quickCreateTaskInlineAction,
} from '@/app/life/(app)/tasks/actions';
import { QuickTransactionDrawer } from '@/components/life/finance/QuickTransactionDrawer';
import { JorvisPulseCard } from '@/components/life/jorvis/JorvisPulseCard';
import { TaskDetailDrawer } from '@/components/life/tasks/TaskDetailDrawer';
import { ShopTemplatesStrip } from '@/components/life/tasks/TaskTemplatesPanel';
import { formatTimeBlockRange } from '@/components/life/tasks/types';
import { emitStartFocusTimer, emitStopFocusTimer } from '@/components/life/ui/GlobalFocusTimer';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import { AREA_BENTO_THEMES } from '@/lib/life/domain/aims';
import {
  fitsShopWindow,
  selectDayFocus,
  type DayFocusMode,
  type StuckOption,
  type UrgentPaymentAlert,
} from '@/lib/life/domain/day-focus';
import { resolveFocusTimerTarget } from '@/lib/life/domain/focus-timer';
import { defaultTaskDraftForMode } from '@/lib/life/domain/hierarchy';
import type { LifeAccountRow, LifeCategoryRow, LifeTransactionRow } from '@/lib/life/domain/finance';
import { splitMinorParts } from '@/lib/life/domain/finance-view';
import { formatMinor } from '@/lib/life/domain/money';
import {
  HABIT_TIER_LABELS,
  resolveDefaultHabitTier,
  type HabitTierLevel,
} from '@/lib/life/domain/habits-elastic';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import type { LifeProjectRow, LifeTaskRow } from '@/lib/life/domain/tasks';
import type { LifeTaskTemplateRow } from '@/lib/life/domain/task-templates';
import type { TodayDebtsSummary, TodayHabitsSummary } from '@/lib/life/domain/today-view';
import type { JorvisInsightRow } from '@/lib/life/ai/types';
import type { WeatherSnapshot } from '@/lib/life/services/weather';

type AccountWithBalance = LifeAccountRow & { balance_minor: number };
type PlanTab = 'today' | 'overdue' | 'quick' | 'nodate';

export type TodayAimPreview = {
  id: string;
  title: string;
  area: string;
  progressPct: number;
};

export type TodayShopPulse = {
  totalMinor: number;
  todayCount: number;
  weekCount: number;
  weekSeries: number[];
};

export type TodayAreaBadge = {
  key: string;
  label: string;
  hasAttention: boolean;
};

type Props = {
  ownerId: string;
  greeting: string;
  dateLabel: string;
  today: string;
  timezone: string;
  initialTime: number;
  kyivHour: number;
  initialMode?: DayFocusMode;
  weather: WeatherSnapshot | null;
  allTasks: LifeTaskRow[];
  projects: LifeProjectRow[];
  stoppedProjectIds: string[];
  completedTodayCount: number;
  timeBlocks: LifeTaskRow[];
  // Unified Finance & Debts (occurred_on <= today)
  accounts: AccountWithBalance[];
  categories: LifeCategoryRow[];
  transactions: LifeTransactionRow[];
  liquidTotalMinor: number;
  freeUntilNextMinor: number | null;
  nextPaymentDate: string | null;
  urgentPayment: UrgentPaymentAlert | null;
  spentTodayMinor: number;
  expenseWeekSeries: number[];
  debtsSummary: TodayDebtsSummary;
  // Shop, Habits, Rhythm, Aims, Areas
  shopPulse: TodayShopPulse | null;
  habits: TodayHabitsSummary;
  rhythmSessionsWeek: number;
  rhythmBlocksTarget: number;
  rhythmMinutes: number;
  aims: TodayAimPreview[];
  aimAreaEntries?: readonly (readonly [string, string | null])[];
  areaBadges: TodayAreaBadge[];
  templates?: LifeTaskTemplateRow[];
  jorvisPulse?: JorvisInsightRow | null;
  jorvisAutoDailyPulse?: boolean;
  jorvisShowHomeCard?: boolean;
};

const FOCUS_REASON_UK: Record<string, string> = {
  ACTIVE: 'Зараз у таймблоку',
  SHOP_WINDOW: 'Між клієнтами',
  OVERDUE: 'Прострочена',
  MISSED: 'Пропущений слот',
  TODAY: 'Головна на сьогодні',
  BACKLOG: 'З черги',
  QUIET: 'Спокійний ритм',
};

const MODE_OPTIONS: { value: DayFocusMode; label: string }[] = [
  { value: 'steady', label: 'Звичайний' },
  { value: 'shop', label: 'Між клієнтами' },
  { value: 'deep', label: 'Глибокий' },
  { value: 'heavy_shift', label: 'Мінімум' },
  { value: 'rest', label: 'Вихідний' },
];

function MoneySplit({ minor, size = 'card' }: { minor: number; size?: 'card' | 'small' }) {
  const { sign, whole, frac } = splitMinorParts(minor);
  return (
    <span className="whitespace-nowrap font-bold tracking-[-0.03em] tabular-nums leading-none">
      <span
        className={
          size === 'card'
            ? 'text-[clamp(1.25rem,4.8vw,1.5rem)]'
            : 'text-[clamp(1.0625rem,4.1vw,1.25rem)]'
        }
      >
        {sign}
        {whole}
      </span>
      <span className={size === 'card' ? 'text-[13px] font-semibold opacity-55' : 'text-[11px] font-semibold opacity-55'}>
        {frac} ₴
      </span>
    </span>
  );
}

function MiniSparkline({
  values,
  bars = false,
  label,
}: {
  values: number[];
  bars?: boolean;
  label: string;
}) {
  if (values.length !== 7) return null;
  const maxVal = Math.max(1, ...values);
  const pts = values.map((v, i) => ({
    x: 6 + i * 31,
    y: 36 - Math.round((v / maxVal) * 30),
  }));
  const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <svg
      viewBox="0 0 198 40"
      className="h-9 w-full text-[#141518]"
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
    >
      {bars ? (
        pts.map((p, i) => (
          <rect
            key={p.x}
            x={p.x - 6}
            y={Math.min(35, p.y)}
            width="14"
            height={Math.max(4, 38 - Math.min(35, p.y))}
            rx="4"
            fill="currentColor"
            opacity={i === 6 ? 0.9 : 0.28}
          />
        ))
      ) : (
        <>
          <polygon points={`6,39 ${poly} 192,39`} fill="currentColor" opacity="0.11" />
          <polyline
            points={poly}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <circle cx={pts[6].x} cy={pts[6].y} r="3.4" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

export function TodayWorkspace({
  ownerId,
  greeting,
  dateLabel,
  today,
  timezone,
  initialTime,
  kyivHour,
  weather,
  allTasks,
  projects,
  stoppedProjectIds,
  completedTodayCount,
  timeBlocks,
  accounts,
  categories,
  transactions,
  liquidTotalMinor,
  freeUntilNextMinor,
  nextPaymentDate,
  urgentPayment,
  spentTodayMinor,
  expenseWeekSeries,
  debtsSummary,
  shopPulse,
  habits,
  rhythmSessionsWeek,
  rhythmBlocksTarget,
  rhythmMinutes,
  aims,
  aimAreaEntries = [],
  areaBadges,
  templates = [],
  jorvisPulse = null,
  jorvisAutoDailyPulse = true,
  jorvisShowHomeCard = true,
}: Props) {
  const router = useRouter();
  const composerInputRef = useRef<HTMLInputElement>(null);
  const [busy, startTransition] = useTransition();

  // Interactive day mode & focus controls (single global source of truth from LifeModeContext)
  const { mode, setMode: setGlobalMode } = useLifeMode();
  const [skipIds, setSkipIds] = useState<string[]>([]);
  const [forcedFocusId, setForcedFocusId] = useState<string | null>(null);
  const [stuckOpen, setStuckOpen] = useState(false);
  const [showQuietQueue, setShowQuietQueue] = useState(false);
  const [timer, setTimer] = useState<{ label: string; totalSec: number; endMs: number; remaining: number } | null>(null);

  // Plan tabs & 1-line inline task composer
  const [planTab, setPlanTab] = useState<PlanTab>('today');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDue, setDraftDue] = useState<string | null>(today);
  const [draftQuick, setDraftQuick] = useState(false);

  // Quick habit inline adder (when 0 habits or toggled)
  const [habitAddOpen, setHabitAddOpen] = useState(false);
  const [habitDraft, setHabitDraft] = useState('');

  // Evening summary toggle (auto-open from 18:00)
  const [eveningOpen, setEveningOpen] = useState(kyivHour >= 18);

  // Mounted Craft Drawers (Level 2 = Level 1!)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [txDrawerOpen, setTxDrawerOpen] = useState(false);
  const [txInitialKind, setTxInitialKind] = useState<LifeTransactionRow['kind']>('expense');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // Countdown timer tick (pure interval callback, React 19 clean)
  const timerEndMs = timer?.endMs;
  useEffect(() => {
    if (!timerEndMs) return;
    const id = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((timerEndMs - Date.now()) / 1000));
      setTimer((prev) => (prev ? { ...prev, remaining: rem } : null));
      if (rem === 0) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [timerEndMs]);

  const projectMap = useMemo(
    () => new Map<string, LifeProjectRow>(projects.map((p) => [p.id, p])),
    [projects],
  );
  const taskMap = useMemo(
    () => new Map<string, LifeTaskRow>(allTasks.map((t) => [t.id, t])),
    [allTasks],
  );
  const subtasksCountByParent = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const t of allTasks) {
      if (!t.parent_task_id || t.deleted_at) continue;
      const cur = map.get(t.parent_task_id) ?? { total: 0, done: 0 };
      cur.total += 1;
      if (t.status === 'done') cur.done += 1;
      map.set(t.parent_task_id, cur);
    }
    return map;
  }, [allTasks]);

  const openRootTasks = useMemo(
    () => allTasks.filter((t) => !t.deleted_at && t.status === 'todo' && !t.parent_task_id),
    [allTasks],
  );

  const overdueTasks = useMemo(
    () => openRootTasks.filter((t) => t.due_date !== null && t.due_date < today),
    [openRootTasks, today],
  );
  const todayTasks = useMemo(
    () => openRootTasks.filter((t) => t.due_date === today),
    [openRootTasks, today],
  );
  const aimAreaById = useMemo(
    () => new Map<string, string | null>(aimAreaEntries),
    [aimAreaEntries],
  );
  const quickClientTasks = useMemo(
    () => openRootTasks.filter((t) => fitsShopWindow(t, 20)),
    [openRootTasks],
  );
  const noDateTasks = useMemo(
    () => openRootTasks.filter((t) => t.due_date === null),
    [openRootTasks],
  );

  // Unified Focus Coach powered by selectDayFocus
  const focusResult = useMemo(() => {
    const archivedSet = new Set(projects.filter((p) => p.archived_at !== null).map((p) => p.id));
    const stoppedSet = new Set(stoppedProjectIds);
    const candidates = allTasks.filter(
      (t) => !t.deleted_at && t.status === 'todo' && !skipIds.includes(t.id),
    );
    return selectDayFocus({
      tasks: candidates,
      stoppedProjectIds: stoppedSet,
      archivedProjectIds: archivedSet,
      now: new Date(initialTime),
      timezone,
      mode: showQuietQueue && (mode === 'rest' || mode === 'heavy_shift') ? 'steady' : mode,
      availableMinutes: mode === 'shop' ? 20 : 45,
      urgentPayment,
      projectAreaById: new Map(projects.map((p) => [p.id, p.area ?? null])),
      aimAreaById,
    });
  }, [allTasks, projects, stoppedProjectIds, skipIds, initialTime, timezone, mode, showQuietQueue, urgentPayment, aimAreaById]);

  const activeFocusTask = useMemo(() => {
    if (forcedFocusId) {
      const forced = taskMap.get(forcedFocusId);
      if (forced && forced.status === 'todo' && !forced.deleted_at) return forced;
    }
    if (!focusResult.primary) return null;
    return taskMap.get(focusResult.primary.task.id) ?? null;
  }, [forcedFocusId, focusResult.primary, taskMap]);

  const selectedTask = selectedTaskId ? taskMap.get(selectedTaskId) ?? null : null;
  const tomorrow = addDaysIso(today, 1);

  function startCountdown(
    label: string,
    minutes: number,
    nowMs: number,
    overrideTarget?: { id: string; title: string } | null,
  ) {
    const totalSec = minutes * 60;
    const resolved = resolveFocusTimerTarget(label, activeFocusTask, overrideTarget);
    setTimer({
      label,
      totalSec,
      endMs: nowMs + totalSec * 1000,
      remaining: totalSec,
    });
    emitStartFocusTimer({
      title: resolved.title,
      minutes,
      today,
      taskId: resolved.taskId,
    });
  }

  function handleModeChange(nextMode: DayFocusMode) {
    setGlobalMode(nextMode);
    setShowQuietQueue(false);
    setForcedFocusId(null);
    setStuckOpen(false);
    if (nextMode === 'shop') {
      setPlanTab('quick');
    } else if (planTab === 'quick') {
      setPlanTab('today');
    }
  }

  function handleStuckPick(opt: StuckOption, nowMs: number) {
    setStuckOpen(false);
    if (opt.kind === 'micro_step_5m') {
      startCountdown('Мікро-крок · 5 хв', opt.minutes, nowMs);
      return;
    }
    if (opt.kind === 'quick_alt_10m' && opt.taskId) {
      const target = taskMap.get(opt.taskId);
      setForcedFocusId(opt.taskId);
      startCountdown('Швидка дія · 10 хв', opt.minutes, nowMs, {
        id: opt.taskId,
        title: target?.title ?? opt.label,
      });
      return;
    }
    startCountdown('Свідома пауза · 15 хв', opt.minutes, nowMs, null);
  }

  function handleCompleteTask(task: LifeTaskRow) {
    setFeedback(null);
    const nextStatus = task.status === 'done' ? 'todo' : 'done';
    startTransition(async () => {
      const res = await patchTaskInlineAction(task.id, {
        status: nextStatus,
      });
      if (res.ok) {
        if (forcedFocusId === task.id) setForcedFocusId(null);
        if (nextStatus === 'done') {
          emitLifeToast({
            message: `Готово: «${task.title}»`,
            tone: 'ok',
            undoLabel: 'Повернути',
            onUndo: async () => {
              await patchTaskInlineAction(task.id, { status: 'todo' });
              router.refresh();
            },
          });
        }
        router.refresh();
      } else if (res.error) {
        setFeedback({ tone: 'err', text: res.error });
      }
    });
  }

  function handleQuickCreateTask() {
    const clean = draftTitle.trim();
    if (!clean || busy) return;
    setFeedback(null);
    const modeDraft = defaultTaskDraftForMode(mode);
    const complexityTier = draftQuick ? 1 : modeDraft.complexity_tier;
    const interruptible = draftQuick ? true : modeDraft.interruptible;
    const estimatedMinutes = draftQuick ? 10 : modeDraft.estimated_minutes;
    startTransition(async () => {
      const res = await quickCreateTaskInlineAction({
        title: clean,
        dueDate: draftDue,
        complexityTier,
        interruptible,
        estimatedMinutes,
      });
      if (res.ok) {
        setDraftTitle('');
        router.refresh();
      } else if (res.error) {
        setFeedback({ tone: 'err', text: res.error });
      }
    });
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleQuickCreateTask();
    }
  }

  function handleToggleHabit(habitId: string, explicitTier?: HabitTierLevel) {
    const tierToUse = explicitTier ?? resolveDefaultHabitTier(mode);
    startTransition(async () => {
      const res = await toggleTodayHabitAction(habitId, today, tierToUse);
      if (res.ok) router.refresh();
      else if (res.error) setFeedback({ tone: 'err', text: res.error });
    });
  }

  function handleQuickHabitAdd() {
    const clean = habitDraft.trim();
    if (!clean || busy) return;
    startTransition(async () => {
      const res = await createQuickHabitAction(clean);
      if (res.ok) {
        setHabitDraft('');
        setHabitAddOpen(false);
        router.refresh();
      } else if (res.error) {
        setFeedback({ tone: 'err', text: res.error });
      }
    });
  }

  function handleLogBlock() {
    startTransition(async () => {
      const res = await logWeeklyRhythmBlockAction(today);
      if (res.ok) {
        emitLifeToast({
          message: `Зараховано блок ${rhythmMinutes} хв у тижневий мінімум`,
          tone: 'ok',
          undoLabel: '−1',
          onUndo: async () => {
            await undoWeeklyRhythmBlockAction(today);
            router.refresh();
          },
        });
        router.refresh();
      } else if (res.error) {
        setFeedback({ tone: 'err', text: res.error });
      }
    });
  }

  function handleUndoBlock() {
    startTransition(async () => {
      const res = await undoWeeklyRhythmBlockAction(today);
      if (res.ok) {
        emitLifeToast({ message: 'Останній блок за сьогодні скасовано', tone: 'ok' });
        router.refresh();
      } else if (res.error) {
        setFeedback({ tone: 'err', text: res.error });
      }
    });
  }

  function handleBulkMove(taskIds: string[], targetDate: string, okText: string) {
    if (taskIds.length === 0 || busy) return;
    startTransition(async () => {
      const res = await rescheduleTasksDateAction(taskIds, targetDate);
      if (res.ok) {
        setFeedback({ tone: 'ok', text: okText });
        router.refresh();
      } else if (res.error) {
        setFeedback({ tone: 'err', text: res.error });
      }
    });
  }

  function openTxDrawer(kind: LifeTransactionRow['kind']) {
    setTxInitialKind(kind);
    setTxDrawerOpen(true);
  }

  const visiblePlanTasks =
    planTab === 'today'
      ? todayTasks
      : planTab === 'overdue'
        ? overdueTasks
        : planTab === 'quick'
          ? quickClientTasks
          : noDateTasks;

  const moneyPrimaryMinor = freeUntilNextMinor ?? liquidTotalMinor;
  const moneyPrimaryLabel = freeUntilNextMinor !== null ? 'Вільні гроші' : 'На рахунках';
  const moneySubtitle =
    nextPaymentDate !== null
      ? `До ${nextPaymentDate.split('-').reverse().slice(0, 2).join('.')}`
      : spentTodayMinor > 0
        ? `Сьогодні: −${formatMinor(spentTodayMinor).replace(',00 ₴', ' ₴')}`
        : 'Без витрат сьогодні';

  const timerPct = timer
    ? Math.min(100, Math.round(((timer.totalSec - timer.remaining) / timer.totalSec) * 100))
    : 0;

  return (
    <div data-life-area="today" className="mx-auto min-w-0 max-w-[1160px] space-y-5 pb-10">
      {/* 1. CLEAN CRAFT HEADER (ZERO town.webp) */}
      <header className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span className="capitalize">{dateLabel}</span>
            {weather ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#141518]">
                  <CloudSun className="h-3.5 w-3.5 text-[#1646CB]" aria-hidden="true" />
                  {weather.place} {weather.degrees > 0 ? `+${weather.degrees}°` : `${weather.degrees}°`} · {weather.sky}
                </span>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums text-[#0A7A53] font-semibold">
              Виконано {completedTodayCount}
            </span>
          </div>
          <h1 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
            {greeting}
          </h1>
        </div>

        <div className="w-full lg:w-auto">
          <SegmentedControl<DayFocusMode>
            ariaLabel="Режим дня"
            value={mode}
            onChange={handleModeChange}
            options={MODE_OPTIONS}
          />
        </div>
      </header>

      {/* EVENING CONSOLIDATED SUMMARY (elevated above the fold from 18:00) */}
      {kyivHour >= 18 && eveningOpen ? (
        <section aria-label="Вечірній підсумок дня" className={`${ui.studioTile} space-y-3`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                Вечірній підсумок
              </h2>
              <p className="text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
                Закрито {completedTodayCount} задач · витрачено{' '}
                {spentTodayMinor > 0 ? formatMinor(spentTodayMinor) : '0 ₴'} · звички{' '}
                {habits.doneToday}/{habits.total}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {todayTasks.length > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    handleBulkMove(
                      todayTasks.map((t) => t.id),
                      tomorrow,
                      `Перенесено ${todayTasks.length} справ на завтра. Можна відпочивати!`,
                    )
                  }
                  className="min-h-9 rounded-full bg-[#141518] px-4 text-[12.5px] font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
                >
                  Перенести решту ({todayTasks.length}) на завтра
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setEveningOpen(false)}
                className="min-h-9 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
              >
                Згорнути
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {/* 2. 2-SECOND QUICK ACTIONS BAR (DIRECT LIVE DRAWERS, ZERO PAGE JUMP) */}
      <nav
        aria-label="Швидкі дії дня"
        className="flex min-w-0 max-w-full flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible"
      >
        <button
          type="button"
          onClick={() => openTxDrawer('expense')}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.42)] transition-colors hover:bg-[#23252a]"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          Витрата
        </button>

        <button
          type="button"
          onClick={() => openTxDrawer('income')}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.06)] transition-colors hover:bg-[var(--life-surface-subtle)]"
        >
          <Plus className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
          Дохід
        </button>

        <button
          type="button"
          onClick={() => {
            setPlanTab('today');
            composerInputRef.current?.focus();
          }}
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.06)] transition-colors hover:bg-[var(--life-surface-subtle)]"
        >
          <Plus className="h-3.5 w-3.5 text-[#1646CB]" aria-hidden="true" />
          Задача
        </button>

        <button
          type="button"
          onClick={() => setPlanTab('quick')}
          className={`inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors ${
            planTab === 'quick'
              ? 'bg-[#FFDF91] text-[#141518]'
              : 'bg-[#FFDF91]/65 text-[#141518] hover:bg-[#FFDF91]'
          }`}
        >
          <Zap className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
          Між клієнтами · {quickClientTasks.length}
        </button>

        <Link
          href="/life/inbox?add=thought"
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.06)] transition-colors hover:bg-[var(--life-surface-subtle)]"
        >
          <Lightbulb className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
          Думка
        </Link>

        <Link
          href="/life/areas?view=shopping"
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.06)] transition-colors hover:bg-[var(--life-surface-subtle)]"
        >
          <ShoppingBasket className="h-3.5 w-3.5 text-[#0F6E76]" aria-hidden="true" />
          Покупки
        </Link>
      </nav>

      {feedback ? (
        <p
          role={feedback.tone === 'err' ? 'alert' : 'status'}
          className={`rounded-[16px] px-4 py-2.5 text-[13px] font-medium ${
            feedback.tone === 'err'
              ? 'bg-[var(--life-error-tint)] text-[var(--life-error)]'
              : 'bg-[#C9F0C4] text-[#141518]'
          }`}
        >
          {feedback.text}
        </p>
      ) : null}

      {/* 3. ASYMMETRIC ROW 1 (7 + 5): FOCUS COACH HERO + 2x2 COLOR BENTO PULSE */}
      {mode === 'shop' && templates.length > 0 ? (
        <ShopTemplatesStrip templates={templates} today={today} />
      ) : null}

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-label="Головний фокус і пульс дня">
        {/* LEFT 7 COLS: OBSIDIAN-EMERALD FOCUS COACH (selectDayFocus) */}
        <article
          className={`${ui.dreamCard} lg:col-span-7`}
          style={{
            background: 'linear-gradient(148deg, #141718 0%, #1B2826 55%, #23423C 100%)',
            minBlockSize: 274,
          }}
        >
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-white/75">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Target className="h-4 w-4 text-[#C9F0C4]" aria-hidden="true" />
              {focusResult.quiet && !forcedFocusId
                ? mode === 'rest'
                  ? 'Вихідний · режим відновлення'
                  : mode === 'heavy_shift'
                    ? 'Важка зміна · без перевантаження'
                    : 'Спокійний день'
                : `Фокус зараз · ${FOCUS_REASON_UK[focusResult.reason] ?? 'Пріоритет'}`}
            </span>

            <div className="flex items-center gap-2">
              {urgentPayment && (urgentPayment.overdueCount > 0 || urgentPayment.freeMinor < 0) ? (
                <Link
                  href="/life/finance"
                  className="inline-flex items-center gap-1 rounded-full bg-[#FFD6C4] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#583425]"
                >
                  {urgentPayment.overdueCount > 0
                    ? `Платежі · ${urgentPayment.overdueCount} простроч.`
                    : 'Дефіцит до платежу'}
                </Link>
              ) : null}

              {activeFocusTask?.estimated_minutes ? (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[12px] font-semibold text-white tabular-nums">
                  ~{activeFocusTask.estimated_minutes} хв
                </span>
              ) : null}
            </div>
          </div>

          <div className="relative z-10 my-5 space-y-2">
            {activeFocusTask ? (
              <>
                {activeFocusTask.project_id && projectMap.get(activeFocusTask.project_id) ? (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-0.5 text-[12px] text-white/85">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor: projectMap.get(activeFocusTask.project_id)?.color ?? '#C9F0C4',
                      }}
                    />
                    {projectMap.get(activeFocusTask.project_id)?.name}
                  </div>
                ) : null}

                <button
                  type="button"
                  onClick={() => setSelectedTaskId(activeFocusTask.id)}
                  className="block text-left transition-opacity hover:opacity-85"
                >
                  <h2 className="text-[1.45rem] font-bold tracking-[-0.025em] leading-snug text-white sm:text-[1.65rem]">
                    {activeFocusTask.title}
                  </h2>
                </button>

                {activeFocusTask.notes ? (
                  <p className="line-clamp-2 max-w-[54ch] text-[13.5px] text-white/70">
                    {activeFocusTask.notes}
                  </p>
                ) : null}
              </>
            ) : (
              <div className="space-y-2 py-1">
                <h2 className="text-[1.4rem] font-bold tracking-[-0.025em] text-white sm:text-[1.55rem]">
                  {mode === 'rest' || mode === 'heavy_shift'
                    ? 'Сьогодні без тиску. Сили важливіші.'
                    : 'На сьогодні головні справи виконано'}
                </h2>
                <p className="max-w-[52ch] text-[13.5px] text-white/72">
                  {mode === 'rest' || mode === 'heavy_shift'
                    ? 'Обов’язкових термінових задач немає. Можеш перепочити або відкрити чергу за бажанням.'
                    : 'Можеш спокійно закрити вечір або підкинути одну легку справу в рядок нижче.'}
                </p>
              </div>
            )}
          </div>

          {/* Live in-hero timer bar when active */}
          {timer ? (
            <div className="relative z-10 mb-3 space-y-2 rounded-[16px] bg-white/12 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-white">
                  <Clock className="h-4 w-4 text-[#C9F0C4]" aria-hidden="true" />
                  <span className="text-[12.5px] font-medium text-white/80">{timer.label}</span>
                  <strong className="text-[18px] font-bold tabular-nums">
                    {timer.remaining === 0
                      ? 'Готово!'
                      : `${Math.floor(timer.remaining / 60)}:${String(timer.remaining % 60).padStart(2, '0')}`}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTimer(null);
                    emitStopFocusTimer();
                  }}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white/18 px-3 text-[12px] font-medium text-white hover:bg-white/25"
                >
                  <Square className="h-3 w-3" aria-hidden="true" />
                  {timer.remaining ? 'Стоп' : 'Сховати'}
                </button>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/18">
                <div
                  className="h-full rounded-full bg-[#C9F0C4] transition-all duration-300"
                  style={{ width: `${timerPct}%` }}
                />
              </div>
            </div>
          ) : null}

          {/* 3-click "Я застряг" translucent panel (ZERO <details>) */}
          {stuckOpen ? (
            <div className="relative z-10 mb-3 space-y-2 rounded-[18px] bg-black/25 p-3.5">
              <p className="text-[12px] font-medium text-white/75">
                Обери 1 легкий вихід без тиску:
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {focusResult.stuckOptions.map((opt) => (
                  <button
                    key={opt.kind}
                    type="button"
                    onClick={() => handleStuckPick(opt, Date.now())}
                    className="rounded-[14px] bg-white/14 px-3 py-2.5 text-left text-[12.5px] font-medium text-white transition-colors hover:bg-white/24"
                  >
                    <span className="block font-semibold">{opt.label}</span>
                    <span className="mt-0.5 block text-[11px] text-white/65 tabular-nums">
                      {opt.minutes} хв
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Bottom Action Strip */}
          <div className="relative z-10 flex flex-wrap items-center gap-1.5 sm:gap-2">
            {activeFocusTask ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCompleteTask(activeFocusTask)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-[#141518] transition-colors hover:bg-white/90 disabled:opacity-50 sm:min-h-10 sm:px-4 sm:text-[13.5px]"
                >
                  <CheckCircle2 className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
                  Готово!
                </button>

                <button
                  type="button"
                  onClick={() => startCountdown('Старт · 5 хв', 5, Date.now())}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white/14 px-3 text-[12.5px] font-medium text-white hover:bg-white/22 sm:min-h-10 sm:px-3.5 sm:text-[13px]"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  5 хв
                </button>

                <button
                  type="button"
                  aria-expanded={stuckOpen}
                  onClick={() => setStuckOpen((v) => !v)}
                  className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[12.5px] font-medium transition-colors sm:min-h-10 sm:px-3.5 sm:text-[13px] ${
                    stuckOpen
                      ? 'bg-[#FFDF91] text-[#141518] font-semibold'
                      : 'bg-white/12 text-white hover:bg-white/20'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  Я застряг
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForcedFocusId(null);
                    setSkipIds((prev) => [...prev, activeFocusTask.id]);
                  }}
                  className="min-h-9 rounded-full bg-white/10 px-3 text-[12px] font-medium text-white/85 hover:bg-white/18 sm:min-h-10 sm:px-3.5 sm:text-[12.5px]"
                >
                  Інша
                </button>
              </>
            ) : (
              <>
                {(mode === 'rest' || mode === 'heavy_shift') && !showQuietQueue ? (
                  <button
                    type="button"
                    onClick={() => setShowQuietQueue(true)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/16 px-4 text-[13px] font-medium text-white hover:bg-white/24"
                  >
                    Показати чергу за бажанням
                  </button>
                ) : null}
                {skipIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setSkipIds([])}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-semibold text-[#141518]"
                  >
                    Повернути пропущені
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => startCountdown('Спокійна пауза · 15 хв', 15, Date.now())}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/12 px-3.5 text-[13px] font-medium text-white hover:bg-white/20"
                >
                  <Coffee className="h-3.5 w-3.5" aria-hidden="true" />
                  Пауза 15 хв
                </button>
              </>
            )}
          </div>
        </article>

        {/* RIGHT 5 COLS: 2x2 BORDERLESS VIBRANT COLOR BENTO PULSE */}
        <div className="grid grid-cols-2 gap-3 lg:col-span-5">
          {/* 1. MONEY (SKY #C8DFFE — 100% synced with /life/finance occurred_on <= today) */}
          <article
            className={`${ui.entityTile} flex flex-col justify-between gap-2.5 !p-4`}
            style={{ ['--tile-bg' as string]: '#C8DFFE' }}
          >
            <div className="flex items-center justify-between gap-1">
              <Link
                href="/life/finance"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#141518] hover:opacity-75"
              >
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                {moneyPrimaryLabel}
              </Link>
              <Link href="/life/finance" aria-label="Відкрити фінанси" className="text-[#141518]/65 hover:text-[#141518]">
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="space-y-0.5">
              <MoneySplit minor={moneyPrimaryMinor} size="small" />
              <p className="truncate text-[11.5px] font-medium text-[#141518]/65">{moneySubtitle}</p>
            </div>

            <MiniSparkline values={expenseWeekSeries} label="Витрати за останні 7 днів" />
          </article>

          {/* 2. MOBIMARKET (AMBER #FFDF91) */}
          <article
            className={`${ui.entityTile} flex flex-col justify-between gap-2.5 !p-4`}
            style={{ ['--tile-bg' as string]: '#FFDF91' }}
          >
            <div className="flex items-center justify-between gap-1">
              <Link
                href="/life/areas?area=shop"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#141518] hover:opacity-75"
              >
                <Store className="h-3.5 w-3.5" aria-hidden="true" />
                МобіМаркет
              </Link>
              <Link href="/life/areas?area=shop" aria-label="Відкрити магазин" className="text-[#141518]/65 hover:text-[#141518]">
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="space-y-0.5">
              {shopPulse ? (
                <>
                  <MoneySplit minor={shopPulse.totalMinor} size="small" />
                  <p className="truncate text-[11.5px] font-medium text-[#141518]/65 tabular-nums">
                    Виторг CRM · 7 дн. · чеків: {shopPulse.todayCount}
                  </p>
                </>
              ) : (
                <>
                  <span className="text-[18px] font-bold text-[#141518]">Тиша</span>
                  <p className="text-[11.5px] text-[#141518]/65">Дані CRM підтягнуться при продажах</p>
                </>
              )}
            </div>

            {shopPulse ? (
              <MiniSparkline values={shopPulse.weekSeries} bars label="Продажі за останні 7 днів" />
            ) : (
              <div className="h-9" />
            )}
          </article>

          {/* 3. HABITS TODAY (MINT #C9F0C4 — LIVE 1-TAP V2 CHECKBOXES) */}
          <article
            className={`${ui.entityTile} flex flex-col justify-between gap-2 !p-4`}
            style={{ ['--tile-bg' as string]: '#C9F0C4' }}
          >
            <div className="flex items-center justify-between gap-1">
              <Link
                href="/life/habits"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#141518] hover:opacity-75"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Звички
              </Link>
              <span className="rounded-full bg-white/65 px-2 py-0.5 text-[11px] font-bold text-[#141518] tabular-nums">
                {habits.doneToday}/{habits.total}
              </span>
            </div>

            {habits.items.length > 0 ? (
              <ul className="space-y-1.5">
                {habits.items.slice(0, 3).map((habit) => {
                  const defaultTier = resolveDefaultHabitTier(mode);
                  return (
                    <li
                      key={habit.id}
                      className="flex items-center gap-1 rounded-[10px] bg-white/65 px-2 py-1"
                    >
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggleHabit(habit.id, habit.doneToday ? (habit.todayTier ?? defaultTier) : defaultTier)}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left transition-opacity hover:opacity-80 disabled:opacity-50"
                      >
                        <span
                          className={`grid h-4 w-4 shrink-0 place-items-center rounded-full ${
                            habit.doneToday
                              ? habit.todayTier === 3
                                ? 'bg-[#0A7A53] text-white'
                                : 'bg-[#141518] text-white'
                              : 'border border-[#141518]/35 bg-white'
                          }`}
                        >
                          {habit.doneToday ? <Check className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                        </span>
                        <span
                          className={`min-w-0 flex-1 truncate text-[12px] font-medium ${
                            habit.doneToday ? 'text-[#141518]/60 line-through' : 'text-[#141518]'
                          }`}
                        >
                          {habit.title}
                        </span>
                      </button>

                      <div className="flex shrink-0 items-center gap-0.5" aria-label={`Рівень для ${habit.title}`}>
                        {([1, 2, 3] as const).map((lvl) => {
                          const active = habit.todayTier === lvl;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              disabled={busy}
                              title={HABIT_TIER_LABELS[lvl].label}
                              onClick={() => handleToggleHabit(habit.id, lvl)}
                              className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[9.5px] font-bold transition-colors ${
                                active
                                  ? lvl === 3
                                    ? 'bg-[#0A7A53] text-white'
                                    : 'bg-[#141518] text-white'
                                  : 'bg-black/[0.06] text-[#141518]/65 hover:bg-black/[0.12]'
                              }`}
                            >
                              {HABIT_TIER_LABELS[lvl].short}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
                {habits.items.length > 3 ? (
                  <li>
                    <Link
                      href="/life/habits"
                      className="block pt-0.5 text-center text-[11.5px] font-semibold text-[#141518]/75 hover:text-[#141518]"
                    >
                      +{habits.items.length - 3} ще у «Звичках» →
                    </Link>
                  </li>
                ) : null}
              </ul>
            ) : habitAddOpen ? (
              <div className="space-y-1.5">
                <input
                  type="text"
                  value={habitDraft}
                  onChange={(e) => setHabitDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleQuickHabitAdd();
                    }
                  }}
                  placeholder="Назва звички…"
                  className="min-h-8 w-full rounded-[10px] bg-white/90 px-2.5 text-[12px] text-[#141518] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!habitDraft.trim() || busy}
                  onClick={handleQuickHabitAdd}
                  className="w-full rounded-full bg-[#141518] py-1 text-[11.5px] font-medium text-white disabled:opacity-40"
                >
                  Додати
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setHabitAddOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-white/75 px-3 py-1.5 text-[12px] font-semibold text-[#141518] hover:bg-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Додати звичку
              </button>
            )}
          </article>

          {/* 4. DEBTS (LAVENDER #DFD4FF) */}
          <article
            className={`${ui.entityTile} flex flex-col justify-between gap-2.5 !p-4`}
            style={{ ['--tile-bg' as string]: '#DFD4FF' }}
          >
            <div className="flex items-center justify-between gap-1">
              <Link
                href="/life/debts"
                className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#141518] hover:opacity-75"
              >
                <WalletCards className="h-3.5 w-3.5" aria-hidden="true" />
                Борги
              </Link>
              <Link href="/life/debts" aria-label="Відкрити борги" className="text-[#141518]/65 hover:text-[#141518]">
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="space-y-0.5">
              {debtsSummary.openCount > 0 ? (
                <>
                  <MoneySplit minor={debtsSummary.remainingMinor} size="small" />
                  <p className="truncate text-[11.5px] font-medium text-[#141518]/65 tabular-nums">
                    Закрито {debtsSummary.paidPct}% · {debtsSummary.openCount} відкр.
                  </p>
                </>
              ) : (
                <>
                  <span className="text-[18px] font-bold text-[#141518]">0 ₴</span>
                  <p className="text-[11.5px] font-medium text-[#141518]/65">Вільний від боргів</p>
                </>
              )}
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141518]/14">
              <div
                className="h-full rounded-full bg-[#141518] transition-all duration-300"
                style={{ width: `${debtsSummary.openCount > 0 ? debtsSummary.paidPct : 100}%` }}
              />
            </div>
          </article>
        </div>
      </section>

      {/* JORVIS LIVE DAILY PULSE CARD (0ms SSR from cache, background refresh) */}
      <JorvisPulseCard
        initialPulse={jorvisPulse}
        autoDailyPulse={jorvisAutoDailyPulse}
        showHomeCard={jorvisShowHomeCard}
      />

      {/* 4. ASYMMETRIC ROW 2 (7 + 5): ACTIONABLE TODAY PLAN + RHYTHM / AIMS / EVENING / AREAS */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT 7 COLS: STUDIO TODAY PLAN */}
        <div className={`${ui.studioTile} space-y-4 lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              План дня
            </h2>
            <Link
              href="/life/tasks"
              className="inline-flex items-center gap-1 text-[13px] font-medium text-[#1646CB] hover:underline"
            >
              Усі задачі
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Clean filter pills inside Plan card */}
          <div className="flex min-w-0 max-w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap">
            {(
              [
                { key: 'today', label: `Сьогодні · ${todayTasks.length}`, accent: 'dark' },
                {
                  key: 'overdue',
                  label: `Прострочені · ${overdueTasks.length}`,
                  accent: overdueTasks.length > 0 ? 'coral' : 'dark',
                },
                { key: 'quick', label: `⚡ Між клієнтами · ${quickClientTasks.length}`, accent: 'amber' },
                { key: 'nodate', label: `Без дати · ${noDateTasks.length}`, accent: 'dark' },
              ] as const
            ).map((tab) => {
              const active = planTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setPlanTab(tab.key)}
                  className={`min-h-8 shrink-0 rounded-full px-3 text-[12.5px] font-medium tabular-nums transition-colors ${
                    active
                      ? tab.accent === 'coral'
                        ? 'bg-[#FFD6C4] font-semibold text-[#583425]'
                        : tab.accent === 'amber'
                          ? 'bg-[#FFDF91] font-semibold text-[#141518]'
                          : 'bg-[#141518] text-[#FCFCFA]'
                      : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* 1-Line Quick Add directly on /life */}
          <div className="space-y-2 rounded-[16px] bg-[var(--life-surface-subtle)] p-2.5">
            <div className="flex items-center gap-2">
              <Plus className="ml-1.5 h-4 w-4 shrink-0 text-[var(--life-text-subtle)]" aria-hidden="true" />
              <input
                ref={composerInputRef}
                id="quick-add-title"
                type="text"
                value={draftTitle}
                disabled={busy}
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder="Швидко додати задачу на сьогодні… Enter"
                className="min-h-8 min-w-0 flex-1 bg-transparent text-[14px] font-medium text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
              />
              {draftTitle.trim().length > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleQuickCreateTask}
                  className="min-h-8 shrink-0 rounded-full bg-[#141518] px-3.5 text-[12px] font-medium text-[#FCFCFA]"
                >
                  Додати
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pl-1">
              {[
                { label: 'Сьогодні', value: today },
                { label: 'Завтра', value: tomorrow },
                { label: 'Без дати', value: null },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => setDraftDue(opt.value)}
                  className={`min-h-7 rounded-full px-2.5 text-[11.5px] font-medium transition-colors ${
                    draftDue === opt.value
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'bg-white/80 text-[var(--life-text-muted)] hover:text-[#141518]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setDraftQuick((v) => !v)}
                className={`inline-flex min-h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold transition-colors ${
                  draftQuick
                    ? 'bg-[#FFDF91] text-[#141518]'
                    : 'bg-white/80 text-[var(--life-text-muted)] hover:text-[#141518]'
                }`}
              >
                <Zap className="h-3 w-3" aria-hidden="true" />
                ≤20 хв між клієнтами
              </button>
            </div>
          </div>

          {/* 1-Click Overdue rescue bar */}
          {planTab === 'overdue' && overdueTasks.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-[#FFD6C4]/55 px-3.5 py-2.5">
              <span className="text-[12.5px] font-medium text-[#583425]">
                Перенеси потрібні на сьогодні в 1 клік, щоб не тиснули червоним.
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  handleBulkMove(
                    overdueTasks.map((t) => t.id),
                    today,
                    `Перенесено ${overdueTasks.length} задач на сьогодні`,
                  )
                }
                className="min-h-8 rounded-full bg-[#141518] px-3.5 text-[12px] font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-50"
              >
                Усі на сьогодні
              </button>
            </div>
          ) : null}

          {/* Time-blocks preview inside Today tab */}
          {planTab === 'today' && timeBlocks.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--life-text-subtle)]">
                Тайм-блоки сьогодні
              </p>
              <div className="flex flex-wrap gap-2">
                {timeBlocks.map((tb) => (
                  <button
                    key={tb.id}
                    type="button"
                    onClick={() => setSelectedTaskId(tb.id)}
                    className="inline-flex items-center gap-2 rounded-[14px] bg-[#C8DFFE]/55 px-3 py-2 text-left text-[13px] font-medium text-[#141518] hover:bg-[#C8DFFE]"
                  >
                    <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[#1646CB]" aria-hidden="true" />
                    <span className="font-semibold text-[#1646CB] tabular-nums">
                      {formatTimeBlockRange(tb, timezone)}
                    </span>
                    <span className="truncate max-w-[200px]">{tb.title}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Clean Task Rows */}
          {visiblePlanTasks.length === 0 ? (
            <div className="rounded-[18px] bg-[var(--life-surface-subtle)]/70 p-6 text-center text-[13.5px] text-[var(--life-text-muted)]">
              {planTab === 'today'
                ? 'На сьогодні задач у списку немає. Додай першу вище або відкрий чергу.'
                : planTab === 'overdue'
                  ? 'Прострочених задач немає. Ритм чистий!'
                  : planTab === 'quick'
                    ? 'Познач кілька коротких справ чіпом «≤10 хв між клієнтами».'
                    : 'Задач без дати немає.'}
            </div>
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]/75">
              {visiblePlanTasks.slice(0, 12).map((task) => {
                const proj = task.project_id ? projectMap.get(task.project_id) : null;
                const subStat = subtasksCountByParent.get(task.id);
                return (
                  <li key={task.id} className="group flex items-start justify-between gap-2.5 py-2.5 first:pt-0.5 last:pb-0.5">
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCompleteTask(task)}
                        aria-label={`Позначити виконаною: ${task.title}`}
                        className="mt-0.5 shrink-0 text-[#141518] disabled:opacity-45"
                      >
                        <Circle
                          className={`h-[19px] w-[19px] transition-colors ${
                            task.priority === 3
                              ? 'text-[#B62539]'
                              : 'text-[#c5c5c0] group-hover:text-[#141518]'
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => setSelectedTaskId(task.id)}
                          className="block max-w-full text-left text-[14px] font-medium leading-snug text-[#141518] hover:opacity-75"
                        >
                          {task.title}
                        </button>
                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11.5px] text-[var(--life-text-muted)] tabular-nums">
                          {proj ? (
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{ backgroundColor: proj.color || '#1646CB' }}
                              />
                              <span className="max-w-[140px] truncate">{proj.name}</span>
                            </span>
                          ) : null}
                          {task.due_date && task.due_date < today ? (
                            <span className="font-semibold text-[#B62539]">
                              {task.due_date.split('-').reverse().slice(0, 2).join('.')}
                            </span>
                          ) : null}
                          {task.estimated_minutes || task.interruptible ? (
                            <span className="inline-flex items-center gap-0.5">
                              {task.interruptible ? <Zap className="h-3 w-3 text-[#B45309]" aria-hidden="true" /> : null}
                              {task.estimated_minutes ? `${task.estimated_minutes} хв` : 'Між клієнтами'}
                            </span>
                          ) : null}
                          {subStat ? (
                            <span className="font-medium text-[#141518]">
                              {subStat.done}/{subStat.total} підз.
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    {task.due_date !== today ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleBulkMove([task.id], today, `Задачу перенесено на сьогодні`)
                        }
                        className="shrink-0 rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[#141518] transition-colors hover:bg-[#141518] hover:text-[#FCFCFA]"
                      >
                        → Сьогодні
                      </button>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}

          {visiblePlanTasks.length > 12 ? (
            <div className="pt-1">
              <Link
                href="/life/tasks"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
              >
                Показати ще {visiblePlanTasks.length - 12} у «Задачах» →
              </Link>
            </div>
          ) : null}
        </div>

        {/* RIGHT 5 COLS: RHYTHM + AIMS + EVENING CLOSER + 9 AREAS */}
        <div className="space-y-4 lg:col-span-5">
          {/* Card A: Weekly Rhythm + Active Year Goals */}
          <section className={`${ui.studioTile} space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-[#141518]">
                  Мінімум тижня
                </h2>
                <p className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                  {rhythmSessionsWeek} з {rhythmBlocksTarget} блоків по {rhythmMinutes} хв
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {rhythmSessionsWeek > 0 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleUndoBlock}
                    aria-label="Скасувати останній блок за сьогодні"
                    className="inline-flex min-h-9 items-center rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[12px] font-semibold text-[var(--life-text-muted)] hover:text-[#141518] disabled:opacity-50"
                  >
                    −1
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleLogBlock}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#C9F0C4] px-3.5 text-[12.5px] font-semibold text-[#141518] transition-all hover:brightness-95 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  +1 блок
                </button>
              </div>
            </div>

            {/* Tally-style pill bar for weekly blocks */}
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {Array.from({ length: Math.min(10, Math.max(1, rhythmBlocksTarget)) }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2.5 flex-1 rounded-full transition-colors ${
                    idx < rhythmSessionsWeek ? 'bg-[#0A7A53]' : 'bg-[var(--life-surface-subtle)]'
                  }`}
                />
              ))}
            </div>

            {/* Top Year Goals from V2 life_aims */}
            <div className="space-y-2.5 border-t border-[var(--life-separator)] pt-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-[#141518]">Цілі року</span>
                <Link href="/life/plans" className="text-[12px] font-medium text-[#1646CB] hover:underline">
                  Усі плани →
                </Link>
              </div>

              {aims.length === 0 ? (
                <Link
                  href="/life/plans"
                  className="block rounded-[14px] bg-[var(--life-surface-subtle)] p-3 text-[12.5px] text-[var(--life-text-muted)] hover:text-[#141518]"
                >
                  Додай цілі у «Цілях і проєктах», щоб бачити рух щодня →
                </Link>
              ) : (
                <ul className="space-y-2">
                  {aims.slice(0, 3).map((aim) => {
                    const theme = AREA_BENTO_THEMES[aim.area] ?? AREA_BENTO_THEMES.personal;
                    return (
                      <li key={aim.id}>
                        <Link
                          href="/life/plans"
                          className="block space-y-1.5 rounded-[14px] bg-[var(--life-surface-subtle)]/75 p-3 transition-colors hover:bg-[var(--life-surface-subtle)]"
                        >
                          <div className="flex items-center justify-between gap-2 text-[13px]">
                            <span className="truncate font-medium text-[#141518]">{aim.title}</span>
                            <span className="shrink-0 font-semibold text-[#141518] tabular-nums">
                              {aim.progressPct}%
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/8">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${aim.progressPct}%`,
                                backgroundColor: theme.accent,
                              }}
                            />
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </section>

          {/* Card B: Evening Wrap-up (auto from 18:00, collapsible toggle earlier) */}
          <section className={`${ui.studioTile} space-y-3`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-[#141518]">Підсумок дня</h2>
              <button
                type="button"
                onClick={() => setEveningOpen((v) => !v)}
                className="rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
              >
                {eveningOpen ? 'Згорнути' : 'Відкрити'}
              </button>
            </div>

            {eveningOpen ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-[14px] bg-[#C9F0C4]/65 p-3">
                    <span className="block text-[11.5px] text-[#141518]/70">Закрито сьогодні</span>
                    <strong className="mt-0.5 block text-[20px] font-bold text-[#141518] tabular-nums">
                      {completedTodayCount}
                    </strong>
                  </div>
                  <div className="rounded-[14px] bg-[var(--life-surface-subtle)] p-3">
                    <span className="block text-[11.5px] text-[var(--life-text-muted)]">Залишилось</span>
                    <strong className="mt-0.5 block text-[20px] font-bold text-[#141518] tabular-nums">
                      {todayTasks.length}
                    </strong>
                  </div>
                </div>

                {todayTasks.length > 0 ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      handleBulkMove(
                        todayTasks.map((t) => t.id),
                        tomorrow,
                        `Перенесено ${todayTasks.length} справ на завтра. Можна відпочивати!`,
                      )
                    }
                    className="min-h-9 w-full rounded-full bg-[#141518] px-4 text-[12.5px] font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
                  >
                    Спокійно перенести решту на завтра
                  </button>
                ) : (
                  <p className="text-[12.5px] text-[var(--life-text-muted)]">
                    Сьогоднішній список чистий. Чудовий ритм!
                  </p>
                )}
              </div>
            ) : (
              <p className="text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
                Закрито {completedTodayCount} · лишилось {todayTasks.length} на сьогодні
              </p>
            )}
          </section>

          {/* Card C: Compact 9-Area Quick Switcher */}
          <section className={`${ui.studioTile} space-y-3`}>
            <div className="flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[#141518]">Сфери життя</h2>
              <Link href="/life/areas" className="text-[12px] font-medium text-[#1646CB] hover:underline">
                Усі 9 →
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {areaBadges.map((area) => {
                const theme = AREA_BENTO_THEMES[area.key] ?? AREA_BENTO_THEMES.personal;
                return (
                  <Link
                    key={area.key}
                    href={`/life/areas?area=${area.key}`}
                    className="relative flex min-h-10 items-center justify-center rounded-[14px] px-2 text-center text-[12px] font-semibold text-[#141518] transition-transform hover:-translate-y-0.5"
                    style={{ backgroundColor: theme.surface }}
                  >
                    <span className="truncate">{area.label}</span>
                    {area.hasAttention ? (
                      <span
                        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#141518]"
                        aria-label="Є активні справи"
                      />
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </section>
        </div>
      </section>

      {/* 5. MOUNTED CRAFT DRAWERS RIGHT ON /life */}
      <TaskDetailDrawer
        task={selectedTask}
        allTasks={allTasks}
        projects={projects}
        today={today}
        timezone={timezone}
        onClose={() => setSelectedTaskId(null)}
      />

      <QuickTransactionDrawer
        key={`${txInitialKind}-${txDrawerOpen ? 'open' : 'closed'}`}
        open={txDrawerOpen}
        onClose={() => setTxDrawerOpen(false)}
        ownerId={ownerId}
        initialKind={txInitialKind}
        today={today}
        accounts={accounts}
        categories={categories}
        transactions={transactions}
      />
    </div>
  );
}
