'use client';

import { useActionState } from 'react';
import { Check, Store } from 'lucide-react';
import { confirmCrmPayoutAction } from '@/app/life/(app)/finance/planning-actions';
import type { pendingPayouts } from '@/lib/life/services/payouts';
import { formatMinor } from '@/lib/life/domain/money';
import ui from '@/components/life/ui/ui.module.css';
import { formatCalendarDateLabel } from '../tasks/types';

export type CrmPayoutData = Awaited<ReturnType<typeof pendingPayouts>>;
type Option = { id: string; name: string };

function PayoutRow({
  payout,
  accounts,
  categories,
}: {
  payout: CrmPayoutData[number];
  accounts: Option[];
  categories: Option[];
}) {
  const [result, submit, pending] = useActionState(async (state: { error?: string }, fields: FormData) => {
    try {
      return await confirmCrmPayoutAction(state, fields);
    } catch {
      return { error: 'Не вдалося підтвердити виплату. Спробуй ще раз.' };
    }
  }, {});

  const method =
    payout.method === 'cash'
      ? 'Готівка'
      : payout.method === 'card'
        ? 'Картка'
        : payout.method === 'transfer'
          ? 'Переказ'
          : 'Спосіб не вказано';

  return (
    <form
      action={submit}
      className="rounded-[18px] bg-white/80 p-3.5 shadow-[0_1px_2px_rgba(20,21,24,0.04)]"
      aria-busy={pending}
    >
      <input type="hidden" name="source_id" value={payout.id} />
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-[13px] font-medium text-[#53401A]">
          {formatCalendarDateLabel(payout.date)} · {method}
        </span>
        <strong className="text-[16px] font-bold text-[#141518] tabular-nums whitespace-nowrap">
          +{formatMinor(payout.amount_minor)}
        </strong>
      </div>
      <fieldset disabled={pending} className="grid min-w-0 gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <select
          name="account_id"
          aria-label="Рахунок для зарахування"
          required
          className="min-h-10 rounded-[12px] bg-white px-3 text-[13.5px] font-medium text-[#141518]"
        >
          {accounts.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
        <select
          name="category_id"
          aria-label="Категорія доходу"
          required
          className="min-h-10 rounded-[12px] bg-white px-3 text-[13.5px] font-medium text-[#141518]"
        >
          {categories.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          {pending ? 'Записую…' : 'Зарахувати'}
        </button>
      </fieldset>
      {result.error && (
        <p role="alert" className="mt-2 rounded-[10px] bg-[var(--life-error-tint)] px-3 py-1.5 text-xs text-[var(--life-error)]">
          {result.error}
        </p>
      )}
    </form>
  );
}

export function CrmPayouts({
  payouts,
  accounts,
  categories,
  bannerOnly = false,
}: {
  payouts: CrmPayoutData | null;
  accounts: Option[];
  categories: Option[];
  bannerOnly?: boolean;
}) {
  const hasPending = Boolean(payouts && payouts.length > 0);
  if (bannerOnly && !hasPending) return null;

  const containerClass = hasPending ? ui.entityTile : ui.studioTile;
  const containerStyle = hasPending ? ({ '--tile-bg': '#FFDF91' } as React.CSSProperties) : undefined;

  return (
    <section className={containerClass} style={containerStyle} aria-label="Виплати з CRM">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span
            className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px]"
            style={{
              backgroundColor: hasPending ? 'rgba(255,255,255,0.65)' : '#FFDF91',
              color: '#141518',
            }}
          >
            <Store className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[#141518]">
              Виплати з MobiMarket{hasPending ? ` · ${payouts!.length}` : ''}
            </h3>
            <p className="text-[12.5px]" style={{ color: hasPending ? '#53401A' : 'var(--life-text-muted)' }}>
              {hasPending
                ? 'Підтверди отримання, щоб сума потрапила на особистий рахунок'
                : 'Усі виплати з магазину вже підтверджені.'}
            </p>
          </div>
        </div>
      </div>

      {!payouts && (
        <p className="mt-3 text-sm text-[var(--life-text-muted)]">Не вдалося завантажити виплати з CRM.</p>
      )}
      {hasPending && (!accounts.length || !categories.length) && (
        <p className="mt-3 text-sm text-[#53401A]">
          Для зарахування потрібні активний рахунок і власна категорія доходу.
        </p>
      )}
      {hasPending && accounts.length > 0 && categories.length > 0 && (
        <div className="mt-3.5 space-y-2.5">
          {payouts!.map((payout) => (
            <PayoutRow key={payout.id} payout={payout} accounts={accounts} categories={categories} />
          ))}
        </div>
      )}
    </section>
  );
}
