import { computeAimProgressMap } from '@/lib/life/domain/aims';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import {
  selectDayFocus,
  type DayFocusMode,
  type UrgentPaymentAlert,
} from '@/lib/life/domain/day-focus';
import { habitStreakWindowStart } from '@/lib/life/domain/habits-elastic';
import { inferTaskTier } from '@/lib/life/domain/hierarchy';
import { formatMinor } from '@/lib/life/domain/money';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import {
  computeDebtsTodaySummary,
  computeHabitsTodaySummary,
  computeSevenDayExpenses,
  resolveInitialDayMode,
} from '@/lib/life/domain/today-view';
import { initialRhythm, thisWeek } from '@/lib/life/domain/week';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import {
  listAreaEntities,
  listAreaEvents,
  listMeals,
  listMeasurements,
} from '@/lib/life/services/areas';
import { listDebts } from '@/lib/life/services/debts';
import {
  listAccountsAndTransactionsWithRunning,
  listAllTransactionsRaw,
  listCategories,
} from '@/lib/life/services/finance';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { loadPlan } from '@/lib/life/services/plan';
import { getLifeProfile, listDayRules } from '@/lib/life/services/profile-rules';
import { listProjects } from '@/lib/life/services/projects';
import { loadReserves } from '@/lib/life/services/reserves';
import { listTaskTemplates } from '@/lib/life/services/task-templates';
import { listTasks } from '@/lib/life/services/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import { listAiMemory } from './store';

export type JorvisHotContext = {
  today: string;
  timezone: string;
  mode: DayFocusMode;
  hotContextText: string;
  metricsSnapshot: Record<string, unknown>;
};

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

