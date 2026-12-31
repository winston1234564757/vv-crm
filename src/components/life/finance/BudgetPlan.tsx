'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveBudgetPlanAction } from '@/app/life/(app)/finance/planning-actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type { loadReserves } from '@/lib/life/services/reserves';
import rhythm from '@/components/life/rhythm.module.css';
import { formatCalendarDateLabel, generateClientUuid } from '../tasks/types';

export type BudgetPlanData = Awaited<ReturnType<typeof loadReserves>>;
type Draft = { id: string; title: string; amount: string; date: string; fundId: string | null };

export function BudgetPlan({ plan, today }: { plan: BudgetPlanData; today: string }) {
  const router = useRouter();
  const [calendarDay,setCalendarDay]=useState('');
  const [occurrences,setOccurrences]=useState(plan.occurrences??[]);
  const [days, setDays] = useState(plan.days);
  const [items, setItems] = useState<Draft[]>(() => plan.items.map(({ id, title, date, due, fundId }) => ({
    id, title, date, fundId: fundId ?? null, amount: formatMinor(due).replace(/\s*₴$/, ''),
  })));
  const [revision, setRevision] = useState(plan.revision);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function update(id: string, values: Partial<Omit<Draft, 'id'>>) {
    setSaved(false);
    setItems((current) => current.map((item) => item.id === id ? { ...item, ...values } : item));
  }

  function save() {
    const payload = items.map(({ amount, ...item }) => ({ ...item, due: parseMoneyToMinor(amount) ?? 0 }));
    if (!Number.isInteger(days) || days < 1 || days > 365 || payload.some((item) => item.due <= 0 || !item.title.trim() || !item.date)) {
      setError('Введи 1–365 днів, назву, дату й додатну суму до копійок для кожної витрати.');
      return;
    }
    setError('');
    setSaved(false);
    startTransition(async () => {
      try {
        const response = await saveBudgetPlanAction({ days, revision, items: payload,occurrences });
        if (response.revision === undefined) {
          setError(response.error ?? 'Не вдалося зберегти план бюджету.');
          return;
        }
        setRevision(response.revision);
        setSaved(true);
        router.refresh();
      } catch {
        setError('Не вдалося підтвердити збереження. Онови план перед повторною спробою.');
      }
    });
  }

  const freeMoney = plan.freeUntilNextMinor;
  const freeMoneyLabel = freeMoney != null ? formatMinor(freeMoney)
    : plan.status === 'unconfigured' ? 'Не налаштовано' : 'Невідомо';

  return (
    <details className={rhythm.panel}>
      <summary className="min-h-[var(--life-touch-min)] cursor-pointer py-2 text-lg font-semibold">План бюджету</summary>
      <p className={`${rhythm.muted} mb-3 text-sm`}>Ручний план витрат. Баланс рахунків не змінюється.</p>
      <div className={rhythm.notice}>
        <p className="text-sm">Вільні гроші до найближчих платежів</p>
        <p className="break-words text-xl font-semibold">{freeMoneyLabel}</p>
      </div>
      <dl className={`${rhythm.notice} grid gap-2 sm:grid-cols-3`}>
        <div><dt className="text-xs">На рахунках</dt><dd className="break-words font-semibold">{plan.hasAccounts === false ? 'Невідомо' : formatMinor(plan.liquid)}</dd></div>
        <div><dt className="text-xs">Заплановано до {formatCalendarDateLabel(plan.through)}</dt><dd className="break-words font-semibold">{formatMinor(plan.planned)}</dd></div>
        <div><dt className="text-xs">Залишиться за планом</dt><dd className={`break-words font-semibold ${plan.free < 0 ? 'text-[var(--life-error)]' : ''}`}>{plan.hasAccounts === false || plan.status === 'unconfigured' ? 'Невідомо' : formatMinor(plan.free)}</dd></div>
      </dl>
      {plan.deficitDate && <p className="mt-2 text-sm text-[var(--life-error)]">За планом може забракнути грошей {formatCalendarDateLabel(plan.deficitDate)}.</p>}
      {plan.calendar&&<details className="my-3 border-y border-current/10 py-2">
        <summary className="cursor-pointer py-2 font-semibold">Календар плану · до {formatCalendarDateLabel(plan.through)}</summary>
        <p className={rhythm.muted}>Познач потрібні дати й збережи план. Після підтвердження операції резерв зніметься. Якщо вже додав платіж вручну, залиш дату без позначки.</p>
        {!plan.calendar.complete&&<p role="alert">Деякі події недоступні або не вмістились у календар.</p>}
        <label className="my-3 block max-w-xs">Дата
          <select className={rhythm.field} value={calendarDay} onChange={e=>setCalendarDay(e.target.value)}>
            <option value="">Весь період</option>
            {[...new Set(plan.calendar.events.map(e=>e.date))].map(date=><option key={date} value={date}>{formatCalendarDateLabel(date)}</option>)}
          </select>
        </label>
        {!plan.calendar.events.length&&<p>У цьому періоді немає подій.</p>}
        {plan.calendar.events.filter(e=>!calendarDay||calendarDay===e.date).map(e=>
          <div key={e.source+e.id+e.date} className="flex flex-wrap items-center justify-between gap-1 border-b border-current/10 py-2">
            <span>{e.title}<small className="block">{formatCalendarDateLabel(e.date)} · {e.source==='manual'?'План':e.source==='journal'?'Журнал':'Регулярна'}
              {e.date<today?' · минув термін':''}</small></span>
            <b>{e.income?'+':'−'}{formatMinor(e.amount)}</b>
            {e.source==='recurring'&&!e.income&&<label className="flex min-h-11 w-full items-center gap-2">
              <input type="checkbox" disabled={pending} checked={occurrences.includes(e.id+'/'+e.date)}
                onChange={ev=>{const key=e.id+'/'+e.date;setSaved(false);
                  setOccurrences(ev.target.checked?[...occurrences,key]:occurrences.filter(k=>k!==key))}}/>
              Врахувати в бюджеті{items.some(i=>i.date===e.date&&parseMoneyToMinor(i.amount)===e.amount)?' · є схожий ручний запис':''}
            </label>}
          </div>)}
      </details>}
      {!!plan.journalItems?.length&&<div className="mt-4 space-y-2 text-sm">
        <h3 className="font-semibold">Із журналу · редагуй у джерелі</h3>
        {plan.journalItems.map(e=><a className="flex flex-wrap justify-between gap-2 py-2 underline" key={e.id} href={'/life/areas?entry='+e.id}>
          <span>{e.title} ↗</span><span>{formatCalendarDateLabel(e.date)} · {formatMinor(e.due)}</span></a>)}
      </div>}
      <form className="mt-4 space-y-4" aria-busy={pending} onSubmit={(event) => { event.preventDefault(); save(); }}>
        <fieldset disabled={pending} className="min-w-0 space-y-3">
          <label className="block max-w-48 space-y-1 text-sm font-medium">
            <span className="block">Період від сьогодні, днів</span>
            <input type="number" min={1} max={365} required value={Number.isNaN(days) ? '' : days} onChange={(event) => { setSaved(false); setDays(event.target.valueAsNumber); }} className={rhythm.field} />
          </label>
          {items.map((item, index) => (
            <fieldset key={item.id} className="min-w-0 space-y-2 border-t border-[var(--life-separator)] pt-3">
              <legend className="sr-only">Витрата {index + 1}</legend>
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(6rem,0.5fr)_minmax(7rem,0.6fr)_auto] sm:items-end">
                <label><span className="block text-sm">Назва</span><input className={rhythm.field} value={item.title} required maxLength={150} onChange={(event) => update(item.id, { title: event.target.value })} /></label>
                <label><span className="block text-sm">Сума, ₴</span><input className={rhythm.field} inputMode="decimal" value={item.amount} required onChange={(event) => update(item.id, { amount: event.target.value })} /></label>
                <label><span className="block text-sm">Дата</span><input className={rhythm.field} type="date" value={item.date} required onChange={(event) => update(item.id, { date: event.target.value })} /></label>
                <button type="button" className={rhythm.action} data-variant="quiet" onClick={() => { setSaved(false); setItems((current) => current.filter((entry) => entry.id !== item.id)); }}>Прибрати</button>
              </div>
              {(plan.funds?.length > 0 || item.fundId) && (
                <label>
                  <span className="block text-sm">Пов’язаний резерв</span>
                  <select className={rhythm.field} value={item.fundId ?? ''} onChange={(event) => update(item.id, { fundId: event.target.value || null })}>
                    <option value="">Без резерву</option>
                    {item.fundId && !plan.funds?.some((fund) => fund.id === item.fundId) && (
                      <option value={item.fundId}>Резерв недоступний</option>
                    )}
                    {plan.funds?.map((fund) => <option key={fund.id} value={fund.id}>{fund.name}</option>)}
                  </select>
                </label>
              )}
            </fieldset>
          ))}
          {items.length === 0 && <p className={`${rhythm.muted} text-sm`}>Запланованих витрат поки немає.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={rhythm.action} data-variant="secondary" disabled={items.length >= 300} onClick={() => {
              const id = generateClientUuid();
              if (!id) { setError('Не вдалося додати рядок. Онови сторінку.'); return; }
              setSaved(false);
              setItems((current) => [...current, { id, title: '', amount: '', date: today, fundId: null }]);
            }}>Додати заплановану витрату</button>
            <button type="submit" className={rhythm.action}>{pending ? 'Зберігаємо…' : 'Зберегти план'}</button>
          </div>
        </fieldset>
        {error && <p role="alert" className={rhythm.notice} data-tone="error">{error}</p>}
        {saved && <p role="status" className={rhythm.notice} data-tone="positive">План бюджету збережено</p>}
      </form>
    </details>
  );
}
