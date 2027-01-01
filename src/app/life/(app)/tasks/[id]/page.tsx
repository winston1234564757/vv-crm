import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Calendar, Clock3, CornerLeftUp, Flame, FolderKanban, Zap } from 'lucide-react';
import { PostponementReview, TaskStuckTrigger } from '@/components/life/tasks/PostponementReview';
import { RememberOpenedTask } from '@/components/life/tasks/RememberOpenedTask';
import { SubtaskSection } from '@/components/life/tasks/SubtaskSection';
import { TaskDetailForm } from '@/components/life/tasks/TaskDetailForm';
import { formatZonedDateTime, STATUS_LABELS } from '@/components/life/tasks/types';
import ui from '@/components/life/ui/ui.module.css';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { needsPostponementReview } from '@/lib/life/domain/postponement';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { getTaskDetail, listTasks } from '@/lib/life/services/tasks';
import { idSchema } from '@/lib/life/validation/tasks';

const AREA_LABELS: Record<string, string> = {
  shop: 'Магазин',
  finance: 'Фінанси',
  car: 'Авто',
  health: 'Здоров’я',
  home: 'Дім',
  people: 'Люди',
  kitchen: 'Кухня',
  growth: 'Розвиток',
  personal: 'Особисте',
};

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

  const [projects, allTasks] = await Promise.all([
    listProjects(supabase, user.id),
    listTasks(supabase, user.id),
  ]);

  const { task, subtasks } = detail;
  const project = projects.find((p) => p.id === task.project_id) ?? null;
  const blockerCandidates = allTasks.filter(
    (t) =>
      !t.deleted_at &&
      !t.parent_task_id &&
      t.id !== task.id &&
      (t.status === 'todo' || t.id === task.depends_on_task_id),
  );
  const dueText = task.due_date ? task.due_date.split('-').reverse().join('.') : 'Без дати';
  const isOverdue = task.status === 'todo' && task.due_date !== null && task.due_date < today;
  const showReviewBanner = needsPostponementReview(task);

  return (
    <div data-life-area="tasks" className="mx-auto max-w-3xl space-y-5">
      {task.status === 'todo' && <RememberOpenedTask profile={user.id} taskId={task.id} />}

      {/* Top breadcrumb bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/life/tasks"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-v2)] px-3.5 text-[13px] font-medium text-[#141518] shadow-xs transition-colors hover:bg-[#141518] hover:text-[#FCFCFA]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          До всіх задач
        </Link>

        {task.parent_task_id ? (
          <Link
            href={`/life/tasks/${task.parent_task_id}`}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[12.5px] font-medium text-[#1646CB] hover:bg-[#C6E2FF]/60"
          >
            <CornerLeftUp className="h-3.5 w-3.5" aria-hidden="true" />
            Батьківська задача
          </Link>
        ) : null}
      </div>

      {/* Craft header */}
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium">
          <span
            className={`rounded-full px-2.5 py-1 ${
              task.status === 'done'
                ? 'bg-[#C9F0C4] text-[#141518]'
                : task.status === 'cancelled'
                  ? 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)]'
                  : 'bg-[#141518] text-[#FCFCFA]'
            }`}
          >
            {STATUS_LABELS[task.status]}
          </span>
          {project ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--life-surface-v2)] px-2.5 py-1 text-[#141518]">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: project.color ?? '#1646CB' }}
                aria-hidden="true"
              />
              {project.name}
            </span>
          ) : null}
          {task.area && AREA_LABELS[task.area] ? (
            <span className="rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1 text-[var(--life-text-muted)]">
              {AREA_LABELS[task.area]}
            </span>
          ) : null}
          {task.interruptible ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#C9F0C4] px-2.5 py-1 text-[#141518]">
              <Zap className="h-3 w-3" aria-hidden="true" />
              Між клієнтами
            </span>
          ) : null}
        </div>

        <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[#141518] sm:text-[28px]">
          {task.title}
        </h1>
      </header>

      {/* 3 Craft micro-Bento summary tiles (replaces legacy SectionBoard) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div
          className={ui.entityTile}
          style={{ ['--tile-bg' as string]: project ? '#C6E2FF' : '#EDEAE4' }}
        >
          <div className="flex items-center justify-between text-[11.5px] font-medium text-[#141518]/65">
            <span>Проєкт і контекст</span>
            <FolderKanban className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 truncate text-[16px] font-semibold text-[#141518]">
            {project ? project.name : 'Вхідні'}
          </p>
          <p className="mt-0.5 text-[12px] text-[#141518]/65">
            {task.waiting_on ? `Очікую: ${task.waiting_on}` : 'Самостійна дія'}
          </p>
        </div>

        <div
          className={ui.entityTile}
          style={{ ['--tile-bg' as string]: isOverdue ? '#FFD6CF' : '#C9F0C4' }}
        >
          <div className="flex items-center justify-between text-[11.5px] font-medium text-[#141518]/65">
            <span>Строк і оцінка</span>
            <Calendar className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 text-[16px] font-semibold text-[#141518] tabular-nums">
            {dueText}
          </p>
          <p className="mt-0.5 inline-flex items-center gap-1 text-[12px] text-[#141518]/65 tabular-nums">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            {task.estimated_minutes ? `${task.estimated_minutes} хв` : 'Час не задано'}
          </p>
        </div>

        <div
          className={ui.entityTile}
          style={{
            ['--tile-bg' as string]: (task.postponement_count ?? 0) >= 2 ? '#FFDF91' : '#DFD4FA',
          }}
        >
          <div className="flex items-center justify-between text-[11.5px] font-medium text-[#141518]/65">
            <span>Перенесення</span>
            <Flame className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2 text-[16px] font-semibold text-[#141518] tabular-nums">
            {task.postponement_count ?? 0}
          </p>
          <p className="mt-0.5 text-[12px] text-[#141518]/65">
            {(task.postponement_count ?? 0) === 0 ? 'Йде рівно' : 'Стежимо за опором'}
          </p>
        </div>
      </div>

      {/* Automatic or manual postponement helper (zero <details>) */}
      {showReviewBanner ? (
        <PostponementReview
          key={`${task.id}:${task.postponement_count}`}
          taskId={task.id}
          count={task.postponement_count ?? 0}
        />
      ) : task.status === 'todo' ? (
        <TaskStuckTrigger taskId={task.id} count={task.postponement_count ?? 0} />
      ) : null}

      <TaskDetailForm
        task={task}
        projects={projects}
        timezone={settings.timezone}
        today={today}
        blockerCandidates={blockerCandidates}
      />

      <SubtaskSection
        task={task}
        subtasks={subtasks}
        timezone={settings.timezone}
        today={today}
      />

      <p className="pb-4 text-[12px] text-[var(--life-text-subtle)] tabular-nums">
        Створено: {formatZonedDateTime(task.created_at, settings.timezone)} · Оновлено:{' '}
        {formatZonedDateTime(task.updated_at, settings.timezone)}
      </p>
    </div>
  );
}
