import Link from 'next/link';
import {Day} from '@/components/life/Day';
import {loadPlan} from '@/lib/life/services/plan';
import {nextActions} from '@/lib/life/domain/next-action';
import { walletForDay } from '@/lib/life/services/overview';
import { Clock } from 'lucide-react';
import { QuickAddTaskForm } from '@/components/life/tasks/QuickAddTaskForm';
import { NextAction } from '@/components/life/tasks/NextAction';
import { loadBudgetDraft } from '@/lib/life/services/reserves';
import { DeferredTasks } from '@/components/life/tasks/DeferredTasks';
import { TaskItem } from '@/components/life/tasks/TaskItem';
import { formatCalendarDateLabel, formatTimeBlockRange } from '@/components/life/tasks/types';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import {fixedEvents} from '@/lib/life/domain/dashboard';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { getOpenTasks, groupDay } from '@/lib/life/services/today';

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
  const timezone = settings.timezone;

  const [open, projects] = await Promise.all([
    getOpenTasks(supabase, user.id),
    listProjects(supabase, user.id),
  ]);
  const now = new Date();
  const today = dateInTimeZone(timezone, now);
  const data = groupDay(open, timezone, today);
  const [wallet,day,budget] = await Promise.all([
    walletForDay(supabase,user.id,today).catch(()=>null),
    loadPlan(supabase,user.id,today,timezone),
    loadBudgetDraft(supabase,user.id).catch(()=>null),
  ]);
  const first=nextActions(open,new Set(projects.filter(p=>p.archived_at).map(p=>p.id)),now,timezone).ready[0]?.task;

  const projectMap = new Map<string, LifeProjectRow>(projects.map((project) => [project.id, project]));
  const projectFor = (projectId: string | null): LifeProjectRow | null =>
    projectId ? (projectMap.get(projectId) ?? null) : null;

  const overdueCount = data.tasks_overdue.length;
  const dueCount = data.tasks_due.length;
  const noDateCount = data.tasks_no_date.length;
  const timeBlockCount = data.time_blocks.length;

  return (
    <div className="mx-auto max-w-[1160px] space-y-7">
      <Day day={day} profile={user.id} timezone={timezone} wallet={wallet} label={formatCalendarDateLabel(today)} count={dueCount} first={first?.title??''} firstId={first?.id}
        events={fixedEvents(data.time_blocks,today,timezone,now.getTime())}>

      <NextAction
        tasks={open.map(({ id, title, due_date, priority, scheduled_start, scheduled_end,
          parent_task_id, project_id, sort_order, created_at }) => ({
          id, title, due_date, priority, scheduled_start, scheduled_end,
          parent_task_id, project_id, sort_order, created_at,
        }))}
        archived={projects.filter(p => p.archived_at).map(p => p.id)}
        initialTime={now.getTime()}
        timezone={timezone}
        profile={user.id}
        paymentDay={today}
        payments={budget?.items.filter(item => item.date === today) ?? null}
        deferredTasks={<DeferredTasks count={overdueCount}>
          <ul className="space-y-2">
            {data.tasks_overdue.map(task => (
              <li key={task.id}>
                <TaskItem task={task} project={projectFor(task.project_id)} timezone={timezone} compact />
              </li>
            ))}
          </ul>
        </DeferredTasks>}
      />

      </Day>
      <div id="day-plan" className="flex scroll-mt-16 items-center justify-between"><h2 className="text-xl font-bold">План дня</h2><Link className="font-semibold text-blue-700" href="/life/tasks">Усі задачі →</Link></div>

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
