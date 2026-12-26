import Link from 'next/link';
import { ProjectManager } from '@/components/life/tasks/ProjectManager';
import { TaskComposer } from '@/components/life/tasks/TaskComposer';
import { TaskItem } from '@/components/life/tasks/TaskItem';
import { STATUS_LABELS } from '@/components/life/tasks/types';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { idSchema, taskStatusSchema } from '@/lib/life/validation/tasks';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks, type TaskQueryInput } from '@/lib/life/services/tasks';

export const dynamic = 'force-dynamic';

type TasksSearchParams = {
  status?: string | string[];
  project_id?: string | string[];
};

type StatusFilter = 'todo' | 'done' | 'cancelled';

const STATUS_FILTERS: ReadonlyArray<{ value: StatusFilter | undefined; label: string }> = [
  { value: undefined, label: 'Всі' },
  { value: 'todo', label: STATUS_LABELS.todo },
  { value: 'done', label: STATUS_LABELS.done },
  { value: 'cancelled', label: STATUS_LABELS.cancelled },
];

const CHIP_BASE =
  'inline-flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors';
const CHIP_ACTIVE = 'border-[#1338BE] bg-[#EEF3FF] text-[#1338BE]';
const CHIP_IDLE = 'border-[#DDE4F0] bg-white text-[#475569] hover:bg-[#F6F8FC]';

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function tasksHref(params: { status?: string; project_id?: string }): string {
  const query = new URLSearchParams();
  if (params.status) query.set('status', params.status);
  if (params.project_id) query.set('project_id', params.project_id);
  const qs = query.toString();
  return qs ? `/life/tasks?${qs}` : '/life/tasks';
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

  const filters: TaskQueryInput = {};
  if (status) filters.status = status;
  if (projectId) filters.project_id = projectId;

  const [projects, tasks] = await Promise.all([
    listProjects(supabase, user.id),
    listTasks(supabase, user.id, filters),
  ]);

  const timezone = settings.timezone;
  const today = dateInTimeZone(timezone);
  const activeProjects = projects.filter((project) => project.archived_at === null);
  const projectMap = new Map(projects.map((project) => [project.id, project]));
  const selectedProject = projectId ? (projectMap.get(projectId) ?? null) : null;
  const hasFilters = status !== undefined || projectId !== undefined;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-[#64748B]">Планер задач</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">Задачі</h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Сьогодні: {today} · Часовий пояс профілю: {timezone}
          </p>
        </div>
        <Link
          href="/life"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] bg-white px-3.5 py-2 text-sm font-medium text-[#1338BE] transition-colors hover:bg-[#EEF3FF]"
        >
          ← Сьогодні
        </Link>
      </header>

      <ProjectManager projects={projects} />

      <section aria-label="Фільтри задач" className="space-y-3">
        <nav aria-label="Фільтр за статусом" className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((filter) => {
            const active = status === filter.value;
            const href = tasksHref({ status: filter.value, project_id: projectId });
            return (
              <Link
                key={filter.label}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`${CHIP_BASE} ${active ? CHIP_ACTIVE : CHIP_IDLE}`}
              >
                {filter.label}
              </Link>
            );
          })}
        </nav>

        {projects.length > 0 ? (
          <nav aria-label="Фільтр за проєктом" className="flex flex-wrap items-center gap-2">
            <Link
              href={tasksHref({ status })}
              aria-current={projectId === undefined ? 'page' : undefined}
              className={`${CHIP_BASE} ${projectId === undefined ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              Всі проєкти
            </Link>
            {projects.map((project) => {
              const active = projectId === project.id;
              return (
                <Link
                  key={project.id}
                  href={tasksHref({ status, project_id: project.id })}
                  aria-current={active ? 'page' : undefined}
                  className={`${CHIP_BASE} ${active ? CHIP_ACTIVE : CHIP_IDLE}`}
                >
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-[#94A3B8]"
                    style={project.color ? { backgroundColor: project.color } : undefined}
                    aria-hidden="true"
                  />
                  <span className="max-w-[12rem] truncate">{project.name}</span>
                  {project.archived_at ? <span className="text-[#64748B]">· архів</span> : null}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </section>

      <TaskComposer projects={activeProjects} timezone={timezone} />

      <section aria-labelledby="task-list-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="task-list-heading" className="text-base font-semibold">
            Список задач
          </h2>
          <span className="text-xs text-[#64748B]">
            {status ? `Статус: ${STATUS_LABELS[status]}` : 'Усі статуси'}
            {selectedProject ? ` · Проєкт: ${selectedProject.name}` : ''}
            {` · Знайдено: ${tasks.length}`}
          </span>
        </div>

        {tasks.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#DDE4F0] bg-white px-4 py-8 text-center text-sm text-[#64748B]">
            {hasFilters ? 'За вибраними фільтрами задач немає' : 'Задач ще немає — створіть першу'}
          </p>
        ) : (
          <ul className="space-y-2">
            {tasks.map((task) => (
              <li key={task.id}>
                <TaskItem
                  task={task}
                  project={task.project_id ? (projectMap.get(task.project_id) ?? null) : null}
                  timezone={timezone}
                  today={today}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