function formatHoursMinutes(minutes: number | null | undefined): string {
  if (minutes == null || minutes <= 0) return '—';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}г ${m}хв` : `${m}хв`;
}

export async function buildJorvisHotContext(
  supabase: LifeSupabase,
  userId: string,
  timezone: string,
  now: Date = new Date(),
): Promise<JorvisHotContext> {
  const today = dateInTimeZone(timezone, now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const weekAgo = addDaysIso(today, -6);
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
    measurements7d,
    todayMeals,
    areaEntities,
    areaEvents,
    profile,
    dayRules,
    memories,
  ] = await Promise.all([
    listTasks(supabase, userId).catch(() => []),
    listProjects(supabase, userId).catch(() => []),
    loadPlan(supabase, userId, today, timezone, { includeWeather: false }).catch(() => null),
    listAccountsAndTransactionsWithRunning(supabase, userId, {
      asOfDate: today,
      limit: 250,
      requireComplete: true,
    }).catch(() => ({ accounts: [], transactions: [], futureTransactions: [] })),
    listCategories(supabase, userId, true).catch(() => []),
    loadReserves(supabase, userId, today).catch(() => null),
    listDebts(supabase, userId, { asOf: today }).catch(() => []),
    listHabitsWithLogs(supabase, userId, habitsFrom, today).catch(() => ({ habits: [], logs: [] })),
    listAimsWithLinks(supabase, userId).catch(() => ({ aims: [], links: [], source: 'v2' as const })),
    listTaskTemplates(supabase, userId).catch(() => []),
    listMeasurements(supabase, userId, weekAgo, today).catch(() => []),
    listMeals(supabase, userId, today, today).catch(() => []),
    listAreaEntities(supabase, userId).catch(() => []),
    listAreaEvents(supabase, userId, undefined, 120).catch(() => []),
    getLifeProfile(supabase, userId).catch(() => null),
    listDayRules(supabase, userId).catch(() => []),
    listAiMemory(supabase, userId, 30).catch(() => []),
  ]);

  const planBody = day?.body;
  const mode: DayFocusMode = planBody ? resolveInitialDayMode(planBody, today) : 'steady';
  const openTasks = allTasks.filter((t) => !t.deleted_at && t.status === 'todo');
  const overdueTasks = openTasks.filter((t) => t.due_date && t.due_date < today);
  const dueTodayTasks = openTasks.filter((t) => t.due_date === today);
  const done7dTasks = allTasks.filter((t) => {
    if (t.deleted_at || t.status !== 'done' || !t.completed_at) return false;
    const d = dateInTimeZone(timezone, new Date(t.completed_at));
    return d >= weekAgo && d <= today;
  });
  const doneTodayCount = done7dTasks.filter(
    (t) => t.completed_at && dateInTimeZone(timezone, new Date(t.completed_at)) === today,
  ).length;

  const stoppedProjectIds = new Set(
    Object.keys(day?.histories ?? {}).filter((id) => day?.histories[id]?.state !== 'active'),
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

  const focus = selectDayFocus({
    tasks: openTasks,
    stoppedProjectIds,
    archivedProjectIds,
    now,
    timezone,
    mode,
    availableMinutes: mode === 'shop' || mode === 'heavy_shift' ? 20 : mode === 'deep' ? 180 : 60,
    urgentPayment,
    projectAreaById,
    aimAreaById,
  });

  // Finance metrics
  const balanceMinor = ledger.accounts.reduce((sum, a) => sum + a.balance_minor, 0);
  const expenseWeekSeries = computeSevenDayExpenses(ledger.transactions, today);
  const spentTodayMinor = expenseWeekSeries[6] ?? 0;
  const spent7dMinor = expenseWeekSeries.reduce((s, v) => s + v, 0);
  const catNameById = new Map(categories.map((c) => [c.id, c.name]));

  let monthExpenseMinor = 0;
  let monthIncomeMinor = 0;
  const monthExpenseByCat = new Map<string, number>();
  for (const tx of ledger.transactions) {
    if (tx.occurred_on < monthStart || tx.occurred_on > today) continue;
    if (tx.kind === 'expense') {
      monthExpenseMinor += tx.amount_minor;
      const name = (tx.category_id && catNameById.get(tx.category_id)) || 'Без категорії';
      monthExpenseByCat.set(name, (monthExpenseByCat.get(name) ?? 0) + tx.amount_minor);
    } else if (tx.kind === 'income') {
      monthIncomeMinor += tx.amount_minor;
    }
  }
  const topMonthCats = [...monthExpenseByCat.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([name, minor]) => `${name}: ${formatMinor(minor)}`);

  const debtsSummary = computeDebtsTodaySummary(debts);
  const activeDebts = debts.filter((d) => d.status === 'open' && d.direction === 'owe');

  // Aims & projects
  const progressMap = computeAimProgressMap(aimsData.aims, aimsData.links, allTasks);
  const activeDreams = aimsData.aims.filter((a) => !a.deleted_at && !a.archived_at && !a.done_at && a.kind === 'dream');
  const activeGoals = aimsData.aims.filter((a) => !a.deleted_at && !a.archived_at && !a.done_at && a.kind === 'goal');
  const activeProjects = projects.filter((p) => !p.archived_at);

  // Habits
  const habitsSummary = computeHabitsTodaySummary(habitsData.habits, habitsData.logs, today);

  // Weekly rhythm
  const rhythm = planBody?.rhythm ?? initialRhythm;
  const rhythmDoneWeek = thisWeek(rhythm.sessions, today);

  // Journal inbox
  const journalEntries = planBody?.journal ?? [];
  const activeInbox = journalEntries.filter((e) => e.kind === 'thought' && !e.archived);

  // Build concise structured sections for LLM
  const lines: string[] = [];

  lines.push(`### 1. День і ритм`);
  lines.push(
    `- Сьогодні: ${today} (${timezone}) | Режим OS: ${mode} | Стратегічні блоки тижня: ${rhythmDoneWeek}/${rhythm.blocks} (по ${rhythm.minutes} хв)`,
  );
  if (focus.primary) {
    lines.push(
      `- Головний фокус дня (selectDayFocus): «${focus.primary.task.title}» (id=${focus.primary.task.id}, причина: ${focus.reason})`,
    );
  } else {
    lines.push(`- Головний фокус дня: немає активного фокусу (${focus.reason})`);
  }
  lines.push(
    `- Задачі: виконано сьогодні ${doneTodayCount}, за 7 дн. ${done7dTasks.length} | відкритих ${openTasks.length} (на сьогодні ${dueTodayTasks.length}, прострочених ${overdueTasks.length})`,
  );

  if (profile) {
    lines.push('');
    lines.push('### 2. Профіль власника («Я»)');
    if (profile.portrait.tagline) lines.push(`- Орієнтир: ${profile.portrait.tagline}`);
    if (profile.priorityAreas.length > 0) {
      lines.push(`- Задекларовані топ-пріоритети: ${profile.priorityAreas.join(', ')}`);
    }
    if (profile.portrait.values.length > 0) {
      lines.push(`- Цінності: ${profile.portrait.values.join(', ')}`);
    }
    if (profile.portrait.strengths.length > 0) {
      lines.push(`- Сильні сторони: ${profile.portrait.strengths.join(', ')}`);
    }
    if (profile.portrait.energyDrains.length > 0) {
      lines.push(`- Поглиначі енергії: ${profile.portrait.energyDrains.join(', ')}`);
    }
    if (profile.principles.length > 0) {
      lines.push(
        `- Принципи: ${profile.principles.slice(0, 6).map((p) => (p.detail ? `${p.title}: ${p.detail}` : p.title)).join(' | ')}`,
      );
    }
  }

  lines.push('');
  lines.push('### 3. Фінанси, Борги та MobiMarket');
  lines.push(
    `- Рахунки (${ledger.accounts.length}): ${ledger.accounts.map((a) => `${a.name} [id=${a.id}]: ${formatMinor(a.balance_minor)}`).join(' · ') || 'ще не додано'}`,
  );
  lines.push(
    `- Загальний баланс: ${formatMinor(balanceMinor)} | Вільно до платежу: ${reserves?.freeUntilNextMinor != null ? formatMinor(reserves.freeUntilNextMinor) : 'не налаштовано'}${reserves?.nextPaymentDate ? ` (найближчий платіж ${reserves.nextPaymentDate})` : ''} | Прострочених платежів: ${overduePaymentsCount}`,
  );
  lines.push(
    `- Витрати: сьогодні ${formatMinor(spentTodayMinor)}, за 7 дн. ${formatMinor(spent7dMinor)}, за місяць ${formatMinor(monthExpenseMinor)} | Доходи місяця: ${formatMinor(monthIncomeMinor)}`,
  );
  if (topMonthCats.length > 0) {
    lines.push(`- Топ витрат місяця: ${topMonthCats.join(', ')}`);
  }
  lines.push(
    `- Борги (я винен): ${activeDebts.length} активних, загальний залишок ${formatMinor(debtsSummary.remainingMinor)}`,
  );
  for (const d of activeDebts.slice(0, 8)) {
    lines.push(
      `  • ${d.counterparty}: залишок ${formatMinor(d.remaining_minor)}${d.minimum_payment_minor ? `, мін. ${formatMinor(d.minimum_payment_minor)}` : ''}${d.interest_rate_bps ? `, ${(d.interest_rate_bps / 100).toFixed(1)}%` : ''}${d.payment_day ? `, день ${d.payment_day}` : ''}`,
    );
  }
  if (day?.shop) {
    lines.push(
      `- MobiMarket CRM (оборт ≠ особистий дохід!): сьогодні ${day.shop.todayCount} продажів, за 7 дн. ${day.shop.count} продажів на ${formatMinor(day.shop.total)}`,
    );
  }

  lines.push('');
  lines.push('### 4. Мрії, Цілі, Проєкти');
  if (activeDreams.length > 0) {
    lines.push(
      `- Мрії (${activeDreams.length}): ${activeDreams.slice(0, 8).map((d) => `«${d.title}» [id=${d.id}, ${d.area}, ${d.horizon_years ?? '?'}р, ${progressMap[d.id] ?? 0}%]`).join(' · ')}`,
    );
  }
  if (activeGoals.length > 0) {
    lines.push(
      `- Цілі (${activeGoals.length}): ${activeGoals.slice(0, 10).map((g) => `«${g.title}» [id=${g.id}, ${g.area}, ${g.sprint_weeks ?? 12}тиж, ${progressMap[g.id] ?? 0}%${g.target_date ? `, до ${g.target_date}` : ''}]`).join(' · ')}`,
    );
  }
  if (activeProjects.length > 0) {
    const projectLines = activeProjects.slice(0, 12).map((p) => {
      const projOpen = openTasks.filter((t) => t.project_id === p.id).length;
      const updatedDay = p.updated_at.slice(0, 10);
      const staleDays = daysBetweenIso(updatedDay, today);
      return `«${p.name}» [id=${p.id}, ${p.area ?? '—'}, відкрито ${projOpen} зад., оновлено ${staleDays} дн. тому]`;
    });
    lines.push(`- Проєкти (${activeProjects.length}): ${projectLines.join(' · ')}`);
  }

  lines.push('');
  lines.push('### 5. Ключові відкриті задачі й перенесення');
  const prioritizedOpen = [...openTasks]
    .sort((a, b) => {
      const aOver = a.due_date && a.due_date < today ? 1 : 0;
      const bOver = b.due_date && b.due_date < today ? 1 : 0;
      if (aOver !== bOver) return bOver - aOver;
      const aPost = a.postponement_count ?? 0;
      const bPost = b.postponement_count ?? 0;
      if (aPost !== bPost) return bPost - aPost;
      return (b.priority ?? 0) - (a.priority ?? 0);
    })
    .slice(0, 22);
  for (const t of prioritizedOpen) {
    const tier = inferTaskTier(t);
    const flags: string[] = [];
    if (t.due_date) flags.push(t.due_date < today ? `ПРОСТРОЧЕНО ${t.due_date}` : `до ${t.due_date}`);
    if (t.priority > 0) flags.push(`P${t.priority}`);
    if (t.estimated_minutes) flags.push(`${t.logged_minutes ?? 0}/${t.estimated_minutes}хв`);
    if (tier === 3) flags.push('Моноліт');
    if ((t.postponement_count ?? 0) > 0) {
      flags.push(`перенесено ${t.postponement_count}×${t.postponement_reason ? ` (${t.postponement_reason})` : ''}`);
    }
    if (t.area) flags.push(t.area);
    lines.push(`- [${t.id}] ${t.title} (${flags.join(', ') || 'без дати'})`);
  }
  if (templates.length > 0) {
    lines.push(
      `- Шаблони між клієнтами (${templates.length}): ${templates.slice(0, 8).map((tpl) => `${tpl.title} (${tpl.estimated_minutes ?? 15}хв)`).join(' · ')}`,
    );
  }

  lines.push('');
  lines.push('### 6. Звички Elastic, Здоров’я (7 дн.) і Харчування');
  lines.push(
    `- Звички сьогодні: ${habitsSummary.doneToday}/${habitsSummary.total}`,
  );
  for (const h of habitsSummary.items.slice(0, 12)) {
    lines.push(
      `  • ${h.title} (${h.area}, ${h.kind}): сьогодні рівень ${h.todayTier ?? 0}/3, серія ${h.streakCount}`,
    );
  }
  if (measurements7d.length > 0) {
    const mLines = measurements7d.slice(0, 7).map((m) => {
      const parts: string[] = [m.day];
      if (m.sleep_minutes != null) parts.push(`сон ${formatHoursMinutes(m.sleep_minutes)}`);
      if (m.steps != null) parts.push(`${m.steps} кр.`);
      if (m.energy != null) parts.push(`енерг. ${m.energy}/5`);
      if (m.weight_grams != null) parts.push(`${(m.weight_grams / 1000).toFixed(1)}кг`);
      if (m.training_minutes != null && m.training_minutes > 0) parts.push(`трен. ${m.training_minutes}хв`);
      return parts.join(' ');
    });
    lines.push(`- Вимірювання 7д: ${mLines.join(' | ')}`);
  } else {
    lines.push('- Вимірювання 7д: даних сну/кроків за останні 7 днів немає');
  }
  if (todayMeals.length > 0) {
    const kcal = todayMeals.reduce((s, m) => s + (m.kcal ?? 0), 0);
    const prot = todayMeals.reduce((s, m) => s + (m.protein_g ?? 0), 0);
    lines.push(`- Їжа сьогодні: ${todayMeals.length} прийомів (${kcal} ккал, ${prot} г білка)`);
  }

  lines.push('');
  lines.push('### 7. Вхідні, 9 Сфер і Правила дня');
  lines.push(
    `- Нерозібрані Вхідні (${activeInbox.length}): ${activeInbox.slice(0, 8).map((e) => `«${e.title}»`).join(' · ') || 'порожньо'}`,
  );
  const openEvents = areaEvents.filter((e) => !e.completed_at).slice(0, 12);
  if (openEvents.length > 0) {
    lines.push(
      `- Відкриті події сфер: ${openEvents.map((e) => `[${e.area}/${e.kind}] ${e.title}${e.due_date ? ` (до ${e.due_date})` : ''}`).join(' · ')}`,
    );
  }
  lines.push(
    `- Картки сфер: ${areaEntities.length} (люди: ${areaEntities.filter((e) => e.kind === 'person').length}, авто: ${areaEntities.filter((e) => e.kind === 'vehicle').length}, дім: ${areaEntities.filter((e) => e.kind === 'household').length}, навички: ${areaEntities.filter((e) => e.kind === 'skill').length})`,
  );
  lines.push(
    `- Активні правила дня: ${dayRules.filter((r) => r.enabled).length} із ${dayRules.length}`,
  );

  if (memories.length > 0) {
    lines.push('');
    lines.push('### 8. Пам’ять Джорвіса про власника (перевірені патерни й обіцянки)');
    for (const m of memories.slice(0, 25)) {
      lines.push(
        `- [${m.category}${m.pinned ? ' ★' : ''}] ${m.fact}${m.evidence ? ` (доказ: ${m.evidence})` : ''}`,
      );
    }
  }

  const metricsSnapshot: Record<string, unknown> = {
    today,
    mode,
    balanceMinor,
    freeUntilNextMinor: reserves?.freeUntilNextMinor ?? null,
    nextPaymentDate: reserves?.nextPaymentDate ?? null,
    spentTodayMinor,
    spent7dMinor,
    monthExpenseMinor,
    monthIncomeMinor,
    totalDebtMinor: debtsSummary.remainingMinor,
    openTasksCount: openTasks.length,
    overdueTasksCount: overdueTasks.length,
    doneTodayCount,
    done7dCount: done7dTasks.length,
    habitsDoneToday: habitsSummary.doneToday,
    habitsTotal: habitsSummary.total,
    inboxCount: activeInbox.length,
  };

  return {
    today,
    timezone,
    mode,
    hotContextText: lines.join('\n'),
    metricsSnapshot,
  };
}

