import { InboxWorkspace } from '@/components/life/inbox/InboxWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { planSnapshot } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';

type Props = {
  searchParams: Promise<{ entry?: string }>;
};

export default async function InboxPage({ searchParams }: Props) {
  const { user, supabase } = await requireLifePageUser();
  const [{ settings }, snapshot, tasks, projects, params] = await Promise.all([
    getOrCreateSettings(supabase, user.id),
    planSnapshot(supabase, user.id),
    listTasks(supabase, user.id),
    listProjects(supabase, user.id),
    searchParams,
  ]);

  const today = dateInTimeZone(settings.timezone);

  return (
    <InboxWorkspace
      today={today}
      entries={snapshot.body.journal ?? []}
      linkedTasks={tasks.map(({ id, title, status }) => ({ id, title, status }))}
      projects={projects
        .filter((p) => !p.archived_at)
        .map(({ id, name }) => ({ id, name }))}
      initialEntryId={params.entry}
    />
  );
}
