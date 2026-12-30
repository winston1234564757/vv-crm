'use client';

import { useActionState } from 'react';
import Link from 'next/link';
import rhythm from '@/components/life/rhythm.module.css';
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  CornerDownRight,
  Flag,
  Repeat,
  RotateCcw,
} from 'lucide-react';
import { setTaskStatusAction } from '@/app/life/(app)/tasks/actions';
import type { LifeProjectRow, LifeTaskRow, LifeTaskStatus } from '@/lib/life/domain/tasks';
import {
  formatDueDate,
  formatRecurrenceLabel,
  formatTimeBlockRange,
  formatZonedDateTime,
  priorityLabel,
  STATUS_LABELS,
  type ActionResult,
} from './types';

const INITIAL_STATE: ActionResult = {};

const BADGE_BASE = 'inline-flex max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium';

const STATUS_BADGE_CLASS: Record<LifeTaskStatus, string> = {
  todo: 'bg-[var(--life-accent-tint)] text-[var(--life-accent)]',
  done: 'bg-emerald-50 text-[var(--life-positive)]',
  cancelled: 'bg-[var(--life-surface-muted)] text-[var(--life-text-muted)]',
};

const PRIORITY_BADGE_CLASS: Record<number, string> = {
  1: 'bg-[var(--life-accent-tint)] text-[var(--life-accent)]',
  2: 'bg-amber-50 text-amber-700',
  3: 'bg-red-50 text-red-700',
};

type Props = {
  task: LifeTaskRow;
  project?: Pick<LifeProjectRow, 'name' | 'color' | 'archived_at'> | null;
  timezone?: string;
  compact?: boolean;
  listRow?: boolean;
  showDueDate?: boolean;
  /** Current date (YYYY-MM-DD) in the profile timezone; used to highlight overdue tasks. */
  today?: string;
  showTimeBlock?: boolean;
};

