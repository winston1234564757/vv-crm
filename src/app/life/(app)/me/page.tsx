import { MeProfileWorkspace } from '@/components/life/me/MeProfileWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { AREA_DEFINITIONS, type AreaKey } from '@/lib/life/domain/areas';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { computePriorityMirror, type PriorityMirrorRow } from '@/lib/life/domain/profile';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { listAreaEvents } from '@/lib/life/services/areas';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { getLifeProfile } from '@/lib/life/services/profile-rules';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';

export const dynamic = 'force-dynamic';

export default async function MePage() {
  const { user, supabase } = await requireLifePageUser();
  const {
    settings: { timezone },
  } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(timezone);
  const from14 = addDaysIso(today, -13);

  const [profile, aimsData, tasks, habitsData, areaEvents] = await Promise.all([
    getLifeProfile(supabase, user.id),
    listAimsWithLinks(supabase, user.id),
    listTasks(supabase, user.id),
    listHabitsWithLogs(supabase, user.id, from14, today),
    listAreaEvents(supabase, user.id, undefined, 2000),
  ]);

  const allAreaKeys = AREA_DEFINITIONS.map((a) => a.key);
  const mirrorRows = computePriorityMirror({
    priorityAreas: allAreaKeys,
    today,
    timezone,
    tasks,
    habits: habitsData.habits,
    habitLogs: habitsData.logs,
    areaEvents,
  });

  const mirrorByArea = Object.fromEntries(
    mirrorRows.map((row) => [row.area, row]),
  ) as Record<AreaKey, PriorityMirrorRow>;

  const activeDreams = aimsData.aims.filter(
    (a) => a.kind === 'dream' && !a.deleted_at && !a.archived_at,
  );

  return (
    <MeProfileWorkspace
      initialProfile={profile}
      mirrorByArea={mirrorByArea}
      dreams={activeDreams}
    />
  );
}
