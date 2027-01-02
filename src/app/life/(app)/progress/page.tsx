import { ProgressWorkspace } from '@/components/life/insights/ProgressWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import {
  computeHabitStreak,
  computeLimitSavingsMinor,
  habitStreakWindowStart,
  selectBestHabitStreak,
} from '@/lib/life/domain/habits-elastic';
import {
  buildActivityHeatmap,
  buildProgressAchievements,
  computeSphereLevels,
} from '@/lib/life/domain/insights';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import { initialRhythm, thisWeek } from '@/lib/life/domain/week';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { listAreaEvents, listMeasurements } from '@/lib/life/services/areas';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { loadPlan } from '@/lib/life/services/plan';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';

export const dynamic = 'force-dynamic';

export default async function ProgressPage() {
  const { user, supabase } = await requireLifePageUser();
  const {
    settings: { timezone, week_starts_on },
  } = await getOrCreateSettings(supabase, user.id);
  const weekStartsOn: 1 | 7 = week_starts_on === 7 ? 7 : 1;
  const today = dateInTimeZone(timezone);
  const habitsFrom = habitStreakWindowStart(today);

  const [snapshot, tasks, habitsData, aimsData, areaEvents, measurements] = await Promise.all([
    loadPlan(supabase, user.id, today, timezone),
    listTasks(supabase, user.id),
    listHabitsWithLogs(supabase, user.id, habitsFrom, today),
    listAimsWithLinks(supabase, user.id),
    listAreaEvents(supabase, user.id, undefined, 2000),
    listMeasurements(supabase, user.id, addDaysIso(today, -120), today),
  ]);

  const heatmap = buildActivityHeatmap({
    today,
    timezone,
    weekStartsOn,
    tasks,
    habitLogs: habitsData.logs,
    measurements,
  });

  const sphereLevels = computeSphereLevels({
    tasks,
    habits: habitsData.habits,
    habitLogs: habitsData.logs,
    areaEvents,
  });

  const streakPairs = habitsData.habits.map((h) => ({
    title: h.title,
    streak: computeHabitStreak(
      h,
      habitsData.logs.filter((l) => l.habit_id === h.id),
      today,
    ),
  }));
  const bestStreak = selectBestHabitStreak(streakPairs.map((s) => s.streak));
  const bestStreakTitle =
    bestStreak.count > 0
      ? (streakPairs.find(
          (s) => s.streak.count === bestStreak.count && s.streak.unit === bestStreak.unit,
        )?.title ?? '')
      : '';

  const totalSavingsMinor = habitsData.habits.reduce(
    (sum, h) =>
      sum +
      computeLimitSavingsMinor(
        h,
        habitsData.logs.filter((l) => l.habit_id === h.id),
        30,
        today,
      ),
    0,
  );

  const achievements = buildProgressAchievements({
    today,
    timezone,
    aims: aimsData.aims,
    tasks,
    areaEvents,
    bestStreakCount: bestStreak.count,
    bestStreakUnit: bestStreak.unit,
    bestStreakTitle,
    totalSavingsMinor,
  });

  const weekRhythm = snapshot.body.rhythm ?? initialRhythm;
  const weekBlocksDone = thisWeek(weekRhythm.sessions, today);
  const weekHeavyShifts = thisWeek(weekRhythm.shifts, today);
  const weekTasksDone = tasks.filter(
    (t) =>
      !t.deleted_at &&
      t.status === 'done' &&
      t.completed_at &&
      thisWeek([dateInTimeZone(timezone, new Date(t.completed_at))], today) > 0,
  ).length;

  return (
    <ProgressWorkspace
      heatmap={heatmap}
      weekStartsOn={weekStartsOn}
      sphereLevels={sphereLevels}
      achievements={achievements}
      weekBlocksDone={weekBlocksDone}
      weekBlocksTarget={weekRhythm.blocks}
      weekBlockMinutes={weekRhythm.minutes}
      weekTasksDone={weekTasksDone}
      weekHeavyShifts={weekHeavyShifts}
      bestStreakCount={bestStreak.count}
      bestStreakUnit={bestStreak.unit}
      bestStreakTitle={bestStreakTitle}
      totalSavingsMinor={totalSavingsMinor}
    />
  );
}
