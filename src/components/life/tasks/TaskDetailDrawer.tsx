'use client';

import { useActionState, useState, useTransition, type KeyboardEvent } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Plus,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  deleteTaskAction,
  logTaskMinutesAction,
  patchTaskInlineAction,
  quickCreateTaskInlineAction,
  updateTaskAction,
} from '@/app/life/(app)/tasks/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { emitStartFocusTimer } from '@/components/life/ui/GlobalFocusTimer';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { PostponementReview } from './PostponementReview';
import { MonolithProgressStrip, TierDurationPicker } from './TierDurationPicker';
import {
  PRIORITY_LABELS,
  PRIORITY_VALUES,
  RECURRENCE_FREQS,
  RECURRENCE_LABELS,
  type ActionResult,
} from './types';
import { utcIsoToZonedLocalInput } from '@/lib/life/domain/dates';
import { formatDurationUk, inferTaskTier } from '@/lib/life/domain/hierarchy';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import type { LifeProjectRow, LifeTaskRow } from '@/lib/life/domain/tasks';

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

const INITIAL: ActionResult = {};

type Props = {
  task: LifeTaskRow | null;
  allTasks: LifeTaskRow[];
  projects: LifeProjectRow[];
  today: string;
  timezone: string;
  onClose: () => void;
};

export function TaskDetailDrawer({
  task,
  allTasks,
  projects,
  today,
  timezone,
  onClose,
}: Props) {
  if (!task) {
    return (
      <DrawerSheet open={false} onClose={onClose} title="">
        {null}
      </DrawerSheet>
    );
  }

  return (
    <DrawerSheet
      open
      onClose={onClose}
      title={task.status === 'done' ? 'Виконана задача' : 'Деталі задачі'}
      subtitle={
        task.due_date
          ? `Строк: ${task.due_date.split('-').reverse().join('.')}`
          : 'Без фіксованої дати'
      }
    >
      <TaskDetailDrawerBody
        key={task.id}
        task={task}
        allTasks={allTasks}
        projects={projects}
        today={today}
        timezone={timezone}
        onClose={onClose}
      />
    </DrawerSheet>
  );
}