export function TaskItem({
  task,
  project,
  timezone,
  compact = false,
  listRow = false,
  showDueDate = true,
  today,
  showTimeBlock = true,
}: Props) {
  const [state, formAction, pending] = useActionState(setTaskStatusAction, INITIAL_STATE);

  const nextStatus: LifeTaskStatus = task.status === 'todo' ? 'done' : 'todo';
  const toggleLabel =
    task.status === 'todo' ? 'Позначити виконаною' : task.status === 'done' ? 'Повернути в роботу' : 'Відновити задачу';
  const toggleTitle = task.status === 'todo' ? 'Виконано' : 'Повернути в роботу';

  const overdue = task.status === 'todo' && !!today && task.due_date !== null && task.due_date < today;
  const recurrenceLabel = formatRecurrenceLabel(task.recurrence_rule);
  const timeBlockLabel = showTimeBlock && timezone ? formatTimeBlockRange(task, timezone) : '';
  const reminderLabel = !compact && timezone ? formatZonedDateTime(task.remind_at, timezone) : '';
  const isFinished = task.status !== 'todo';

  return (
    <div
      data-life-area="tasks"
      className={[
        listRow ? 'flex items-start gap-2 py-1.5' : 'flex items-start gap-3 py-2.5',
        listRow ? '' : 'rounded-[var(--life-radius-summary)] border border-[var(--life-separator)] bg-[var(--life-surface)] px-3',
        task.parent_task_id ? 'ml-3 md:ml-6' : '',
      ].join(' ')}
    >
      <form action={formAction} className="shrink-0">
        <input type="hidden" name="id" value={task.id} />
        <input type="hidden" name="status" value={nextStatus} />
        <button
          type="submit"
          disabled={pending}
          aria-busy={pending || undefined}
          aria-label={toggleLabel}
          title={toggleTitle}
          className={listRow?'grid size-12 cursor-pointer place-items-center rounded-full text-[var(--life-accent)] hover:bg-[var(--life-accent-tint)]':`${rhythm.action} !p-0`}
          data-variant={task.status === 'done' ? 'secondary' : 'quiet'}
        >
          {pending ? (
            <span
              className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
              aria-hidden="true"
            />
          ) : task.status === 'todo' ? (
            <Circle className="h-5 w-5" aria-hidden="true" />
          ) : task.status === 'done' ? (
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          ) : (
            <RotateCcw className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </form>

      <div className="min-w-0 flex-1">
        <Link
          href={`/life/tasks/${task.id}`}
          className={[
            'inline-flex min-h-[var(--life-touch-min)] max-w-full items-center break-words text-sm font-medium leading-5 [overflow-wrap:anywhere] hover:underline',
            isFinished ? 'text-[var(--life-text-muted)] line-through' : 'text-[var(--life-text)]',
          ].join(' ')}
        >
          {task.title}
        </Link>

        {!compact && task.notes ? (
          <p className="mt-0.5 line-clamp-2 break-words text-xs leading-5 text-[#64748B]">{task.notes}</p>
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5 pb-1 empty:hidden">
          {task.status !== 'todo' || !compact ? (
            <span className={`${BADGE_BASE} ${STATUS_BADGE_CLASS[task.status]}`}>{STATUS_LABELS[task.status]}</span>
          ) : null}

          {task.priority > 0 ? (
            <span
              className={`${BADGE_BASE} ${PRIORITY_BADGE_CLASS[task.priority] ?? 'bg-slate-100 text-[#475569]'}`}
              title={`Пріоритет: ${priorityLabel(task.priority)}`}
            >
              <Flag className="h-3 w-3" aria-hidden="true" />
              {priorityLabel(task.priority)}
            </span>
          ) : null}

          {project ? (
            <span
              className={`${BADGE_BASE} bg-[#F6F8FC] text-[#475569]`}
              title={project.archived_at ? `Проєкт «${project.name}» (архів)` : `Проєкт «${project.name}»`}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full bg-[#94A3B8]"
                style={project.color ? { backgroundColor: project.color } : undefined}
                aria-hidden="true"
              />
              <span className="max-w-[10rem] truncate">{project.name}</span>
              {project.archived_at ? <span className="text-[#64748B]">· архів</span> : null}
            </span>
          ) : null}

          {showDueDate ? (
            task.due_date ? (
              <span
                className={`${BADGE_BASE} ${overdue ? 'bg-red-50 text-red-700' : 'bg-[#F6F8FC] text-[#475569]'}`}
                title={overdue ? 'Прострочено' : 'Дата виконання'}
              >
                <CalendarDays className="h-3 w-3" aria-hidden="true" />
                {overdue ? 'Прострочено · ' : ''}{task.due_date.split('-').reverse().join('.')}
              </span>
            ) : (
              <span className={`${BADGE_BASE} bg-[#F6F8FC] text-[#64748B]`}>
                <CalendarDays className="h-3 w-3" aria-hidden="true" />
                {formatDueDate(null)}
              </span>
            )
          ) : null}

          {recurrenceLabel ? (
            <span className={`${BADGE_BASE} bg-[#EEF3FF] text-[#1338BE]`} title="Повторювана задача">
              <Repeat className="h-3 w-3" aria-hidden="true" />
              {recurrenceLabel}
            </span>
          ) : null}

          {timeBlockLabel ? (
            <span
              className={`${BADGE_BASE} border border-[#DDE4F0] bg-white text-[#475569]`}
              title="Тайм-блок"
            >
              <Clock className="h-3 w-3" aria-hidden="true" />
              {timeBlockLabel}
            </span>
          ) : null}

          {reminderLabel ? (
            <span className={`${BADGE_BASE} bg-[#F6F8FC] text-[#475569]`} title="Нагадування">
              <Bell className="h-3 w-3" aria-hidden="true" />
              {reminderLabel}
            </span>
          ) : null}

          {task.parent_task_id ? (
            <span className={`${BADGE_BASE} bg-[#F4F5EE] text-[#475569]`}>
              <CornerDownRight className="h-3 w-3" aria-hidden="true" />
              Підзадача
            </span>
          ) : null}
        </div>

        {state.error ? (
          <p role="alert" className="mt-1.5 text-xs text-red-600">
            {state.error}
          </p>
        ) : null}
      </div>
    </div>
  );
}
