import { AREA_DEFINITIONS, type AreaKey } from './areas';
import { dateInTimeZone } from './dates';
import { computeLimitSavingsMinor, isHabitLogCompleted, isoWeekMonday } from './habits-elastic';
import { formatMinor } from './money';
import { addDaysIso } from './recurrence';

export type HeatmapCell = {
  day: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  future: boolean;
};

export type ActivityHeatmap = {
  cells: HeatmapCell[];
  activeDays: number;
  totalActions: number;
  bestDayCount: number;
};

function normalizeArea(area: string | null | undefined): AreaKey {
  const raw = (area ?? 'personal').trim().toLowerCase();
  if (raw === 'money' || raw === 'finance') return 'finance';
  const match = AREA_DEFINITIONS.find((a) => a.key === raw);
  return match ? match.key : 'personal';
}

function safeDateInTimeZone(timezone: string, raw: string | null | undefined): string | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return null;
  return dateInTimeZone(timezone, parsed);
}

function weekStartForDay(dayIso: string, weekStartsOn: 1 | 7): string {
  if (weekStartsOn === 1) return isoWeekMonday(dayIso);
  const [y, m, d] = dayIso.split('-').map(Number);
  const utcDay = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  return addDaysIso(dayIso, -utcDay);
}

export function buildActivityHeatmap(input: {
  today: string;
  timezone: string;
  weekStartsOn?: 1 | 7;
  tasks: readonly { status: string; completed_at?: string | null; deleted_at?: string | null }[];
  habitLogs: readonly { logged_on: string; tier_level?: number | null; value?: number | null }[];
  measurements: readonly { day: string; training_minutes?: number | null }[];
}): ActivityHeatmap {
  const { today, timezone, tasks, habitLogs, measurements, weekStartsOn = 1 } = input;
  const endWeekStart = weekStartForDay(today, weekStartsOn);
  const startWeek = addDaysIso(endWeekStart, -15 * 7); // 16 full weeks (112 days)
  const counts = new Map<string, number>();

  const bump = (day: string) => {
    if (day < startWeek || day > today) return;
    counts.set(day, (counts.get(day) ?? 0) + 1);
  };

  for (const t of tasks) {
    if (t.deleted_at || t.status !== 'done') continue;
    const day = safeDateInTimeZone(timezone, t.completed_at);
    if (day) bump(day);
  }

  for (const log of habitLogs) {
    if (!isHabitLogCompleted(log)) continue;
    bump(log.logged_on);
  }

  const trainedDays = new Set<string>();
  for (const m of measurements) {
    if ((m.training_minutes ?? 0) > 0 && !trainedDays.has(m.day)) {
      trainedDays.add(m.day);
      bump(m.day);
    }
  }

  const cells: HeatmapCell[] = [];
  let activeDays = 0;
  let totalActions = 0;
  let bestDayCount = 0;

  for (let i = 0; i < 112; i += 1) {
    const day = addDaysIso(startWeek, i);
    const future = day > today;
    const count = future ? 0 : (counts.get(day) ?? 0);
    if (count > 0) activeDays += 1;
    totalActions += count;
    if (count > bestDayCount) bestDayCount = count;
    const level: 0 | 1 | 2 | 3 | 4 =
      count === 0 ? 0 : count === 1 ? 1 : count <= 3 ? 2 : count <= 5 ? 3 : 4;
    cells.push({ day, count, level, future });
  }

  return { cells, activeDays, totalActions, bestDayCount };
}

export type SphereLevelCard = {
  key: AreaKey;
  label: string;
  surface: string;
  inkMuted: string;
  accent: string;
  points: number;
  level: number;
  progressPct: number;
  tasksDone: number;
  habitsDone: number;
  eventsDone: number;
};

