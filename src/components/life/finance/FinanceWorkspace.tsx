'use client';

import { useActionState, useEffect, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Landmark,
  LayoutGrid,
  Pencil,
  PiggyBank,
  Plus,
  ReceiptText,
  RotateCcw,
  Trash2,
  Wallet,
} from 'lucide-react';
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
  deleteAssetAction,
  deleteRecurringAction,
  deleteSinkingFundAction,
  revertPrematureTxAction,
  updateAccountAction,
  updateCategoryAction,
  updateRecurringAction,
  upsertBudgetAction,
  type FinanceActionState,
} from '@/app/life/(app)/finance/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import ui from '@/components/life/ui/ui.module.css';
import {
  expenseOptions,
  incomeOptions,
  resolveSelectedCategoryOption,
} from '@/lib/life/domain/expense-options';
import { formatMinor } from '@/lib/life/domain/money';
import { addMonthsToMonthStart, toMonthStart } from '@/lib/life/domain/finance';
import {
  computeDailyGuidelineMinor,
  formatUkMonthLabel,
} from '@/lib/life/domain/finance-view';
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
  TransactionWithRunningBalance,
} from '@/lib/life/domain/finance';
import type { Plan } from '@/lib/life/domain/plan';
import { BankingFeed } from './BankingFeed';
import { BudgetPlan, type BudgetPlanData } from './BudgetPlan';
import { CrmPayouts, type CrmPayoutData } from './CrmPayouts';
import { ExpensePicker, expenseId } from './ExpensePicker';
import {
  CashflowBarChart,
  CategoryDonutChart,
  MoneyDisplay,
  NetWorthAreaChart,
} from './FinanceCharts';
import { QuickTransactionDrawer } from './QuickTransactionDrawer';
import { ReconcileCash } from './ReconcileCash';
import { generateClientUuid } from '../tasks/types';

type AccountWithBalance = LifeAccountRow & { balance_minor: number };
type FundWithProgress = LifeSinkingFundRow & { saved_minor: number; percent: number };
type AssetWithValuations = LifeAssetRow & {
  current_value_minor: number;
  valuations: LifeAssetValuationRow[];
};

type Props = {
  ownerId: string;
  snapshot?: { revision: number; body: Plan } | null;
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
  transactions: TransactionWithRunningBalance<LifeTransactionRow>[];
  futureTransactions?: LifeTransactionRow[];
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
  totalDebtOweMinor?: number;
  openDebtsCount?: number;
};

type FinanceView = 'overview' | 'feed' | 'budget' | 'analytics' | 'capital';
type DrawerMode =
  | null
  | { type: 'account' }
  | { type: 'edit_account'; account: AccountWithBalance }
  | { type: 'category' }
  | { type: 'edit_category'; category: LifeCategoryRow }
  | { type: 'recurring' }
  | { type: 'edit_recurring'; recurring: LifeRecurringRow }
  | { type: 'fund' }
  | { type: 'fund_add'; fund: FundWithProgress }
  | { type: 'asset' }
  | { type: 'asset_val'; asset: AssetWithValuations }
  | { type: 'budget_line'; line: BudgetLine };

const INITIAL: FinanceActionState = {};

