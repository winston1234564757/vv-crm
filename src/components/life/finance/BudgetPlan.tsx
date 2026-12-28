'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveBudgetPlanAction } from '@/app/life/(app)/finance/planning-actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type { loadReserves } from '@/lib/life/services/reserves';
import rhythm from '@/components/life/rhythm.module.css';
import { formatCalendarDateLabel, generateClientUuid } from '../tasks/types';

export type BudgetPlanData = Awaited<ReturnType<typeof loadReserves>>;
type Draft = { id: string; title: string; amount: string; date: string };

export function BudgetPlan({ plan, today }: { plan: BudgetPlanData; today: string }) {
  const router = useRouter();
  const [days, setDays] = useState(plan.days);
  const [items, setItems] = useState<Draft[]>(() => plan.items.map(({ id, title, date, due }) => ({
    id, title, date, amount: formatMinor(due).replace(/\s*₴$/, ''),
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
        const response = await saveBudgetPlanAction({ days, revision, items: payload });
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

  return (
    <details className={rhythm.panel}>
      <summary className="min-h-[var(--life-touch-min)] cursor-pointer py-2 text-lg font-semibold">План бюджету</summary>
      <p className={`${rhythm.muted} mb-3 text-sm`}>Ручний план витрат. Баланс рахунків не змінюється.</p>
      <dl className={`${rhythm.notice} grid gap-2 sm:grid-cols-3`}>
        <div><dt className="text-xs">На рахунках</dt><dd className="break-words font-semibold">{formatMinor(plan.liquid)}</dd></div>
        <div><dt className="text-xs">Заплановано до {formatCalendarDateLabel(plan.through)}</dt><dd className="break-words font-semibold">{formatMinor(plan.planned)}</dd></div>
        <div><dt className="text-xs">Залишиться за планом</dt><dd className={`break-words font-semibold ${plan.free < 0 ? 'text-[var(--life-error)]' : ''}`}>{formatMinor(plan.free)}</dd></div>
      </dl>
      {plan.deficitDate && <p className="mt-2 text-sm text-[var(--life-error)]">За планом може забракнути грошей {formatCalendarDateLabel(plan.deficitDate)}.</p>}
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
            </fieldset>
          ))}
          {items.length === 0 && <p className={`${rhythm.muted} text-sm`}>Запланованих витрат поки немає.</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={rhythm.action} data-variant="secondary" disabled={items.length >= 300} onClick={() => {
              const id = generateClientUuid();
              if (!id) { setError('Не вдалося додати рядок. Онови сторінку.'); return; }
              setSaved(false);
              setItems((current) => [...current, { id, title: '', amount: '', date: today }]);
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