export function computeSphereLevels(input: {
  tasks: readonly { status: string; area?: string | null; deleted_at?: string | null }[];
  habits: readonly { id: string; area?: string | null }[];
  habitLogs: readonly { habit_id: string; logged_on: string; tier_level?: number | null; value?: number | null }[];
  areaEvents: readonly { area: string; completed_at?: string | null; deleted_at?: string | null }[];
}): SphereLevelCard[] {
  const { tasks, habits, habitLogs, areaEvents } = input;
  const habitAreaById = new Map(habits.map((h) => [h.id, normalizeArea(h.area)]));

  const taskCounts = new Map<AreaKey, number>();
  const habitCounts = new Map<AreaKey, number>();
  const eventCounts = new Map<AreaKey, number>();

  for (const t of tasks) {
    if (t.deleted_at || t.status !== 'done') continue;
    const a = normalizeArea(t.area);
    taskCounts.set(a, (taskCounts.get(a) ?? 0) + 1);
  }

  for (const log of habitLogs) {
    if (!isHabitLogCompleted(log)) continue;
    const a = habitAreaById.get(log.habit_id);
    if (!a) continue;
    habitCounts.set(a, (habitCounts.get(a) ?? 0) + 1);
  }

  for (const ev of areaEvents) {
    if (ev.deleted_at || !ev.completed_at) continue;
    const a = normalizeArea(ev.area);
    eventCounts.set(a, (eventCounts.get(a) ?? 0) + 1);
  }

  return AREA_DEFINITIONS.map((def) => {
    const tasksDone = taskCounts.get(def.key) ?? 0;
    const habitsDone = habitCounts.get(def.key) ?? 0;
    const eventsDone = eventCounts.get(def.key) ?? 0;
    const points = tasksDone * 3 + habitsDone * 2 + eventsDone * 2;
    const level = Math.min(10, Math.floor(points / 15) + 1);
    const progressPct = level >= 10 ? 100 : Math.round(((points % 15) / 15) * 100);

    return {
      key: def.key,
      label: def.label,
      surface: def.surface,
      inkMuted: def.inkMuted,
      accent: def.accent,
      points,
      level,
      progressPct,
      tasksDone,
      habitsDone,
      eventsDone,
    };
  });
}

export type ProgressAchievement = {
  id: string;
  kind: 'aim' | 'monolith' | 'win' | 'streak' | 'savings';
  title: string;
  detail: string;
  day: string;
};

export function buildProgressAchievements(input: {
  today: string;
  timezone: string;
  aims: readonly { id: string; title: string; kind: string; done_at: string | null; deleted_at: string | null }[];
  tasks: readonly {
    id: string;
    title: string;
    status: string;
    completed_at?: string | null;
    estimated_minutes?: number | null;
    logged_minutes?: number | null;
    deleted_at?: string | null;
  }[];
  areaEvents: readonly {
    id: string;
    area: string;
    kind: string;
    title: string;
    occurred_on: string;
    deleted_at?: string | null;
  }[];
  bestStreakCount: number;
  bestStreakUnit: 'days' | 'weeks';
  bestStreakTitle: string;
  totalSavingsMinor: number;
}): ProgressAchievement[] {
  const out: ProgressAchievement[] = [];

  for (const aim of input.aims) {
    if (aim.deleted_at || !aim.done_at) continue;
    const day = safeDateInTimeZone(input.timezone, aim.done_at);
    if (!day || day > input.today) continue;
    out.push({
      id: `aim-${aim.id}`,
      kind: 'aim',
      title: aim.title,
      detail: aim.kind === 'dream' ? 'Мрія здійснилась' : 'Ціль досягнута',
      day,
    });
  }

  for (const t of input.tasks) {
    if (t.deleted_at || t.status !== 'done' || !t.completed_at) continue;
    const mins = Math.max(t.logged_minutes ?? 0, t.estimated_minutes ?? 0);
    if (mins >= 120) {
      const day = safeDateInTimeZone(input.timezone, t.completed_at);
      if (!day || day > input.today) continue;
      out.push({
        id: `mono-${t.id}`,
        kind: 'monolith',
        title: t.title,
        detail: `Закрито моноліт · ${Math.round((mins / 60) * 10) / 10} год`,
        day,
      });
    }
  }

  for (const ev of input.areaEvents) {
    if (ev.deleted_at || ev.occurred_on > input.today) continue;
    if (ev.area === 'personal' && ev.kind === 'win') {
      out.push({
        id: `win-${ev.id}`,
        kind: 'win',
        title: ev.title,
        detail: 'Перемога дня',
        day: ev.occurred_on,
      });
    }
  }

  if (input.bestStreakCount >= 3 && input.bestStreakTitle) {
    out.push({
      id: 'streak-best',
      kind: 'streak',
      title: input.bestStreakTitle,
      detail: `Активна серія · ${input.bestStreakCount} ${input.bestStreakUnit === 'weeks' ? 'тиж.' : 'дн.'}`,
      day: input.today,
    });
  }

  if (input.totalSavingsMinor >= 10000) {
    out.push({
      id: 'savings-limit',
      kind: 'savings',
      title: 'Економія на звичках утримання',
      detail: `Збережено ${formatMinor(input.totalSavingsMinor)} за 30 днів`,
      day: input.today,
    });
  }

  return out.sort((a, b) => b.day.localeCompare(a.day)).slice(0, 12);
}

