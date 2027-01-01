'use client';

import { useActionState, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Landmark,
  Search,
  Trash2,
} from 'lucide-react';
import {
  deleteTransactionAction,
  updateTransactionAction,
  type FinanceActionState,
} from '@/app/life/(app)/finance/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import ui from '@/components/life/ui/ui.module.css';
import { formatMinor } from '@/lib/life/domain/money';
import { groupTransactionsByDay } from '@/lib/life/domain/finance-view';
import type {
  LifeAccountRow,
  LifeCategoryRow,
  LifeTransactionRow,
  TransactionWithRunningBalance,
} from '@/lib/life/domain/finance';

type AccountWithBalance = LifeAccountRow & { balance_minor: number };

type Props = {
  transactions: TransactionWithRunningBalance<LifeTransactionRow>[];
  accounts: AccountWithBalance[];
  categories: LifeCategoryRow[];
  paymentIds: string[];
  today: string;
  compact?: boolean;
  initialAccountFilter?: string;
  initialCategoryFilter?: string;
  onOpenQuickAdd?: () => void;
  onShowAll?: () => void;
};

const INITIAL_STATE: FinanceActionState = {};

function txIconBg(kind: LifeTransactionRow['kind'], isDebtPayment: boolean): { bg: string; fg: string } {
  if (isDebtPayment) return { bg: '#DFD4FF', fg: '#5B3CC4' };
  if (kind === 'income') return { bg: '#C9F0C4', fg: '#0A7A53' };
  if (kind === 'transfer') return { bg: '#C8DFFE', fg: '#1646CB' };
  return { bg: '#EFEFEC', fg: '#141518' };
}

