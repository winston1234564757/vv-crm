'use client';

import { useState, useTransition, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Circle, Clock3, Plus } from 'lucide-react';
import {
  patchTaskInlineAction,
  quickCreateTaskInlineAction,
} from '@/app/life/(app)/tasks/actions';
import ui from '@/components/life/ui/ui.module.css';
import type { LifeTaskRow } from '@/lib/life/domain/tasks';

type Props = {
  task: LifeTaskRow;
  subtasks: LifeTaskRow[];
  timezone: string;
  today: string;
};

export function SubtaskSection({ task, subtasks, today }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (task.parent_task_id !== null) {
    return (
      <div className="rounded-[18px] bg-[var(--life-surface-subtle)] px-4 py-3 text-[12.5px] text-[var(--life-text-muted)]">
        Це підзадача. Вкладеність більше 1 рівня не використовується, щоб список лишався простим.
      </div>
    );
  }

  const doneCount = subtasks.filter((s) => s.status === 'done').length;
  const pct = subtasks.length > 0 ? Math.round((doneCount / subtasks.length) * 100) : 0;

  function addSubtask() {
    const clean = title.trim();
    if (!clean || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await quickCreateTaskInlineAction({
        title: clean,
        parentTaskId: task.id,
        projectId: task.project_id,
      });
      if (res.ok) {
        setTitle('');
        router.refresh();
      } else if (res.error) {
        setError(res.error);
      }
    });
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      addSubtask();
    }
  }

  function toggleSubtask(sub: LifeTaskRow) {
    setError(null);
    startTransition(async () => {
      const res = await patchTaskInlineAction(sub.id, {
        status: sub.status === 'done' ? 'todo' : 'done',
      });
      if (res.ok) {
        router.refresh();
      } else if (res.error) {
        setError(res.error);
      }
    });
  }

  return (
    <section aria-labelledby="subtasks-heading" className={`${ui.studioTile} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="subtasks-heading" className="text-[15.5px] font-semibold text-[#141518]">
            Підзадачі
          </h2>
          <p className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
            {subtasks.length === 0
              ? 'Розбий задачу на кроки по 5–15 хв'
              : `Виконано ${doneCount} з ${subtasks.length} · ${pct}%`}
          </p>
        </div>
        {subtasks.length > 0 ? (
          <div className="w-28">
            <div className={ui.sparkTrack}>
              <div className={ui.sparkFill} style={{ width: `${pct}%` }} />
            </div>
          </div>
        ) : null}
      </div>

      {subtasks.length > 0 ? (
        <ul className="divide-y divide-[var(--life-separator)]">
          {subtasks.map((sub) => {
            const isDone = sub.status === 'done';
            const isOverdue = !isDone && sub.due_date !== null && sub.due_date < today;
            return (
              <li key={sub.id} className="flex items-center gap-3 py-2.5 first:pt-0">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => toggleSubtask(sub)}
                  aria-label={isDone ? 'Повернути підзадачу в роботу' : 'Позначити підзадачу виконаною'}
                  className="shrink-0 text-[#141518] transition-transform active:scale-95 disabled:opacity-50"
                >
                  {isDone ? (
                    <CheckCircle2 className="h-5 w-5 text-[#0A7A53]" aria-hidden="true" />
                  ) : (
                    <Circle className="h-5 w-5 text-[var(--life-text-subtle)] hover:text-[#141518]" aria-hidden="true" />
                  )}
                </button>

                <Link
                  href={`/life/tasks/${sub.id}`}
                  className={`min-w-0 flex-1 text-[14px] font-medium hover:underline ${
                    isDone ? 'text-[var(--life-text-subtle)] line-through' : 'text-[#141518]'
                  }`}
                >
                  {sub.title}
                </Link>

                <div className="flex shrink-0 items-center gap-1.5 text-[11.5px] tabular-nums">
                  {sub.estimated_minutes ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-2 py-0.5 text-[var(--life-text-muted)]">
                      <Clock3 className="h-3 w-3" aria-hidden="true" />
                      {sub.estimated_minutes}m
                    </span>
                  ) : null}
                  {sub.due_date ? (
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        isOverdue
                          ? 'bg-[var(--life-error-tint)] text-[var(--life-error)]'
                          : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)]'
                      }`}
                    >
                      {sub.due_date.split('-').reverse().slice(0, 2).join('.')}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div className="flex items-center gap-2 rounded-[14px] bg-[var(--life-surface-subtle)] p-1.5">
        <Plus className="ml-2 h-4 w-4 shrink-0 text-[var(--life-text-subtle)]" aria-hidden="true" />
        <input
          type="text"
          value={title}
          disabled={pending}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Додати підзадачу… Enter"
          aria-label="Нова підзадача"
          className="min-h-9 min-w-0 flex-1 bg-transparent text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
        />
        <button
          type="button"
          onClick={addSubtask}
          disabled={pending || title.trim().length === 0}
          className="min-h-8 rounded-full bg-[var(--life-surface-v2)] px-3 text-[12.5px] font-medium text-[#141518] shadow-xs transition-colors hover:bg-[#141518] hover:text-[#FCFCFA] disabled:opacity-40"
        >
          {pending ? 'Додаю…' : 'Додати'}
        </button>
      </div>

      {error ? (
        <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[12.5px] font-medium text-[var(--life-error)]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
