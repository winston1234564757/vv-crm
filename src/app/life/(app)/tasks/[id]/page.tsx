import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { SubtaskSection } from '@/components/life/tasks/SubtaskSection';
import { TaskDetailForm } from '@/components/life/tasks/TaskDetailForm';
import { formatZonedDateTime, STATUS_LABELS } from '@/components/life/tasks/types';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { getTaskDetail } from '@/lib/life/services/tasks';
import { idSchema } from '@/lib/life/validation/tasks';

export default async function LifeTaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsedId = idSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);

  let detail;
  try {
    detail = await getTaskDetail(supabase, user.id, parsedId.data);
  } catch (error) {
    if (error instanceof LifeApiError && error.status === 404) notFound();
    throw error;
  }

  const projects = await listProjects(supabase, user.id);
  const { task, subtasks } = detail;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/life/tasks"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] transition hover:text-[#1338BE]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          До списку задач
        </Link>
        <span className="rounded-full bg-[#EEF3FF] px-3 py-1 text-xs font-semibold text-[#1338BE]">
          {STATUS_LABELS[task.status]}
        </span>
      </div>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#0B1220]">{task.title}</h1>
        {task.parent_task_id ? (
          <Link
            href={`/life/tasks/${task.parent_task_id}`}
            className="mt-1 inline-block text-xs font-medium text-[#1338BE] hover:underline"
          >
            ↑ Перейти до батьківської задачі
          </Link>
        ) : null}
      </div>

      <TaskDetailForm task={task} projects={projects} timezone={settings.timezone} />

      <SubtaskSection
        task={task}
        subtasks={subtasks}
        timezone={settings.timezone}
        today={today}
      />

      <p className="text-xs text-[#64748B]">
        Створено: {formatZonedDateTime(task.created_at, settings.timezone)} · Оновлено:{' '}
        {formatZonedDateTime(task.updated_at, settings.timezone)}
      </p>
    </div>
  );
}
