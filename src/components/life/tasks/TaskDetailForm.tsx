'use client';

import { useActionState, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  RotateCcw,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  deleteTaskAction,
  logTaskMinutesAction,
  patchTaskInlineAction,
  updateTaskAction,
} from '@/app/life/(app)/tasks/actions';
import { MonolithProgressStrip, TierDurationPicker } from '@/components/life/tasks/TierDurationPicker';
import { emitStartFocusTimer } from '@/components/life/ui/GlobalFocusTimer';
import {
  formatRecurrenceLabel,
  formatZonedDateTime,
  PRIORITY_LABELS,
  PRIORITY_VALUES,
  RECURRENCE_FREQS,
  RECURRENCE_LABELS,
  type ActionResult,
} from '@/components/life/tasks/types';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import ui from '@/components/life/ui/ui.module.css';
import { utcIsoToZonedLocalInput } from '@/lib/life/domain/dates';
import { formatDurationUk, inferTaskTier } from '@/lib/life/domain/hierarchy';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import type { LifeProjectRow, LifeTaskRow } from '@/lib/life/domain/tasks';

const INITIAL_STATE: ActionResult = {};

const AREA_OPTIONS = [
  { key: '', label: 'Без сфери' },
  { key: 'shop', label: 'Магазин' },
  { key: 'finance', label: 'Фінанси' },
  { key: 'car', label: 'Авто' },
  { key: 'health', label: 'Здоров’я' },
  { key: 'home', label: 'Дім' },
  { key: 'people', label: 'Люди' },
  { key: 'kitchen', label: 'Кухня' },
  { key: 'growth', label: 'Розвиток' },
  { key: 'personal', label: 'Особисте' },
] as const;

type Props = {
  task: LifeTaskRow;
  projects: LifeProjectRow[];
  timezone: string;
  today: string;
  blockerCandidates?: LifeTaskRow[];
};

