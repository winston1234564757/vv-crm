'use client';

import { useActionState, useEffect, useState } from 'react';
import { Flame, Play, Square, Timer } from 'lucide-react';
import { savePostponementReview } from '@/app/life/(app)/tasks/postponement-actions';
import { postponementReasons } from '@/lib/life/domain/postponement';

const MANUAL_HELP: Record<keyof typeof postponementReasons, string> = {
  customers: 'Зафіксуй у першій підзадачі, на чому зупинився. Повернешся за 2 хвилини після клієнта.',
  tired: 'Вибери одну мікро-дію до 5 хвилин. Якщо сил нуль, залиш задачу відкритою й перепочинь.',
  unclear: 'Що можна побачити вже через 5 хвилин? Додай саме цей маленький результат як підзадачу.',
  not_needed: 'Перевір, якій цілі це служить. Якщо справа втратила сенс, сміливо скасуй її в деталях.',
};

const FIVE_MINUTES_SEC = 300;

export function PostponementReview({
  taskId,
  count,
  manual = false,
}: {
  taskId: string;
  count: number;
  manual?: boolean;
}) {
  const [selectedReason, setSelectedReason] = useState<keyof typeof postponementReasons | null>(null);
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

  const progressPct = timer
    ? Math.min(100, Math.round(((FIVE_MINUTES_SEC - timer.remaining) / FIVE_MINUTES_SEC) * 100))
    : 0;

  return (
    <section
      aria-label="Перенесення задачі"
      className="space-y-3.5 rounded-[22px] bg-[#FFDF91]/65 p-4 text-[#141518]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#141518] text-[#FCFCFA]">
            <Flame className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-[14.5px] font-semibold leading-tight text-[#141518]">
              {manual ? 'Що зараз гальмує?' : `Перенесено вже ${count} р.`}
            </h2>
            <p className="text-[12px] text-[#141518]/70">
              {manual
                ? 'Запусти 5-хвилинний старт або обери причину опору'
                : 'Зафіксуй причину, щоб розблокувати наступний крок'}
            </p>
          </div>
        </div>

        {timer ? (
          <div className="flex items-center gap-2">
            <span
              role="timer"
              className="rounded-full bg-[#141518] px-3 py-1 text-[13px] font-semibold text-[#FCFCFA] tabular-nums"
            >
              {timer.remaining === 0
                ? 'Готово · 5 хв'
                : `${Math.floor(timer.remaining / 60)}:${String(timer.remaining % 60).padStart(2, '0')}`}
            </span>
            <button
              type="button"
              onClick={() => setTimer(undefined)}
              className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white/85 px-3 text-[12px] font-medium text-[#141518] hover:bg-white"
            >
              <Square className="h-3 w-3" aria-hidden="true" />
              {timer.remaining ? 'Стоп' : 'Закрити'}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setTimer({ end: Date.now() + FIVE_MINUTES_SEC * 1000, remaining: FIVE_MINUTES_SEC })}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#141518] px-3.5 text-[12.5px] font-medium text-[#FCFCFA] hover:bg-[#23252a]"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            5 хв старт
          </button>
        )}
      </div>

      {timer ? (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#141518]/12">
          <div
            className="h-full rounded-full bg-[#141518] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      ) : null}

      {manual ? (
        <div className="space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(Object.entries(postponementReasons) as [keyof typeof postponementReasons, string][]).map(
              ([reason, label]) => {
                const active = selectedReason === reason;
                return (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setSelectedReason(reason)}
                    className={`min-h-8 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                      active
                        ? 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-white/85 text-[#141518] hover:bg-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              },
            )}
          </div>

          {selectedReason ? (
            <p
              role="status"
              className="rounded-[14px] bg-white/90 px-3.5 py-2.5 text-[13px] leading-relaxed text-[#141518]"
            >
              {MANUAL_HELP[selectedReason]}
            </p>
          ) : null}
        </div>
      ) : (
        <form action={submit} className="space-y-2">
          <fieldset disabled={pending} className="space-y-2">
            <legend className="text-[12px] font-medium text-[#141518]/75">
              Обери причину перенесення
            </legend>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(postponementReasons).map(([reason, label]) => (
                <button
                  key={reason}
                  type="submit"
                  name="reason"
                  value={reason}
                  className="min-h-8 rounded-full bg-white/90 px-3 text-[12.5px] font-medium text-[#141518] transition-colors hover:bg-[#141518] hover:text-[#FCFCFA] disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          {result.error ? (
            <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[12px] font-medium text-[var(--life-error)]">
              {result.error}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}

export function TaskStuckTrigger({ taskId, count }: { taskId: string; count: number }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
          open
            ? 'bg-[#141518] text-[#FCFCFA]'
            : 'bg-[#FFDF91]/70 text-[#141518] hover:bg-[#FFDF91]'
        }`}
      >
        <Timer className="h-3.5 w-3.5" aria-hidden="true" />
        {open ? 'Сховати «Я застряг»' : 'Я застряг · 5 хв'}
      </button>

      {open ? <PostponementReview taskId={taskId} count={count} manual /> : null}
    </div>
  );
}
