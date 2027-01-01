'use client';

import { useActionState, useRef, useState } from 'react';
import { Scale } from 'lucide-react';
import { reconcileAccountBalanceAction, type FinanceActionState } from '@/app/life/(app)/finance/actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import { generateClientUuid } from '../tasks/types';

export function ReconcileCash({
  accountId,
  balance,
  review,
}: {
  accountId: string;
  balance: number;
  review: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [actual, setActual] = useState('');
  const minor = parseMoneyToMinor(actual);
  const diff = minor === null ? null : minor - balance;
  const pendingId = useRef<{ id: string; quote: number; value: string } | null>(null);

  const [state, submit, pending] = useActionState(
    async (previous: FinanceActionState, data: FormData) => {
      if (
        !pendingId.current ||
        pendingId.current.value !== actual ||
        pendingId.current.quote !== balance
      ) {
        pendingId.current = { id: generateClientUuid(), quote: balance, value: actual };
      }
      data.set('id', pendingId.current.id);
      try {
        const result = await reconcileAccountBalanceAction(previous, data);
        if (result.ok) {
          setActual('');
          pendingId.current = null;
        }
        return result;
      } catch {
        return { error: 'Звірку не підтверджено. Перевір баланс перед повтором.' };
      }
    },
    {},
  );

  return (
    <div className="mt-3 border-t border-[var(--life-separator)]/70 pt-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
      >
        <Scale className="h-3.5 w-3.5" aria-hidden="true" />
        {open ? 'Сховати звірку готівки' : 'Звірити готівку на руках'}
      </button>

      {open && (
        <form action={submit} className="mt-3 space-y-2.5">
          <input type="hidden" name="account_id" value={accountId} />
          <input type="hidden" name="quoted_minor" value={balance} />
          <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
            <span>Фактично на руках, ₴</span>
            <input
              required
              inputMode="decimal"
              name="actual_balance"
              value={actual}
              onChange={(e) => setActual(e.target.value)}
              disabled={pending}
              placeholder="0,00"
              className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] font-semibold text-[#141518] tabular-nums"
            />
          </label>

          {actual && (
            <p aria-live="polite" className="text-[12.5px] text-[var(--life-text-muted)]">
              {diff === null
                ? 'Перевір суму'
                : diff === 0
                  ? 'Баланс точно збігається.'
                  : diff > 0
                    ? `Надлишок +${formatMinor(diff)}. Коригування не збільшить дохід.`
                    : `Нестача ${formatMinor(-diff)}. Створиться витрата «Невраховані витрати».`}
            </p>
          )}

          {diff !== null && diff !== 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={review}
                className="min-h-9 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[12.5px] font-medium text-[#141518]"
              >
                Перевірити виписку
              </button>
              <button
                type="submit"
                name="confirmed"
                value="yes"
                disabled={pending}
                className="min-h-9 rounded-full bg-[#141518] px-4 text-[12.5px] font-medium text-[#FCFCFA]"
              >
                {diff > 0 ? 'Підтвердити коригування' : 'Записати нестачу'}
              </button>
            </div>
          )}

          {state.error && (
            <p role="alert" className="text-[12.5px] text-[var(--life-error)]">
              {state.error}
            </p>
          )}
          {state.ok && !actual && (
            <p role="status" className="text-[12.5px] text-[#007650]">
              {state.message}
            </p>
          )}
        </form>
      )}
    </div>
  );
}