export type PeriodAnalyticsResult = {
  days: 7 | 30 | 90;
  tasksDone: number;
  tasksPrevDone: number;
  tasksDeltaPct: number | null;
  loggedMinutes: number;
  habitCompletions: number;
  habitPrevCompletions: number;
  habitConsistencyPct: number;
  limitSavingsMinor: number;
  incomeMinor: number;
  expenseMinor: number;
  prevExpenseMinor: number;
  netMinor: number;
  savingsRatePct: number | null;
  avgSteps: number | null;
  avgSleepMinutes: number | null;
  trainingMinutes: number;
  dailyBars: { label: string; tasks: number; habits: number }[];
  areaBreakdown: { key: AreaKey; label: string; color: string; count: number }[];
  correlations: string[];
};

function deltaPct(curr: number, prev: number): number | null {
  if (prev === 0) return curr > 0 ? 100 : null;
  return Math.round(((curr - prev) / prev) * 100);
}

export function computePeriodAnalytics(input: {
  today: string;
  days: 7 | 30 | 90;
  timezone: string;
  tasks: readonly {
    status: string;
    completed_at?: string | null;
    logged_minutes?: number | null;
    area?: string | null;
    deleted_at?: string | null;
  }[];
  habits: readonly {
    id: string;
    kind: 'boolean' | 'count' | 'duration' | 'limit';
    area?: string | null;
    weekly_target?: number | null;
    mini_value?: number | null;
    plus_value?: number | null;
    cost_per_unit_minor?: number | null;
  }[];
  habitLogs: readonly {
    habit_id: string;
    logged_on: string;
    tier_level?: number | null;
    value: number;
  }[];
  transactions: readonly {
    kind: string;
    amount_minor: number;
    occurred_on: string;
    deleted_at?: string | null;
  }[];
  measurements: readonly {
    day: string;
    steps?: number | null;
    sleep_minutes?: number | null;
    training_minutes?: number | null;
    source: 'manual' | 'health_connect';
  }[];
}): PeriodAnalyticsResult {
  const { today, days, timezone, tasks, habits, habitLogs, transactions, measurements } = input;
  const currFrom = addDaysIso(today, -(days - 1));
  const prevTo = addDaysIso(currFrom, -1);
  const prevFrom = addDaysIso(prevTo, -(days - 1));

  let tasksDone = 0;
  let tasksPrevDone = 0;
  let loggedMinutes = 0;
  const tasksByDay = new Map<string, number>();
  const areaCountMap = new Map<AreaKey, number>();

  for (const t of tasks) {
    if (t.deleted_at || t.status !== 'done') continue;
    const d = safeDateInTimeZone(timezone, t.completed_at);
    if (!d) continue;
    if (d >= currFrom && d <= today) {
      tasksDone += 1;
      loggedMinutes += t.logged_minutes ?? 0;
      tasksByDay.set(d, (tasksByDay.get(d) ?? 0) + 1);
      const a = normalizeArea(t.area);
      areaCountMap.set(a, (areaCountMap.get(a) ?? 0) + 1);
    } else if (d >= prevFrom && d <= prevTo) {
      tasksPrevDone += 1;
    }
  }

  let habitCompletions = 0;
  let habitPrevCompletions = 0;
  const habitsByDay = new Map<string, number>();
  const habitAreaMap = new Map(habits.map((h) => [h.id, normalizeArea(h.area)]));

  for (const log of habitLogs) {
    if (!isHabitLogCompleted(log)) continue;
    if (log.logged_on >= currFrom && log.logged_on <= today) {
      habitCompletions += 1;
      habitsByDay.set(log.logged_on, (habitsByDay.get(log.logged_on) ?? 0) + 1);
      const a = habitAreaMap.get(log.habit_id);
      if (a) areaCountMap.set(a, (areaCountMap.get(a) ?? 0) + 1);
    } else if (log.logged_on >= prevFrom && log.logged_on <= prevTo) {
      habitPrevCompletions += 1;
    }
  }

  const expectedHabitTotal = habits.reduce((sum, h) => {
    const weekly =
      typeof h.weekly_target === 'number' && h.weekly_target > 0
        ? Math.min(7, h.weekly_target)
        : 7;
    return sum + Math.max(1, (weekly / 7) * days);
  }, 0);
  const habitConsistencyPct =
    habits.length > 0 && expectedHabitTotal > 0
      ? Math.min(100, Math.round((habitCompletions / expectedHabitTotal) * 100))
      : 0;

  let limitSavingsMinor = 0;
  for (const h of habits) {
    if (h.kind !== 'limit') continue;
    const hLogs = habitLogs.filter((l) => l.habit_id === h.id);
    limitSavingsMinor += computeLimitSavingsMinor(h, hLogs, days, today);
  }

  let incomeMinor = 0;
  let expenseMinor = 0;
  let prevExpenseMinor = 0;
  for (const tx of transactions) {
    if (tx.deleted_at) continue;
    if (tx.occurred_on >= currFrom && tx.occurred_on <= today) {
      if (tx.kind === 'income') incomeMinor += tx.amount_minor;
      else if (tx.kind === 'expense') expenseMinor += tx.amount_minor;
    } else if (tx.occurred_on >= prevFrom && tx.occurred_on <= prevTo) {
      if (tx.kind === 'expense') prevExpenseMinor += tx.amount_minor;
    }
  }
  const netMinor = incomeMinor - expenseMinor;
  const savingsRatePct =
    incomeMinor > 0 ? Math.round(((incomeMinor - expenseMinor) / incomeMinor) * 100) : null;

  // Health metrics merged per day: prefer positive health_connect values, never overwrite valid manual data with 0/null
  const byDayHealth = new Map<
    string,
    {
      hcSteps: number | null;
      manualSteps: number | null;
      hcSleep: number | null;
      manualSleep: number | null;
      training: number;
    }
  >();
  for (const m of measurements) {
    if (m.day < currFrom || m.day > today) continue;
    const cur = byDayHealth.get(m.day) ?? {
      hcSteps: null,
      manualSteps: null,
      hcSleep: null,
      manualSleep: null,
      training: 0,
    };
    if (m.source === 'health_connect') {
      if (m.steps != null && m.steps > 0) cur.hcSteps = m.steps;
      if (m.sleep_minutes != null && m.sleep_minutes > 0) cur.hcSleep = m.sleep_minutes;
    } else {
      if (m.steps != null && m.steps > 0) cur.manualSteps = m.steps;
      if (m.sleep_minutes != null && m.sleep_minutes > 0) cur.manualSleep = m.sleep_minutes;
    }
    cur.training = Math.max(cur.training, m.training_minutes ?? 0);
    byDayHealth.set(m.day, cur);
  }

  const stepsArr: number[] = [];
  const sleepArr: number[] = [];
  let trainingMinutes = 0;
  for (const v of byDayHealth.values()) {
    const steps = v.hcSteps ?? v.manualSteps;
    const sleep = v.hcSleep ?? v.manualSleep;
    if (steps !== null && steps > 0) stepsArr.push(steps);
    if (sleep !== null && sleep > 0) sleepArr.push(sleep);
    trainingMinutes += v.training;
  }

  const avgSteps =
    stepsArr.length > 0 ? Math.round(stepsArr.reduce((a, b) => a + b, 0) / stepsArr.length) : null;
  const avgSleepMinutes =
    sleepArr.length > 0 ? Math.round(sleepArr.reduce((a, b) => a + b, 0) / sleepArr.length) : null;

  // Bucket daily/grouped bars (7 bars for 7d, 10×3d for 30d, 9×10d for 90d)
  const bucketSize = days === 7 ? 1 : days === 30 ? 3 : 10;
  const dailyBars: { label: string; tasks: number; habits: number }[] = [];
  for (let offset = 0; offset < days; offset += bucketSize) {
    const bucketStart = addDaysIso(currFrom, offset);
    let tSum = 0;
    let hSum = 0;
    for (let k = 0; k < bucketSize && offset + k < days; k += 1) {
      const d = addDaysIso(bucketStart, k);
      tSum += tasksByDay.get(d) ?? 0;
      hSum += habitsByDay.get(d) ?? 0;
    }
    dailyBars.push({
      label: `${bucketStart.slice(8)}.${bucketStart.slice(5, 7)}`,
      tasks: tSum,
      habits: hSum,
    });
  }

  const areaBreakdown = AREA_DEFINITIONS.map((def) => ({
    key: def.key,
    label: def.label,
    color: def.accent,
    count: areaCountMap.get(def.key) ?? 0,
  }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  // Honest cross-sphere correlations (requires >= 3 well-slept days and >= 2 short-sleep days)
  const correlations: string[] = [];
  let goodSleepDays = 0;
  let goodSleepTasks = 0;
  let lowSleepDays = 0;
  let lowSleepTasks = 0;
  for (const [day, h] of byDayHealth.entries()) {
    const sleep = h.hcSleep ?? h.manualSleep;
    if (sleep === null) continue;
    const t = tasksByDay.get(day) ?? 0;
    if (sleep >= 420) {
      goodSleepDays += 1;
      goodSleepTasks += t;
    } else {
      lowSleepDays += 1;
      lowSleepTasks += t;
    }
  }
  if (goodSleepDays >= 3 && lowSleepDays >= 2) {
    const avgGood = Math.round((goodSleepTasks / goodSleepDays) * 10) / 10;
    const avgLow = Math.round((lowSleepTasks / lowSleepDays) * 10) / 10;
    correlations.push(
      `У дні зі сном ≥7 год ти закриваєш у середньому ${avgGood} задач проти ${avgLow} при недосипі.`,
    );
  }

  if (tasksDone >= 5) {
    const wdNames = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
    const wdTotals = [0, 0, 0, 0, 0, 0, 0];
    for (const [day, count] of tasksByDay.entries()) {
      const [y, m, d] = day.split('-').map(Number);
      const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      wdTotals[wd] += count;
    }
    let bestWd = 0;
    for (let i = 1; i < 7; i += 1) {
      if (wdTotals[i] > wdTotals[bestWd]) bestWd = i;
    }
    if (wdTotals[bestWd] > 0) {
      correlations.push(
        `Найпродуктивніший день тижня за період — ${wdNames[bestWd]} (${wdTotals[bestWd]} закритих задач).`,
      );
    }
  }

  if (savingsRatePct !== null && incomeMinor > 0) {
    correlations.push(
      savingsRatePct >= 20
        ? `Норма заощадження за ${days} дн. становить ${savingsRatePct}% — сильний фінансовий запас.`
        : savingsRatePct >= 0
          ? `За ${days} дн. ти у плюсі на ${savingsRatePct}% від доходу.`
          : `Витрати за ${days} дн. перевищують доходи — варто звірити резерви у Фінансах.`,
    );
  }

  return {
    days,
    tasksDone,
    tasksPrevDone,
    tasksDeltaPct: deltaPct(tasksDone, tasksPrevDone),
    loggedMinutes,
    habitCompletions,
    habitPrevCompletions,
    habitConsistencyPct,
    limitSavingsMinor,
    incomeMinor,
    expenseMinor,
    prevExpenseMinor,
    netMinor,
    savingsRatePct,
    avgSteps,
    avgSleepMinutes,
    trainingMinutes,
    dailyBars,
    areaBreakdown,
    correlations,
  };
}
