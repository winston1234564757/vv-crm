import { TaskBrowser } from '@/components/life/tasks/TaskBrowser';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { idSchema, taskStatusSchema } from '@/lib/life/validation/tasks';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';
import { listTaskCollections } from '@/lib/life/services/task-collections';
import { listTaskTemplates } from '@/lib/life/services/task-templates';
import { planSnapshot } from '@/lib/life/services/plan';

export const dynamic = 'force-dynamic';

type TasksSearchParams = {
  status?: string | string[];
  project_id?: string | string[];
};

type StatusFilter = 'todo' | 'done' | 'cancelled';

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function LifeTasksPage({
  searchParams,
}: {
  searchParams: Promise<TasksSearchParams>;
}) {
  const params = await searchParams;
  const statusRaw = firstValue(params.status);
  const projectRaw = firstValue(params.project_id);

  const parsedStatus = statusRaw ? taskStatusSchema.safeParse(statusRaw) : null;
  const status: StatusFilter | undefined = parsedStatus?.success ? parsedStatus.data : undefined;
  const parsedProject = projectRaw ? idSchema.safeParse(projectRaw) : null;
  const projectId = parsedProject?.success ? parsedProject.data : undefined;

  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);

  const [projects, tasks, collections, templates, snapshot] = await Promise.all([
    listProjects(supabase, user.id),
    listTasks(supabase, user.id),
    listTaskCollections(supabase, user.id),
    listTaskTemplates(supabase, user.id),
    planSnapshot(supabase, user.id).catch(() => null),
  ]);

  const timezone = settings.timezone;
  const now = new Date();
  const today = dateInTimeZone(timezone, now);

  return (
    <TaskBrowser
      key={(projectId ?? '') + (statusRaw ?? '')}
      projects={projects}
      tasks={tasks}
      collections={collections}
      templates={templates}
      today={today}
      timezone={timezone}
      snapshot={snapshot}
      initialTime={now.getTime()}
      status={statusRaw === 'all' ? '' : status}
      projectId={projectId}
    />
  );
}