export async function buildDeepAnalyticsBrief(
  supabase: LifeSupabase,
  userId: string,
  timezone: string,
  today: string,
): Promise<string> {
  const from30 = addDaysIso(today, -29);
  const from14 = addDaysIso(today, -13);

  const [allTasks, allTxRaw, categories, measurements30, profile, projects] = await Promise.all([
    listTasks(supabase, userId).catch(() => []),
    listAllTransactionsRaw(supabase, userId).catch(() => []),
    listCategories(supabase, userId, true).catch(() => []),
    listMeasurements(supabase, userId, from30, today).catch(() => []),
    getLifeProfile(supabase, userId).catch(() => null),
    listProjects(supabase, userId).catch(() => []),
  ]);
  const tx30 = allTxRaw.filter((t) => t.occurred_on >= from30 && t.occurred_on <= today);

  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const expByCat = new Map<string, number>();
  let totalExp30 = 0;
  let totalInc30 = 0;
  for (const tx of tx30) {
    if (tx.kind === 'expense') {
      totalExp30 += tx.amount_minor;
      const n = (tx.category_id && catName.get(tx.category_id)) || 'Інше';
      expByCat.set(n, (expByCat.get(n) ?? 0) + tx.amount_minor);
    } else if (tx.kind === 'income') {
      totalInc30 += tx.amount_minor;
    }
  }

  const postponed = allTasks
    .filter((t) => !t.deleted_at && (t.postponement_count ?? 0) >= 2)
    .sort((a, b) => (b.postponement_count ?? 0) - (a.postponement_count ?? 0))
    .slice(0, 8);

  const done14ByArea = new Map<string, number>();
  for (const t of allTasks) {
    if (t.deleted_at || t.status !== 'done' || !t.completed_at) continue;
    const d = dateInTimeZone(timezone, new Date(t.completed_at));
    if (d >= from14 && d <= today) {
      const a = t.area === 'money' ? 'finance' : (t.area ?? 'personal');
      done14ByArea.set(a, (done14ByArea.get(a) ?? 0) + 1);
    }
  }

  const staleProjects = projects
    .filter((p) => !p.archived_at && daysBetweenIso(p.updated_at.slice(0, 10), today) >= 7)
    .map((p) => `«${p.name}» (${daysBetweenIso(p.updated_at.slice(0, 10), today)} дн. без оновлень)`);

  const sleepVals = measurements30.map((m) => m.sleep_minutes).filter((v): v is number => v != null && v > 0);
  const avgSleep = sleepVals.length > 0 ? Math.round(sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length) : null;
  const stepVals = measurements30.map((m) => m.steps).filter((v): v is number => v != null && v > 0);
  const avgSteps = stepVals.length > 0 ? Math.round(stepVals.reduce((a, b) => a + b, 0) / stepVals.length) : null;

  const lines: string[] = [
    `- 30 днів фінанси: витрати ${formatMinor(totalExp30)}, доходи ${formatMinor(totalInc30)}, різниця ${formatMinor(totalInc30 - totalExp30)}`,
    `- Топ категорій за 30 дн.: ${[...expByCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${k} ${formatMinor(v)}`).join(' · ') || 'немає'}`,
    `- Хронічні перенесення (≥2×): ${postponed.map((t) => `«${t.title}» (${t.postponement_count}×${t.postponement_reason ? `, причина: ${t.postponement_reason}` : ''})`).join(' · ') || 'немає'}`,
    `- Застряглі проєкти (≥7 дн.): ${staleProjects.join(' · ') || 'немає'}`,
    `- Дзеркало 14 дн. (декларовані пріоритети: ${profile?.priorityAreas.join(', ') || 'не задано'}): фактично закрито задач по сферах → ${[...done14ByArea.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join(' · ') || '0'}`,
    `- Здоров’я 30 дн.: середній сон ${avgSleep != null ? formatHoursMinutes(avgSleep) : 'немає даних'} (${sleepVals.length} дн.), середні кроки ${avgSteps ?? 'немає даних'} (${stepVals.length} дн.)`,
  ];

  return lines.join('\n');
}
