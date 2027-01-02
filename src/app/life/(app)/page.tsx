import {
  TodayWorkspace,
  type TodayAimPreview,
  type TodayAreaBadge,
  type TodayShopPulse,
} from '@/components/life/today/TodayWorkspace';
import { formatCalendarDateLabel } from '@/components/life/tasks/types';
import { requireLifePageUser } from '@/lib/life/auth';
import { computeAimProgressMap } from '@/lib/life/domain/aims';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import type { UrgentPaymentAlert } from '@/lib/life/domain/day-focus';
import { habitStreakWindowStart } from '@/lib/life/domain/habits-elastic';
import {
  computeDebtsTodaySummary,
  computeHabitsTodaySummary,
  computeSevenDayExpenses,
  getKyivHour,
  resolveInitialDayMode,
  resolveKyivGreeting,
} from '@/lib/life/domain/today-view';
import { initialRhythm, thisWeek } from '@/lib/life/domain/week';
import { getLatestDailyPulse, getOrCreateAiSettings } from '@/lib/life/ai/store';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { listOpenDueAreaKeys } from '@/lib/life/services/areas';
import { listDebts } from '@/lib/life/services/debts';
import {
  listAccountsAndTransactionsWithRunning,
  listCategories,
} from '@/lib/life/services/finance';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { loadPlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { loadReserves } from '@/lib/life/services/reserves';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';
import { listTaskTemplates } from '@/lib/life/services/task-templates';
import { groupDay } from '@/lib/life/services/today';

export const dynamic = 'force-dynamic';

const AREA_ORDER: Array<{ key: string; label: string }> = [
  { key: 'shop', label: 'Магазин' },
  { key: 'finance', label: 'Фінанси' },
  { key: 'car', label: 'Авто' },
  { key: 'health', label: 'Здоров’я' },
  { key: 'home', label: 'Дім' },
  { key: 'people', label: 'Люди' },
  { key: 'kitchen', label: 'Кухня' },
  { key: 'growth', label: 'Розвиток' },
  { key: 'personal', label: 'Особисте' },
];

export default async function LifeTodayPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const timezone = settings.timezone;
  const now = new Date();
  const today = dateInTimeZone(timezone, now);
  const habitsFrom = habitStreakWindowStart(today);

  const [
    allTasks,
    projects,
    day,
    ledger,
    categories,
    reserves,
    debts,
    habitsData,
    aimsData,
    templates,
    openDueAreaKeys,
    jorvisPulse,
    jorvisSettings,
  ] = await Promise.all([
    listTasks(supabase, user.id),
    listProjects(supabase, user.id),
    loadPlan(supabase, user.id, today, timezone, { includeWeather: true }),
    listAccountsAndTransactionsWithRunning(supabase, user.id, {
      asOfDate: today,
      limit: 150,
      requireComplete: true,
    }).catch(() => ({ accounts: [], transactions: [], futureTransactions: [] })),
    listCategories(supabase, user.id, true).catch(() => []),
    loadReserves(supabase, user.id, today).catch(() => null),
    listDebts(supabase, user.id, { asOf: today }).catch(() => []),
    listHabitsWithLogs(supabase, user.id, habitsFrom, today).catch(() => ({ habits: [], logs: [] })),
    listAimsWithLinks(supabase, user.id).catch(() => ({ aims: [], links: [], source: 'v2' as const })),
    listTaskTemplates(supabase, user.id).catch(() => []),
    listOpenDueAreaKeys(supabase, user.id, today).catch(() => []),
    getLatestDailyPulse(supabase, user.id, today).catch(() => null),
    getOrCreateAiSettings(supabase, user.id).catch(() => null),
  ]);

  const openTasks = allTasks.filter((t) => !t.deleted_at && t.status === 'todo');
  const dayGroups = groupDay(openTasks, timezone, today);
  const kyivHour = getKyivHour(now, timezone);
  const greeting = resolveKyivGreeting(kyivHour, day.body.name);
  const initialMode = resolveInitialDayMode(day.body, today);

  // Unified Finance truth strictly up to today (matches /life/finance 1:1, including archived accounts with balance)
  const liquidTotalMinor = ledger.accounts.reduce((sum, a) => sum + a.balance_minor, 0);
  const expenseWeekSeries = computeSevenDayExpenses(ledger.transactions, today);
  const spentTodayMinor = expenseWeekSeries[6] ?? 0;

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

  const debtsSummary = computeDebtsTodaySummary(debts);
  const habitsSummary = computeHabitsTodaySummary(habitsData.habits, habitsData.logs, today);

  const stoppedProjectIds = Object.keys(day.histories ?? {}).filter(
    (id) => day.histories[id]?.state !== 'active',
  );

  // Weekly rhythm
  const weekRhythm = day.body.rhythm ?? initialRhythm;
  const rhythmSessionsWeek = thisWeek(weekRhythm.sessions, today);

  // Top 3 active Year Goals from V2 life_aims
  const progressMap = computeAimProgressMap(aimsData.aims, aimsData.links, allTasks);
  const aimsPreview: TodayAimPreview[] = aimsData.aims
    .filter((a) => !a.deleted_at && !a.archived_at && !a.done_at && a.kind === 'goal')
    .slice(0, 3)
    .map((a) => ({
      id: a.id,
      title: a.title,
      area: a.area === 'money' ? 'finance' : a.area,
      progressPct: progressMap[a.id] ?? 0,
    }));

  const shopPulse: TodayShopPulse | null = day.shop
    ? {
        totalMinor: day.shop.total,
        todayCount: day.shop.todayCount,
        weekCount: day.shop.count,
        weekSeries: day.shop.week,
      }
    : null;

  const areasWithAttention = new Set<string>([
    ...(day.areaOverview ?? [])
      .filter((row) => row.today > 0 || row.overdue > 0)
      .map((row) => (row.area === 'money' ? 'finance' : row.area)),
    ...openDueAreaKeys,
  ]);
  const areaBadges: TodayAreaBadge[] = AREA_ORDER.map((item) => ({
    key: item.key,
    label: item.label,
    hasAttention: areasWithAttention.has(item.key),
  }));

  return (
    <TodayWorkspace
      ownerId={user.id}
      greeting={greeting}
      dateLabel={formatCalendarDateLabel(today)}
      today={today}
      timezone={timezone}
      initialTime={now.getTime()}
      kyivHour={kyivHour}
      initialMode={initialMode}
      weather={day.weather}
      allTasks={allTasks}
      projects={projects}
      stoppedProjectIds={stoppedProjectIds}
      completedTodayCount={day.completed}
      timeBlocks={dayGroups.time_blocks}
      accounts={ledger.accounts}
      categories={categories}
      transactions={ledger.transactions}
      liquidTotalMinor={liquidTotalMinor}
      freeUntilNextMinor={reserves?.freeUntilNextMinor ?? null}
      nextPaymentDate={reserves?.nextPaymentDate ?? null}
      urgentPayment={urgentPayment}
      spentTodayMinor={spentTodayMinor}
      expenseWeekSeries={expenseWeekSeries}
      debtsSummary={debtsSummary}
      shopPulse={shopPulse}
      habits={habitsSummary}
      rhythmSessionsWeek={rhythmSessionsWeek}
      rhythmBlocksTarget={weekRhythm.blocks}
      rhythmMinutes={weekRhythm.minutes}
      aims={aimsPreview}
      aimAreaEntries={aimsData.aims.map((a) => [a.id, a.area ?? null] as const)}
      areaBadges={areaBadges}
      templates={templates}
      jorvisPulse={jorvisPulse}
      jorvisAutoDailyPulse={jorvisSettings?.auto_daily_pulse ?? true}
      jorvisShowHomeCard={jorvisSettings?.show_home_card ?? true}
    />
  );
}
