'use client';

import { startTransition, useActionState, useRef, useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import rhythm from '@/components/life/rhythm.module.css';
import { generateClientUuid } from '@/components/life/tasks/types';
import { BudgetPlan, type BudgetPlanData } from './BudgetPlan';
import { CrmPayouts, type CrmPayoutData } from './CrmPayouts';
import {
  addAssetValuationAction,
  addFundContributionAction,
  archiveAccountAction,
  archiveCategoryAction,
  confirmRecurringAction,
  createAccountAction,
  createAssetAction,
  createCategoryAction,
  createRecurringAction,
  createSinkingFundAction,
  createTransactionAction,
  deleteAssetAction,
  deleteRecurringAction,
  deleteSinkingFundAction,
  deleteTransactionAction,
  upsertBudgetAction,
  type FinanceActionState,
} from '@/app/life/(app)/finance/actions';
import { formatMinor } from '@/lib/life/domain/money';
import type {
  AnalyticsCategoryItem,
  AnalyticsMonthItem,
  BudgetLine,
  ForecastOccurrence,
  LifeAccountRow,
  LifeAssetRow,
  LifeAssetValuationRow,
  LifeCategoryRow,
  LifeRecurringRow,
  LifeSinkingFundRow,
  LifeTransactionRow,
  NetWorthPoint,
} from '@/lib/life/domain/finance';

type AccountWithBalance = LifeAccountRow & { balance_minor: number };
type FundWithProgress = LifeSinkingFundRow & { saved_minor: number; percent: number };
type AssetWithValuations = LifeAssetRow & { current_value_minor: number; valuations: LifeAssetValuationRow[] };

type Props = {
  today: string;
  month: string;
  summary: {
    month: string;
    liquid_minor: number;
    income_minor: number;
    expense_minor: number;
    net_cashflow_minor: number;
    budget_planned_minor: number;
    budget_spent_minor: number;
    budget_remaining_minor: number;
  };
  accounts: AccountWithBalance[];
  categories: LifeCategoryRow[];
  transactions: LifeTransactionRow[];
  paymentIds: string[];
  budget: {
    month: string;
    lines: BudgetLine[];
    total_planned_minor: number;
    total_spent_minor: number;
    total_remaining_minor: number;
  };
  recurring: LifeRecurringRow[];
  forecast: {
    month: string;
    starting_balance_minor: number;
    planned_income_minor: number;
    planned_expense_minor: number;
    forecast_end_balance_minor: number;
    occurrences: ForecastOccurrence[];
  };
  funds: FundWithProgress[];
  assets: AssetWithValuations[];
  netWorth: { series: NetWorthPoint[]; current: NetWorthPoint };
  analyticsByCategory: AnalyticsCategoryItem[];
  analyticsByMonth: AnalyticsMonthItem[];
  budgetPlan?: BudgetPlanData | null;
  crmPayouts?: CrmPayoutData | null;
};

type Tab = 'overview' | 'transactions' | 'accounts' | 'recurring' | 'funds' | 'assets' | 'analytics';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'overview', label: 'Огляд і план/факт' },
  { id: 'transactions', label: 'Транзакції' },
  { id: 'accounts', label: 'Рахунки й категорії' },
  { id: 'recurring', label: 'Регулярні й прогноз' },
  { id: 'funds', label: 'Цілі' },
  { id: 'assets', label: 'Майно й Net Worth' },
  { id: 'analytics', label: 'Аналітика' },
];