function TaskDetailDrawerBody({
  task,
  allTasks,
  projects,
  today,
  timezone,
  onClose,
}: Omit<Props, 'task'> & { task: LifeTaskRow }) {
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      task.recurrence_rule ||
        task.scheduled_start ||
        task.scheduled_end ||
        task.depends_on_task_id,
    ),
  );
  const [showStuck, setShowStuck] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [quickBusy, startQuick] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);

  const [saveState, saveAction, savePending] = useActionState(
    async (prev: ActionResult, fd: FormData) => {
      const res = await updateTaskAction(prev, fd);
      if (res.ok) {
        setFeedback('Збережено');
        emitLifeToast({ message: 'Зміни задачі збережено', tone: 'ok' });
      }
      return res;
    },
    INITIAL,
  );

  const [, deleteAction, deletePending] = useActionState(
    async (prev: ActionResult, fd: FormData) => {
      const res = await deleteTaskAction(prev, fd);
      if (res.ok) {
        emitLifeToast({ message: `Задачу «${task.title}» видалено`, tone: 'ok' });
        onClose();
      }
      return res;
    },
    INITIAL,
  );

  const subtasks = allTasks.filter((t) => !t.deleted_at && t.parent_task_id === task.id);
  const blockerCandidates = allTasks.filter(
    (t) =>
      !t.deleted_at &&
      t.id !== task.id &&
      ((!t.parent_task_id && t.status === 'todo') || t.id === task.depends_on_task_id),
  );
  const selectableProjects = projects.filter(
    (p) => !p.deleted_at && (!p.archived_at || p.id === task.project_id),
  );

  function handleQuickPatch(patch: Parameters<typeof patchTaskInlineAction>[1]) {
    setFeedback(null);
    startQuick(async () => {
      const res = await patchTaskInlineAction(task.id, patch);
      if (!res.ok && res.error) setFeedback(res.error);
    });
  }

  function handleLogDelta(deltaMinutes: number) {
    setFeedback(null);
    startQuick(async () => {
      const res = await logTaskMinutesAction(task.id, deltaMinutes);
      if (!res.ok) {
        if (res.error) setFeedback(res.error);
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
        },
      });
    });
  }

  const currentTier = inferTaskTier(task);
  const showMonolithStrip =
    currentTier === 3 || (task.estimated_minutes ?? 0) >= 90 || (task.logged_minutes ?? 0) > 0;

  function handleSubtaskKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!subtaskTitle.trim() || quickBusy) return;
    const nextTitle = subtaskTitle.trim();
    startQuick(async () => {
      const res = await quickCreateTaskInlineAction({
        title: nextTitle,
        parentTaskId: task.id,
        projectId: task.project_id,
      });
      if (res.ok) setSubtaskTitle('');
      else if (res.error) setFeedback(res.error);
    });
  }

  return (
    <div className="space-y-5">
        {/* Top quick action bar: complete + quick dates + full-screen link */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={quickBusy}
              onClick={() =>
                handleQuickPatch({ status: task.status === 'done' ? 'todo' : 'done' })
              }
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors ${
                task.status === 'done'
                  ? 'bg-[#C9F0C4] text-[#141518]'
                  : 'bg-[#141518] text-[#FCFCFA] hover:bg-[#23252a]'
              }`}
            >
              {task.status === 'done' ? (
                <>
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Виконано
                </>
              ) : (
                <>
                  <Circle className="h-4 w-4" aria-hidden="true" />
                  Завершити
                </>
              )}
            </button>

            <button
              type="button"
              disabled={quickBusy}
              onClick={() => handleQuickPatch({ interruptible: !task.interruptible })}
              className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                task.interruptible
                  ? 'bg-[#FFDF91] text-[#141518]'
                  : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
              }`}
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Між клієнтами
            </button>
          </div>

          <Link
            href={`/life/tasks/${task.id}`}
            className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
          >
            На весь екран
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {/* 1-click quick date & duration chips */}
        <div className="space-y-2.5 rounded-[18px] bg-[var(--life-surface-subtle)] p-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">Дата:</span>
            {[
              { label: 'Сьогодні', date: today },
              { label: 'Завтра', date: addDaysIso(today, 1) },
              { label: '+3 дні', date: addDaysIso(today, 3) },
              { label: 'Без дати', date: null },
            ].map((chip) => {
              const active = task.due_date === chip.date;
              return (
                <button
                  key={chip.label}
                  type="button"
                  disabled={quickBusy}
                  onClick={() => handleQuickPatch({ due_date: chip.date })}
                  className={`min-h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${
                    active ? 'bg-[#141518] text-[#FCFCFA]' : 'bg-white text-[#141518] hover:bg-black/[0.04]'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <TierDurationPicker
            compact
            tier={currentTier}
            minutes={task.estimated_minutes ?? null}
            disabled={quickBusy}
            onSelectTier={(nextTier, recMinutes, nextInterruptible) =>
              handleQuickPatch({
                complexity_tier: nextTier,
                estimated_minutes: recMinutes,
                interruptible: nextInterruptible,
              })
            }
            onSelectMinutes={(nextMins, inferred) =>
              handleQuickPatch({
                estimated_minutes: nextMins,
                ...(inferred ? { complexity_tier: inferred, interruptible: inferred === 1 } : {}),
              })
            }
          />
        </div>

        {showMonolithStrip && (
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
            onComplete={() => handleQuickPatch({ status: 'done' })}
          />
        )}

        {/* Subtasks right inside DrawerSheet (only for root tasks) */}
        {!task.parent_task_id && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[13.5px] font-semibold text-[#141518]">
                Підзадачі ({subtasks.filter((s) => s.status === 'done').length}/{subtasks.length})
              </h3>
            </div>

            {subtasks.length > 0 && (
              <ul className="divide-y divide-[var(--life-separator)]/70 rounded-[16px] bg-[var(--life-surface-subtle)] px-3">
                {subtasks.map((sub) => (
                  <li key={sub.id} className="flex items-center gap-2.5 py-2.5">
                    <button
                      type="button"
                      disabled={quickBusy}
                      onClick={() =>
                        startQuick(async () => {
                          await patchTaskInlineAction(sub.id, {
                            status: sub.status === 'done' ? 'todo' : 'done',
                          });
                        })
                      }
                      aria-label={sub.status === 'done' ? `Повернути підзадачу ${sub.title}` : `Завершити підзадачу ${sub.title}`}
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[#141518] hover:bg-black/[0.04]"
                    >
                      {sub.status === 'done' ? (
                        <CheckCircle2 className="h-[18px] w-[18px] text-[#0A7A53]" aria-hidden="true" />
                      ) : (
                        <Circle className="h-[18px] w-[18px] text-[var(--life-text-subtle)]" aria-hidden="true" />
                      )}
                    </button>
                    <Link
                      href={`/life/tasks/${sub.id}`}
                      className={`min-w-0 flex-1 text-[13.5px] hover:underline ${
                        sub.status === 'done'
                          ? 'text-[var(--life-text-subtle)] line-through'
                          : 'text-[#141518]'
                      }`}
                    >
                      {sub.title}
                    </Link>
                    <button
                      type="button"
                      disabled={quickBusy}
                      aria-label={`Видалити підзадачу ${sub.title}`}
                      onClick={() =>
                        startQuick(async () => {
                          const fd = new FormData();
                          fd.set('id', sub.id);
                          const res = await deleteTaskAction(INITIAL, fd);
                          if (res.ok) emitLifeToast({ message: 'Підзадачу видалено', tone: 'ok' });
                        })
                      }
                      className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--life-text-subtle)] hover:bg-[var(--life-error-tint)] hover:text-[var(--life-error)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex items-center gap-2 rounded-[14px] bg-[var(--life-surface-subtle)] p-1.5">
              <Plus className="ml-2 h-4 w-4 shrink-0 text-[var(--life-text-subtle)]" aria-hidden="true" />
              <input
                type="text"
                value={subtaskTitle}
                disabled={quickBusy}
                onChange={(e) => setSubtaskTitle(e.target.value)}
                onKeyDown={handleSubtaskKeyDown}
                placeholder="Додати підзадачу… Enter"
                className="min-h-8 min-w-0 flex-1 bg-transparent text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
              />
            </div>
          </section>
        )}

        {/* Full editable form (including all 6 V2 columns) */}
        <form
          key={`${task.id}-${task.updated_at}`}
          action={saveAction}
          className="space-y-3.5 border-t border-[var(--life-separator)] pt-4"
        >
          <input type="hidden" name="id" value={task.id} />
          <input type="hidden" name="interruptible" value={task.interruptible ? 'true' : 'false'} />

          <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Назва</span>
            <input
              name="title"
              required
              defaultValue={task.title}
              className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14.5px] font-semibold text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
            />
          </label>

          <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Нотатки / контекст</span>
            <textarea
              name="notes"
              rows={3}
              defaultValue={task.notes ?? ''}
              placeholder="На чому зупинився, посилання або деталі…"
              className="w-full rounded-[12px] bg-[var(--life-surface-subtle)] p-3.5 text-[13.5px] text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
            />
          </label>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Проєкт</span>
              <select
                name="project_id"
                defaultValue={task.project_id ?? ''}
                disabled={Boolean(task.parent_task_id)}
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] disabled:opacity-60"
              >
                <option value="">Без проєкту</option>
                {selectableProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.archived_at ? ' (архів)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Сфера</span>
              <select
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

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Пріоритет</span>
              <select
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

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Строк</span>
              <input
                name="due_date"
                type="date"
                defaultValue={task.due_date ?? ''}
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
              />
            </label>

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Очікую від когось</span>
              <input
                name="waiting_on"
                defaultValue={task.waiting_on ?? ''}
                placeholder="Ім’я або постачальник"
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
              />
            </label>

            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Енергія</span>
              <select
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
          </div>

          {/* Progressive disclosure for recurrence, timeblock, dependency */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
            >
              {showAdvanced ? 'Сховати повторення й час' : 'Повторення, таймблок і залежність'}
            </button>
            {task.status === 'todo' && (
              <button
                type="button"
                onClick={() => setShowStuck((v) => !v)}
                className="min-h-8 rounded-full bg-[#FFDF91]/70 px-3 text-[12px] font-medium text-[#141518]"
              >
                {showStuck ? 'Сховати «Я застряг»' : 'Я застряг · 5 хв'}
              </button>
            )}
          </div>

          {showAdvanced ? (
            <div className="grid gap-3 rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5 sm:grid-cols-2">
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Повторення</span>
                <select
                  name="recurrence_freq"
                  defaultValue={task.recurrence_rule?.freq ?? ''}
                  className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
                >
                  <option value="">Без повторення</option>
                  {RECURRENCE_FREQS.map((f) => (
                    <option key={f} value={f}>
                      {RECURRENCE_LABELS[f]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Інтервал</span>
                <input
                  name="recurrence_interval"
                  type="number"
                  min={1}
                  max={99}
                  defaultValue={task.recurrence_rule?.interval ?? 1}
                  className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[13px] text-[#141518] tabular-nums"
                />
              </label>

              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Початок таймблоку</span>
                <input
                  name="scheduled_start"
                  type="datetime-local"
                  defaultValue={task.scheduled_start ? utcIsoToZonedLocalInput(task.scheduled_start, timezone) : ''}
                  className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[12.5px] text-[#141518]"
                />
              </label>

              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Кінець таймблоку</span>
                <input
                  name="scheduled_end"
                  type="datetime-local"
                  defaultValue={task.scheduled_end ? utcIsoToZonedLocalInput(task.scheduled_end, timezone) : ''}
                  className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[12.5px] text-[#141518]"
                />
              </label>

              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)] sm:col-span-2">
                <span>Залежить від задачі (блокується, доки не виконана)</span>
                <select
                  name="depends_on_task_id"
                  defaultValue={task.depends_on_task_id ?? ''}
                  className="min-h-10 w-full rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
                >
                  <option value="">Без залежності</option>
                  {blockerCandidates.map((cand) => (
                    <option key={cand.id} value={cand.id}>
                      {cand.title}
                      {cand.status === 'done' ? ' (виконано)' : ''}
                    </option>
                  ))}
                </select>
              </label>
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

          {(saveState.error || feedback) && (
            <p
              role={saveState.error ? 'alert' : 'status'}
              className={`rounded-[12px] px-3 py-2 text-[12.5px] font-medium ${
                saveState.error
                  ? 'bg-[var(--life-error-tint)] text-[var(--life-error)]'
                  : 'bg-[#C9F0C4] text-[#141518]'
              }`}
            >
              {saveState.error ?? feedback}
            </p>
          )}

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={savePending}
              className="min-h-11 flex-1 rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
            >
              {savePending ? 'Зберігаю…' : 'Зберегти зміни'}
            </button>
          </div>
        </form>

        {showStuck && (
          <PostponementReview
            taskId={task.id}
            count={task.postponement_count ?? 0}
            manual
          />
        )}

        <div className="border-t border-[var(--life-separator)] pt-3">
          {confirmDelete ? (
            <form action={deleteAction} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="id" value={task.id} />
              <span className="text-[12.5px] font-medium text-[var(--life-error)]">
                Видалити задачу «{task.title}»?
              </span>
              <button
                type="submit"
                disabled={deletePending}
                className="inline-flex min-h-9 items-center rounded-full bg-[var(--life-error)] px-3.5 text-[12.5px] font-semibold text-white"
              >
                {deletePending ? 'Видаляю…' : 'Так, видалити'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="inline-flex min-h-9 items-center rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518]"
              >
                Скасувати
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-error-tint)] px-3.5 text-[12.5px] font-medium text-[var(--life-error)] hover:brightness-95"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Видалити задачу
            </button>
          )}
        </div>
      </div>
  );
}
