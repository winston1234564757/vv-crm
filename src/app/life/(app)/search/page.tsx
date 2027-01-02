import { SearchWorkspace } from '@/components/life/inbox/SearchWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { listAreaEntities, listAreaEvents } from '@/lib/life/services/areas';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { planSnapshot } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';

type Props = {
  searchParams: Promise<{ q?: string }>;
};

export default async function SearchPage({ searchParams }: Props) {
  const { user, supabase } = await requireLifePageUser();
  const [
    { settings },
    snapshot,
    tasks,
    projects,
    aimsData,
    entities,
    events,
    params,
  ] = await Promise.all([
    getOrCreateSettings(supabase, user.id),
    planSnapshot(supabase, user.id),
    listTasks(supabase, user.id),
    listProjects(supabase, user.id),
    listAimsWithLinks(supabase, user.id).catch(() => ({
      aims: [],
      links: [],
      source: 'v2' as const,
    })),
    listAreaEntities(supabase, user.id).catch(() => []),
    listAreaEvents(supabase, user.id, undefined, 250).catch(() => []),
    searchParams,
  ]);

  const today = dateInTimeZone(settings.timezone);
  const habitsData = await listHabitsWithLogs(supabase, user.id, today, today).catch(
    () => ({ habits: [], logs: [] }),
  );

  return (
    <SearchWorkspace
      initialQuery={params.q ?? ''}
      tasks={tasks
        .filter((t) => !t.deleted_at)
        .map(({ id, title, notes, status, area, due_date }) => ({
          id,
          title,
          notes,
          status,
          area,
          due_date,
        }))}
      aims={aimsData.aims.map(
        ({ id, kind, title, description, area, done_at, archived_at, deleted_at }) => ({
          id,
          kind,
          title,
          description,
          area,
          done_at,
          archived_at,
          deleted_at,
        }),
      )}
      projects={projects.map(({ id, name, area, archived_at }) => ({
        id,
        name,
        area,
        archived_at,
      }))}
      habits={habitsData.habits.map(({ id, title, area, archived_at }) => ({
        id,
        title,
        area,
        archived_at,
      }))}
      entities={entities.map(({ id, area, kind, title, notes }) => ({
        id,
        area,
        kind,
        title,
        notes,
      }))}
      events={events.map(({ id, area, kind, title, body, occurred_on, completed_at }) => ({
        id,
        area,
        kind,
        title,
        body,
        occurred_on,
        completed_at,
      }))}
      journal={snapshot.body.journal ?? []}
    />
  );
}
