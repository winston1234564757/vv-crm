import { requireLifePageUser } from '@/lib/life/auth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { computeAimHabitBadges, type AimHabitBadge } from '@/lib/life/domain/aims';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { habitStreakWindowStart } from '@/lib/life/domain/habits-elastic';
import { loadPlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { listTasks } from '@/lib/life/services/tasks';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { PlansV2Workspace } from '@/components/life/plans/PlansV2Workspace';

export default async function PlansPage() {
  const { user, supabase } = await requireLifePageUser();
  const {
    settings: { timezone },
  } = await getOrCreateSettings(supabase, user.id);
  const date = dateInTimeZone(timezone);
  const habitsFrom = habitStreakWindowStart(date);

  const [day, aimsData, projects, tasks, habitsData] = await Promise.all([
    loadPlan(supabase, user.id, date, timezone),
    listAimsWithLinks(supabase, user.id),
    listProjects(supabase, user.id),
    listTasks(supabase, user.id),
    listHabitsWithLogs(supabase, user.id, habitsFrom, date).catch(() => ({ habits: [], logs: [] })),
  ]);

  const badgeMap = computeAimHabitBadges(habitsData.habits, habitsData.logs, date);
  const habitBadgesByAim: Record<string, AimHabitBadge[]> = Object.fromEntries(badgeMap.entries());

  return (
    <PlansV2Workspace
      day={day}
      aims={aimsData.aims}
      links={aimsData.links}
      projects={projects}
      tasks={tasks}
      aimsSource={aimsData.source}
      habitBadgesByAim={habitBadgesByAim}
    />
  );
}
