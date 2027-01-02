import { computeAimProgressMap } from '@/lib/life/domain/aims';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import {
  selectDayFocus,
  type DayFocusMode,
  type DayFocusTask,
  type UrgentPaymentAlert,
} from '@/lib/life/domain/day-focus';
import { habitStreakWindowStart } from '@/lib/life/domain/habits-elastic';
import { inferTaskTier } from '@/lib/life/domain/hierarchy';
import {
  computeHabitsTodaySummary,
  computeSevenDayExpenses,
  resolveInitialDayMode,
} from '@/lib/life/domain/today-view';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { listMeasurements } from '@/lib/life/services/areas';
import {
  listAccountsAndTransactionsWithRunning,
  listCategories,
} from '@/lib/life/services/finance';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { loadPlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { loadReserves } from '@/lib/life/services/reserves';
import { listTasks } from '@/lib/life/services/tasks';
import { groupDay } from '@/lib/life/services/today';
import type { LifeSupabase } from '@/lib/life/supabase/server';

export type WidgetTaskItem = {
  id: string;
  title: string;
  priority: number;
  due_date: string | null;
  estimated_minutes: number | null;
  logged_minutes: number;
  complexity_tier: 1 | 2 | 3;
  area: string | null;
};

export type WidgetHabitItem = {
  id: string;
  title: string;
  area: string;
  kind: 'boolean' | 'count' | 'duration' | 'limit';
  complexity_tier: 1 | 2 | 3;
  tier_level: 0 | 1 | 2 | 3;
  streak: number;
};

export type WidgetGoalItem = {
  id: string;
  title: string;
  area: string;
  progress_pct: number;
};

export type WidgetRefItem = {
  id: string;
  name: string;
};

export type WidgetSummaryResponse = {
  generated_at: string;
  today: string;
  timezone: string;
  mode: DayFocusMode;
  focus: {
    primary: WidgetTaskItem | null;
    alternatives: WidgetTaskItem[];
    stuck_easy: WidgetTaskItem | null;
    reason: string;
    open_today_count: number;
    done_today_count: number;
    overdue_count: number;
  };
  money: {
    balance_minor: number | null;
    free_until_next_minor: number | null;
    next_payment_date: string | null;
    spent_today_minor: number;
    overdue_payments_count: number;
    has_accounts: boolean;
  };
  habits: {
    done_count: number;
    total_count: number;
    items: WidgetHabitItem[];
  };
  goals: WidgetGoalItem[];
  health: {
    steps_today: number | null;
    sleep_minutes: number | null;
  };
  inbox_count: number;
  quick_capture: {
    accounts: WidgetRefItem[];
    expense_categories: WidgetRefItem[];
    income_categories: WidgetRefItem[];
  };
};

function toWidgetTaskItem(task: DayFocusTask): WidgetTaskItem {
  return {
    id: task.id,
    title: task.title,
    priority: task.priority ?? 0,
    due_date: task.due_date ?? null,
    estimated_minutes: task.estimated_minutes ?? null,
    logged_minutes: task.logged_minutes ?? 0,
    complexity_tier: inferTaskTier(task),
    area: task.area ?? null,
  };
}

function availableMinutesForMode(mode: DayFocusMode): number {
  switch (mode) {
    case 'shop':
    case 'heavy_shift':
      return 20;
    case 'rest':
      return 15;
    case 'deep':
      return 180;
    case 'steady':
    default:
      return 60;
  }
}

export async function buildWidgetSummary(
  supabase: LifeSupabase,
  userId: string,
  timezone: string,
  now: Date = new Date(),
): Promise<WidgetSummaryResponse> {
  const today = dateInTimeZone(timezone, now);
  const habitsFrom = habitStreakWindowStart(today);

  const [
    allTasks,
    projects,
    day,
    ledger,
    categories,
    reserves,
    habitsData,
    aimsData,
    todayMeasurements,
  ] = await Promise.all([
    listTasks(supabase, userId),
    listProjects(supabase, userId),
    loadPlan(supabase, userId, today, timezone, { includeWeather: false }),
    listAccountsAndTransactionsWithRunning(supabase, userId, {
      asOfDate: today,
      limit: 150,
      requireComplete: true,
    }).catch(() => ({ accounts: [], transactions: [], futureTransactions: [] })),
    listCategories(supabase, userId, false).catch(() => []),
    loadReserves(supabase, userId, today).catch(() => null),
    listHabitsWithLogs(supabase, userId, habitsFrom, today).catch(() => ({ habits: [], logs: [] })),
    listAimsWithLinks(supabase, userId).catch(() => ({ aims: [], links: [], source: 'v2' as const })),
    listMeasurements(supabase, userId, today, today).catch(() => []),
  ]);

  const mode = resolveInitialDayMode(day.body, today);
  const openTasks = allTasks.filter((t) => !t.deleted_at && t.status === 'todo');
  const dayGroups = groupDay(openTasks, timezone, today);

  const doneTodayCount = allTasks.filter((t) => {
    if (t.deleted_at || t.status !== 'done' || !t.completed_at) return false;
    return dateInTimeZone(timezone, new Date(t.completed_at)) === today;
  }).length;

  const stoppedProjectIds = new Set(
    Object.keys(day.histories ?? {}).filter((id) => day.histories[id]?.state !== 'active'),
  );
  const archivedProjectIds = new Set(projects.filter((p) => Boolean(p.archived_at)).map((p) => p.id));
  const projectAreaById = new Map<string, string | null>(projects.map((p) => [p.id, p.area ?? null]));
  const aimAreaById = new Map<string, string | null>(
    aimsData.aims.map((a) => [a.id, a.area === 'money' ? 'finance' : a.area ?? null]),
  );

  const overduePaymentsCount = reserves
    ? [...reserves.items, ...reserves.journalItems, ...reserves.calendar.commitments].filter(
        (item) => item.date < today,
      ).length
    : 0;
  const urgentPayment: UrgentPaymentAlert | null =
    reserves && reserves.freeUntilNextMinor !== null
      ? {
          day: reserves.nextPaymentDate,
          freeMinor: reserves.freeUntilNextMinor,
          overdueCount: overduePaymentsCount,
        }
      : null;

  const focusResult = selectDayFocus({
    tasks: openTasks,
    stoppedProjectIds,
    archivedProjectIds,
    now,
    timezone,
    mode,
    availableMinutes: availableMinutesForMode(mode),
    urgentPayment,
    projectAreaById,
    aimAreaById,
  });

  const primaryItem = focusResult.primary ? toWidgetTaskItem(focusResult.primary.task) : null;
  const alternatives = focusResult.alternatives.slice(0, 3).map((c) => toWidgetTaskItem(c.task));

  const stuckEasyCandidate =
    openTasks.find(
      (t) =>
        t.id !== primaryItem?.id &&
        !t.parent_task_id &&
        !t.waiting_on &&
        ((t.estimated_minutes != null && t.estimated_minutes <= 20) || inferTaskTier(t) === 1),
    ) ?? null;

  const hasAccounts = ledger.accounts.length > 0;
  const balanceMinor = hasAccounts
    ? ledger.accounts.reduce((sum, a) => sum + a.balance_minor, 0)
    : null;
  const expenseWeekSeries = computeSevenDayExpenses(ledger.transactions, today);
  const spentTodayMinor = expenseWeekSeries[6] ?? 0;

  const habitsSummary = computeHabitsTodaySummary(habitsData.habits, habitsData.logs, today);
  const tierByHabitId = new Map(habitsData.habits.map((h) => [h.id, h.complexity_tier]));
  const habitItems: WidgetHabitItem[] = habitsSummary.items.slice(0, 4).map((item) => ({
    id: item.id,
    title: item.title,
    area: item.area,
    kind: item.kind,
    complexity_tier: tierByHabitId.get(item.id) ?? 1,
    tier_level: item.todayTier ?? 0,
    streak: item.streakCount,
  }));

  const progressMap = computeAimProgressMap(aimsData.aims, aimsData.links, allTasks);
  const goals: WidgetGoalItem[] = aimsData.aims
    .filter((a) => !a.deleted_at && !a.archived_at && !a.done_at && a.kind === 'goal')
    .slice(0, 3)
    .map((a) => ({
      id: a.id,
      title: a.title,
      area: a.area === 'money' ? 'finance' : a.area,
      progress_pct: Math.max(0, Math.min(100, Math.round(progressMap[a.id] ?? 0))),
    }));

  const hcRow = todayMeasurements.find((m) => m.source === 'health_connect');
  const manualRow = todayMeasurements.find((m) => m.source === 'manual');
  const stepsToday = hcRow?.steps ?? manualRow?.steps ?? null;
  const sleepMinutes = hcRow?.sleep_minutes ?? manualRow?.sleep_minutes ?? null;

  const inboxCount = (day.body.journal ?? []).filter(
    (entry) => entry.kind === 'thought' && !entry.archived && !entry.completed,
  ).length;

  // Rank active expense/income categories by recent transaction usage so daily ones appear first
  const categoryUsage = new Map<string, number>();
  for (const tx of ledger.transactions) {
    if (tx.category_id && !tx.deleted_at) {
      categoryUsage.set(tx.category_id, (categoryUsage.get(tx.category_id) ?? 0) + 1);
    }
  }

  const activeAccounts: WidgetRefItem[] = ledger.accounts
    .filter((a) => !a.archived_at)
    .slice(0, 6)
    .map((a) => ({ id: a.id, name: a.name }));

  const sortByUsage = (a: { id: string; name: string }, b: { id: string; name: string }) => {
    const diff = (categoryUsage.get(b.id) ?? 0) - (categoryUsage.get(a.id) ?? 0);
    return diff !== 0 ? diff : a.name.localeCompare(b.name, 'uk');
  };

  const expenseCategories: WidgetRefItem[] = categories
    .filter((c) => c.kind === 'expense' && !c.archived_at && !c.is_system)
    .sort(sortByUsage)
    .slice(0, 8)
    .map((c) => ({ id: c.id, name: c.name }));

  const incomeCategories: WidgetRefItem[] = categories
    .filter((c) => c.kind === 'income' && !c.archived_at && !c.is_system)
    .sort(sortByUsage)
    .slice(0, 5)
    .map((c) => ({ id: c.id, name: c.name }));

  return {
    generated_at: now.toISOString(),
    today,
    timezone,
    mode,
    focus: {
      primary: primaryItem,
      alternatives,
      stuck_easy: stuckEasyCandidate ? toWidgetTaskItem(stuckEasyCandidate) : null,
      reason: focusResult.reason,
      open_today_count: dayGroups.tasks_due.length,
      done_today_count: doneTodayCount,
      overdue_count: dayGroups.tasks_overdue.length,
    },
    money: {
      balance_minor: balanceMinor,
      free_until_next_minor: reserves?.freeUntilNextMinor ?? null,
      next_payment_date: reserves?.nextPaymentDate ?? null,
      spent_today_minor: spentTodayMinor,
      overdue_payments_count: overduePaymentsCount,
      has_accounts: hasAccounts,
    },
    habits: {
      done_count: habitsSummary.doneToday,
      total_count: habitsSummary.total,
      items: habitItems,
    },
    goals,
    health: {
      steps_today: stepsToday,
      sleep_minutes: sleepMinutes,
    },
    inbox_count: inboxCount,
    quick_capture: {
      accounts: activeAccounts,
      expense_categories: expenseCategories,
      income_categories: incomeCategories,
    },
  };
}
