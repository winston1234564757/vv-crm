'use client';

import { useActionState, useEffect, useState } from 'react';
import { savePostponementReview } from '@/app/life/(app)/tasks/postponement-actions';
import { postponementReasons } from '@/lib/life/domain/postponement';
import rhythm from '@/components/life/rhythm.module.css';

export function PostponementReview({ taskId, count }: { taskId: string; count: number }) {
  const [result, submit, pending] = useActionState(
    (_previous: { error?: string }, form: FormData) => savePostponementReview(taskId, count, form),
    {},
  );
  const [timer, setTimer] = useState<{ end: number; remaining: number }>();
  const end = timer?.end;
  useEffect(() => {
    if (end === undefined) return;
    const id = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setTimer({ end, remaining });
      if (remaining === 0) window.clearInterval(id);
    }, 250);
    return () => window.clearInterval(id);
  }, [end]);

  return (
    <section aria-label="Перенесення задачі" className={rhythm.panel}>
      <h2 className={rhythm.sectionTitle}>Перенесень: {count}</h2>
      {timer ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p role="timer">{timer.remaining === 0 ? 'П’ять хвилин минули' :
            `${Math.floor(timer.remaining / 60)}:${String(timer.remaining % 60).padStart(2, '0')}`}</p>
          <button type="button" className={rhythm.action} data-variant="quiet" onClick={() => setTimer(undefined)}>
            {timer.remaining ? 'Зупинити таймер' : 'Закрити таймер'}
          </button>
        </div>
      ) : (
        <button type="button" className={`${rhythm.action} mt-2`} data-variant="secondary"
          onClick={() => setTimer({ end: Date.now() + 300_000, remaining: 300 })}>5 хв зараз</button>
      )}
      <form action={submit} className="mt-3">
        <fieldset disabled={pending}>
          <legend className="text-sm font-medium">Причина перенесення</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {Object.entries(postponementReasons).map(([reason, label]) => (
              <button className={rhythm.action} data-variant="quiet" key={reason} name="reason" value={reason}>{label}</button>
            ))}
          </div>
        </fieldset>
        {result.error && <p role="alert" className="mt-2">{result.error}</p>}
      </form>
    </section>
  );
}