const INITIAL: FinanceActionState = {};
const ACCOUNT_LABELS: Record<string, string> = {
  cash: 'Готівка',
  card: 'Картка',
  bank: 'Банк',
  savings: 'Заощадження',
};
const ASSET_LABELS: Record<string, string> = {
  property: 'Нерухомість',
  investment: 'Інвестиції',
  vehicle: 'Транспорт',
  other: 'Інше',
};
const FREQ_LABELS: Record<string, string> = {
  weekly: 'Щотижня',
  monthly: 'Щомісяця',
  yearly: 'Щороку',
};

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export function FinanceWorkspace(props: Props) {
  const [tab, setTab] = useState<Tab>('overview');
  const [txKind, setTxKind] = useState<'expense' | 'income' | 'transfer'>('expense');
  const [recKind, setRecKind] = useState<'expense' | 'income'>('expense');
  const [draft, setDraft] = useState({ amount: '', account: '', destination: '', category: '', date: props.today, note: '' });
  const draftId = useRef<string | null>(null);
  const draftIdInput = useRef<HTMLInputElement | null>(null);
  const amountInput = useRef<HTMLInputElement | null>(null);

  function clearDraft() {
    draftId.current = null;
    if (draftIdInput.current) draftIdInput.current.value = '';
    setDraft((current) => ({ ...current, amount: '', date: props.today, note: '' }));
  }

  const [txState, txAction, txPending] = useActionState(async (previous: FinanceActionState, fields: FormData | null) => {
    if (!fields) {
      clearDraft();
      return INITIAL;
    }
    const postedId = fields.get('id');
    const id = (typeof postedId === 'string' && postedId) || (draftId.current ||= generateClientUuid());
    if (!id) return { ok: false, error: 'Не вдалося підготувати операцію. Спробуйте оновити сторінку.' };
    fields.set('id', id);
    let result: FinanceActionState;
    try {
      result = await createTransactionAction(previous, fields);
    } catch {
      return { ok: false, error: 'Не вдалося підтвердити запис. Повторіть спробу з цією ж чернеткою.' };
    }
    if (result.ok && draftId.current === id) {
      clearDraft();
    }
    return result;
  }, INITIAL);
  const [accState, accAction, accPending] = useActionState(createAccountAction, INITIAL);
  const [catState, catAction, catPending] = useActionState(createCategoryAction, INITIAL);
  const [budgetState, budgetAction, budgetPending] = useActionState(upsertBudgetAction, INITIAL);
  const [recState, recAction, recPending] = useActionState(createRecurringAction, INITIAL);
  const [fundState, fundAction, fundPending] = useActionState(createSinkingFundAction, INITIAL);
  const [contribState, contribAction, contribPending] = useActionState(addFundContributionAction, INITIAL);
  const [assetState, assetAction, assetPending] = useActionState(createAssetAction, INITIAL);
  const [valState, valAction, valPending] = useActionState(addAssetValuationAction, INITIAL);

  const activeAccounts = props.accounts.filter((a) => !a.archived_at);
  const activeCategories = props.categories.filter((c) => !c.archived_at);
  const accountMap = new Map(props.accounts.map((a) => [a.id, a]));
  const catMap = new Map(props.categories.map((c) => [c.id, c]));

  const txCategories = activeCategories.filter((c) => c.kind === (txKind === 'income' ? 'income' : 'expense'));
  const recCategories = activeCategories.filter((c) => c.kind === recKind);
  const sourceAccount = activeAccounts.find((a) => a.id === draft.account) ?? activeAccounts[0];
  const destinationAccounts = activeAccounts.filter((a) => a.id !== sourceAccount?.id);
  const destinationAccount = destinationAccounts.find((a) => a.id === draft.destination) ?? destinationAccounts[0];
  const selectedCategory = txCategories.find((c) => c.id === draft.category) ?? txCategories[0];
  const canSave = Boolean(sourceAccount && (txKind === 'transfer' ? destinationAccount : selectedCategory));

  function selectExpense() {
    setTxKind('expense');
    setTab(sourceAccount ? 'overview' : 'accounts');
    if (sourceAccount) requestAnimationFrame(() => amountInput.current?.focus());
  }

  return (
    <div data-life-area="finance" className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className={rhythm.screenTitle}>Фінанси</h1>
        </div>
        <nav aria-label="Місяць фінансів" className="flex flex-wrap items-center gap-2">
          <Link
            href={`/life/finance?month=${shiftMonth(props.month, -1)}`}
            className={`${rhythm.action} text-xs`} data-variant="quiet"
          >
            ← Попередній
          </Link>
          <span className="px-1 text-sm font-semibold">
            {props.month}
          </span>
          <Link
            href={`/life/finance?month=${shiftMonth(props.month, 1)}`}
            className={`${rhythm.action} text-xs`} data-variant="quiet"
          >
            Наступний →
          </Link>
        </nav>
      </div>

      <section aria-labelledby="finance-balance" className={`${rhythm.summary} grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end`}>
        <div className="min-w-0">
          <h2 id="finance-balance" className="font-medium">На активних рахунках</h2>
          <p className={rhythm.metric}>{formatMinor(props.summary.liquid_minor)}</p>
        </div>
        <button type="button" className={rhythm.action} data-variant="quiet" onClick={selectExpense}>
          <Plus size={18} aria-hidden="true" />
          {sourceAccount ? 'Додати витрату' : 'Додати рахунок'}
        </button>
      </section>
      <dl className={`${rhythm.panel} grid grid-cols-2 gap-3 sm:grid-cols-3`}>
        <KpiCard label="Доходи місяця" value={formatMinor(props.summary.income_minor)} tone="positive" />
        <KpiCard label="Витрати місяця" value={formatMinor(props.summary.expense_minor)} />
        <KpiCard label="Чистий капітал" value={formatMinor(props.netWorth.current.net_minor)} />
      </dl>

      {/* Tabs */}
      <div role="group" aria-label="Розділи фінансів" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            aria-pressed={tab === t.id}
            className={`${rhythm.action} text-xs`}
            data-variant={tab === t.id ? 'secondary' : 'quiet'}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* OVERVIEW & BUDGET */}
      {tab === 'overview' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className={rhythm.panel} aria-labelledby="finance-operation">
            <h2 id="finance-operation" className={rhythm.sectionTitle}>Швидка операція</h2>
            <div id="finance-operation-feedback"><ActionFeedback state={txState} /></div>
            {txState.code === 'CONFLICT' && (
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" className={rhythm.action} data-variant="quiet" onClick={() => setTab('transactions')}>Історія операцій</button>
                <button type="button" className={rhythm.action} data-variant="quiet" disabled={txPending} onClick={() => startTransition(() => txAction(null))}>Нова чернетка</button>
              </div>
            )}
            <div role="group" aria-label="Тип операції" className="mt-3 flex flex-wrap gap-1.5">
              {(['expense', 'income', 'transfer'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={txKind === k}
                  disabled={txPending}
                  onClick={() => setTxKind(k)}
                  className={`${rhythm.action} flex-1 !px-2 text-xs`}
                  data-variant={txKind === k ? 'secondary' : 'quiet'}
                >
                  {k === 'expense' ? 'Витрата' : k === 'income' ? 'Дохід' : 'Переказ'}
                </button>
              ))}
            </div>
            {!sourceAccount ? (
              <p className={`${rhythm.notice} mt-3 text-sm`}>Спочатку створіть хоча б один рахунок.</p>
            ) : (
              <form action={txAction} onSubmit={() => {
                draftId.current ||= generateClientUuid();
                if (draftIdInput.current) draftIdInput.current.value = draftId.current;
              }} className="mt-3" aria-busy={txPending} aria-describedby={txState.error ? 'finance-operation-feedback' : undefined}>
                <input type="hidden" ref={draftIdInput} name="id" />
                <input type="hidden" name="kind" value={txKind} />
                <fieldset disabled={txPending} className="min-w-0 space-y-3">
                  <label className="block space-y-1">
                    <span className="block text-sm font-medium">Сума, ₴</span>
                    <input
                      ref={amountInput}
                      name="amount"
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="1250,50"
                      value={draft.amount}
                      onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
                      className={rhythm.field}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="block text-sm font-medium">{txKind === 'transfer' ? 'З рахунку' : 'Рахунок'}</span>
                    <select name="account_id" required className={rhythm.field} value={sourceAccount.id} onChange={(event) => setDraft({ ...draft, account: event.target.value })}>
                      {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatMinor(a.balance_minor)})</option>)}
                    </select>
                  </label>
                  {txKind === 'transfer' ? (
                    <label className="block space-y-1">
                      <span className="block text-sm font-medium">На рахунок</span>
                      <select name="to_account_id" required className={rhythm.field} value={destinationAccount?.id ?? ''} onChange={(event) => setDraft({ ...draft, destination: event.target.value })}>
                        {destinationAccounts.length === 0 && <option value="">Додайте другий рахунок</option>}
                        {destinationAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </select>
                    </label>
                  ) : (
                    <label className="block space-y-1">
                      <span className="block text-sm font-medium">Категорія</span>
                      <select name="category_id" required className={rhythm.field} value={selectedCategory?.id ?? ''} onChange={(event) => setDraft({ ...draft, category: event.target.value })}>
                        {txCategories.length === 0 && <option value="">Додайте категорію</option>}
                        {txCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </label>
                  )}
                  <label className="block space-y-1">
                    <span className="block text-sm font-medium">Дата</span>
                    <input name="occurred_on" type="date" required value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} className={rhythm.field} />
                  </label>
                  <label className="block space-y-1">
                    <span className="block text-sm font-medium">Нотатка (необов’язково)</span>
                    <input name="note" type="text" maxLength={500} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} className={rhythm.field} />
                  </label>
                  <button type="submit" disabled={!canSave || txPending} className={`${rhythm.action} w-full`}>
                    {txPending ? 'Зберігаємо…' : 'Записати'}
                  </button>
                </fieldset>
              </form>
            )}
          </section>
          <div className="min-w-0 space-y-4 lg:col-span-2">
            <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#0B1220]">План / факт ({props.budget.month})</h2>
                <div className="text-xs text-[#64748B]">
                  План: <strong className="text-[#0B1220]">{formatMinor(props.budget.total_planned_minor)}</strong> · Факт:{' '}
                  <strong className="text-[#0B1220]">{formatMinor(props.budget.total_spent_minor)}</strong>
                </div>
              </div>
              <ActionFeedback state={budgetState} />
              <div className="mt-4 space-y-3">
                {props.budget.lines.length === 0 ? (
                  <p className="text-sm text-[#64748B]">Створіть категорії витрат у вкладці «Рахунки й категорії».</p>
                ) : (
                  props.budget.lines.map((line) => (
                    <div key={line.category_id} className="rounded-xl border border-[#DDE4F0] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="font-medium text-[#0B1220]">
                          {line.category_name}
                          {line.is_system ? <span className="ml-1.5 text-[10px] text-[#64748B]">(системна)</span> : null}
                        </span>
                        <span className={line.remaining_minor < 0 ? 'font-semibold text-red-600' : 'text-[#475569]'}>
                          {formatMinor(line.spent_minor)} / {formatMinor(line.planned_minor)}
                          {line.percent !== null ? ` (${line.percent}%)` : ''}
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF1FA]">
                        <div
                          className={`h-full rounded-full ${line.remaining_minor < 0 ? 'bg-red-500' : 'bg-[#1338BE]'}`}
                          style={{ width: `${Math.min(100, line.percent ?? 0)}%` }}
                        />
                      </div>
                      <form action={budgetAction} className="mt-2.5 flex items-center gap-2">
                        <input type="hidden" name="category_id" value={line.category_id} />
                        <input type="hidden" name="month" value={props.month} />
                        <input
                          name="planned"
                          type="text"
                          inputMode="decimal"
                          placeholder="План, ₴"
                          defaultValue={(line.planned_minor / 100).toFixed(2)}
                          className="w-32 rounded-lg border border-[#C5D1E5] px-2.5 py-1 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={budgetPending}
                          className="rounded-lg bg-[#0F172A] px-3 py-1 text-xs font-medium text-white hover:bg-[#1E293B] disabled:opacity-60"
                        >
                          Зберегти план
                        </button>
                      </form>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>

        </div>
      ) : null}

      {tab === 'overview' && props.budgetPlan && <BudgetPlan plan={props.budgetPlan} today={props.today} />}
      {tab === 'overview' && props.budgetPlan === null && <p className={rhythm.notice}>План бюджету тимчасово недоступний.</p>}
      {tab === 'overview' && props.crmPayouts !== undefined && <CrmPayouts payouts={props.crmPayouts} accounts={activeAccounts} categories={activeCategories.filter((category) => category.kind === 'income' && !category.is_system)} />}

      {/* TRANSACTIONS */}
      {tab === 'transactions' ? (
        <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#0B1220]">Останні транзакції ({props.transactions.length})</h2>
          {props.transactions.length === 0 ? (
            <p className="mt-3 text-sm text-[#64748B]">Операцій поки немає.</p>
          ) : (
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.transactions.map((tx) => {
                const acc = accountMap.get(tx.account_id);
                const toAcc = tx.to_account_id ? accountMap.get(tx.to_account_id) : undefined;
                const cat = tx.category_id ? catMap.get(tx.category_id) : undefined;
                return (
                  <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div>
                      <div className="font-medium text-[#0B1220]">
                        {tx.kind === 'transfer'
                          ? `Переказ: ${acc?.name ?? '?'} → ${toAcc?.name ?? '?'}`
                          : cat?.name ?? 'Без категорії'}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {tx.occurred_on} · {acc?.name ?? '?'}
                        {tx.crm_payout_id ? ' · Виплата з CRM' : ''}
                        {tx.note ? ` · ${tx.note}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`font-semibold ${
                          tx.kind === 'income' ? 'text-emerald-600' : tx.kind === 'expense' ? 'text-red-600' : 'text-[#475569]'
                        }`}
                      >
                        {tx.kind === 'income' ? '+' : tx.kind === 'expense' ? '−' : ''}
                        {formatMinor(tx.amount_minor)}
                      </span>
                      {props.paymentIds.includes(tx.id) ? <a href="/life/debts" className="text-xs font-medium text-blue-700">До платежу →</a> : !tx.crm_payout_id && <form action={deleteTransactionAction}>
                        <input type="hidden" name="id" value={tx.id} />
                        <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                      </form>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* ACCOUNTS & CATEGORIES */}
      {tab === 'accounts' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Рахунки</h2>
            <ActionFeedback state={accState} />
            <form action={accAction} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input name="name" required placeholder="Назва (напр. Монобанк)" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <select name="type" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="card">Картка</option>
                <option value="cash">Готівка</option>
                <option value="bank">Банк</option>
                <option value="savings">Заощадження</option>
              </select>
              <input name="opening_balance" inputMode="decimal" placeholder="Початковий баланс, ₴" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <button type="submit" disabled={accPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5FFF]">
                Додати рахунок
              </button>
            </form>
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.accounts.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <div className="font-medium text-[#0B1220]">
                      {a.name} {a.archived_at ? <span className="text-xs text-[#64748B]">(архів)</span> : null}
                    </div>
                    <div className="text-xs text-[#64748B]">{ACCOUNT_LABELS[a.type] ?? a.type}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold">{formatMinor(a.balance_minor)}</span>
                    <form action={archiveAccountAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="archived" value={a.archived_at ? 'false' : 'true'} />
                      <button type="submit" className="text-xs text-[#475569] hover:text-[#1338BE]">
                        {a.archived_at ? 'Відновити' : 'Архів'}
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Категорії</h2>
            <ActionFeedback state={catState} />
            <form action={catAction} className="mt-3 flex flex-col gap-2 sm:flex-row">
              <input name="name" required placeholder="Назва категорії" className="flex-1 rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <select name="kind" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="expense">Витрата</option>
                <option value="income">Дохід</option>
              </select>
              <button type="submit" disabled={catPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B5FFF]">
                Додати
              </button>
            </form>
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.categories.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-[#0B1220]">{c.name}</span>
                    <span className="ml-2 text-xs text-[#64748B]">
                      {c.kind === 'income' ? 'Дохід' : 'Витрата'}
                      {c.is_system ? ' · системна' : ''}
                      {c.archived_at ? ' · архів' : ''}
                    </span>
                  </div>
                  {!c.is_system ? (
                    <form action={archiveCategoryAction}>
                      <input type="hidden" name="id" value={c.id} />
                      <input type="hidden" name="archived" value={c.archived_at ? 'false' : 'true'} />
                      <button type="submit" className="text-xs text-[#475569] hover:text-[#1338BE]">
                        {c.archived_at ? 'Відновити' : 'Архів'}
                      </button>
                    </form>
                  ) : null}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* RECURRING & FORECAST */}
      {tab === 'recurring' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Регулярні платежі</h2>
            <ActionFeedback state={recState} />
            <form action={recAction} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select value={recKind} onChange={(e) => setRecKind(e.target.value as 'expense' | 'income')} name="kind" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="expense">Витрата</option>
                <option value="income">Дохід</option>
              </select>
              <input name="amount" required inputMode="decimal" placeholder="Сума, ₴" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <select name="account_id" required className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
              <select name="category_id" required className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                {recCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select name="freq" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="monthly">Щомісяця</option>
                <option value="weekly">Щотижня</option>
                <option value="yearly">Щороку</option>
              </select>
              <input name="anchor_date" type="date" required defaultValue={props.today} className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <input name="note" placeholder="Назва/опис" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm sm:col-span-2" />
              <button type="submit" disabled={recPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white sm:col-span-2">
                Додати шаблон
              </button>
            </form>
            <div className="mt-4 divide-y divide-[#DDE4F0]">
              {props.recurring.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div>
                    <div className="font-medium text-[#0B1220]">{r.note || catMap.get(r.category_id)?.name || 'Платіж'}</div>
                    <div className="text-xs text-[#64748B]">
                      {FREQ_LABELS[r.freq]} · наступна дата: {r.next_occurrence} · {formatMinor(r.amount_minor)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {r.active ? (
                      <form action={confirmRecurringAction}>
                        <input type="hidden" name="recurring_id" value={r.id} />
                        <input type="hidden" name="occurrence_date" value={r.next_occurrence} />
                        <button type="submit" className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-700">
                          Підтвердити
                        </button>
                      </form>
                    ) : null}
                    <form action={deleteRecurringAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Прогноз потоку ({props.forecast.month})</h2>
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl bg-[#F6F8FC] p-3">Старт: <strong>{formatMinor(props.forecast.starting_balance_minor)}</strong></div>
              <div className="rounded-xl bg-[#EEF3FF] p-3">Кінець: <strong className="text-[#1338BE]">{formatMinor(props.forecast.forecast_end_balance_minor)}</strong></div>
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">План доходів: +{formatMinor(props.forecast.planned_income_minor)}</div>
              <div className="rounded-xl bg-red-50 p-3 text-red-700">План витрат: −{formatMinor(props.forecast.planned_expense_minor)}</div>
            </div>
            <div className="mt-4 divide-y divide-[#DDE4F0] text-sm">
              {props.forecast.occurrences.length === 0 ? (
                <p className="text-xs text-[#64748B]">Немає запланованих регулярних операцій у цьому місяці.</p>
              ) : (
                props.forecast.occurrences.map((o, i) => (
                  <div key={`${o.recurring_id}-${o.occurrence_date}-${i}`} className="flex items-center justify-between py-2">
                    <div>
                      <span className="font-medium">{o.note || catMap.get(o.category_id)?.name || 'Платіж'}</span>
                      <span className="ml-2 text-xs text-[#64748B]">
                        {o.occurrence_date} {o.overdue ? '(прострочено)' : ''}
                      </span>
                    </div>
                    <span className={o.kind === 'income' ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'}>
                      {o.kind === 'income' ? '+' : '−'}{formatMinor(o.amount_minor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}

      {/* SINKING FUNDS */}
      {tab === 'funds' ? (
        <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
          <h2 className="text-base font-semibold text-[#0B1220]">Цілі накопичень</h2>
          <ActionFeedback state={fundState} />
          <ActionFeedback state={contribState} />
          <form action={fundAction} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input name="name" required placeholder="Назва цілі (напр. Подушка)" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
            <input name="target" required inputMode="decimal" placeholder="Ціль, ₴" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
            <input name="target_date" type="date" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
            <button type="submit" disabled={fundPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white">
              Створити ціль
            </button>
          </form>
          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            {props.funds.map((f) => (
              <div key={f.id} className="rounded-xl border border-[#DDE4F0] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#0B1220]">{f.name}</div>
                    <div className="text-xs text-[#64748B]">
                      {formatMinor(f.saved_minor)} / {formatMinor(f.target_minor)} ({f.percent}%)
                      {f.target_date ? ` · до ${f.target_date}` : ''}
                    </div>
                  </div>
                  <form action={deleteSinkingFundAction}>
                    <input type="hidden" name="id" value={f.id} />
                    <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                  </form>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#EDF1FA]">
                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, Math.max(0, f.percent))}%` }} />
                </div>
                <form action={contribAction} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="fund_id" value={f.id} />
                  <input type="hidden" name="occurred_on" value={props.today} />
                  <input name="amount" required inputMode="decimal" placeholder="+/- сума, ₴" className="w-32 rounded-lg border border-[#C5D1E5] px-2.5 py-1 text-xs" />
                  <button type="submit" disabled={contribPending} className="rounded-lg bg-[#0F172A] px-3 py-1 text-xs font-medium text-white">
                    Записати внесок
                  </button>
                </form>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* ASSETS & NET WORTH */}
      {tab === 'assets' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Майно</h2>
            <ActionFeedback state={assetState} />
            <ActionFeedback state={valState} />
            <form action={assetAction} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input name="name" required placeholder="Назва активу" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <select name="type" className="rounded-xl border border-[#C5D1E5] bg-white px-3 py-2 text-sm">
                <option value="property">Нерухомість</option>
                <option value="investment">Інвестиції</option>
                <option value="vehicle">Транспорт</option>
                <option value="other">Інше</option>
              </select>
              <input name="value" required inputMode="decimal" placeholder="Поточна вартість, ₴" className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <input name="acquired_on" type="date" required defaultValue={props.today} className="rounded-xl border border-[#C5D1E5] px-3 py-2 text-sm" />
              <button type="submit" disabled={assetPending} className="rounded-xl bg-[#1338BE] px-4 py-2 text-sm font-semibold text-white sm:col-span-2">
                Додати актив
              </button>
            </form>
            <div className="mt-4 space-y-3">
              {props.assets.map((a) => (
                <div key={a.id} className="rounded-xl border border-[#DDE4F0] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-medium text-[#0B1220]">{a.name}</div>
                      <div className="text-xs text-[#64748B]">{ASSET_LABELS[a.type] ?? a.type} · з {a.acquired_on}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{formatMinor(a.current_value_minor)}</span>
                      <form action={deleteAssetAction}>
                        <input type="hidden" name="id" value={a.id} />
                        <button type="submit" className="text-xs text-red-600 hover:underline">Видалити</button>
                      </form>
                    </div>
                  </div>
                  <form action={valAction} className="mt-2 flex gap-2">
                    <input type="hidden" name="asset_id" value={a.id} />
                    <input type="hidden" name="valued_on" value={props.today} />
                    <input name="value" required inputMode="decimal" placeholder="Нова оцінка, ₴" className="w-36 rounded-lg border border-[#C5D1E5] px-2.5 py-1 text-xs" />
                    <button type="submit" disabled={valPending} className="rounded-lg bg-[#0F172A] px-3 py-1 text-xs font-medium text-white">
                      Оновити оцінку
                    </button>
                  </form>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Історія Net Worth (6 місяців)</h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DDE4F0] text-[#64748B]">
                  <tr>
                    <th className="py-2">Місяць</th>
                    <th className="py-2 text-right">Ліквідні</th>
                    <th className="py-2 text-right">Активи</th>
                    <th className="py-2 text-right">Борги</th>
                    <th className="py-2 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDE4F0]">
                  {props.netWorth.series.map((pt) => (
                    <tr key={pt.month}>
                      <td className="py-2 font-medium">{pt.month}</td>
                      <td className="py-2 text-right">{formatMinor(pt.liquid_minor)}</td>
                      <td className="py-2 text-right">{formatMinor(pt.assets_minor)}</td>
                      <td className="py-2 text-right text-red-600">{formatMinor(pt.debts_minor)}</td>
                      <td className="py-2 text-right font-semibold text-[#1338BE]">{formatMinor(pt.net_minor)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* ANALYTICS */}
      {tab === 'analytics' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">За категоріями ({props.month})</h2>
            <div className="mt-3 divide-y divide-[#DDE4F0] text-sm">
              {props.analyticsByCategory.length === 0 ? (
                <p className="text-xs text-[#64748B]">Немає даних за цей місяць.</p>
              ) : (
                props.analyticsByCategory.map((item) => (
                  <div key={item.category_id} className="flex items-center justify-between py-2">
                    <span>{item.category_name} <span className="text-xs text-[#64748B]">({item.kind === 'income' ? 'дохід' : 'витрата'})</span></span>
                    <span className={item.kind === 'income' ? 'font-semibold text-emerald-600' : 'font-semibold text-red-600'}>
                      {formatMinor(item.total_minor)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
          <section className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
            <h2 className="text-base font-semibold text-[#0B1220]">Тренд по місяцях (6 міс.)</h2>
            <div className="mt-3 divide-y divide-[#DDE4F0] text-sm">
              {props.analyticsByMonth.length === 0 ? (
                <p className="text-xs text-[#64748B]">Немає даних за період.</p>
              ) : (
                props.analyticsByMonth.map((m) => (
                  <div key={m.month} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="font-medium">{m.month}</span>
                    <span className="text-xs text-emerald-600">+{formatMinor(m.income_minor)}</span>
                    <span className="text-xs text-red-600">−{formatMinor(m.expense_minor)}</span>
                    <span className="font-semibold text-[#1338BE]">{formatMinor(m.net_minor)}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

function KpiCard({ label, value, tone }: { label: string; value: string; tone?: 'positive' }) {
  return (
    <div className="min-w-0">
      <dt className={`${rhythm.muted} text-xs font-medium`}>{label}</dt>
      <dd className={`mt-1 break-words text-lg font-semibold tracking-tight ${tone === 'positive' ? 'text-[var(--life-positive)]' : ''}`}>{value}</dd>
    </div>
  );
}

function ActionFeedback({ state }: { state: FinanceActionState }) {
  if (state.error) {
    return <p role="alert" className={`${rhythm.notice} mt-2 text-sm`} data-tone="error">{state.error}</p>;
  }
  if (state.ok && state.message) {
    return <p role="status" className={`${rhythm.notice} mt-2 text-sm`} data-tone="positive">{state.message}</p>;
  }
  return null;
}
