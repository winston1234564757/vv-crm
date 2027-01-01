import { SectionBoard } from '@/components/life/SectionBoard';
import Link from 'next/link';
import rhythm from '@/components/life/rhythm.module.css';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { SubtaskSection } from '@/components/life/tasks/SubtaskSection';
import { PostponementReview } from '@/components/life/tasks/PostponementReview';
import { needsPostponementReview } from '@/lib/life/domain/postponement';
import { TaskDetailForm } from '@/components/life/tasks/TaskDetailForm';
import { RememberOpenedTask } from '@/components/life/tasks/RememberOpenedTask';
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
    <div data-life-area="tasks" className="mx-auto max-w-3xl space-y-5">
      {task.status === 'todo' && <RememberOpenedTask profile={user.id} taskId={task.id} />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/life/tasks"
          className={rhythm.action}
          data-variant="quiet"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          До списку задач
        </Link>
      </div>

      <div>
        <h1 className={rhythm.screenTitle}>{task.title}</h1>
        {task.parent_task_id ? (
          <Link
            href={`/life/tasks/${task.parent_task_id}`}
            className="mt-1 inline-block text-xs font-medium text-[#1338BE] hover:underline"
          >
            ↑ Перейти до батьківської задачі
          </Link>
        ) : null}
      </div>

      <SectionBoard lead={{icon:'tasks',label:'Статус',value:STATUS_LABELS[task.status],
        hint:projects.find(p=>p.id===task.project_id)?.name}}
        first={{icon:'today',label:'Строк',value:task.due_date?.split('-').reverse().join('.')??'Без дати'}}
        second={{icon:'time',label:'Перенесення',value:task.postponement_count??0}}/>
      {needsPostponementReview(task) && <PostponementReview key={task.id + ':' + task.postponement_count}
        taskId={task.id} count={task.postponement_count ?? 0} />}
      {task.status==='todo' && !needsPostponementReview(task) && <details>
        <summary className="min-h-12 cursor-pointer py-3 font-semibold">Я застряг</summary>
        <PostponementReview key={task.id} taskId={task.id} count={task.postponement_count ?? 0} manual/>
      </details>}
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