export function TaskDetailForm({
  task,
  projects,
  timezone,
  today,
  blockerCandidates = [],
}: Props) {
  const router = useRouter();
  const [quickBusy, startQuick] = useTransition();
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      task.recurrence_rule ||
        task.remind_at ||
        task.scheduled_start ||
        task.scheduled_end ||
        task.depends_on_task_id,
    ),
  );

  const [state, formAction, pending] = useActionState(
    async (prev: ActionResult, formData: FormData) => {
      const res = await updateTaskAction(prev, formData);
      if (res.ok) setSavedFlag(true);
      return res;
    },
    INITIAL_STATE,
  );

  const [deleteState, deleteAction, deletePending] = useActionState(
    async (prev: ActionResult, formData: FormData) => {
      const res = await deleteTaskAction(prev, formData);
      if (res.ok) {
        emitLifeToast({ message: `Задачу «${task.title}» видалено`, tone: 'ok' });
        router.push('/life/tasks');
      }
      return res;
    },
    INITIAL_STATE,
  );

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
  const tomorrow = addDaysIso(today, 1);

  function applyQuickPatch(patch: Parameters<typeof patchTaskInlineAction>[1]) {
    setQuickFeedback(null);
    startQuick(async () => {
      const res = await patchTaskInlineAction(task.id, patch);
      if (res.ok) {
        router.refresh();
      } else if (res.error) {
        setQuickFeedback(res.error);
      }
    });
  }

  function handleLogDelta(deltaMinutes: number) {
    setQuickFeedback(null);
    startQuick(async () => {
      const res = await logTaskMinutesAction(task.id, deltaMinutes);
      if (!res.ok) {
        if (res.error) setQuickFeedback(res.error);
        return;
      }
      const applied = res.appliedDelta ?? deltaMinutes;
      if (applied === 0) {
        emitLifeToast({
          message: 'Досягнуто ліміт обліку часу задачі (168 год)',
          tone: 'default',
        });
        return;
      }
      emitLifeToast({
        message: `Записано +${formatDurationUk(applied)} у «${task.title}»`,
        tone: 'ok',
        undoLabel: 'Скасувати',
        onUndo: async () => {
          await logTaskMinutesAction(task.id, -applied);
          router.refresh();
        },
      });
      router.refresh();
    });
  }

  const currentTier = inferTaskTier(task);
  const showMonolithStrip =
    currentTier === 3 || (task.estimated_minutes ?? 0) >= 90 || (task.logged_minutes ?? 0) > 0;

  return (
    <div className="space-y-4">
      {/* Quick 1-tap studio actions */}
      <div className={`${ui.studioTile} space-y-3.5`}>
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={quickBusy}
              onClick={() =>
                applyQuickPatch({ status: task.status === 'done' ? 'todo' : 'done' })
              }
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors disabled:opacity-50 ${
                task.status === 'done'
                  ? 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[#141518] hover:text-[#FCFCFA]'
                  : 'bg-[#C9F0C4] text-[#141518] hover:brightness-95'
              }`}
            >
              {task.status === 'done' ? (
                <>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Повернути в роботу
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
                  Позначити виконаною
                </>
              )}
            </button>

            <button
              type="button"
              disabled={quickBusy}
              onClick={() => applyQuickPatch({ interruptible: !task.interruptible })}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-colors disabled:opacity-50 ${
                task.interruptible
                  ? 'bg-[#C9F0C4] text-[#141518]'
                  : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
              }`}
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Між клієнтами
            </button>
          </div>

          {confirmDelete ? (
            <form action={deleteAction} className="flex items-center gap-1.5">
              <input type="hidden" name="id" value={task.id} />
              <button
                type="submit"
                disabled={deletePending}
                className="inline-flex min-h-9 items-center rounded-full bg-[var(--life-error)] px-3.5 text-[12.5px] font-semibold text-white disabled:opacity-50"
              >
                {deletePending ? 'Видаляю…' : 'Так, видалити'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="inline-flex min-h-9 items-center rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518]"
              >
                Ні
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-error-tint)] px-3.5 text-[12.5px] font-medium text-[var(--life-error)] hover:brightness-95"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Видалити
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--life-separator)] pt-3">
          <span className="inline-flex items-center gap-1 pr-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            Дата:
          </span>
          {[
            { label: 'Сьогодні', value: today },
            { label: 'Завтра', value: tomorrow },
            { label: 'Без дати', value: null },
          ].map((preset) => {
            const active = task.due_date === preset.value;
            return (
              <button
                key={preset.label}
                type="button"
                disabled={quickBusy}
                onClick={() => applyQuickPatch({ due_date: preset.value })}
                className={`min-h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${
                  active
                    ? 'bg-[#141518] text-[#FCFCFA]'
                    : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[#141518]/10'
                }`}
              >
                {preset.label}
              </button>
            );
          })}

        </div>

        <div className="border-t border-[var(--life-separator)] pt-3">
          <TierDurationPicker
            compact
            tier={currentTier}
            minutes={task.estimated_minutes ?? null}
            disabled={quickBusy}
            onSelectTier={(nextTier, recMinutes, nextInterruptible) =>
              applyQuickPatch({
                complexity_tier: nextTier,
                estimated_minutes: recMinutes,
                interruptible: nextInterruptible,
              })
            }
            onSelectMinutes={(nextMins, inferred) =>
              applyQuickPatch({
                estimated_minutes: nextMins,
                ...(inferred ? { complexity_tier: inferred, interruptible: inferred === 1 } : {}),
              })
            }
          />
        </div>

        {showMonolithStrip ? (
          <MonolithProgressStrip
            loggedMinutes={task.logged_minutes ?? 0}
            estimatedMinutes={task.estimated_minutes}
            status={task.status}
            disabled={quickBusy}
            onLogDelta={handleLogDelta}
            onStartTimer={(mins) => {
              emitStartFocusTimer({
                title: task.title,
                minutes: mins,
                today,
                taskId: task.id,
              });
              emitLifeToast({ message: `Таймер на ${formatDurationUk(mins)} запущено`, tone: 'default' });
            }}
            onComplete={() => applyQuickPatch({ status: 'done' })}
          />
        ) : null}

        <div className="text-[11.5px] text-[var(--life-text-muted)]">
          {task.completed_at ? (
            <span>Виконано: {formatZonedDateTime(task.completed_at, timezone)}</span>
          ) : (
            <span>Часовий пояс: {timezone}</span>
          )}
        </div>
      </div>

      {quickFeedback ? (
        <p role="alert" className="rounded-[14px] bg-[var(--life-error-tint)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--life-error)]">
          {quickFeedback}
        </p>
      ) : null}
      {deleteState.error ? (
        <p role="alert" className="rounded-[14px] bg-[var(--life-error-tint)] px-3.5 py-2.5 text-[12.5px] font-medium text-[var(--life-error)]">
          {deleteState.error}
        </p>
      ) : null}

      {/* Main Craft edit form */}
      <form
        key={`${task.id}-${task.updated_at}`}
        action={async (formData) => {
          setSavedFlag(false);
          await formAction(formData);
        }}
        className={`${ui.studioTile} space-y-4`}
      >
        <input type="hidden" name="id" value={task.id} />
        <input type="hidden" name="interruptible" value={task.interruptible ? 'true' : 'false'} />

        {state.error ? (
          <div role="alert" className="rounded-[14px] bg-[var(--life-error-tint)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--life-error)]">
            {state.error}
          </div>
        ) : null}
        {state.ok && savedFlag ? (
          <div role="status" className="rounded-[14px] bg-[#C9F0C4] px-3.5 py-2.5 text-[13px] font-medium text-[#141518]">
            Зміни збережено
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="title" className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
            Назва
          </label>
          <input
            id="title"
            name="title"
            type="text"
            required
            defaultValue={task.title}
            aria-invalid={state.fieldErrors?.title ? true : undefined}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[15px] font-semibold text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
          />
          {state.fieldErrors?.title ? (
            <p className="text-[12px] font-medium text-[var(--life-error)]">{state.fieldErrors.title}</p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="notes" className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
            Нотатки і контекст
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            defaultValue={task.notes ?? ''}
            placeholder="Деталі, посилання, або на чому зупинився…"
            className="w-full rounded-[12px] bg-[var(--life-surface-subtle)] p-3.5 text-[14px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Статус</span>
            <select
              id="status"
              name="status"
              defaultValue={task.status}
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
            >
              <option value="todo">В роботі</option>
              <option value="done">Виконано</option>
              <option value="cancelled">Скасовано</option>
            </select>
          </label>

          <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Пріоритет</span>
            <select
              id="priority"
              name="priority"
              defaultValue={String(task.priority)}
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
            >
              {PRIORITY_VALUES.map((val) => (
                <option key={val} value={String(val)}>
                  {PRIORITY_LABELS[val]}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Проєкт</span>
            <select
              id="project_id"
              name="project_id"
              defaultValue={task.project_id ?? ''}
              disabled={task.parent_task_id !== null}
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] disabled:opacity-60"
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
              <span className="block text-[11px] font-normal text-[var(--life-text-subtle)]">
                Підзадача успадковує проєкт батька
              </span>
            ) : null}
          </label>
        </div>

        {/* V2 fields: Area, Energy, Due Date, Waiting On */}
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Сфера життя</span>
            <select
              id="area"
              name="area"
              defaultValue={task.area ?? ''}
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
            >
              {AREA_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Рівень енергії</span>
            <select
              id="energy_level"
              name="energy_level"
              defaultValue={task.energy_level ? String(task.energy_level) : ''}
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
            >
              <option value="">Будь-яка</option>
              <option value="1">Легка (можна втомленим)</option>
              <option value="2">Середня</option>
              <option value="3">Глибокий фокус</option>
            </select>
          </label>

          <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Дата виконання</span>
            <input
              id="due_date"
              name="due_date"
              type="date"
              defaultValue={task.due_date ?? ''}
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
            />
            {state.fieldErrors?.due_date ? (
              <span className="block text-[12px] text-[var(--life-error)]">{state.fieldErrors.due_date}</span>
            ) : null}
          </label>

          <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Очікую від когось</span>
            <input
              id="waiting_on"
              name="waiting_on"
              type="text"
              defaultValue={task.waiting_on ?? ''}
              placeholder="Ім’я, майстер або постачальник"
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)]"
            />
          </label>
        </div>

        {/* Clean progressive disclosure (no native <details>) */}
        <div className="border-t border-[var(--life-separator)] pt-3">
          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[12.5px] font-medium text-[#141518] hover:bg-[#141518]/10"
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
            {showAdvanced
              ? 'Сховати повторення, таймблок і залежність'
              : 'Повторення, нагадування, таймблок і залежність'}
          </button>

          {showAdvanced ? (
            <div className="mt-3 space-y-3.5 rounded-[18px] bg-[var(--life-surface-subtle)] p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Нагадування ({timezone})</span>
                  <input
                    id="remind_at"
                    name="remind_at"
                    type="datetime-local"
                    defaultValue={remindDefault}
                    className="min-h-10 w-full rounded-[10px] bg-[var(--life-surface-v2)] px-3 text-[13px] text-[#141518]"
                  />
                </label>

                <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Залежить від задачі</span>
                  <select
                    id="depends_on_task_id"
                    name="depends_on_task_id"
                    defaultValue={task.depends_on_task_id ?? ''}
                    className="min-h-10 w-full rounded-[10px] bg-[var(--life-surface-v2)] px-3 text-[13px] text-[#141518]"
                  >
                    <option value="">Без залежності</option>
                    {blockerCandidates.map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {cand.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Таймблок: початок</span>
                  <input
                    id="scheduled_start"
                    name="scheduled_start"
                    type="datetime-local"
                    defaultValue={startDefault}
                    className="min-h-10 w-full rounded-[10px] bg-[var(--life-surface-v2)] px-3 text-[13px] text-[#141518]"
                  />
                </label>

                <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Таймблок: кінець</span>
                  <input
                    id="scheduled_end"
                    name="scheduled_end"
                    type="datetime-local"
                    defaultValue={endDefault}
                    className="min-h-10 w-full rounded-[10px] bg-[var(--life-surface-v2)] px-3 text-[13px] text-[#141518]"
                  />
                  {state.fieldErrors?.scheduled_end ? (
                    <span className="block text-[11.5px] text-[var(--life-error)]">
                      {state.fieldErrors.scheduled_end}
                    </span>
                  ) : null}
                </label>
              </div>

              <div className="border-t border-[var(--life-separator)] pt-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-[#141518]">Повторення</span>
                  <span className="text-[12px] text-[var(--life-text-muted)]">
                    {recurrenceText
                      ? `Активно: ${recurrenceText}`
                      : 'Наступний повтор створюється після виконання'}
                  </span>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                    <span>Частота</span>
                    <select
                      id="recurrence_freq"
                      name="recurrence_freq"
                      defaultValue={task.recurrence_rule?.freq ?? ''}
                      className="min-h-10 w-full rounded-[10px] bg-[var(--life-surface-v2)] px-3 text-[13px] text-[#141518]"
                    >
                      <option value="">Без повторення</option>
                      {RECURRENCE_FREQS.map((freq) => (
                        <option key={freq} value={freq}>
                          {RECURRENCE_LABELS[freq]}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                    <span>Інтервал (1–99)</span>
                    <input
                      id="recurrence_interval"
                      name="recurrence_interval"
                      type="number"
                      min={1}
                      max={99}
                      defaultValue={task.recurrence_rule?.interval ?? 1}
                      className="min-h-10 w-full rounded-[10px] bg-[var(--life-surface-v2)] px-3 text-[13px] text-[#141518] tabular-nums"
                    />
                  </label>
                </div>

                {state.fieldErrors?.recurrence_freq ? (
                  <p className="mt-1.5 text-[12px] font-medium text-[var(--life-error)]">
                    {state.fieldErrors.recurrence_freq}
                  </p>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              <input type="hidden" name="recurrence_freq" value={task.recurrence_rule?.freq ?? ''} />
              <input
                type="hidden"
                name="recurrence_interval"
                value={String(task.recurrence_rule?.interval ?? 1)}
              />
            </>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={pending}
            className="min-h-11 rounded-full bg-[#141518] px-6 text-[14px] font-medium text-[#FCFCFA] transition-colors hover:bg-[#23252a] disabled:opacity-45"
          >
            {pending ? 'Зберігаю…' : 'Зберегти зміни'}
          </button>
        </div>
      </form>
    </div>
  );
}
