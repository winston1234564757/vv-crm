import { HabitsWorkspace } from '@/components/life/habits/HabitsWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { habitStreakWindowStart } from '@/lib/life/domain/habits-elastic';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

export default async function HabitsPage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string }>;
}) {
  const params = await searchParams;
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  const historyFrom = habitStreakWindowStart(today);

  const [{ habits, logs }, aimsData] = await Promise.all([
    listHabitsWithLogs(supabase, user.id, historyFrom, today),
    listAimsWithLinks(supabase, user.id).catch(() => ({ aims: [], links: [], source: 'v2' as const })),
  ]);

  const activeGoals = aimsData.aims.filter(
    (a) => !a.deleted_at && !a.archived_at && !a.done_at && a.kind === 'goal',
  );

  return (
    <HabitsWorkspace
      habits={habits}
      logs={logs}
      goals={activeGoals}
      today={today}
      initialArea={params.area}
    />
  );
}
