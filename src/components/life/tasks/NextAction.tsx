'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Crosshair, LifeBuoy, RefreshCw } from 'lucide-react';
import { setTaskStatusAction } from '@/app/life/(app)/tasks/actions';
import { dateInTimeZone, formatDateTimeInTimeZone } from '@/lib/life/domain/dates';
import { nextActions, type FocusTask, type Suggestion } from '@/lib/life/domain/next-action';

const reasons = {
  ACTIVE: 'Зараз за планом',
  OVERDUE: 'Термін минув',
  MISSED: 'Часовий блок завершився',
  TODAY: 'На сьогодні',
  BACKLOG: 'Без дати',
};

function Step({ item, change }: { item: Suggestion; change?: () => void }) {
  const [stuck, setStuck] = useState(false);
  const [result, submit, pending] = useActionState(setTaskStatusAction, {});
  const { task, parent, reason } = item;
  return (
    <>
      <div className="flex items-center gap-2 text-sm font-semibold text-[#054aca]">
        <Crosshair size={17} aria-hidden />
        {reasons[reason]}{Math.max(task.priority ?? 0, parent?.priority ?? 0) === 3 && ' · Високий пріоритет'}
      </div>
      {parent && <p className="mt-3 text-sm text-slate-600 [overflow-wrap:anywhere]">{parent.title}</p>}
      <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#102543] [overflow-wrap:anywhere]">{task.title}</h2>
      {stuck && (
        <p className="mt-3 max-w-prose text-[15px] text-slate-700" role="status">
          {parent ? 'Зосередься тільки на цьому кроці. Решту залиш на потім.'
            : 'Спробуй попрацювати дві хвилини. Якщо справа завелика, відкрий її й додай одну підзадачу.'}
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <Link href={`/life/tasks/${task.id}`}
          className="col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-[#075cee] px-5 text-sm font-semibold text-white hover:bg-[#0646c4]">
          До справи <ArrowRight size={17} aria-hidden />
        </Link>
        <button type="button" onClick={() => setStuck(!stuck)} aria-expanded={stuck}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl text-sm font-semibold text-[#12438d] hover:bg-white sm:px-3">
          <LifeBuoy size={18} aria-hidden />{stuck ? 'До плану' : 'Я застряг'}
        </button>
        {stuck && change && (
          <button type="button" onClick={change} disabled={pending}
            className="order-last col-span-2 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold text-[#12438d] hover:bg-white sm:order-none">
            <RefreshCw size={16} aria-hidden />Інша справа
          </button>
        )}
        <form action={submit} className="sm:ml-auto">
          <input type="hidden" name="id" value={task.id} />
          <input type="hidden" name="status" value="done" />
          <button type="submit" disabled={pending} aria-label={`Завершити «${task.title}»`}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-white text-sm font-semibold text-[#00624c] ring-1 ring-[#c5e5df] hover:bg-emerald-50 disabled:opacity-60 sm:px-4">
            <Check size={18} aria-hidden />{pending ? 'Зберігаю…' : 'Готово'}
          </button>
        </form>
      </div>
      {result.error && <p className="mt-2 text-sm text-red-800" role="alert">{result.error}</p>}
    </>
  );
}

function Choices({ ready }: { ready: Suggestion[] }) {
  const [selection, setSelection] = useState<string>();
  const index = Math.max(0, ready.findIndex(item => item.task.id === selection));
  const item = ready[index];
  const change = () => setSelection(ready[(index + 1) % ready.length].task.id);
  return <Step key={item.task.id} item={item} change={ready.length > 1 ? change : undefined} />;
}

type Props = { tasks: FocusTask[]; archived: string[]; initialTime: number; timezone: string };

export function NextAction({ tasks, archived, initialTime, timezone }: Props) {
  const router = useRouter();
  const [clock, setClock] = useState(initialTime);
  const lastDay = useRef(dateInTimeZone(timezone, new Date(initialTime)));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    function tick() {
      clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      setClock(now);
      const day = dateInTimeZone(timezone, new Date(now));
      if (day !== lastDay.current) {
        lastDay.current = day;
        router.refresh();
      }
      timer = setTimeout(tick, 60_000 - (now % 60_000));
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [initialTime, timezone, router]);

  const { ready, upcoming } = useMemo(
    () => nextActions(tasks, new Set(archived), new Date(clock), timezone),
    [tasks, archived, clock, timezone],
  );
  return (
    <section aria-label="Наступна дія"
      className="rounded-3xl border border-sky-100 bg-linear-to-br from-white via-white to-sky-100 p-5 sm:p-6">
      {ready.length > 0 ? <Choices key={ready[0].task.id} ready={ready} /> : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{upcoming ? 'До наступного блоку немає доступних справ.' : 'На зараз немає доступних справ.'}</h2>
          <a href="#quick-add-heading" className="inline-flex min-h-12 items-center text-sm font-semibold text-[#0646c4]">Додати задачу ↓</a>
        </div>
      )}
      {upcoming?.scheduled_start && (
        <Link href={`/life/tasks/${upcoming.id}`}
          className="mt-4 block border-t border-sky-200 pt-4 text-sm text-[#184887] [overflow-wrap:anywhere] hover:underline">
          Далі о {formatDateTimeInTimeZone(upcoming.scheduled_start, timezone).slice(-5)} · {upcoming.title}
        </Link>
      )}
    </section>
  );
}
