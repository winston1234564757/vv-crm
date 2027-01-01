import { redirect } from 'next/navigation';
import { AreasHubWorkspace } from '@/components/life/areas/AreasHubWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { normalizeAreaParam } from '@/lib/life/domain/areas';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import {
  listAreaEntities,
  listAreaEvents,
  listMeals,
  listMeasurements,
} from '@/lib/life/services/areas';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';

export const dynamic = 'force-dynamic';

type AreasSearchParams = Promise<{
  area?: string | string[];
}>;

export default async function LifeAreasPage({
  searchParams,
}: {
  searchParams: AreasSearchParams;
}) {
  const params = await searchParams;
  const areaRaw = Array.isArray(params.area) ? params.area[0] : params.area;
  const activeArea = normalizeAreaParam(areaRaw);
  if (activeArea === 'finance') {
    redirect('/life/finance');
  }

  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);

  const scopedArea = activeArea ?? undefined;
  const [entities, events, measurements, meals, tasks] = await Promise.all([
    listAreaEntities(supabase, user.id, scopedArea),
    listAreaEvents(supabase, user.id, scopedArea),
    listMeasurements(supabase, user.id, addDaysIso(today, -30), today),
    listMeals(supabase, user.id, addDaysIso(today, -7), today),
    listTasks(supabase, user.id),
  ]);

  return (
    <AreasHubWorkspace
      activeArea={activeArea}
      entities={entities}
      events={events}
      measurements={measurements}
      meals={meals}
      tasks={tasks}
      today={today}
    />
  );
}
