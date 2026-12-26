'use client';

import { useActionState, useEffect, useRef, type ChangeEvent } from 'react';
import { Plus } from 'lucide-react';
import { createTaskAction } from '@/app/life/(app)/tasks/actions';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import {
  generateClientUuid,
  PRIORITY_LABELS,
  PRIORITY_VALUES,
  RECURRENCE_FREQS,
  RECURRENCE_LABELS,
  type ActionResult,
} from './types';

const INITIAL_STATE: ActionResult = {};

const INPUT_CLASS =
  'w-full rounded-xl border border-[#DDE4F0] bg-white px-3.5 py-2.5 text-base outline-none placeholder:text-[#94A3B8] focus:border-[#1338BE] focus:ring-2 focus:ring-[#1338BE]/20 disabled:cursor-not-allowed disabled:bg-[#F6F8FC] disabled:text-[#94A3B8]';
const LABEL_CLASS = 'mb-1 block text-sm font-medium text-[#0B1220]';
const ERROR_CLASS = 'mt-1 text-xs text-red-600';

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className={ERROR_CLASS}>
      {message}
    </p>
  );
}

type Props = {
  /** Active (non-archived) projects available for new tasks. */
  projects: LifeProjectRow[];
  timezone: string;
};

export function TaskComposer({ projects, timezone }: Props) {
  const [state, formAction, pending] = useActionState(createTaskAction, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);
  const idRef = useRef<string | null>(null);
  const idInputRef = useRef<HTMLInputElement>(null);
  const intervalRef = useRef<HTMLInputElement>(null);

  // After a successful create: clear the form (DOM only) and prepare a fresh idempotency id.
  useEffect(() => {
    if (!state.ok) return;
    formRef.current?.reset();
    if (intervalRef.current) {
      intervalRef.current.disabled = true;
      intervalRef.current.value = '1';
    }
    idRef.current = generateClientUuid();
  }, [state]);

  // Generated in the browser on submit to avoid server/client markup mismatches.
  function handleSubmit() {
    if (!idRef.current) idRef.current = generateClientUuid();
    if (idInputRef.current) idInputRef.current.value = idRef.current;
  }

  function handleFreqChange(event: ChangeEvent<HTMLSelectElement>) {
    const interval = intervalRef.current;
    if (!interval) return;
    const enabled = event.target.value !== '';
    interval.disabled = !enabled;
    if (!enabled) interval.value = '1';
  }

  const errors = state.fieldErrors ?? {};
  const titleError = errors.title;
  const notesError = errors.notes;
  const projectError = errors.project_id;
  const priorityError = errors.priority;
  const dueError = errors.due_date;
  const freqError = errors.recurrence_freq ?? errors.recurrence_rule ?? errors['recurrence_rule.freq'];
  const intervalError = errors.recurrence_interval ?? errors['recurrence_rule.interval'];
  const remindError = errors.remind_at;
  const startError = errors.scheduled_start;
  const endError = errors.scheduled_end;
  const idError = errors.id;

  return (
    <section
      aria-labelledby="task-composer-heading"
      className="rounded-2xl border border-[#DDE4F0] bg-white p-4 md:p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="task-composer-heading" className="text-base font-semibold">
          Нова задача
        </h2>
        <span className="text-xs text-[#64748B]">Час у часовому поясі профілю: {timezone}</span>
      </div>

      <form ref={formRef} action={formAction} onSubmit={handleSubmit} className="mt-4 space-y-4">
        <input ref={idInputRef} type="hidden" name="id" />
        {idError ? (
          <p id="task-composer-id-error" role="alert" className="text-xs text-red-600">
            {idError}
          </p>
        ) : null}

        <div>
          <label htmlFor="task-composer-title" className={LABEL_CLASS}>
            Назва <span className="text-red-600">*</span>
          </label>
          <input
            id="task-composer-title"
            name="title"
            type="text"
            required
            maxLength={500}
            autoComplete="off"
            placeholder="Що потрібно зробити?"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? 'task-composer-title-error' : undefined}
            className={INPUT_CLASS}
          />
          <FieldError id="task-composer-title-error" message={titleError} />
        </div>

        <div>
          <label htmlFor="task-composer-notes" className={LABEL_CLASS}>
            Нотатки
          </label>
          <textarea
            id="task-composer-notes"
            name="notes"
            rows={2}
            placeholder="Деталі, посилання, контекст…"
            aria-invalid={notesError ? true : undefined}
            aria-describedby={notesError ? 'task-composer-notes-error' : undefined}
            className={`${INPUT_CLASS} resize-y`}
          />
          <FieldError id="task-composer-notes-error" message={notesError} />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="task-composer-project" className={LABEL_CLASS}>
              Проєкт
            </label>
            <select
              id="task-composer-project"
              name="project_id"
              defaultValue=""
              aria-invalid={projectError ? true : undefined}
              aria-describedby={projectError ? 'task-composer-project-error' : undefined}
              className={INPUT_CLASS}
            >
              <option value="">Без проєкту</option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name}
                </option>
              ))}
            </select>
            <FieldError id="task-composer-project-error" message={projectError} />
          </div>

          <div>
            <label htmlFor="task-composer-priority" className={LABEL_CLASS}>
              Пріоритет
            </label>
            <select
              id="task-composer-priority"
              name="priority"
              defaultValue="0"
              aria-invalid={priorityError ? true : undefined}
              aria-describedby={priorityError ? 'task-composer-priority-error' : undefined}
              className={INPUT_CLASS}
            >
              {PRIORITY_VALUES.map((value) => (
                <option key={value} value={value}>
                  {PRIORITY_LABELS[value]}
                </option>
              ))}
            </select>
            <FieldError id="task-composer-priority-error" message={priorityError} />
          </div>

          <div>
            <label htmlFor="task-composer-due" className={LABEL_CLASS}>
              Дата виконання
            </label>
            <input
              id="task-composer-due"
              name="due_date"
              type="date"
              aria-invalid={dueError ? true : undefined}
              aria-describedby={dueError ? 'task-composer-due-error' : undefined}
              className={INPUT_CLASS}
            />
            <FieldError id="task-composer-due-error" message={dueError} />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="task-composer-freq" className={LABEL_CLASS}>
              Повторення
            </label>
            <select
              id="task-composer-freq"
              name="recurrence_freq"
              defaultValue=""
              onChange={handleFreqChange}
              aria-invalid={freqError ? true : undefined}
              aria-describedby={freqError ? 'task-composer-freq-error' : undefined}
              className={INPUT_CLASS}
            >
              <option value="">Без повторення</option>
              {RECURRENCE_FREQS.map((value) => (
                <option key={value} value={value}>
                  {RECURRENCE_LABELS[value]}
                </option>
              ))}
            </select>
            <FieldError id="task-composer-freq-error" message={freqError} />
          </div>

          <div>
            <label htmlFor="task-composer-interval" className={LABEL_CLASS}>
              Інтервал
            </label>
            <input
              ref={intervalRef}
              id="task-composer-interval"
              name="recurrence_interval"
              type="number"
              min={1}
              max={99}
              step={1}
              defaultValue={1}
              disabled
              aria-invalid={intervalError ? true : undefined}
              aria-describedby={
                intervalError ? 'task-composer-interval-error' : 'task-composer-interval-hint'
              }
              className={INPUT_CLASS}
            />
            <p id="task-composer-interval-hint" className="mt-1 text-xs text-[#64748B]">
              Кожні N періодів (1–99); працює лише з вибраним повторенням
            </p>
            <FieldError id="task-composer-interval-error" message={intervalError} />
          </div>

          <div>
            <label htmlFor="task-composer-remind" className={LABEL_CLASS}>
              Нагадування
            </label>
            <input
              id="task-composer-remind"
              name="remind_at"
              type="datetime-local"
              aria-invalid={remindError ? true : undefined}
              aria-describedby={remindError ? 'task-composer-remind-error' : undefined}
              className={INPUT_CLASS}
            />
            <FieldError id="task-composer-remind-error" message={remindError} />
          </div>
        </div>

        <div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="task-composer-start" className={LABEL_CLASS}>
                Початок тайм-блоку
              </label>
              <input
                id="task-composer-start"
                name="scheduled_start"
                type="datetime-local"
                aria-invalid={startError ? true : undefined}
                aria-describedby={startError ? 'task-composer-start-error' : undefined}
                className={INPUT_CLASS}
              />
              <FieldError id="task-composer-start-error" message={startError} />
            </div>

            <div>
              <label htmlFor="task-composer-end" className={LABEL_CLASS}>
                Завершення тайм-блоку
              </label>
              <input
                id="task-composer-end"
                name="scheduled_end"
                type="datetime-local"
                aria-invalid={endError ? true : undefined}
                aria-describedby={endError ? 'task-composer-end-error' : undefined}
                className={INPUT_CLASS}
              />
              <FieldError id="task-composer-end-error" message={endError} />
            </div>
          </div>
          <p className="mt-1 text-xs text-[#64748B]">
            Тайм-блок: заповніть обидва поля, час завершення має бути пізніше за початок.
          </p>
        </div>

        {state.error ? (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {state.error}
          </p>
        ) : null}

        <div className="flex justify-end border-t border-[#DDE4F0] pt-4">
          <button
            type="submit"
            disabled={pending}
            aria-busy={pending || undefined}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#1338BE] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0B5FFF] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {pending ? 'Створюємо…' : 'Створити'}
          </button>
        </div>
      </form>
    </section>
  );
}
