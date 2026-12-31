'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Crosshair, LifeBuoy, RefreshCw } from 'lucide-react';
import { setTaskStatusAction } from '@/app/life/(app)/tasks/actions';
import { dateInTimeZone, formatDateTimeInTimeZone } from '@/lib/life/domain/dates';
import { nextActions, type FocusTask, type Suggestion } from '@/lib/life/domain/next-action';
import { returnOverview, type ReturnPayment } from '@/lib/life/domain/return-overview';
import { formatMinor } from '@/lib/life/domain/money';
import { previousTaskKey } from './RememberOpenedTask';
import rhythm from '@/components/life/rhythm.module.css';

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
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--life-accent)]">
        <Crosshair size={17} aria-hidden />
        {reasons[reason]}{Math.max(task.priority ?? 0, parent?.priority ?? 0) === 3 && ' · Високий пріоритет'}
      </div>
      {parent && <p className="mt-3 text-sm text-slate-600 [overflow-wrap:anywhere]">{parent.title}</p>}
      <h2 className="mt-2 text-xl font-bold leading-tight tracking-tight sm:text-2xl">{task.title}</h2>
      {stuck && (
        <p className="mt-3 max-w-prose text-[15px] text-slate-700" role="status">
          {parent ? 'Зосередься тільки на цьому кроці. Решту залиш на потім.'
            : 'Спробуй попрацювати дві хвилини. Якщо справа завелика, відкрий її й додай одну підзадачу.'}
        </p>
      )}
      <div className="mt-5 grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
        <Link href={`/life/tasks/${task.id}`}
          className={`${rhythm.action} col-span-2`}>
          До справи <ArrowRight size={17} aria-hidden />
        </Link>
        <button type="button" onClick={() => setStuck(!stuck)} aria-expanded={stuck}
          className={rhythm.action} data-variant="secondary">
          <LifeBuoy size={18} aria-hidden />{stuck ? 'До плану' : 'Я застряг'}
        </button>
        {stuck && change && (
          <button type="button" onClick={change} disabled={pending}
            className={`${rhythm.action} order-last col-span-2 sm:order-none`} data-variant="quiet">
            <RefreshCw size={16} aria-hidden />Інша справа
          </button>
        )}
        <form action={submit} className="sm:ml-auto">
          <input type="hidden" name="id" value={task.id} />
          <input type="hidden" name="status" value="done" />
          <button type="submit" disabled={pending} aria-label={`Завершити «${task.title}»`}
            className={`${rhythm.action} w-full`} data-variant="quiet">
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

type Props = {
  tasks: FocusTask[]; archived: string[]; initialTime: number; timezone: string;
  profile: string; paymentDay: string; payments: ReturnPayment[] | null;
  deferredTasks?: ReactNode;
};

export function NextAction({ tasks, archived, initialTime, timezone, profile, paymentDay, payments, deferredTasks }: Props) {
  const router = useRouter();
  const overviewId = useId();
  const [returning, setReturning] = useState(false);
  const [previous, setPrevious] = useState<string | null>(null);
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
  const overview = returning
    ? returnOverview(tasks, new Set(archived), new Date(clock), timezone, previous,
      dateInTimeZone(timezone, new Date(clock)) === paymentDay ? payments : null)
    : null;

  function toggleOverview() {
    if (!returning) {
      let id: string | null = null;
      try { id = sessionStorage.getItem(previousTaskKey(profile)); } catch { /* Storage is optional. */ }
      setPrevious(id);
    }
    setReturning(!returning);
  }

  return (
    <section aria-label="Наступна дія" data-life-area="tasks" className={rhythm.panel}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
      <strong className={rhythm.sectionTitle}>{returning?'Огляд дня':'Наступна дія'}</strong>
      <button type="button" className="min-h-11 text-sm font-medium text-[var(--life-accent)]"
        aria-expanded={returning} aria-controls={overviewId} onClick={toggleOverview}>
        {returning ? 'До наступної дії' : 'Огляд дня'}
      </button>
      </div>
      <div id={overviewId} hidden={!overview}>
        {overview && <div className="mb-4 space-y-3 border-b pb-4">
          {overview.primary && <p>{overview.previous ? 'Попередня справа' : 'Наступна справа'} · <Link className="font-semibold underline"
            href={`/life/tasks/${overview.primary.id}`}>{overview.primary.title}</Link></p>}
          {overview.alternatives.length > 0 && <ul className="space-y-2">
            {overview.alternatives.map(task => <li key={task.id}>
              <Link className={rhythm.action} data-variant="quiet" href={`/life/tasks/${task.id}`}>{task.title}</Link>
            </li>)}
          </ul>}
          {!overview.primary && <p>На зараз немає доступних справ.</p>}
          {overview.payments === null && <p>Дані про платежі за планом недоступні.</p>}
          {!!overview.payments?.length && <div data-life-area="finance">
            <h3 className="font-semibold">Платежі сьогодні за планом</h3>
            <ul>{overview.payments.map(item => <li key={item.id}>{item.title} · {formatMinor(item.due)}</li>)}</ul>
          </div>}
        </div>}
      </div>
      {!returning && (ready.length > 0 ? <Choices key={ready[0].task.id} ready={ready} /> : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{upcoming ? 'До наступного блоку немає доступних справ.' : 'На зараз немає доступних справ.'}</h2>
          <a href="#quick-add-heading" className="inline-flex min-h-12 items-center text-sm font-semibold text-[#0646c4]">Додати задачу ↓</a>
        </div>
      ))}
      {!returning && upcoming?.scheduled_start && (
        <Link href={`/life/tasks/${upcoming.id}`}
          className="mt-4 block border-t border-sky-200 pt-4 text-sm text-[#184887] [overflow-wrap:anywhere] hover:underline">
          Далі о {formatDateTimeInTimeZone(upcoming.scheduled_start, timezone).slice(-5)} · {upcoming.title}
        </Link>
      )}
      {deferredTasks}
    </section>
  );
}