function RecurringCreateForm({
  ownerId,
  today,
  accounts,
  categories,
  transactions,
  onSuccess,
}: {
  ownerId: string;
  today: string;
  accounts: AccountWithBalance[];
  categories: LifeCategoryRow[];
  transactions: LifeTransactionRow[];
  onSuccess: () => void;
}) {
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [draftId, setDraftId] = useState(() => generateClientUuid());
  const [newCategoryId, setNewCategoryId] = useState(() => generateClientUuid());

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

  const [selectedExp, setSelectedExp] = useState(() => (expItems[0] ? expenseId(expItems[0]) : ''));
  const [selectedInc, setSelectedInc] = useState(() => (incItems[0] ? expenseId(incItems[0]) : ''));

  async function restoreCategory(id: string): Promise<boolean> {
    const fd = new FormData();
    fd.set('id', id);
    fd.set('archived', 'false');
    const res = await archiveCategoryAction(fd);
    return Boolean(res.ok);
  }

  const [state, formAction, pending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await createRecurringAction(prev, fd);
      if (res.ok) {
        setDraftId(generateClientUuid());
        setNewCategoryId(generateClientUuid());
        onSuccess();
      }
      return res;
    },
    INITIAL,
  );

  const resolved =
    kind === 'expense'
      ? resolveSelectedCategoryOption(selectedExp, expItems)
      : resolveSelectedCategoryOption(selectedInc, incItems);

  const resolvedCategoryId = resolved?.id ?? newCategoryId;

  if (accounts.length === 0) {
    return (
      <p className="text-sm text-[var(--life-text-muted)]">
        Спочатку додай хоча б один активний рахунок у вкладці «Капітал».
      </p>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="id" value={draftId} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="category_id" value={resolvedCategoryId} />
      {resolved?.isNew ? <input type="hidden" name="new_category" value={resolved.name} /> : null}

      <SegmentedControl<'expense' | 'income'>
        ariaLabel="Тип регулярного платежу"
        value={kind}
        onChange={(next) => {
          setKind(next);
          setNewCategoryId(generateClientUuid());
        }}
        options={[
          { value: 'expense', label: 'Витрата' },
          { value: 'income', label: 'Дохід' },
        ]}
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
          <span>Сума, ₴</span>
          <input
            name="amount"
            required
            inputMode="decimal"
            placeholder="0,00"
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[15px] font-semibold text-[#141518] tabular-nums"
          />
        </label>
        <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
          <span>Рахунок</span>
          <select
            name="account_id"
            required
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {kind === 'expense' ? (
        <ExpensePicker
          owner={ownerId}
          items={expItems}
          selected={selectedExp}
          archivedCategories={archivedExpCategories}
          onRestoreCategory={restoreCategory}
          onSelect={(nextKey) => {
            setSelectedExp(nextKey);
            setNewCategoryId(generateClientUuid());
          }}
        />
      ) : (
        <div className="space-y-2">
          <span className="text-[12.5px] font-medium text-[var(--life-text-muted)]">
            Категорія доходу{resolved ? ` · ${resolved.name}` : ''}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {incItems.map((item) => {
              const key = expenseId(item);
              const active = (selectedInc || (incItems[0] ? expenseId(incItems[0]) : '')) === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedInc(key);
                    setNewCategoryId(generateClientUuid());
                  }}
                  className={`min-h-9 rounded-full px-3 text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[var(--life-surface-muted)]'
                  }`}
                >
                  {item.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
        <span>Назва / коментар</span>
        <input
          name="note"
          required
          placeholder="Напр. інтернет, оренда або підписка"
          className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
        />
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
          <span>Періодичність</span>
          <select
            name="freq"
            defaultValue="monthly"
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
          >
            <option value="monthly">Щомісяця</option>
            <option value="weekly">Щотижня</option>
            <option value="yearly">Щороку</option>
          </select>
        </label>
        <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
          <span>Перша дата</span>
          <input
            name="anchor_date"
            type="date"
            required
            defaultValue={today}
            className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
          />
        </label>
      </div>

      {state.error ? (
        <div role="alert" className="space-y-2 rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[13px] font-medium text-[var(--life-error)]">
          <p>{state.error}</p>
          {state.archivedCategoryId ? (
            <button
              type="button"
              onClick={async () => {
                const ok = await restoreCategory(state.archivedCategoryId!);
                if (ok && kind === 'expense') setSelectedExp(state.archivedCategoryId!);
                else if (ok && kind === 'income') setSelectedInc(state.archivedCategoryId!);
              }}
              className="inline-flex min-h-8 items-center rounded-full bg-white px-3 text-[12px] font-semibold text-[#141518]"
            >
              ↺ Відновити категорію зараз
            </button>
          ) : null}
        </div>
      ) : null}

      <button
        type="submit"
        disabled={pending || !resolved}
        className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
      >
        {pending ? 'Створюю…' : 'Додати регулярний платіж'}
      </button>
    </form>
  );
}

const ACCOUNT_TYPE_LABEL: Record<LifeAccountRow['type'], string> = {
  cash: 'Готівка',
  card: 'Картка',
  bank: 'Банк',
  savings: 'Скарбничка',
};

const ASSET_TYPE_LABEL: Record<LifeAssetRow['type'], string> = {
  vehicle: 'Авто',
  property: 'Нерухомість',
  investment: 'Інвестиції / депозит',
  other: 'Інше',
};

function DotRail({ percent, dark = false }: { percent: number; dark?: boolean }) {
  const filled = Math.round((Math.min(100, Math.max(0, percent)) / 100) * 12);
  return (
    <div className="flex items-center gap-1 sm:gap-1.5" aria-hidden="true">
      {Array.from({ length: 12 }, (_, idx) => (
        <span
          key={idx}
          className="h-[5px] w-[5px] rounded-full sm:h-[6px] sm:w-[6px]"
          style={{
            backgroundColor:
              idx < filled
                ? dark
                  ? '#FFFFFF'
                  : '#141518'
                : dark
                  ? 'rgba(255,255,255,0.22)'
                  : 'rgba(20,21,24,0.14)',
          }}
        />
      ))}
    </div>
  );
}

function daysUntilIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function FinanceWorkspace({
  ownerId,
  today,
  month,
  summary,
  accounts,
  categories,
  transactions,
  futureTransactions = [],
  paymentIds,
  budget,
  recurring,
  forecast,
  funds,
  assets,
  netWorth,
  analyticsByCategory,
  analyticsByMonth,
  budgetPlan,
  crmPayouts,
  totalDebtOweMinor = 0,
  openDebtsCount = 0,
}: Props) {
  const [view, setView] = useState<FinanceView>('overview');
  const [txDrawerOpen, setTxDrawerOpen] = useState(false);
  const [txInitialKind, setTxInitialKind] = useState<LifeTransactionRow['kind']>('expense');
  const [feedAccountFilter, setFeedAccountFilter] = useState('');
  const [feedCategoryFilter, setFeedCategoryFilter] = useState('');
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [showAllRecurring, setShowAllRecurring] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ tone: 'error' | 'ok'; text: string } | null>(null);
  const [pendingAction, startPendingAction] = useTransition();

  useEffect(() => {
    function syncFromHash() {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'expense' || hash === 'income' || hash === 'transfer') {
        setTxInitialKind(hash);
        setTxDrawerOpen(true);
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    }
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, []);

  function runFinanceAction(task: () => Promise<FinanceActionState>) {
    setActionBanner(null);
    startPendingAction(async () => {
      const res = await task();
      setConfirmDeleteKey(null);
      if (!res.ok && res.error) {
        setActionBanner({ tone: 'error', text: res.error });
        emitLifeToast({ message: res.error, tone: 'error' });
      } else if (res.ok && res.message) {
        emitLifeToast({ message: res.message, tone: 'ok' });
      }
    });
  }

  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
  const archivedAccounts = useMemo(() => accounts.filter((a) => Boolean(a.archived_at)), [accounts]);
  const accountById = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const recurringById = useMemo(() => new Map(recurring.map((r) => [r.id, r])), [recurring]);
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.kind === 'income' && !c.archived_at && !c.is_system),
    [categories],
  );

  const prevMonth = addMonthsToMonthStart(toMonthStart(month), -1).slice(0, 7);
  const nextMonth = addMonthsToMonthStart(toMonthStart(month), 1).slice(0, 7);

  const freeMinor = budgetPlan?.freeUntilNextMinor ?? summary.liquid_minor;
  const guideline = useMemo(
    () => computeDailyGuidelineMinor(freeMinor, today, budgetPlan?.through ?? null),
    [freeMinor, today, budgetPlan?.through],
  );
  const budgetPct =
    summary.budget_planned_minor > 0
      ? Math.round((summary.budget_spent_minor / summary.budget_planned_minor) * 100)
      : 0;

  const [accountState, accountFormAction, accountPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await createAccountAction(prev, fd);
      if (res.ok) {
        setDrawer(null);
        emitLifeToast({ message: res.message ?? 'Рахунок додано', tone: 'ok' });
      }
      return res;
    },
    INITIAL,
  );
  const [editAccountState, editAccountFormAction, editAccountPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await updateAccountAction(prev, fd);
      if (res.ok) {
        setDrawer(null);
        emitLifeToast({ message: res.message ?? 'Рахунок оновлено', tone: 'ok' });
      }
      return res;
    },
    INITIAL,
  );
  const [categoryState, categoryFormAction, categoryPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await createCategoryAction(prev, fd);
      if (res.ok) {
        setDrawer(null);
        emitLifeToast({ message: res.message ?? 'Категорію додано', tone: 'ok' });
      }
      return res;
    },
    INITIAL,
  );
  const [editCategoryState, editCategoryFormAction, editCategoryPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await updateCategoryAction(prev, fd);
      if (res.ok) {
        setDrawer(null);
        emitLifeToast({ message: res.message ?? 'Категорію оновлено', tone: 'ok' });
      }
      return res;
    },
    INITIAL,
  );
  const [editRecurringState, editRecurringFormAction, editRecurringPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await updateRecurringAction(prev, fd);
      if (res.ok) {
        setDrawer(null);
        emitLifeToast({ message: res.message ?? 'Регулярний платіж оновлено', tone: 'ok' });
      }
      return res;
    },
    INITIAL,
  );
  const [fundState, fundFormAction, fundPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await createSinkingFundAction(prev, fd);
      if (res.ok) setDrawer(null);
      return res;
    },
    INITIAL,
  );
  const [contribState, contribFormAction, contribPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await addFundContributionAction(prev, fd);
      if (res.ok) setDrawer(null);
      return res;
    },
    INITIAL,
  );
  const [assetState, assetFormAction, assetPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await createAssetAction(prev, fd);
      if (res.ok) setDrawer(null);
      return res;
    },
    INITIAL,
  );
  const [valuationState, valuationFormAction, valuationPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await addAssetValuationAction(prev, fd);
      if (res.ok) setDrawer(null);
      return res;
    },
    INITIAL,
  );
  const [budgetState, budgetFormAction, budgetPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const res = await upsertBudgetAction(prev, fd);
      if (res.ok) setDrawer(null);
      return res;
    },
    INITIAL,
  );

  function openQuickTx(kind: LifeTransactionRow['kind']) {
    setTxInitialKind(kind);
    setTxDrawerOpen(true);
  }

  function openAccountFeed(accId: string) {
    setFeedAccountFilter(accId);
    setFeedCategoryFilter('');
    setView('feed');
  }

  function openCategoryFeed(catId: string | null) {
    if (!catId) return;
    setFeedCategoryFilter(catId);
    setFeedAccountFilter('');
    setView('feed');
  }

  return (
    <div data-life-area="finance" className="mx-auto max-w-[1160px] space-y-6 pb-8">
      {/* Clean Craft Header: Title + Month Switcher + Capsule SegmentedControl + ONE Primary CTA */}
      <header className="flex flex-col gap-3.5 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
              Фінанси
            </h1>
            <nav
              aria-label="Перемикання місяця"
              className="inline-flex items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] p-1"
            >
              <Link
                href={`/life/finance?month=${prevMonth}`}
                aria-label="Попередній місяць"
                className="grid h-7 w-7 place-items-center rounded-full text-[var(--life-text-muted)] transition-colors hover:bg-white hover:text-[#141518]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Link>
              <span className="px-2 text-[13px] font-semibold text-[#141518] whitespace-nowrap">
                {formatUkMonthLabel(month)}
              </span>
              <Link
                href={`/life/finance?month=${nextMonth}`}
                aria-label="Наступний місяць"
                className="grid h-7 w-7 place-items-center rounded-full text-[var(--life-text-muted)] transition-colors hover:bg-white hover:text-[#141518]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </nav>
          </div>
          <p className="text-[13.5px] text-[var(--life-text-muted)] tabular-nums">
            {activeAccounts.length} рахунки · {transactions.length} операцій у виписці · Капітал{' '}
            <strong className="font-semibold text-[#141518]">{formatMinor(netWorth.current.net_minor)}</strong>
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center justify-between gap-2.5 md:w-auto">
          <SegmentedControl<FinanceView>
            ariaLabel="Розділи фінансів"
            value={view}
            onChange={(next) => {
              if (next !== 'feed') {
                setFeedAccountFilter('');
                setFeedCategoryFilter('');
              }
              setView(next);
            }}
            options={[
              { value: 'overview', label: 'Огляд', icon: <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'feed', label: 'Виписка', icon: <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'budget', label: 'Бюджет', icon: <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'analytics', label: 'Графіки', icon: <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> },
              { value: 'capital', label: 'Капітал', icon: <PiggyBank className="h-3.5 w-3.5" aria-hidden="true" /> },
            ]}
          />

          {/* THE SINGLE FILLED PRIMARY BUTTON ON DESKTOP */}
          <button
            type="button"
            onClick={() => openQuickTx('expense')}
            className="hidden min-h-[42px] items-center gap-1.5 rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.45)] transition-colors hover:bg-[#23252a] sm:inline-flex"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Операція
          </button>
        </div>
      </header>

      {actionBanner ? (
        <div
          role={actionBanner.tone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-3 rounded-[16px] px-4 py-2.5 text-[13px] font-medium ${
            actionBanner.tone === 'error'
              ? 'bg-[var(--life-error-tint)] text-[var(--life-error)]'
              : 'bg-[#C9F0C4] text-[#141518]'
          }`}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            aria-label="Закрити повідомлення"
            className="text-xs opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ) : null}

      {/* VIEW 1: BANKING CRAFT OVERVIEW (Monobank + Tally) */}
      {view === 'overview' && (
        <div className="space-y-6">
          {/* Pending CRM Payouts Banner (only shown if there are real unconfirmed payouts) */}
          <CrmPayouts
            payouts={crmPayouts ?? null}
            accounts={activeAccounts}
            categories={incomeCategories}
            bannerOnly
          />

          {/* Asymmetric Top Row 7/5: Obsidian Banking Hero + Vibrant Income/Expense Plaques & Cashflow Pulse */}
          <section className="grid gap-4 lg:grid-cols-12">
            {/* 1. Monolithic Obsidian-Cobalt Banking Hero Card (7/12) */}
            <article
              className={`${ui.dreamCard} lg:col-span-7`}
              style={{
                background: 'linear-gradient(148deg, #141720 0%, #1C2744 55%, #233B73 100%)',
              }}
            >
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[13px] font-medium text-white/75">
                  <Wallet className="h-4 w-4 text-white/80" aria-hidden="true" />
                  <span>Усі доступні гроші</span>
                </div>
                <button
                  type="button"
                  onClick={() => setView('capital')}
                  className="text-[12.5px] font-medium text-white/70 transition-colors hover:text-white"
                >
                  Рахунки →
                </button>
              </div>

              <div className="relative z-10 my-4">
                <MoneyDisplay minor={summary.liquid_minor} size="hero" className="text-white" />

                <div className="mt-3 flex flex-wrap items-center gap-2.5">
                  <div className="inline-flex items-center gap-2 rounded-[12px] bg-white/[0.11] px-3 py-1.5 text-[12.5px] text-white/90 tabular-nums">
                    <span className="text-white/65">Вільно до платежів</span>
                    <strong className="font-semibold text-white whitespace-nowrap">
                      {formatMinor(freeMinor)}
                    </strong>
                  </div>
                  {guideline && (
                    <div className="inline-flex items-center gap-1.5 rounded-[12px] bg-white/[0.08] px-3 py-1.5 text-[12.5px] text-white/85 tabular-nums">
                      <span className="text-white/65">Орієнтир</span>
                      <strong className="font-semibold text-white whitespace-nowrap">
                        {formatMinor(guideline.perDayMinor)} / день
                      </strong>
                    </div>
                  )}
                  {forecast.planned_expense_minor > 0 && (
                    <div className="inline-flex items-center gap-1.5 rounded-[12px] bg-white/[0.08] px-3 py-1.5 text-[12.5px] text-white/85 tabular-nums">
                      <span className="text-white/65">Попереду в місяці</span>
                      <strong className="font-semibold text-[#FFDF91] whitespace-nowrap">
                        −{formatMinor(forecast.planned_expense_minor)}
                      </strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Horizontal live accounts strip + 3 tactile banking action buttons */}
              <div className="relative z-10 space-y-3 pt-1">
                {activeAccounts.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none]">
                    {activeAccounts.map((acc) => (
                      <button
                        key={acc.id}
                        type="button"
                        onClick={() => openAccountFeed(acc.id)}
                        className="flex shrink-0 items-center gap-2 rounded-[12px] bg-white/[0.10] px-3 py-2 text-left transition-colors hover:bg-white/[0.17]"
                      >
                        <CreditCard className="h-3.5 w-3.5 text-white/70" aria-hidden="true" />
                        <span className="text-[12.5px] font-medium text-white/85">{acc.name}</span>
                        <span className="text-[12.5px] font-semibold text-white tabular-nums whitespace-nowrap">
                          {formatMinor(acc.balance_minor)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => openQuickTx('expense')}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-white/[0.14] px-3 text-[13px] font-medium text-white transition-colors hover:bg-white/[0.22]"
                  >
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                    Витрата
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickTx('income')}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-white/[0.10] px-3 text-[13px] font-medium text-white/95 transition-colors hover:bg-white/[0.18]"
                  >
                    <ArrowDownLeft className="h-4 w-4" aria-hidden="true" />
                    Дохід
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickTx('transfer')}
                    className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-white/[0.10] px-3 text-[13px] font-medium text-white/95 transition-colors hover:bg-white/[0.18]"
                  >
                    <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
                    Переказ
                  </button>
                </div>
              </div>
            </article>

            {/* 2. Right Column (5/12): 2 Borderless Vibrant Plaques + Studio Debts/Cashflow Card */}
            <div className="flex flex-col gap-3.5 lg:col-span-5">
              <div className="grid grid-cols-2 gap-3">
                <article
                  className={`${ui.entityTile} flex flex-col justify-between gap-4`}
                  style={{ '--tile-bg': '#C9F0C4' } as React.CSSProperties}
                >
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/60 px-2.5 py-0.5 text-[11.5px] font-medium text-[#141518]">
                    <ArrowDownLeft className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
                    Дохід
                  </span>
                  <div>
                    <MoneyDisplay minor={summary.income_minor} size="card" className="text-[#141518]" />
                    <p className="mt-1 text-[12px] text-[#2B4A2D]">
                      Сальдо{' '}
                      <strong className="font-semibold">
                        {summary.net_cashflow_minor > 0 ? '+' : ''}
                        {formatMinor(summary.net_cashflow_minor)}
                      </strong>
                    </p>
                  </div>
                </article>

                <article
                  className={`${ui.entityTile} flex flex-col justify-between gap-4`}
                  style={{ '--tile-bg': '#FFD6C4' } as React.CSSProperties}
                >
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/60 px-2.5 py-0.5 text-[11.5px] font-medium text-[#141518]">
                    <ArrowUpRight className="h-3.5 w-3.5 text-[#B5451B]" aria-hidden="true" />
                    Витрати
                  </span>
                  <div>
                    <MoneyDisplay minor={summary.expense_minor} size="card" className="text-[#141518]" />
                    <div className="mt-1.5 space-y-1">
                      <p className="text-[12px] text-[#583425] tabular-nums">
                        {summary.budget_planned_minor > 0
                          ? `${budgetPct}% від плану ${formatMinor(summary.budget_planned_minor)}`
                          : 'План місяця ще не задано'}
                      </p>
                      {summary.budget_planned_minor > 0 && <DotRail percent={budgetPct} />}
                    </div>
                  </div>
                </article>
              </div>

              {/* Studio Card: Live Debts Bridge + 6-Month Spark */}
              <div className={`${ui.studioTile} flex flex-1 flex-col justify-between gap-3`}>
                <div className="flex items-center justify-between gap-2">
                  <Link
                    href="/life/debts"
                    className="group flex min-w-0 flex-1 items-center gap-3"
                  >
                    <span
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px]"
                      style={{ backgroundColor: '#DFD4FF', color: '#5B3CC4' }}
                    >
                      <Landmark className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold text-[#141518] group-hover:opacity-75">
                        {openDebtsCount > 0 ? `Активні борги · ${openDebtsCount}` : 'Борги закрито'}
                      </div>
                      <div className="text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
                        {openDebtsCount > 0
                          ? `Залишок ${formatMinor(totalDebtOweMinor)} · стратегія погашення →`
                          : 'Відкрити кабінет боргів →'}
                      </div>
                    </div>
                  </Link>
                </div>

                {analyticsByMonth.length > 0 && (
                  <div className="border-t border-[var(--life-separator)]/70 pt-3">
                    <CashflowBarChart items={analyticsByMonth} compact />
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Premature Future Transactions Banner (occurred_on > today) */}
          {futureTransactions.length > 0 && (
            <section
              className={ui.entityTile}
              style={{ '--tile-bg': '#FFDF91' } as React.CSSProperties}
              aria-label="Заплановані наперед операції"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-[#141518]">
                    Проведені наперед операції · {futureTransactions.length}
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-[#53401A]">
                    Ці записи мають майбутню дату (після сьогодні), тому вони не враховуються в поточному балансі й фактичних витратах. Можеш повернути їх у регулярні платежі в 1 клік:
                  </p>
                </div>
              </div>

              <ul className="mt-3 space-y-2">
                {futureTransactions.map((tx) => {
                  const catName = tx.category_id ? categoryById.get(tx.category_id)?.name : null;
                  const accName = accountById.get(tx.account_id)?.name ?? 'Рахунок';
                  const daysAhead = daysUntilIso(today, tx.occurred_on);
                  return (
                    <li
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[16px] bg-white/75 px-3.5 py-2.5 text-[13px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[#141518]">
                          {catName ?? (tx.kind === 'income' ? 'Дохід' : 'Витрата')}
                          {tx.note ? ` · ${tx.note}` : ''}
                        </div>
                        <div className="text-[12px] text-[#53401A] tabular-nums">
                          {tx.occurred_on.split('-').reverse().join('.')} (через {daysAhead} дн.) · {accName} ·{' '}
                          <strong className="text-[#141518]">
                            {tx.kind === 'income' ? '+' : '−'}
                            {formatMinor(tx.amount_minor)}
                          </strong>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={pendingAction}
                        onClick={() => {
                          runFinanceAction(async () => {
                            const fd = new FormData();
                            fd.set('id', tx.id);
                            return revertPrematureTxAction(fd);
                          });
                        }}
                        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#141518] px-3.5 text-[12px] font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {tx.recurring_id ? 'Повернути в регулярні' : 'Скасувати'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {/* Main Workspace Split 7/5: Monobank Transaction Feed + Category Donut & Upcoming Recurring */}
          <section className="grid gap-6 lg:grid-cols-12">
            <div className={`${ui.studioTile} lg:col-span-7`}>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Останні операції
                </h2>
                <button
                  type="button"
                  onClick={() => setView('feed')}
                  className="text-[12.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
                >
                  Уся виписка →
                </button>
              </div>

              <BankingFeed
                transactions={transactions}
                accounts={accounts}
                categories={categories}
                paymentIds={paymentIds}
                today={today}
                compact
                onOpenQuickAdd={() => openQuickTx('expense')}
                onShowAll={() => setView('feed')}
              />
            </div>

            <div className="space-y-4 lg:col-span-5">
              <article className={ui.studioTile}>
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                    Куди йдуть гроші
                  </h2>
                  <button
                    type="button"
                    onClick={() => setView('analytics')}
                    className="text-[12.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
                  >
                    Детальніше →
                  </button>
                </div>
                <CategoryDonutChart
                  items={analyticsByCategory}
                  compact
                  onSelectCategory={openCategoryFeed}
                />
              </article>

              <article className={ui.studioTile}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                    Найближчі регулярні
                  </h2>
                  <button
                    type="button"
                    onClick={() => setDrawer({ type: 'recurring' })}
                    className="text-[12.5px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
                  >
                    + Додати
                  </button>
                </div>

                {forecast.occurrences.length === 0 ? (
                  <p className="text-[13px] text-[var(--life-text-muted)]">
                    На цей місяць регулярних платежів не заплановано.
                  </p>
                ) : (
                  <div className="space-y-2">
                    <ul className="divide-y divide-[var(--life-separator)]/70">
                      {(showAllRecurring ? forecast.occurrences : forecast.occurrences.slice(0, 6)).map((occ) => {
                        const catName = categoryById.get(occ.category_id)?.name;
                        const accName = accountById.get(occ.account_id)?.name;
                        const tpl = recurringById.get(occ.recurring_id);
                        const isNextDue = Boolean(tpl && tpl.next_occurrence === occ.occurrence_date);
                        const isDueNow = occ.occurrence_date <= today;
                        const daysAhead = daysUntilIso(today, occ.occurrence_date);
                        const canConfirm = isDueNow && isNextDue;
                        const canConfirmEarly = !isDueNow && isNextDue && daysAhead > 0 && daysAhead <= 7;
                        const label = occ.note?.trim()
                          ? catName && occ.note.trim().toLowerCase() !== catName.toLowerCase()
                            ? `${catName} · ${occ.note.trim()}`
                            : occ.note.trim()
                          : catName || 'Регулярний платіж';

                        return (
                          <li
                            key={`${occ.recurring_id}-${occ.occurrence_date}`}
                            className="flex items-center justify-between gap-3 py-2.5 first:pt-0.5 last:pb-0.5"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[13.5px] font-medium text-[#141518]">
                                {label}
                              </div>
                              <div className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                                {occ.occurrence_date.split('-').reverse().join('.')}
                                {accName ? ` · ${accName}` : ''} ·{' '}
                                <strong className={occ.kind === 'income' ? 'text-[#007650]' : 'text-[#141518]'}>
                                  {occ.kind === 'income' ? '+' : '−'}
                                  {formatMinor(occ.amount_minor)}
                                </strong>
                              </div>
                            </div>
                            {canConfirm ? (
                              <button
                                type="button"
                                disabled={pendingAction}
                                onClick={() => {
                                  runFinanceAction(async () => {
                                    const fd = new FormData();
                                    fd.set('recurring_id', occ.recurring_id);
                                    fd.set('occurrence_date', occ.occurrence_date);
                                    return confirmRecurringAction(fd);
                                  });
                                }}
                                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-[#141518] px-3 text-[12px] font-medium text-[#FCFCFA] hover:bg-[#23252a] transition-colors"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Провести
                              </button>
                            ) : canConfirmEarly ? (
                              <button
                                type="button"
                                disabled={pendingAction}
                                onClick={() => {
                                  runFinanceAction(async () => {
                                    const fd = new FormData();
                                    fd.set('recurring_id', occ.recurring_id);
                                    fd.set('occurrence_date', occ.occurrence_date);
                                    fd.set('early_today', 'true');
                                    return confirmRecurringAction(fd);
                                  });
                                }}
                                title={`Провести сьогодні (${today.split('-').reverse().join('.')}) замість ${occ.occurrence_date.split('-').reverse().join('.')}`}
                                className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[11.5px] font-medium text-[#141518] hover:bg-[#C8DFFE] transition-colors"
                              >
                                Провести сьогодні
                              </button>
                            ) : (
                              <span className="shrink-0 rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--life-text-muted)] tabular-nums">
                                {daysAhead > 0 ? `через ${daysAhead} дн.` : 'За графіком'}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {forecast.occurrences.length > 6 ? (
                      <button
                        type="button"
                        onClick={() => setShowAllRecurring((v) => !v)}
                        className="w-full rounded-[12px] bg-[var(--life-surface-subtle)] py-2 text-[12.5px] font-medium text-[#141518] hover:bg-[var(--life-surface-muted)]"
                      >
                        {showAllRecurring
                          ? 'Згорнути список'
                          : `Показати всі (${forecast.occurrences.length})`}
                      </button>
                    ) : null}
                  </div>
                )}
              </article>
            </div>
          </section>
        </div>
      )}

      {/* VIEW 2: FULL MONOBANK-STYLE BANKING FEED */}
      {view === 'feed' && (
        <section className={ui.studioTile}>
          <BankingFeed
            key={`${feedAccountFilter}-${feedCategoryFilter}`}
            transactions={transactions}
            accounts={accounts}
            categories={categories}
            paymentIds={paymentIds}
            today={today}
            initialAccountFilter={feedAccountFilter}
            initialCategoryFilter={feedCategoryFilter}
            onOpenQuickAdd={() => openQuickTx('expense')}
          />
        </section>
      )}

      {/* VIEW 3: UNIFIED BUDGET & RESERVES */}
      {view === 'budget' && (
        <div className="space-y-6">
          {/* Top 3-tone Budget Summary */}
          <section className="grid gap-4 md:grid-cols-12">
            <article
              className={`${ui.dreamCard} md:col-span-5`}
              style={{ background: 'linear-gradient(148deg, #141720 0%, #1C2744 55%, #233B73 100%)' }}
            >
              <div className="relative z-10 text-[13px] font-medium text-white/75">
                Вільно до найближчих платежів
              </div>
              <div className="relative z-10 my-3">
                <MoneyDisplay minor={freeMinor} size="hero" className="text-white" />
              </div>
              <div className="relative z-10 flex flex-wrap gap-3 text-[12.5px] text-white/80 tabular-nums">
                {guideline && (
                  <span>
                    Денний орієнтир: <strong className="text-white">{formatMinor(guideline.perDayMinor)}</strong> ({guideline.daysLeft} дн.)
                  </span>
                )}
              </div>
            </article>

            <div className="grid grid-cols-2 gap-3.5 md:col-span-7">
              <article
                className={`${ui.entityTile} flex flex-col justify-between gap-4`}
                style={{ '--tile-bg': '#C8DFFE' } as React.CSSProperties}
              >
                <span className="inline-flex w-fit rounded-full bg-white/60 px-2.5 py-0.5 text-[12px] font-medium text-[#141518]">
                  План місяця
                </span>
                <div>
                  <MoneyDisplay minor={budget.total_planned_minor} size="card" className="text-[#141518]" />
                  <p className="mt-1 text-[12.5px] text-[#324259] tabular-nums">
                    Витрачено {formatMinor(budget.total_spent_minor)} ({budgetPct}%)
                  </p>
                </div>
                <DotRail percent={budgetPct} />
              </article>

              <article
                className={`${ui.entityTile} flex flex-col justify-between gap-4`}
                style={{
                  '--tile-bg': budget.total_remaining_minor >= 0 ? '#C9F0C4' : '#FFD6C4',
                } as React.CSSProperties}
              >
                <span className="inline-flex w-fit rounded-full bg-white/60 px-2.5 py-0.5 text-[12px] font-medium text-[#141518]">
                  {budget.total_remaining_minor >= 0 ? 'Залишок ліміту' : 'Перевитрата плану'}
                </span>
                <div>
                  <MoneyDisplay minor={budget.total_remaining_minor} size="card" className="text-[#141518]" />
                  <p className="mt-1 text-[12.5px] text-[#2B4A2D] tabular-nums">
                    Прогноз кінця місяця: {formatMinor(forecast.forecast_end_balance_minor)}
                  </p>
                </div>
              </article>
            </div>
          </section>

          {/* Category Budget Limits (Click any line to set limit in DrawerSheet) */}
          <section className={ui.studioTile}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Ліміти по категоріях · {formatUkMonthLabel(month)}
                </h2>
                <p className="text-[12.5px] text-[var(--life-text-muted)]">
                  Натисни на будь-яку категорію, щоб задати чи змінити місячний ліміт.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'category' })}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[13px] font-medium text-[#141518] hover:bg-[var(--life-surface-muted)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Категорія
                </button>
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'recurring' })}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[13px] font-medium text-[#141518] hover:bg-[var(--life-surface-muted)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Регулярний платіж
                </button>
              </div>
            </div>

            {budget.lines.length === 0 ? (
              <p className="text-sm text-[var(--life-text-muted)]">Немає категорій витрат.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {budget.lines.map((line) => {
                  const pct = line.percent ?? (line.spent_minor > 0 ? 100 : 0);
                  const over = line.planned_minor > 0 && line.spent_minor > line.planned_minor;
                  return (
                    <button
                      key={line.category_id}
                      type="button"
                      onClick={() => setDrawer({ type: 'budget_line', line })}
                      className="rounded-[18px] bg-[var(--life-surface-subtle)] p-4 text-left transition-colors hover:bg-[var(--life-surface-muted)]"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[14px] font-semibold text-[#141518]">
                          {line.category_name}
                        </span>
                        <span
                          className={`shrink-0 text-[12px] font-semibold tabular-nums ${
                            over ? 'text-[#B62539]' : 'text-[var(--life-text-muted)]'
                          }`}
                        >
                          {line.planned_minor > 0 ? `${Math.round(pct)}%` : 'Без ліміту'}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-baseline justify-between gap-2 text-[13px] tabular-nums">
                        <strong className="text-[#141518]">{formatMinor(line.spent_minor)}</strong>
                        <span className="text-[12px] text-[var(--life-text-muted)]">
                          {line.planned_minor > 0 ? `з ${formatMinor(line.planned_minor)}` : 'Задати план →'}
                        </span>
                      </div>
                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.08]">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.min(100, Math.max(0, pct))}%`,
                            backgroundColor: over ? '#B62539' : '#141518',
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recurring Templates List */}
          {recurring.length > 0 && (
            <section className={ui.studioTile}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Активні регулярні шаблони ({recurring.length})
                </h2>
              </div>
              <div className="divide-y divide-[var(--life-separator)]/70">
                {recurring.map((r) => {
                  const catName = categoryById.get(r.category_id)?.name;
                  const accName = accountById.get(r.account_id)?.name;
                  const freqLabel =
                    r.freq === 'weekly'
                      ? 'Щотижня'
                      : r.freq === 'yearly'
                        ? 'Щороку'
                        : 'Щомісяця';
                  const title = r.note?.trim()
                    ? catName && r.note.trim().toLowerCase() !== catName.toLowerCase()
                      ? `${catName} · ${r.note.trim()}`
                      : r.note.trim()
                    : catName || 'Регулярний платіж';

                  return (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-[13.5px]">
                      <div className="min-w-0">
                        <div className="font-medium text-[#141518]">{title}</div>
                        <div className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                          {freqLabel}
                          {accName ? ` · ${accName}` : ''} · наступний{' '}
                          {r.next_occurrence.split('-').reverse().join('.')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <strong className={r.kind === 'income' ? 'text-[#007650]' : 'text-[#141518]'}>
                          {r.kind === 'income' ? '+' : '−'}
                          {formatMinor(r.amount_minor)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => setDrawer({ type: 'edit_recurring', recurring: r })}
                          aria-label={`Редагувати регулярний шаблон ${title}`}
                          className="grid h-9 w-9 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-[var(--life-surface-subtle)] hover:text-[#141518]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        {confirmDeleteKey === `rec:${r.id}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={pendingAction}
                              onClick={() => {
                                runFinanceAction(async () => {
                                  const fd = new FormData();
                                  fd.set('id', r.id);
                                  return deleteRecurringAction(fd);
                                });
                              }}
                              className="min-h-8 rounded-full bg-[var(--life-error)] px-2.5 text-[11.5px] font-semibold text-white"
                            >
                              Видалити
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] font-medium text-[#141518]"
                            >
                              Ні
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(`rec:${r.id}`)}
                            aria-label="Видалити регулярний шаблон"
                            className="grid h-9 w-9 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-[var(--life-error-tint)] hover:text-[var(--life-error)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {budgetPlan && <BudgetPlan plan={budgetPlan} today={today} />}
        </div>
      )}

      {/* VIEW 4: REAL SVG ANALYTICS CHARTS */}
      {view === 'analytics' && (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-12">
            <article className={`${ui.studioTile} lg:col-span-6`}>
              <div className="mb-4">
                <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Куди пішли гроші за {formatUkMonthLabel(month)}?
                </h2>
                <p className="text-[12.5px] text-[var(--life-text-muted)]">
                  Натисни на сектор або рядок, щоб відкрити операції цієї категорії у виписці.
                </p>
              </div>
              <CategoryDonutChart items={analyticsByCategory} onSelectCategory={openCategoryFeed} />
            </article>

            <article className={`${ui.studioTile} lg:col-span-6`}>
              <div className="mb-4">
                <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Чи залишається чистий плюс за 6 місяців?
                </h2>
                <p className="text-[12.5px] text-[var(--life-text-muted)]">
                  Натисни на будь-який місяць, щоб побачити його точні доходи, витрати й сальдо.
                </p>
              </div>
              <CashflowBarChart items={analyticsByMonth} />
            </article>
          </div>

          <article className={ui.studioTile}>
            <div className="mb-4">
              <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                Як змінюється мій чистий капітал?
              </h2>
              <p className="text-[12.5px] text-[var(--life-text-muted)]">
                Гроші на рахунках + оцінка майна + позичене іншим − мої борги.
              </p>
            </div>
            <NetWorthAreaChart series={netWorth.series} />
          </article>
        </div>
      )}

      {/* VIEW 5: ACCOUNTS, CATEGORIES, SINKING FUNDS, ASSETS & CRM PAYOUTS */}
      {view === 'capital' && (
        <div className="space-y-6">
          <CrmPayouts
            payouts={crmPayouts ?? null}
            accounts={activeAccounts}
            categories={incomeCategories}
          />

          {/* Accounts */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                Рахунки та готівка ({activeAccounts.length})
              </h2>
              <button
                type="button"
                onClick={() => setDrawer({ type: 'account' })}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[13px] font-medium text-[#141518]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Новий рахунок
              </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {activeAccounts.map((acc) => (
                <article key={acc.id} className={ui.studioTile}>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => openAccountFeed(acc.id)}
                      className="text-left"
                    >
                      <span className="text-[12px] font-medium text-[var(--life-text-muted)]">
                        {ACCOUNT_TYPE_LABEL[acc.type]}
                      </span>
                      <h3 className="text-[16px] font-semibold text-[#141518] hover:opacity-75">
                        {acc.name}
                      </h3>
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Редагувати рахунок ${acc.name}`}
                        onClick={() => setDrawer({ type: 'edit_account', account: acc })}
                        className="grid h-8 w-8 place-items-center rounded-full text-[var(--life-text-subtle)] hover:bg-[var(--life-surface-subtle)] hover:text-[#141518]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          runFinanceAction(async () => {
                            const fd = new FormData();
                            fd.set('id', acc.id);
                            fd.set('archived', 'true');
                            return archiveAccountAction(fd);
                          });
                        }}
                        className="text-[12px] text-[var(--life-text-subtle)] hover:text-[#141518]"
                      >
                        В архів
                      </button>
                    </div>
                  </div>
                  <div className="mt-3">
                    <MoneyDisplay minor={acc.balance_minor} size="card" className="text-[#141518]" />
                  </div>
                  {acc.type === 'cash' && (
                    <ReconcileCash
                      accountId={acc.id}
                      balance={acc.balance_minor}
                      review={() => openAccountFeed(acc.id)}
                    />
                  )}
                </article>
              ))}
            </div>

            {archivedAccounts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[var(--life-text-muted)]">
                <span>Архівні:</span>
                {archivedAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => {
                      runFinanceAction(async () => {
                        const fd = new FormData();
                        fd.set('id', acc.id);
                        fd.set('archived', 'false');
                        return archiveAccountAction(fd);
                      });
                    }}
                    className="rounded-full bg-[var(--life-surface-subtle)] px-3 py-1 hover:text-[#141518]"
                  >
                    {acc.name} ({formatMinor(acc.balance_minor)}) · відновити
                  </button>
                ))}
              </div>
            )}
          </section>

          {/* Sinking Funds (Savings Goals) + Assets */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className={ui.studioTile}>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Скарбнички та резерви ({funds.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'fund' })}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Створити
                </button>
              </div>

              {funds.length === 0 ? (
                <p className="text-[13px] text-[var(--life-text-muted)]">
                  Додай цільову скарбничку (подушка, ТО авто, техніка) для поступового накопичення.
                </p>
              ) : (
                <div className="space-y-3">
                  {funds.map((fund) => (
                    <div
                      key={fund.id}
                      className="rounded-[18px] bg-[#C8DFFE]/65 p-4 text-[#141518]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[15px] font-semibold">{fund.name}</div>
                          <div className="mt-0.5 text-[12.5px] text-[#324259] tabular-nums">
                            {formatMinor(fund.saved_minor)} із {formatMinor(fund.target_minor)} ({Math.round(fund.percent)}%)
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDrawer({ type: 'fund_add', fund })}
                            className="min-h-8 rounded-full bg-white/80 px-3 text-[12px] font-semibold text-[#141518] hover:bg-white"
                          >
                            + Внесок
                          </button>
                          {confirmDeleteKey === `fund:${fund.id}` ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={pendingAction}
                                onClick={() => {
                                  runFinanceAction(async () => {
                                    const fd = new FormData();
                                    fd.set('id', fund.id);
                                    return deleteSinkingFundAction(fd);
                                  });
                                }}
                                className="min-h-8 rounded-full bg-[var(--life-error)] px-2.5 text-[11.5px] font-semibold text-white"
                              >
                                Видалити
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteKey(null)}
                                className="min-h-8 rounded-full bg-white/85 px-2.5 text-[11.5px] font-medium text-[#141518]"
                              >
                                Ні
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              aria-label={`Видалити скарбничку ${fund.name}`}
                              onClick={() => setConfirmDeleteKey(`fund:${fund.id}`)}
                              className="grid h-9 w-9 place-items-center rounded-full text-[#324259] hover:bg-white/60 hover:text-[#B62539]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="mt-3">
                        <DotRail percent={fund.percent} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className={ui.studioTile}>
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                  Майно й активи ({assets.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setDrawer({ type: 'asset' })}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Додати актив
                </button>
              </div>

              {assets.length === 0 ? (
                <p className="text-[13px] text-[var(--life-text-muted)]">
                  Тут враховується оцінка авто, техніки, депозитів чи нерухомості у твоєму чистому капіталі.
                </p>
              ) : (
                <div className="divide-y divide-[var(--life-separator)]/70">
                  {assets.map((asset) => (
                    <div key={asset.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <div className="truncate text-[14.5px] font-semibold text-[#141518]">
                          {asset.name}
                        </div>
                        <div className="text-[12px] text-[var(--life-text-muted)]">
                          {ASSET_TYPE_LABEL[asset.type]}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <strong className="text-[14.5px] font-semibold text-[#141518] whitespace-nowrap">
                          {formatMinor(asset.current_value_minor)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => setDrawer({ type: 'asset_val', asset })}
                          className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[12px] font-medium text-[#141518]"
                        >
                          Оцінити
                        </button>
                        {confirmDeleteKey === `asset:${asset.id}` ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={pendingAction}
                              onClick={() => {
                                runFinanceAction(async () => {
                                  const fd = new FormData();
                                  fd.set('id', asset.id);
                                  return deleteAssetAction(fd);
                                });
                              }}
                              className="min-h-8 rounded-full bg-[var(--life-error)] px-2.5 text-[11.5px] font-semibold text-white"
                            >
                              Видалити
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] font-medium text-[#141518]"
                            >
                              Ні
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Видалити актив ${asset.name}`}
                            onClick={() => setConfirmDeleteKey(`asset:${asset.id}`)}
                            className="grid h-9 w-9 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-[var(--life-error-tint)] hover:text-[var(--life-error)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>

          {/* Categories quick manager */}
          <section className={ui.studioTile}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                Категорії операцій
              </h2>
              <button
                type="button"
                onClick={() => setDrawer({ type: 'category' })}
                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Категорія
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories
                .filter((c) => !c.archived_at)
                .map((cat) => (
                  <span
                    key={cat.id}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-3 py-1.5 text-[12.5px] font-medium text-[#141518]"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: cat.kind === 'income' ? '#0A7A53' : '#141518' }}
                    />
                    {cat.is_system ? (
                      <span>{cat.name}</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDrawer({ type: 'edit_category', category: cat })}
                        className="hover:underline"
                        title="Перейменувати категорію"
                      >
                        {cat.name}
                      </button>
                    )}
                    {!cat.is_system && (
                      <button
                        type="button"
                        aria-label={`Архівувати ${cat.name}`}
                        onClick={() => {
                          runFinanceAction(async () => {
                            const fd = new FormData();
                            fd.set('id', cat.id);
                            fd.set('archived', 'true');
                            return archiveCategoryAction(fd);
                          });
                        }}
                        className="ml-0.5 text-[var(--life-text-subtle)] hover:text-[#B62539]"
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
            </div>
            {categories.some((c) => Boolean(c.archived_at)) ? (
              <div className="mt-3 space-y-1.5 border-t border-[var(--life-separator)] pt-3">
                <p className="text-[11.5px] font-medium text-[var(--life-text-muted)]">
                  В архіві (натисни, щоб повернути у вибір категорій)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {categories
                    .filter((c) => Boolean(c.archived_at))
                    .map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        disabled={pendingAction}
                        onClick={() => {
                          runFinanceAction(async () => {
                            const fd = new FormData();
                            fd.set('id', cat.id);
                            fd.set('archived', 'false');
                            return archiveCategoryAction(fd);
                          });
                        }}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)]/65 px-3 text-[12px] font-medium text-[var(--life-text-muted)] transition-colors hover:bg-[#C9F0C4] hover:text-[#141518] disabled:opacity-50"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        {cat.name}
                      </button>
                    ))}
                </div>
              </div>
            ) : null}
          </section>
        </div>
      )}

      {/* Quick Transaction Drawer (2–5s entry with explicit confirm) */}
      <QuickTransactionDrawer
        key={`${txInitialKind}-${txDrawerOpen ? 'open' : 'closed'}`}
        open={txDrawerOpen}
        onClose={() => setTxDrawerOpen(false)}
        ownerId={ownerId}
        initialKind={txInitialKind}
        today={today}
        accounts={accounts}
        categories={categories}
        transactions={transactions}
      />

      {/* Secondary Action Drawers (Account / Category / Recurring / Fund / Asset / Budget Line) */}
      <DrawerSheet
        open={Boolean(drawer)}
        onClose={() => setDrawer(null)}
        title={
          drawer?.type === 'account'
            ? 'Новий рахунок'
            : drawer?.type === 'edit_account'
              ? `Рахунок · ${drawer.account.name}`
              : drawer?.type === 'category'
                ? 'Нова категорія'
                : drawer?.type === 'edit_category'
                  ? `Категорія · ${drawer.category.name}`
                  : drawer?.type === 'recurring'
                    ? 'Новий регулярний платіж'
                    : drawer?.type === 'edit_recurring'
                      ? 'Редагувати регулярний платіж'
                      : drawer?.type === 'fund'
                        ? 'Нова скарбничка'
                        : drawer?.type === 'fund_add'
                          ? `Внесок · ${drawer.fund.name}`
                          : drawer?.type === 'asset'
                            ? 'Новий актив'
                            : drawer?.type === 'asset_val'
                              ? `Оцінка · ${drawer.asset.name}`
                              : drawer?.type === 'budget_line'
                                ? `Ліміт · ${drawer.line.category_name}`
                                : ''
        }
      >
        {drawer?.type === 'edit_account' && (
          <form key={drawer.account.id} action={editAccountFormAction} className="space-y-4">
            <input type="hidden" name="id" value={drawer.account.id} />
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Назва рахунку</span>
              <input
                name="name"
                required
                defaultValue={drawer.account.name}
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Тип</span>
                <select
                  name="type"
                  defaultValue={drawer.account.type}
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
                >
                  <option value="card">Картка</option>
                  <option value="cash">Готівка</option>
                  <option value="bank">Банківський рахунок</option>
                  <option value="savings">Скарбничка</option>
                </select>
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Початковий баланс, ₴</span>
                <input
                  name="opening_balance"
                  inputMode="decimal"
                  defaultValue={(drawer.account.opening_balance_minor / 100).toFixed(2).replace('.', ',')}
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] font-semibold text-[#141518] tabular-nums"
                />
              </label>
            </div>
            {editAccountState.error && (
              <p role="alert" className="text-[13px] text-[var(--life-error)]">{editAccountState.error}</p>
            )}
            <button
              type="submit"
              disabled={editAccountPending}
              className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]"
            >
              {editAccountPending ? 'Зберігаю…' : 'Зберегти рахунок'}
            </button>
          </form>
        )}

        {drawer?.type === 'edit_category' && (
          <form key={drawer.category.id} action={editCategoryFormAction} className="space-y-4">
            <input type="hidden" name="id" value={drawer.category.id} />
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Назва категорії</span>
              <input
                name="name"
                required
                defaultValue={drawer.category.name}
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
              />
            </label>
            {editCategoryState.error && (
              <p role="alert" className="text-[13px] text-[var(--life-error)]">{editCategoryState.error}</p>
            )}
            <button
              type="submit"
              disabled={editCategoryPending}
              className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]"
            >
              {editCategoryPending ? 'Зберігаю…' : 'Зберегти назву'}
            </button>
          </form>
        )}

        {drawer?.type === 'edit_recurring' && (
          <form key={drawer.recurring.id} action={editRecurringFormAction} className="space-y-4">
            <input type="hidden" name="id" value={drawer.recurring.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Сума, ₴</span>
                <input
                  name="amount"
                  required
                  inputMode="decimal"
                  defaultValue={(drawer.recurring.amount_minor / 100).toFixed(2).replace('.', ',')}
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[15px] font-semibold text-[#141518] tabular-nums"
                />
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Рахунок</span>
                <select
                  name="account_id"
                  required
                  defaultValue={drawer.recurring.account_id}
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
                >
                  {accounts
                    .filter((a) => !a.archived_at || a.id === drawer.recurring.account_id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}{a.archived_at ? ' (архів)' : ''}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Категорія</span>
              <select
                name="category_id"
                required
                defaultValue={drawer.recurring.category_id}
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
              >
                {categories
                  .filter(
                    (c) =>
                      c.kind === drawer.recurring.kind &&
                      !c.is_system &&
                      (!c.archived_at || c.id === drawer.recurring.category_id),
                  )
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}{c.archived_at ? ' (архів)' : ''}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Назва / коментар</span>
              <input
                name="note"
                required
                defaultValue={drawer.recurring.note ?? ''}
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Періодичність</span>
                <select
                  name="freq"
                  defaultValue={drawer.recurring.freq}
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
                >
                  <option value="monthly">Щомісяця</option>
                  <option value="weekly">Щотижня</option>
                  <option value="yearly">Щороку</option>
                </select>
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Наступна дата</span>
                <input
                  name="next_occurrence"
                  type="date"
                  required
                  defaultValue={drawer.recurring.next_occurrence}
                  className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] text-[#141518]"
                />
              </label>
            </div>
            {editRecurringState.error && (
              <p role="alert" className="text-[13px] text-[var(--life-error)]">{editRecurringState.error}</p>
            )}
            <button
              type="submit"
              disabled={editRecurringPending}
              className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]"
            >
              {editRecurringPending ? 'Зберігаю…' : 'Зберегти шаблон'}
            </button>
          </form>
        )}
        {drawer?.type === 'account' && (
          <form action={accountFormAction} className="space-y-4">
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Назва рахунку</span>
              <input name="name" required placeholder="Напр. Монобанк або Готівка" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Тип</span>
                <select name="type" defaultValue="card" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]">
                  <option value="card">Картка</option>
                  <option value="cash">Готівка</option>
                  <option value="bank">Банківський рахунок</option>
                  <option value="savings">Скарбничка</option>
                </select>
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Початковий баланс, ₴</span>
                <input name="opening_balance" inputMode="decimal" defaultValue="0" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] font-semibold text-[#141518] tabular-nums" />
              </label>
            </div>
            {accountState.error && <p role="alert" className="text-[13px] text-[var(--life-error)]">{accountState.error}</p>}
            <button type="submit" disabled={accountPending} className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]">
              {accountPending ? 'Додаю…' : 'Створити рахунок'}
            </button>
          </form>
        )}

        {drawer?.type === 'category' && (
          <form action={categoryFormAction} className="space-y-4">
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Назва категорії</span>
              <input name="name" required placeholder="Напр. Пальне або Продукти" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
            </label>
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Тип</span>
              <select name="kind" defaultValue="expense" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]">
                <option value="expense">Витрата</option>
                <option value="income">Дохід</option>
              </select>
            </label>
            {categoryState.error && <p role="alert" className="text-[13px] text-[var(--life-error)]">{categoryState.error}</p>}
            <button type="submit" disabled={categoryPending} className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]">
              {categoryPending ? 'Додаю…' : 'Додати категорію'}
            </button>
          </form>
        )}

        {drawer?.type === 'budget_line' && (
          <form key={drawer.line.category_id} action={budgetFormAction} className="space-y-4">
            <input type="hidden" name="category_id" value={drawer.line.category_id} />
            <input type="hidden" name="month" value={month} />
            <p className="text-[13.5px] text-[var(--life-text-muted)] tabular-nums">
              Уже витрачено в цьому місяці: <strong className="text-[#141518]">{formatMinor(drawer.line.spent_minor)}</strong>
            </p>
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Місячний ліміт, ₴ (0 — прибрати ліміт)</span>
              <input
                name="planned"
                required
                inputMode="decimal"
                defaultValue={drawer.line.planned_minor > 0 ? (drawer.line.planned_minor / 100).toFixed(2).replace('.', ',') : ''}
                placeholder="5000"
                className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[18px] font-bold text-[#141518] tabular-nums"
              />
            </label>
            {budgetState.error && <p role="alert" className="text-[13px] text-[var(--life-error)]">{budgetState.error}</p>}
            <button type="submit" disabled={budgetPending} className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]">
              {budgetPending ? 'Зберігаю…' : 'Зберегти ліміт'}
            </button>
          </form>
        )}

        {drawer?.type === 'recurring' && (
          <RecurringCreateForm
            ownerId={ownerId}
            today={today}
            accounts={activeAccounts}
            categories={categories}
            transactions={transactions}
            onSuccess={() => setDrawer(null)}
          />
        )}

        {drawer?.type === 'fund' && (
          <form action={fundFormAction} className="space-y-4">
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Назва цілі</span>
              <input name="name" required placeholder="Напр. Фінансова подушка" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Цільова сума, ₴</span>
                <input name="target" required inputMode="decimal" placeholder="50000" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[15px] font-semibold text-[#141518] tabular-nums" />
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Бажана дата</span>
                <input name="target_date" type="date" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
              </label>
            </div>
            {fundState.error && <p role="alert" className="text-[13px] text-[var(--life-error)]">{fundState.error}</p>}
            <button type="submit" disabled={fundPending} className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]">
              {fundPending ? 'Створюю…' : 'Створити скарбничку'}
            </button>
          </form>
        )}

        {drawer?.type === 'fund_add' && (
          <form key={drawer.fund.id} action={contribFormAction} className="space-y-4">
            <input type="hidden" name="fund_id" value={drawer.fund.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Сума внеску, ₴</span>
                <input name="amount" required inputMode="decimal" placeholder="1000" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[16px] font-semibold text-[#141518] tabular-nums" />
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Дата</span>
                <input name="occurred_on" type="date" required defaultValue={today} className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
              </label>
            </div>
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Коментар</span>
              <input name="note" placeholder="Необов’язково" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
            </label>
            {contribState.error && <p role="alert" className="text-[13px] text-[var(--life-error)]">{contribState.error}</p>}
            <button type="submit" disabled={contribPending} className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]">
              {contribPending ? 'Записую…' : 'Записати внесок'}
            </button>
          </form>
        )}

        {drawer?.type === 'asset' && (
          <form action={assetFormAction} className="space-y-4">
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Назва активу</span>
              <input name="name" required placeholder="Напр. Авто або депозит" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Тип</span>
                <select name="type" defaultValue="vehicle" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]">
                  <option value="vehicle">Авто</option>
                  <option value="property">Нерухомість</option>
                  <option value="investment">Інвестиції / депозит</option>
                  <option value="other">Інше</option>
                </select>
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Оцінка, ₴</span>
                <input name="value" required inputMode="decimal" placeholder="150000" className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[15px] font-semibold text-[#141518] tabular-nums" />
              </label>
            </div>
            <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
              <span>Дата оцінки</span>
              <input name="acquired_on" type="date" required defaultValue={today} className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
            </label>
            {assetState.error && <p role="alert" className="text-[13px] text-[var(--life-error)]">{assetState.error}</p>}
            <button type="submit" disabled={assetPending} className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]">
              {assetPending ? 'Додаю…' : 'Додати актив'}
            </button>
          </form>
        )}

        {drawer?.type === 'asset_val' && (
          <form key={drawer.asset.id} action={valuationFormAction} className="space-y-4">
            <input type="hidden" name="asset_id" value={drawer.asset.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Нова оцінка, ₴</span>
                <input name="value" required inputMode="decimal" defaultValue={(drawer.asset.current_value_minor / 100).toFixed(2).replace('.', ',')} className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[16px] font-semibold text-[#141518] tabular-nums" />
              </label>
              <label className="block space-y-1 text-[13px] font-medium text-[var(--life-text-muted)]">
                <span>Дата</span>
                <input name="valued_on" type="date" required defaultValue={today} className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]" />
              </label>
            </div>
            {valuationState.error && <p role="alert" className="text-[13px] text-[var(--life-error)]">{valuationState.error}</p>}
            <button type="submit" disabled={valuationPending} className="min-h-11 w-full rounded-full bg-[#141518] text-sm font-medium text-[#FCFCFA]">
              {valuationPending ? 'Оновлюю…' : 'Оновити оцінку'}
            </button>
          </form>
        )}
      </DrawerSheet>
    </div>
  );
}
