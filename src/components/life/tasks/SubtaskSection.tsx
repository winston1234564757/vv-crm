'use client';

import { useActionState, useState } from 'react';
import { createTaskAction } from '@/app/life/(app)/tasks/actions';
import { TaskItem } from '@/components/life/tasks/TaskItem';
import type { ActionResult } from '@/components/life/tasks/types';
import type { LifeTaskRow } from '@/lib/life/domain/tasks';

const INITIAL_STATE: ActionResult = {};

type Props = {
  task: LifeTaskRow;
  subtasks: LifeTaskRow[];
  timezone: string;
  today: string;
};

export function SubtaskSection({ task, subtasks, timezone, today }: Props) {
  const [clientId, setClientId] = useState(() => crypto.randomUUID());
  const [title, setTitle] = useState('');
  const [state, formAction, pending] = useActionState(
    async (prev: ActionResult, formData: FormData) => {
      const res = await createTaskAction(prev, formData);
      if (res.ok) {
        setTitle('');
        setClientId(crypto.randomUUID());
      }
      return res;
    },
    INITIAL_STATE,
  );

  if (task.parent_task_id !== null) {
    return (
      <div className="rounded-2xl border border-[#DDE4F0] bg-[#F6F8FC] p-4 text-xs text-[#64748B]">
        Це підзадача; вкладені підзадачі (більше 1 рівня) недоступні.
      </div>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-[#DDE4F0] bg-white p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#0B1220]">Підзадачі ({subtasks.length})</h2>
      </div>

      {subtasks.length > 0 ? (
        <div className="space-y-2">
          {subtasks.map((sub) => (
            <TaskItem
              key={sub.id}
              task={sub}
              timezone={timezone}
              today={today}
              compact
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-[#64748B]">Підзадач поки немає.</p>
      )}

      <form action={formAction} className="flex flex-col gap-2 pt-2 sm:flex-row">
        <input type="hidden" name="id" value={clientId} />
        <input type="hidden" name="parent_task_id" value={task.id} />
        <input
          type="text"
          name="title"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Нова підзадача…"
          className="flex-1 rounded-xl border border-[#C5D1E5] px-3.5 py-2 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
        />
        <button
          type="submit"
          disabled={pending || title.trim().length === 0}
          className="rounded-xl bg-[#0F172A] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1E293B] disabled:opacity-60"
        >
          {pending ? 'Додаємо…' : 'Додати підзадачу'}
        </button>
      </form>
      {state.error ? (
        <p role="alert" className="text-xs text-red-600">{state.error}</p>
      ) : null}
    </section>
  );
}
