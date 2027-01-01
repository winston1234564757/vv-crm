'use client';

import { useActionState, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  archiveCategoryAction,
  createTransactionAction,
  type FinanceActionState,
} from '@/app/life/(app)/finance/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import { ExpensePicker, expenseId } from './ExpensePicker';
import { Dictation } from '../Dictation';
import { generateClientUuid } from '../tasks/types';
import {
  expenseOptions,
  incomeOptions,
  resolveSelectedCategoryOption,
} from '@/lib/life/domain/expense-options';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type { LifeAccountRow, LifeCategoryRow, LifeTransactionRow } from '@/lib/life/domain/finance';

type AccountWithBalance = LifeAccountRow & { balance_minor: number };
type TxKind = LifeTransactionRow['kind'];

type Props = {
  open: boolean;
  onClose: () => void;
  ownerId: string;
  initialKind: TxKind;
  today: string;
  accounts: AccountWithBalance[];
  categories: LifeCategoryRow[];
  transactions: LifeTransactionRow[];
};

const INITIAL: FinanceActionState = {};
const QUICK_AMOUNTS = [100, 250, 500, 1000] as const;

export function QuickTransactionDrawer({
  open,
  onClose,
  ownerId,
  initialKind,
  today,
  accounts,
  categories,
  transactions,
}: Props) {
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
  const [kind, setKind] = useState<TxKind>(initialKind);
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(activeAccounts[1]?.id ?? activeAccounts[0]?.id ?? '');
  const effectiveAccountId = accountId || activeAccounts[0]?.id || '';
  const effectiveToAccountId = toAccountId || activeAccounts[1]?.id || activeAccounts[0]?.id || '';
  const [occurredOn, setOccurredOn] = useState(today);
  const [note, setNote] = useState('');

  const expItems = useMemo(
    () => expenseOptions(categories, transactions.map((t) => t.category_id)),
    [categories, transactions],
  );
  const archivedExpCategories = useMemo(
    () =>
      categories
        .filter((c) => c.kind === 'expense' && Boolean(c.archived_at) && !c.is_system)
        .map((c) => ({ id: c.id, name: c.name })),
    [categories],
  );
  const incItems = useMemo(() => incomeOptions(categories), [categories]);

  async function restoreCategory(id: string): Promise<boolean> {
    const fd = new FormData();
    fd.set('id', id);
    fd.set('archived', 'false');
    const res = await archiveCategoryAction(fd);
    return Boolean(res.ok);
  }

  const [selectedExp, setSelectedExp] = useState(() => (expItems[0] ? expenseId(expItems[0]) : ''));
  const [selectedInc, setSelectedInc] = useState(() => (incItems[0] ? expenseId(incItems[0]) : ''));

  const draftIdRef = useRef('');
  const draftInputRef = useRef<HTMLInputElement | null>(null);
  const newCategoryIdRef = useRef('');

  const [state, formAction, pending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const postedId = fd.get('id');
      const id = (typeof postedId === 'string' && postedId) || (draftIdRef.current ||= generateClientUuid());
      if (!id) return { ok: false, error: 'Онови сторінку перед записом операції.' };
      fd.set('id', id);

      const res = await createTransactionAction(prev, fd);
      if (res.ok) {
        draftIdRef.current = '';
        newCategoryIdRef.current = '';
        if (draftInputRef.current) draftInputRef.current.value = '';
        setAmount('');
        setNote('');
        onClose();
      }
      return res;
    },
    INITIAL,
  );

  const amountMinor = parseMoneyToMinor(amount);
  const fromAcc = activeAccounts.find((a) => a.id === effectiveAccountId);
  const toAcc = activeAccounts.find((a) => a.id === effectiveToAccountId);

  const selectedOption =
    kind === 'expense'
      ? resolveSelectedCategoryOption(selectedExp, expItems)
      : kind === 'income'
        ? resolveSelectedCategoryOption(selectedInc, incItems)
        : null;

  const isPresetCategory = Boolean(selectedOption && selectedOption.isNew);
  const resolvedCategoryId = selectedOption?.id ?? (isPresetCategory ? (newCategoryIdRef.current ||= generateClientUuid()) : '');

  const projectedFromBalance =
    fromAcc && amountMinor && amountMinor > 0
      ? fromAcc.balance_minor + (kind === 'income' ? amountMinor : -amountMinor)
      : null;

  const projectedToBalance =
    kind === 'transfer' && toAcc && amountMinor && amountMinor > 0
      ? toAcc.balance_minor + amountMinor
      : null;

  const transferSameAccount =
    kind === 'transfer' && Boolean(effectiveAccountId) && effectiveAccountId === effectiveToAccountId;

  return (
    <DrawerSheet
      open={open}
      onClose={onClose}
      title="Нова операція"
      subtitle="Підтверджується явно — баланс оновлюється миттєво"
    >
      {activeAccounts.length === 0 ? (
        <p className="text-sm text-[var(--life-text-muted)]">
          Спочатку додай хоча б один активний рахунок у вкладці «Капітал».
        </p>
      ) : (
        <form
          action={formAction}
          onSubmit={() => {
            draftIdRef.current ||= generateClientUuid();
            if (draftInputRef.current) draftInputRef.current.value = draftIdRef.current;
          }}
          className="space-y-4"
        >
          <input type="hidden" ref={draftInputRef} name="id" />
          <input type="hidden" name="kind" value={kind} />
          {kind !== 'transfer' && <input type="hidden" name="category_id" value={resolvedCategoryId} />}
          {kind !== 'transfer' && isPresetCategory && selectedOption && (
            <input type="hidden" name="new_category" value={selectedOption.name} />
          )}

          <SegmentedControl<TxKind>
            ariaLabel="Тип операції"
            value={kind}
            onChange={(next) => {
              setKind(next);
              newCategoryIdRef.current = '';
            }}
            options={[
              { value: 'expense', label: 'Витрата' },
              { value: 'income', label: 'Дохід' },
              { value: 'transfer', label: 'Переказ' },
            ]}
          />

          {/* Big focused banking amount input */}
          <div className="rounded-[20px] bg-[var(--life-surface-subtle)] p-4">
            <label className="block text-[12px] font-medium text-[var(--life-text-muted)]">
              Сума, ₴
              <input
                name="amount"
                required
                inputMode="decimal"
                autoFocus
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0,00"
                className="mt-1 block w-full bg-transparent text-[2rem] font-bold tracking-[-0.03em] text-[#141518] placeholder:text-[#141518]/25 tabular-nums focus:outline-none"
              />
            </label>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setAmount(String(val))}
                  className="min-h-8 rounded-full bg-white px-3 text-[12.5px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.05)] hover:bg-[#141518] hover:text-white transition-colors"
                >
                  {val} ₴
                </button>
              ))}
            </div>
          </div>

          {/* Account pills with live balance preview */}
          <div className="space-y-2">
            <span className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
              {kind === 'transfer' ? 'З рахунку' : 'Рахунок'}
            </span>
            <input type="hidden" name="account_id" value={effectiveAccountId} />
            <div className="grid grid-cols-2 gap-2">
              {activeAccounts.map((acc) => {
                const active = acc.id === effectiveAccountId;
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => setAccountId(acc.id)}
                    className={`rounded-[16px] p-3 text-left transition-colors ${
                      active
                        ? 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[var(--life-surface-muted)]'
                    }`}
                  >
                    <div className="truncate text-[13px] font-semibold">{acc.name}</div>
                    <div
                      className={`mt-0.5 text-[12px] tabular-nums ${
                        active ? 'text-white/75' : 'text-[var(--life-text-muted)]'
                      }`}
                    >
                      {formatMinor(acc.balance_minor)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {kind === 'transfer' && (
            <div className="space-y-2">
              <span className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
                На рахунок
              </span>
              <input type="hidden" name="to_account_id" value={effectiveToAccountId} />
              <div className="grid grid-cols-2 gap-2">
                {activeAccounts.map((acc) => {
                  const active = acc.id === effectiveToAccountId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setToAccountId(acc.id)}
                      className={`rounded-[16px] p-3 text-left transition-colors ${
                        active
                          ? 'bg-[#C8DFFE] text-[#141518]'
                          : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[var(--life-surface-muted)]'
                      }`}
                    >
                      <div className="truncate text-[13px] font-semibold">{acc.name}</div>
                      <div className="mt-0.5 text-[12px] text-[var(--life-text-muted)] tabular-nums">
                        {formatMinor(acc.balance_minor)}
                      </div>
                    </button>
                  );
                })}
              </div>
              {transferSameAccount && (
                <p role="alert" className="text-[12.5px] text-[var(--life-error)]">
                  Обери два різні рахунки для переказу.
                </p>
              )}
            </div>
          )}

          {/* Category selector */}
          {kind === 'expense' && (
            <ExpensePicker
              owner={ownerId}
              items={expItems}
              selected={selectedExp}
              archivedCategories={archivedExpCategories}
              onRestoreCategory={restoreCategory}
              onSelect={(k) => {
                setSelectedExp(k);
                newCategoryIdRef.current = '';
              }}
            />
          )}

          {kind === 'income' && (
            <div className="space-y-2">
              <span className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
                Категорія доходу
              </span>
              <div className="flex flex-wrap gap-1.5">
                {incItems.map((item) => {
                  const key = expenseId(item);
                  const active = key === selectedInc;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setSelectedInc(key);
                        newCategoryIdRef.current = '';
                      }}
                      className={`min-h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-[#C9F0C4] text-[#141518]'
                          : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                      }`}
                    >
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Date + Note + Dictation */}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Дата</span>
              <input
                name="occurred_on"
                type="date"
                required
                value={occurredOn}
                onChange={(e) => setOccurredOn(e.target.value)}
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
              />
            </label>
            <div className="space-y-1">
              <span className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
                Коментар
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  name="note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Напр. кава або заправка"
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
                />
                <Dictation
                  fill={(text) => setNote((prev) => (prev ? `${prev} ${text}` : text))}
                />
              </div>
            </div>
          </div>

          {/* Live balance preview box (explicit confirmation for money!) */}
          {occurredOn > today && (
            <p className="rounded-[12px] bg-[var(--life-warning-tint)] px-3.5 py-2 text-[12.5px] text-[var(--life-warning)]">
              Обрано майбутню дату ({occurredOn.split('-').reverse().join('.')}) — запис потрапить у «Заплановані наперед» і не змінить сьогоднішній баланс.
            </p>
          )}
          {projectedFromBalance !== null && fromAcc && (
            <div className="rounded-[16px] bg-[var(--life-surface-subtle)] px-3.5 py-2.5 text-[13px] tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--life-text-muted)]">{fromAcc.name} після операції</span>
                <strong className={projectedFromBalance < 0 ? 'text-[#B62539]' : 'text-[#141518]'}>
                  {formatMinor(projectedFromBalance)}
                </strong>
              </div>
              {projectedToBalance !== null && toAcc && !transferSameAccount && (
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-[var(--life-text-muted)]">{toAcc.name} після операції</span>
                  <strong className="text-[#007650]">{formatMinor(projectedToBalance)}</strong>
                </div>
              )}
            </div>
          )}

          {state.error && (
            <div role="alert" className="space-y-2 rounded-[12px] bg-[var(--life-error-tint)] px-3.5 py-2.5 text-[13px] text-[var(--life-error)]">
              <p>{state.error}</p>
              {state.archivedCategoryId ? (
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await restoreCategory(state.archivedCategoryId!);
                    if (ok && kind === 'expense') {
                      setSelectedExp(state.archivedCategoryId!);
                    } else if (ok && kind === 'income') {
                      setSelectedInc(state.archivedCategoryId!);
                    }
                  }}
                  className="inline-flex min-h-8 items-center rounded-full bg-white px-3 text-[12px] font-semibold text-[#141518]"
                >
                  ↺ Відновити категорію зараз
                </button>
              ) : null}
            </div>
          )}

          <div className="sticky bottom-0 -mx-1 space-y-2 bg-white/95 px-1 pt-2.5 pb-1 backdrop-blur-sm">
            <button
              type="submit"
              disabled={pending || !amountMinor || amountMinor <= 0 || Boolean(transferSameAccount)}
              className="min-h-12 w-full rounded-full bg-[#141518] px-5 text-[14.5px] font-semibold text-[#FCFCFA] shadow-[0_8px_20px_-8px_rgba(20,21,24,0.45)] transition-colors hover:bg-[#23252a] disabled:opacity-45"
            >
              {pending
                ? 'Записую…'
                : kind === 'expense'
                  ? `Підтвердити витрату${amountMinor ? ` · ${formatMinor(amountMinor)}` : ''}`
                  : kind === 'income'
                    ? `Підтвердити дохід${amountMinor ? ` · ${formatMinor(amountMinor)}` : ''}`
                    : `Підтвердити переказ${amountMinor ? ` · ${formatMinor(amountMinor)}` : ''}`}
            </button>
            <div className="flex justify-center">
              <Link
                href="/life/debts"
                onClick={onClose}
                className="text-[12px] font-medium text-[var(--life-text-muted)] transition-colors hover:text-[#141518]"
              >
                Потрібно погасити борг? Відкрити «Борги» →
              </Link>
            </div>
          </div>
        </form>
      )}
    </DrawerSheet>
  );
}