export function BankingFeed({
  transactions,
  accounts,
  categories,
  paymentIds,
  today,
  compact = false,
  initialAccountFilter = '',
  initialCategoryFilter = '',
  onOpenQuickAdd,
  onShowAll,
}: Props) {
  const [kindFilter, setKindFilter] = useState<'all' | 'expense' | 'income' | 'transfer'>('all');
  const [accountFilter, setAccountFilter] = useState(initialAccountFilter);
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryFilter);
  const [query, setQuery] = useState('');
  const [selectedTx, setSelectedTx] = useState<TransactionWithRunningBalance<LifeTransactionRow> | null>(null);
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletePending, startDelete] = useTransition();

  const paymentIdSet = useMemo(() => new Set(paymentIds), [paymentIds]);
  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('uk');
    return transactions.filter((tx) => {
      if (kindFilter !== 'all' && tx.kind !== kindFilter) return false;
      if (accountFilter && tx.account_id !== accountFilter && tx.to_account_id !== accountFilter) {
        return false;
      }
      if (categoryFilter && tx.category_id !== categoryFilter) return false;
      if (q) {
        const catName = tx.category_id ? (categoryById.get(tx.category_id)?.name ?? '') : 'Переказ';
        const accName = accountById.get(tx.account_id)?.name ?? '';
        const toAccName = tx.to_account_id ? (accountById.get(tx.to_account_id)?.name ?? '') : '';
        const haystack = `${catName} ${tx.note ?? ''} ${accName} ${toAccName}`.toLocaleLowerCase('uk');
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, kindFilter, accountFilter, categoryFilter, query, categoryById, accountById]);

  const visible = compact ? filtered.slice(0, 12) : filtered;
  const groups = useMemo(() => groupTransactionsByDay(visible, today), [visible, today]);

  const [editState, editAction, editPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await updateTransactionAction(prev, fd);
      if (res.ok) {
        setSelectedTx(null);
        emitLifeToast({ message: 'Операцію оновлено', tone: 'ok' });
      }
      return res;
    },
    INITIAL_STATE,
  );

  function handleDeleteTx(id: string) {
    setDeleteError(null);
    startDelete(async () => {
      const fd = new FormData();
      fd.set('id', id);
      const res = await deleteTransactionAction(fd);
      if (res.ok) {
        setConfirmDeleteTxId(null);
        setSelectedTx(null);
        emitLifeToast({ message: 'Операцію видалено · баланс перераховано', tone: 'ok' });
      } else {
        setDeleteError(res.error ?? 'Не вдалося видалити операцію');
      }
    });
  }

  return (
    <div className="space-y-4">
      {!compact && (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'Усі'],
                ['expense', 'Витрати'],
                ['income', 'Доходи'],
                ['transfer', 'Перекази'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setKindFilter(val)}
                className={`min-h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                  kindFilter === val
                    ? 'bg-[#141518] text-[#FCFCFA]'
                    : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Фільтр по рахунку"
              value={accountFilter}
              onChange={(e) => setAccountFilter(e.target.value)}
              className="min-h-9 rounded-full border-0 bg-[var(--life-surface-subtle)] px-3.5 text-[13px] font-medium text-[#141518] focus:outline-none"
            >
              <option value="">Усі рахунки</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-52 sm:flex-initial">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--life-text-subtle)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Пошук по виписці…"
                className="min-h-9 w-full rounded-full bg-[var(--life-surface-subtle)] pl-9 pr-3.5 text-[13px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
              />
            </div>

            {categoryFilter && (
              <button
                type="button"
                onClick={() => setCategoryFilter('')}
                className="min-h-9 rounded-full bg-[#C8DFFE] px-3 text-[12.5px] font-medium text-[#141518]"
              >
                {categoryById.get(categoryFilter)?.name ?? 'Категорія'} ×
              </button>
            )}
          </div>
        </div>
      )}

      {groups.length === 0 ? (
        <EmptyState
          icon={<ArrowLeftRight className="h-5 w-5" aria-hidden="true" />}
          title={transactions.length === 0 ? 'Виписка поки порожня' : 'За цими фільтрами операцій немає'}
          description={
            transactions.length === 0
              ? 'Запиши першу витрату, дохід чи переказ — під кожною операцією одразу з’явиться точний залишок рахунку.'
              : 'Спробуй очистити пошук або обрати інший рахунок.'
          }
          action={
            transactions.length === 0 && onOpenQuickAdd ? (
              <button
                type="button"
                onClick={onOpenQuickAdd}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-sm font-medium text-[#FCFCFA]"
              >
                Записати операцію
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.date} aria-label={group.label}>
              <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
                <h3 className="text-[13px] font-semibold text-[var(--life-text-muted)]">
                  {group.label}
                </h3>
                <div className="flex items-center gap-2.5 text-[12px] tabular-nums">
                  {group.incomeMinor > 0 && (
                    <span className="font-medium text-[#007650] whitespace-nowrap">
                      +{formatMinor(group.incomeMinor)}
                    </span>
                  )}
                  {group.expenseMinor > 0 && (
                    <span className="font-medium text-[var(--life-text-subtle)] whitespace-nowrap">
                      −{formatMinor(group.expenseMinor)}
                    </span>
                  )}
                </div>
              </div>

              <ul className="divide-y divide-[var(--life-separator)]/70">
                {group.items.map((tx) => {
                  const isDebt = paymentIdSet.has(tx.id);
                  const cat = tx.category_id ? categoryById.get(tx.category_id) : null;
                  const acc = accountById.get(tx.account_id);
                  const toAcc = tx.to_account_id ? accountById.get(tx.to_account_id) : null;
                  const title =
                    tx.kind === 'transfer'
                      ? `Переказ → ${toAcc?.name ?? 'Рахунок'}`
                      : cat?.name ?? (tx.kind === 'income' ? 'Дохід' : 'Витрата');
                  const tone = txIconBg(tx.kind, isDebt);

                  // For filtered destination account of a transfer, show destination balance!
                  const showToBalance =
                    tx.kind === 'transfer' &&
                    accountFilter &&
                    tx.to_account_id === accountFilter &&
                    tx.to_account_balance_after_minor !== null;
                  const balanceAfter = showToBalance
                    ? tx.to_account_balance_after_minor!
                    : tx.account_balance_after_minor;
                  const balanceAccName = showToBalance ? toAcc?.name : acc?.name;

                  return (
                    <li key={tx.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedTx(tx)}
                        className="group flex w-full items-center justify-between gap-3 rounded-[14px] px-2 py-2.5 text-left transition-colors hover:bg-[var(--life-surface-subtle)]/75"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px]"
                            style={{ backgroundColor: tone.bg, color: tone.fg }}
                          >
                            {isDebt ? (
                              <Landmark className="h-[18px] w-[18px]" aria-hidden="true" />
                            ) : tx.kind === 'income' ? (
                              <ArrowDownLeft className="h-[18px] w-[18px]" aria-hidden="true" />
                            ) : tx.kind === 'transfer' ? (
                              <ArrowLeftRight className="h-[18px] w-[18px]" aria-hidden="true" />
                            ) : (
                              <ArrowUpRight className="h-[18px] w-[18px]" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-[14.5px] font-medium text-[#141518]">
                              {title}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12px] text-[var(--life-text-muted)]">
                              <span className="truncate">{acc?.name ?? 'Рахунок'}</span>
                              {tx.note && (
                                <>
                                  <span className="opacity-40">·</span>
                                  <span className="truncate">{tx.note}</span>
                                </>
                              )}
                              {isDebt && (
                                <>
                                  <span className="opacity-40">·</span>
                                  <span className="shrink-0 font-medium text-[#5B3CC4]">Борг</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          <div
                            className={`text-[14.5px] font-semibold whitespace-nowrap ${
                              tx.kind === 'income'
                                ? 'text-[#007650]'
                                : tx.kind === 'transfer'
                                  ? 'text-[#1646CB]'
                                  : 'text-[#141518]'
                            }`}
                          >
                            {tx.kind === 'income' ? '+' : tx.kind === 'expense' ? '−' : ''}
                            {formatMinor(tx.amount_minor)}
                          </div>
                          <div className="mt-0.5 text-[11.5px] text-[var(--life-text-subtle)] whitespace-nowrap">
                            {balanceAccName ? `${balanceAccName}: ` : 'Зал. '}
                            {formatMinor(balanceAfter)}
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {compact && filtered.length > visible.length && onShowAll && (
            <button
              type="button"
              onClick={onShowAll}
              className="w-full rounded-[14px] bg-[var(--life-surface-subtle)] py-2.5 text-[13.5px] font-medium text-[#141518] transition-colors hover:bg-[var(--life-surface-muted)]"
            >
              Показати всю виписку ({filtered.length})
            </button>
          )}
        </div>
      )}

      {/* Transaction Detail & Edit DrawerSheet */}
      <DrawerSheet
        open={Boolean(selectedTx)}
        onClose={() => {
          setSelectedTx(null);
          setConfirmDeleteTxId(null);
          setDeleteError(null);
        }}
        title="Деталі операції"
        subtitle={
          selectedTx
            ? `Залишок рахунку після операції: ${formatMinor(selectedTx.account_balance_after_minor)}`
            : undefined
        }
      >
        {selectedTx && (
          <div className="space-y-5">
            {paymentIdSet.has(selectedTx.id) ? (
              <div className="space-y-4">
                <div className={`${ui.entityTile}`} style={{ '--tile-bg': '#DFD4FF' } as React.CSSProperties}>
                  <p className="text-[13px] font-medium text-[#392D5C]">Оплата по боргу</p>
                  <p className="mt-1 text-[1.5rem] font-bold tracking-[-0.03em] text-[#141518] tabular-nums">
                    {selectedTx.kind === 'income' ? '+' : '−'}
                    {formatMinor(selectedTx.amount_minor)}
                  </p>
                  <p className="mt-2 text-[13px] text-[#392D5C]">
                    Ця операція зв’язана з договором боргу. Щоб змінити чи скасувати її, відкрий договір у розділі «Борги».
                  </p>
                </div>
                <Link
                  href="/life/debts"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA]"
                >
                  Відкрити договір у «Боргах» →
                </Link>
              </div>
            ) : (
              <form key={selectedTx.id} action={editAction} className="space-y-4">
                <input type="hidden" name="id" value={selectedTx.id} />
                <input type="hidden" name="kind" value={selectedTx.kind} />

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                    <span>Сума, ₴</span>
                    <input
                      name="amount"
                      required
                      inputMode="decimal"
                      defaultValue={(selectedTx.amount_minor / 100).toFixed(2).replace('.', ',')}
                      className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[16px] font-semibold text-[#141518] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
                    />
                  </label>
                  <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                    <span>Дата</span>
                    <input
                      name="occurred_on"
                      type="date"
                      required
                      defaultValue={selectedTx.occurred_on}
                      className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
                    />
                  </label>
                </div>

                <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                  <span>{selectedTx.kind === 'transfer' ? 'З рахунку' : 'Рахунок'}</span>
                  <select
                    name="account_id"
                    required
                    defaultValue={selectedTx.account_id}
                    className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatMinor(a.balance_minor)})
                      </option>
                    ))}
                  </select>
                </label>

                {selectedTx.kind === 'transfer' ? (
                  <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                    <span>На рахунок</span>
                    <select
                      name="to_account_id"
                      required
                      defaultValue={selectedTx.to_account_id ?? ''}
                      className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
                    >
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({formatMinor(a.balance_minor)})
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                    <span>Категорія</span>
                    <select
                      name="category_id"
                      defaultValue={selectedTx.category_id ?? ''}
                      className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
                    >
                      {categories
                        .filter(
                          (c) =>
                            c.kind === selectedTx.kind &&
                            (!c.archived_at || c.id === selectedTx.category_id),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                            {c.archived_at ? ' (архів)' : ''}
                          </option>
                        ))}
                    </select>
                  </label>
                )}

                <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                  <span>Нотатка</span>
                  <input
                    name="note"
                    defaultValue={selectedTx.note ?? ''}
                    placeholder="Коментар до операції"
                    className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
                  />
                </label>

                {(editState.error || deleteError) && (
                  <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3.5 py-2.5 text-[13px] text-[var(--life-error)]">
                    {editState.error ?? deleteError}
                  </p>
                )}

                <div className="flex items-center gap-2.5 pt-2">
                  <button
                    type="submit"
                    disabled={editPending}
                    className="min-h-11 flex-1 rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-50"
                  >
                    {editPending ? 'Зберігаю…' : 'Підтвердити зміни'}
                  </button>
                  {confirmDeleteTxId === selectedTx.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deletePending}
                        onClick={() => handleDeleteTx(selectedTx.id)}
                        className="min-h-11 rounded-full bg-[var(--life-error)] px-3.5 text-[12.5px] font-semibold text-white"
                      >
                        {deletePending ? '…' : 'Видалити'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteTxId(null)}
                        className="min-h-11 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518]"
                      >
                        Ні
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={deletePending}
                      onClick={() => setConfirmDeleteTxId(selectedTx.id)}
                      aria-label="Видалити операцію"
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--life-error-tint)] text-[var(--life-error)] hover:brightness-95"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </form>
            )}
          </div>
        )}
      </DrawerSheet>
    </div>
  );
}
