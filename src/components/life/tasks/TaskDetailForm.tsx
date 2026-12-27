'use client';

import { useActionState, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, RotateCcw, Trash2 } from 'lucide-react';
import {
  deleteTaskAction,
  setTaskStatusAction,
  updateTaskAction,
} from '@/app/life/(app)/tasks/actions';
import {
  formatRecurrenceLabel,
  formatZonedDateTime,
  type ActionResult,
} from '@/components/life/tasks/types';
import { utcIsoToZonedLocalInput } from '@/lib/life/domain/dates';
import type { LifeProjectRow, LifeTaskRow } from '@/lib/life/domain/tasks';

const INITIAL_STATE: ActionResult = {};

type Props = {
  task: LifeTaskRow;
  projects: LifeProjectRow[];
  timezone: string;
};

export function TaskDetailForm({ task, projects, timezone }: Props) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(updateTaskAction, INITIAL_STATE);
  const [statusState, statusAction, statusPending] = useActionState(setTaskStatusAction, INITIAL_STATE);
  const [deleteState, deleteAction, deletePending] = useActionState(
    async (prev: ActionResult, formData: FormData) => {
      const res = await deleteTaskAction(prev, formData);
      if (res.ok) {
        router.push('/life/tasks');
      }
      return res;
    },
    INITIAL_STATE,
  );
  const [savedFlag, setSavedFlag] = useState(false);

  const visibleProjects = projects.filter(
    (p) => p.archived_at === null || p.id === task.project_id,
  );
  const recurrenceText = formatRecurrenceLabel(task.recurrence_rule);
  const remindDefault = task.remind_at ? utcIsoToZonedLocalInput(task.remind_at, timezone) : '';
  const startDefault = task.scheduled_start
    ? utcIsoToZonedLocalInput(task.scheduled_start, timezone)
    : '';
  const endDefault = task.scheduled_end
    ? utcIsoToZonedLocalInput(task.scheduled_end, timezone)
    : '';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DDE4F0] bg-white px-5 py-3.5">
        <div className="text-xs text-[#64748B]">
          {task.completed_at ? (
            <span>Виконано: {formatZonedDateTime(task.completed_at, timezone)}</span>
          ) : (
            <span>Часовий пояс: {timezone}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <form action={statusAction}>
            <input type="hidden" name="id" value={task.id} />
            <input type="hidden" name="status" value={task.status === 'done' ? 'todo' : 'done'} />
            <button
              type="submit"
              disabled={statusPending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#C5D1E5] bg-white px-3.5 py-2 text-xs font-semibold text-[#0B1220] transition hover:bg-[#EEF3FF] disabled:opacity-60"
            >
              {task.status === 'done' ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Повернути в роботу
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  Виконати
                </>
              )}
            </button>
          </form>

          <form
            action={deleteAction}
            onSubmit={(e) => {
              if (!window.confirm('Видалити задачу та її підзадачі?')) {
                e.preventDefault();
              }
            }}
          >
            <input type="hidden" name="id" value={task.id} />
            <button
              type="submit"
              disabled={deletePending}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Видалити
            </button>
          </form>
        </div>
      </div>

      {statusState.error ? (
        <p role="alert" className="text-xs text-red-600">{statusState.error}</p>
      ) : null}
      {deleteState.error ? (
        <p role="alert" className="text-xs text-red-600">{deleteState.error}</p>
      ) : null}

      <form
        action={async (formData) => {
          setSavedFlag(false);
          await formAction(formData);
          setSavedFlag(true);
        }}
        className="space-y-4 rounded-2xl border border-[#DDE4F0] bg-white p-5"
      >
        <input type="hidden" name="id" value={task.id} />

        {state.error ? (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {state.error}
          </div>
        ) : null}
        {state.ok && savedFlag ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
            Зміни збережено
          </div>
        ) : null}

        <div>
          <label htmlFor="title" className="block text-xs font-semibold text-[#475569]">
            Назва
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            defaultValue={task.title}
            className="mt-1 w-full rounded-xl border border-[#C5D1E5] px-3.5 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
          />
          {state.fieldErrors?.title ? (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.title}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="notes" className="block text-xs font-semibold text-[#475569]">
            Нотатки
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            defaultValue={task.notes ?? ''}
            className="mt-1 w-full rounded-xl border border-[#C5D1E5] px-3.5 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="status" className="block text-xs font-semibold text-[#475569]">
              Статус
            </label>
            <select
              id="status"
              name="status"
              defaultValue={task.status}
              className="mt-1 w-full rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
            >
              <option value="todo">В роботі</option>
              <option value="done">Виконано</option>
              <option value="cancelled">Скасовано</option>
            </select>
          </div>

          <div>
            <label htmlFor="priority" className="block text-xs font-semibold text-[#475569]">
              Пріоритет
            </label>
            <select
              id="priority"
              name="priority"
              defaultValue={String(task.priority)}
              className="mt-1 w-full rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
            >
              <option value="0">Без пріоритету</option>
              <option value="1">Низький</option>
              <option value="2">Середній</option>
              <option value="3">Високий</option>
            </select>
          </div>

          <div>
            <label htmlFor="project_id" className="block text-xs font-semibold text-[#475569]">
              Проєкт
            </label>
            <select
              id="project_id"
              name="project_id"
              defaultValue={task.project_id ?? ''}
              disabled={task.parent_task_id !== null}
              className="mt-1 w-full rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE] disabled:bg-[#F6F8FC] disabled:text-[#64748B]"
            >
              <option value="">Без проєкту</option>
              {visibleProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                  {project.archived_at ? ' (архів)' : ''}
                </option>
              ))}
            </select>
            {task.parent_task_id !== null ? (
              <p className="mt-1 text-[11px] text-[#64748B]">Підзадача успадковує проєкт батька</p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="due_date" className="block text-xs font-semibold text-[#475569]">
              Дата виконання
            </label>
            <input
              id="due_date"
              name="due_date"
              type="date"
              defaultValue={task.due_date ?? ''}
              className="mt-1 w-full rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
            />
            {state.fieldErrors?.due_date ? (
              <p className="mt-1 text-xs text-red-600">{state.fieldErrors.due_date}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="remind_at" className="block text-xs font-semibold text-[#475569]">
              Нагадування ({timezone})
            </label>
            <input
              id="remind_at"
              name="remind_at"
              type="datetime-local"
              defaultValue={remindDefault}
              className="mt-1 w-full rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="scheduled_start" className="block text-xs font-semibold text-[#475569]">
              Тайм-блок: початок
            </label>
            <input
              id="scheduled_start"
              name="scheduled_start"
              type="datetime-local"
              defaultValue={startDefault}
              className="mt-1 w-full rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
            />
          </div>
          <div>
            <label htmlFor="scheduled_end" className="block text-xs font-semibold text-[#475569]">
              Тайм-блок: кінець
            </label>
            <input
              id="scheduled_end"
              name="scheduled_end"
              type="datetime-local"
              defaultValue={endDefault}
              className="mt-1 w-full rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
            />
            {state.fieldErrors?.scheduled_end ? (
              <p className="mt-1 text-xs text-red-600">{state.fieldErrors.scheduled_end}</p>
            ) : null}
          </div>
        </div>

        <div className="rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] p-4">
          <div className="text-xs font-semibold text-[#0B1220]">Повторення</div>
          {recurrenceText ? (
            <p className="mt-0.5 text-xs text-[#1338BE]">
              Зараз: {recurrenceText}. Щоб зупинити серію — оберіть «Без повторення».
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-[#64748B]">
              Наступний екземпляр створюється після позначення задачі як виконаної.
            </p>
          )}
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="recurrence_freq" className="block text-xs font-medium text-[#475569]">
                Частота
              </label>
              <select
                id="recurrence_freq"
                name="recurrence_freq"
                defaultValue={task.recurrence_rule?.freq ?? ''}
                className="mt-1 w-full rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
              >
                <option value="">Без повторення</option>
                <option value="daily">Щодня</option>
                <option value="weekly">Щотижня</option>
                <option value="monthly">Щомісяця</option>
                <option value="yearly">Щороку</option>
              </select>
            </div>
            <div>
              <label htmlFor="recurrence_interval" className="block text-xs font-medium text-[#475569]">
                Інтервал (1–99)
              </label>
              <input
                id="recurrence_interval"
                name="recurrence_interval"
                type="number"
                min={1}
                max={99}
                defaultValue={task.recurrence_rule?.interval ?? 1}
                className="mt-1 w-full rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
              />
            </div>
          </div>
          {state.fieldErrors?.recurrence_freq ? (
            <p className="mt-1 text-xs text-red-600">{state.fieldErrors.recurrence_freq}</p>
          ) : null}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="rounded-xl bg-[#1338BE] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0B5FFF] disabled:opacity-60"
          >
            {pending ? 'Зберігаємо…' : 'Зберегти'}
          </button>
        </div>
      </form>
    </div>
  );
}
