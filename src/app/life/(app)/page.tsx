import Link from 'next/link';
import { Clock } from 'lucide-react';
import { QuickAddTaskForm } from '@/components/life/tasks/QuickAddTaskForm';
import { TaskItem } from '@/components/life/tasks/TaskItem';
import { formatCalendarDateLabel, formatTimeBlockRange } from '@/components/life/tasks/types';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { getTodayData } from '@/lib/life/services/today';

export const dynamic = 'force-dynamic';

type SectionProps = {
  id: string;
  title: string;
  count: number;
  emptyText: string;
  accentClass?: string;
  children: React.ReactNode;
};

function TodaySection({
  id,
  title,
  count,
  emptyText,
  accentClass = 'bg-[#EEF3FF] text-[#1338BE]',
  children,
}: SectionProps) {
  const headingId = `${id}-heading`;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <div className="flex items-center gap-2">
        <h2 id={headingId} className="text-base font-semibold tracking-tight">
          {title}
        </h2>
        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${accentClass}`}>{count}</span>
      </div>
      {count > 0 ? (
        children
      ) : (
        <p className="rounded-2xl border border-dashed border-[#DDE4F0] bg-white/70 px-4 py-3 text-sm text-[#64748B]">
          {emptyText}
        </p>
      )}
    </section>
  );
}

export default async function LifeTodayPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  const timezone = settings.timezone;

  const [data, projects] = await Promise.all([
    getTodayData(supabase, user.id, timezone, today),
    listProjects(supabase, user.id),
  ]);

  const projectMap = new Map<string, LifeProjectRow>(projects.map((project) => [project.id, project]));
  const projectFor = (projectId: string | null): LifeProjectRow | null =>
    projectId ? (projectMap.get(projectId) ?? null) : null;

  const overdueCount = data.tasks_overdue.length;
  const dueCount = data.tasks_due.length;
  const noDateCount = data.tasks_no_date.length;
  const timeBlockCount = data.time_blocks.length;

  return (
    <div className="mx-auto max-w-4xl space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-[#64748B]">{formatCalendarDateLabel(today)}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">Сьогодні</h1>
          <p className="mt-1 text-xs text-[#64748B]">
            {today} · Часовий пояс профілю: {timezone}
          </p>
        </div>
        <Link
          href="/life/tasks"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDE4F0] bg-white px-3.5 py-2 text-sm font-medium text-[#1338BE] transition-colors hover:bg-[#EEF3FF]"
        >
          Всі задачі →
        </Link>
      </header>

      <section
        aria-labelledby="quick-add-heading"
        className="rounded-2xl border border-[#DDE4F0] bg-white p-4 md:p-5"
      >
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="quick-add-heading" className="text-base font-semibold">
            Швидке додавання
          </h2>
          <span className="text-xs text-[#64748B]">Задача потрапить до розділу «На сьогодні»</span>
        </div>
        <QuickAddTaskForm />
      </section>

      <div className="space-y-7">
        <TodaySection
          id="overdue"
          title="Прострочені"
          count={overdueCount}
          emptyText="Прострочених задач немає"
          accentClass="bg-red-50 text-red-700"
        >
          <ul className="space-y-2">
            {data.tasks_overdue.map((task) => (
              <li key={task.id}>
                <TaskItem task={task} project={projectFor(task.project_id)} timezone={timezone} today={today} compact />
              </li>
            ))}
          </ul>
        </TodaySection>

        <TodaySection
          id="due"
          title="На сьогодні"
          count={dueCount}
          emptyText="На сьогодні задач немає"
        >
          <ul className="space-y-2">
            {data.tasks_due.map((task) => (
              <li key={task.id}>
                <TaskItem
                  task={task}
                  project={projectFor(task.project_id)}
                  timezone={timezone}
                  today={today}
                  compact
                  showDueDate={false}
                />
              </li>
            ))}
          </ul>
        </TodaySection>

        <TodaySection
          id="no-date"
          title="Без дати"
          count={noDateCount}
          emptyText="Задач без дати немає"
          accentClass="bg-slate-100 text-[#475569]"
        >
          <ul className="space-y-2">
            {data.tasks_no_date.map((task) => (
              <li key={task.id}>
                <TaskItem
                  task={task}
                  project={projectFor(task.project_id)}
                  timezone={timezone}
                  today={today}
                  compact
                  showDueDate={false}
                />
              </li>
            ))}
          </ul>
        </TodaySection>

        <TodaySection
          id="time-blocks"
          title="Тайм-блоки"
          count={timeBlockCount}
          emptyText="Тайм-блоків на сьогодні немає"
          accentClass="bg-[#F4F5EE] text-[#475569]"
        >
          <ul className="space-y-3">
            {data.time_blocks.map((task) => (
              <li key={task.id} className="space-y-1">
                <div className="flex items-center gap-1.5 pl-1 text-xs font-semibold text-[#1338BE]">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{formatTimeBlockRange(task, timezone)}</span>
                </div>
                <TaskItem
                  task={task}
                  project={projectFor(task.project_id)}
                  timezone={timezone}
                  today={today}
                  compact
                  showTimeBlock={false}
                />
              </li>
            ))}
          </ul>
        </TodaySection>
      </div>
    </div>
  );
}
