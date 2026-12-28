'use client';

import { useActionState } from 'react';
import { confirmCrmPayoutAction } from '@/app/life/(app)/finance/planning-actions';
import type { pendingPayouts } from '@/lib/life/services/payouts';
import { formatMinor } from '@/lib/life/domain/money';
import rhythm from '@/components/life/rhythm.module.css';
import { formatCalendarDateLabel } from '../tasks/types';

export type CrmPayoutData = Awaited<ReturnType<typeof pendingPayouts>>;
type Option = { id: string; name: string };

function PayoutForm({ payout, accounts, categories }: { payout: CrmPayoutData[number]; accounts: Option[]; categories: Option[] }) {
  const [result, submit, pending] = useActionState(async (state: { error?: string }, fields: FormData) => {
    try { return await confirmCrmPayoutAction(state, fields); }
    catch { return { error: 'Не вдалося підтвердити виплату. Можна повторити спробу.' }; }
  }, {});
  const method = payout.method === 'cash' ? 'Готівка' : payout.method === 'card' ? 'Картка' : payout.method === 'transfer' ? 'Переказ' : 'Спосіб не вказано';

  return (
    <form action={submit} className={`${rhythm.item} py-3`} aria-busy={pending}>
      <input type="hidden" name="source_id" value={payout.id} />
      <p className="mb-2 text-sm">{formatCalendarDateLabel(payout.date)} · {method} · <strong>{formatMinor(payout.amount_minor)}</strong></p>
      <fieldset disabled={pending} className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <label><span className="block text-sm">Рахунок</span><select name="account_id" required className={rhythm.field}>{accounts.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
        <label><span className="block text-sm">Категорія доходу</span><select name="category_id" required className={rhythm.field}>{categories.map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}</select></label>
        <button type="submit" className={rhythm.action} disabled={pending}>{pending ? 'Підтверджуємо…' : 'Підтвердити виплату'}</button>
      </fieldset>
      {result.error && <p role="alert" className={`${rhythm.notice} mt-2`} data-tone="error">{result.error}</p>}
    </form>
  );
}

export function CrmPayouts({ payouts, accounts, categories }: { payouts: CrmPayoutData | null; accounts: Option[]; categories: Option[] }) {
  return (
    <details className={rhythm.panel}>
      <summary className="min-h-[var(--life-touch-min)] cursor-pointer py-2 text-lg font-semibold">
        Виплати з CRM{payouts && payouts.length > 0 ? ` · ${payouts.length}` : ''}
      </summary>
      <p className={`${rhythm.muted} text-sm`}>Тут лише виплати, явно позначені в CRM як отримані тобою.</p>
      {!payouts ? <p className={`${rhythm.notice} mt-2 text-sm`}>Не вдалося завантажити виплати з CRM.</p> : null}
      {payouts?.length === 0 && <p className={`${rhythm.muted} mt-2 text-sm`}>Виплат, які треба підтвердити, немає.</p>}
      {payouts && payouts.length > 0 && (!accounts.length || !categories.length) && (
        <p className={`${rhythm.notice} mt-2 text-sm`}>Для підтвердження потрібні активний рахунок і власна категорія доходу.</p>
      )}
      {payouts && accounts.length > 0 && categories.length > 0 && payouts.map((payout) => (
        <PayoutForm key={payout.id} payout={payout} accounts={accounts} categories={categories} />
      ))}
    </details>
  );
}
