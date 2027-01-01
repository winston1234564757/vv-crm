import { addDaysIso, daysInMonth } from './recurrence';

export type AccountType = 'cash' | 'card' | 'bank' | 'savings';
export type CategoryKind = 'income' | 'expense';
export type TransactionKind = 'income' | 'expense' | 'transfer';
export type RecurringFreq = 'weekly' | 'monthly' | 'yearly';
export type AssetType = 'property' | 'investment' | 'vehicle' | 'other';

export type LifeAccountRow = {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  opening_balance_minor: number;
  corrections?: {occurred_on:string;correction_minor:number}[];
  color: string | null;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeCategoryRow = {
  id: string;
  user_id: string;
  name: string;
  kind: CategoryKind;
  color: string | null;
  is_system: boolean;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeTransactionRow = {
  crm_payout_id?: string | null;
  id: string;
  user_id: string;
  kind: TransactionKind;
  amount_minor: number;
  account_id: string;
  to_account_id: string | null;
  category_id: string | null;
  occurred_on: string;
  note: string | null;
  recurring_id: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeBudgetRow = {
  id: string;
  user_id: string;
  category_id: string;
  month: string; // YYYY-MM-01
  planned_minor: number;
  created_at: string;
  updated_at: string;
};

export type LifeRecurringRow = {
  id: string;
  user_id: string;
  kind: CategoryKind;
  amount_minor: number;
  account_id: string;
  category_id: string;
  note: string | null;
  freq: RecurringFreq;
  interval: number;
  anchor_date: string;
  next_occurrence: string;
  end_date: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeSinkingFundRow = {
  id: string;
  user_id: string;
  name: string;
  target_minor: number;
  target_date: string | null;
  color: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeFundContributionRow = {
  id: string;
  user_id: string;
  fund_id: string;
  amount_minor: number;
  occurred_on: string;
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeAssetRow = {
  id: string;
  user_id: string;
  name: string;
  type: AssetType;
  acquired_on: string;
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeAssetValuationRow = {
  id: string;
  user_id: string;
  asset_id: string;
  valued_on: string;
  value_minor: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export function toMonthStart(monthOrDate: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(monthOrDate.trim());
  if (!m) throw new Error(`Invalid month: ${monthOrDate}`);
  return `${m[1]}-${m[2]}-01`;
}

export function monthKey(dateOrMonth: string): string {
  return dateOrMonth.slice(0, 7);
}

export function addMonthsToMonthStart(monthStart: string, delta: number): string {
  const m = /^(\d{4})-(\d{2})/.exec(monthStart);
  if (!m) throw new Error(`Invalid monthStart: ${monthStart}`);
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + delta;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  return `${year}-${String(month).padStart(2, '0')}-01`;
}

export function monthEndDate(monthStart: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(monthStart);
  if (!m) throw new Error(`Invalid monthStart: ${monthStart}`);
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = daysInMonth(year, month);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function nextDayIso(isoDate: string): string {
  return addDaysIso(isoDate, 1);
}

export function prevDayIso(isoDate: string): string {
  return addDaysIso(isoDate, -1);
}

/**
 * Computes account balances as of `asOfDate` (inclusive, YYYY-MM-DD).
 * Archived accounts are included; soft-deleted accounts/transactions are ignored.
 */
export function computeAccountBalances(
  accounts: Pick<LifeAccountRow, 'id' | 'opening_balance_minor' | 'deleted_at' | 'corrections'>[],
  transactions: Pick<
    LifeTransactionRow,
    'kind' | 'amount_minor' | 'account_id' | 'to_account_id' | 'occurred_on' | 'deleted_at'
  >[],
  asOfDate?: string,
): Record<string, number> {
  const balances: Record<string, number> = {};
  for (const acc of accounts) {
    if (acc.deleted_at) continue;
    balances[acc.id] = Number(acc.opening_balance_minor);
    for(const row of acc.corrections??[]) {
      if(!asOfDate || row.occurred_on<=asOfDate) balances[acc.id]+=Number(row.correction_minor);
    }
  }
  for (const tx of transactions) {
    if (tx.deleted_at) continue;
    if (asOfDate && tx.occurred_on > asOfDate) continue;
    const amount = Number(tx.amount_minor);
    if (tx.kind === 'income') {
      if (tx.account_id in balances) balances[tx.account_id] += amount;
    } else if (tx.kind === 'expense') {
      if (tx.account_id in balances) balances[tx.account_id] -= amount;
    } else if (tx.kind === 'transfer') {
      if (tx.account_id in balances) balances[tx.account_id] -= amount;
      if (tx.to_account_id && tx.to_account_id in balances) balances[tx.to_account_id] += amount;
    }
  }
  return balances;
}

export type TransactionWithRunningBalance<
  T extends Pick<
    LifeTransactionRow,
    'id' | 'kind' | 'amount_minor' | 'account_id' | 'to_account_id' | 'occurred_on' | 'created_at' | 'deleted_at'
  > = LifeTransactionRow,
> = T & {
  account_balance_after_minor: number;
  to_account_balance_after_minor: number | null;
};

/**
 * Splits active (non-deleted) transactions into actual ledger (<= asOfDate)
 * and future-dated scheduled transactions (> asOfDate, ascending by date).
 */
export function partitionLedgerByDate<
  T extends Pick<LifeTransactionRow, 'occurred_on' | 'deleted_at'>,
>(transactions: readonly T[], asOfDate: string): { actual: T[]; future: T[] } {
  const actual: T[] = [];
  const future: T[] = [];
  for (const tx of transactions) {
    if (tx.deleted_at) continue;
    if (tx.occurred_on > asOfDate) future.push(tx);
    else actual.push(tx);
  }
  future.sort((a, b) => a.occurred_on.localeCompare(b.occurred_on));
  return { actual, future };
}

/**
 * Computes exact banking running balance after every non-deleted transaction.
 * Applies cash reconciliation corrections chronologically up to each transaction date,
 * calculates in integer minor units, and returns newest-first order matching banking UX.
 */
export function withRunningBalances<
  T extends Pick<
    LifeTransactionRow,
    'id' | 'kind' | 'amount_minor' | 'account_id' | 'to_account_id' | 'occurred_on' | 'created_at' | 'deleted_at'
  >,
>(
  accounts: Pick<LifeAccountRow, 'id' | 'opening_balance_minor' | 'deleted_at' | 'corrections'>[],
  transactions: T[],
): TransactionWithRunningBalance<T>[] {
  const balances: Record<string, number> = {};
  const correctionsByAcc = new Map<string, { occurred_on: string; correction_minor: number }[]>();
  const correctionCursor = new Map<string, number>();

  for (const acc of accounts) {
    if (acc.deleted_at) continue;
    balances[acc.id] = Number(acc.opening_balance_minor);
    const sorted = [...(acc.corrections ?? [])].sort((a, b) =>
      a.occurred_on < b.occurred_on ? -1 : a.occurred_on > b.occurred_on ? 1 : 0,
    );
    correctionsByAcc.set(acc.id, sorted);
    correctionCursor.set(acc.id, 0);
  }

  const applyCorrectionsUpTo = (accountId: string, occurredOn: string): void => {
    const list = correctionsByAcc.get(accountId);
    if (!list || !(accountId in balances)) return;
    let idx = correctionCursor.get(accountId) ?? 0;
    while (idx < list.length && list[idx].occurred_on <= occurredOn) {
      balances[accountId] += Number(list[idx].correction_minor);
      idx += 1;
    }
    correctionCursor.set(accountId, idx);
  };

  const activeSorted = transactions
    .filter((tx) => !tx.deleted_at)
    .sort((a, b) => {
      if (a.occurred_on !== b.occurred_on) return a.occurred_on < b.occurred_on ? -1 : 1;
      if (a.created_at !== b.created_at) return a.created_at < b.created_at ? -1 : 1;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });

  const chronological: TransactionWithRunningBalance<T>[] = activeSorted.map((tx) => {
    applyCorrectionsUpTo(tx.account_id, tx.occurred_on);
    if (tx.kind === 'transfer' && tx.to_account_id) {
      applyCorrectionsUpTo(tx.to_account_id, tx.occurred_on);
    }

    const amount = Number(tx.amount_minor);
    if (tx.kind === 'income') {
      if (tx.account_id in balances) balances[tx.account_id] += amount;
    } else if (tx.kind === 'expense') {
      if (tx.account_id in balances) balances[tx.account_id] -= amount;
    } else if (tx.kind === 'transfer') {
      if (tx.account_id in balances) balances[tx.account_id] -= amount;
      if (tx.to_account_id && tx.to_account_id in balances) {
        balances[tx.to_account_id] += amount;
      }
    }

    const accountAfter = tx.account_id in balances ? balances[tx.account_id] : 0;
    const toAfter =
      tx.kind === 'transfer' && tx.to_account_id && tx.to_account_id in balances
        ? balances[tx.to_account_id]
        : null;

    return {
      ...tx,
      account_balance_after_minor: accountAfter,
      to_account_balance_after_minor: toAfter,
    };
  });

  return chronological.reverse();
}

export function computeLiquidTotal(
  accounts: Pick<LifeAccountRow, 'id' | 'opening_balance_minor' | 'deleted_at'>[],
  transactions: Pick<
    LifeTransactionRow,
    'kind' | 'amount_minor' | 'account_id' | 'to_account_id' | 'occurred_on' | 'deleted_at'
  >[],
  asOfDate?: string,
): number {
  const map = computeAccountBalances(accounts, transactions, asOfDate);
  let total = 0;
  for (const val of Object.values(map)) total += val;
  return total;
}

export type BudgetLine = {
  category_id: string;
  category_name: string;
  color: string | null;
  is_system: boolean;
  archived: boolean;
  planned_minor: number;
  spent_minor: number;
  remaining_minor: number;
  percent: number | null;
};

/**
 * Budget plan vs fact for a given month (YYYY-MM or YYYY-MM-01).
 * Only `expense` categories are included; transfers and income are excluded.
 */
export function computeBudgetLines(
  categories: Pick<LifeCategoryRow, 'id' | 'name' | 'kind' | 'color' | 'is_system' | 'archived_at' | 'deleted_at'>[],
  budgets: Pick<LifeBudgetRow, 'category_id' | 'month' | 'planned_minor'>[],
  transactions: Pick<LifeTransactionRow, 'kind' | 'category_id' | 'amount_minor' | 'occurred_on' | 'deleted_at'>[],
  month: string,
  asOfDate?: string,
): { lines: BudgetLine[]; total_planned_minor: number; total_spent_minor: number; total_remaining_minor: number } {
  const start = toMonthStart(month);
  const endExclusive = addMonthsToMonthStart(start, 1);

  const plannedByCat: Record<string, number> = {};
  for (const b of budgets) {
    if (toMonthStart(b.month) === start) {
      plannedByCat[b.category_id] = Number(b.planned_minor);
    }
  }

  const spentByCat: Record<string, number> = {};
  for (const tx of transactions) {
    if (tx.deleted_at || tx.kind !== 'expense' || !tx.category_id) continue;
    if (asOfDate && tx.occurred_on > asOfDate) continue;
    if (tx.occurred_on >= start && tx.occurred_on < endExclusive) {
      spentByCat[tx.category_id] = (spentByCat[tx.category_id] ?? 0) + Number(tx.amount_minor);
    }
  }

  const lines: BudgetLine[] = [];
  let totalPlanned = 0;
  let totalSpent = 0;

  for (const cat of categories) {
    if (cat.deleted_at || cat.kind !== 'expense') continue;
    const planned = plannedByCat[cat.id] ?? 0;
    const spent = spentByCat[cat.id] ?? 0;
    // Skip archived categories with no plan and no spending in this month.
    if (cat.archived_at && planned === 0 && spent === 0) continue;
    const remaining = planned - spent;
    const percent = planned > 0 ? Math.round((spent / planned) * 1000) / 10 : null;
    lines.push({
      category_id: cat.id,
      category_name: cat.name,
      color: cat.color,
      is_system: cat.is_system,
      archived: cat.archived_at !== null,
      planned_minor: planned,
      spent_minor: spent,
      remaining_minor: remaining,
      percent,
    });
    totalPlanned += planned;
    totalSpent += spent;
  }

  return {
    lines,
    total_planned_minor: totalPlanned,
    total_spent_minor: totalSpent,
    total_remaining_minor: totalPlanned - totalSpent,
  };
}

/**
 * Next occurrence date for a recurring financial template.
 * Uses anchor_date for monthly/yearly day clamping (e.g. Jan 31 -> Feb 28 -> Mar 31).
 */
export function nextRecurringDate(
  currentOccurrence: string,
  anchorDate: string,
  freq: RecurringFreq,
  interval: number,
): string {
  if (freq === 'weekly') {
    return addDaysIso(currentOccurrence, 7 * interval);
  }
  const curMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(currentOccurrence);
  const ancMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(anchorDate);
  if (!curMatch || !ancMatch) throw new Error('Invalid ISO date in nextRecurringDate');

  const curYear = Number(curMatch[1]);
  const curMonth = Number(curMatch[2]);
  const ancMonth = Number(ancMatch[2]);
  const ancDay = Number(ancMatch[3]);

  if (freq === 'monthly') {
    const total = curYear * 12 + (curMonth - 1) + interval;
    const targetYear = Math.floor(total / 12);
    const targetMonth = (total % 12) + 1;
    const day = Math.min(ancDay, daysInMonth(targetYear, targetMonth));
    return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  const targetYear = curYear + interval;
  const targetMonth = ancMonth;
  const day = Math.min(ancDay, daysInMonth(targetYear, targetMonth));
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export type ForecastOccurrence = {
  recurring_id: string;
  kind: CategoryKind;
  amount_minor: number;
  account_id: string;
  category_id: string;
  note: string | null;
  occurrence_date: string;
  overdue: boolean;
};

/**
 * Cash-based forecast for `month` (YYYY-MM or YYYY-MM-01) from active recurring templates.
 * Missed occurrences before month start are included as overdue so mandatory payments don't vanish.
 */
export function computeCashForecast(
  accounts: Pick<LifeAccountRow, 'id' | 'opening_balance_minor' | 'deleted_at'>[],
  transactions: Pick<
    LifeTransactionRow,
    'kind' | 'amount_minor' | 'account_id' | 'to_account_id' | 'occurred_on' | 'deleted_at'
  >[],
  recurring: LifeRecurringRow[],
  month: string,
  today?: string,
): {
  month: string;
  starting_balance_minor: number;
  planned_income_minor: number;
  planned_expense_minor: number;
  forecast_end_balance_minor: number;
  occurrences: ForecastOccurrence[];
} {
  const start = toMonthStart(month);
  const end = monthEndDate(start);
  const isCurrentMonth = Boolean(today && today >= start && today <= end);
  const baseAsOf = isCurrentMonth && today ? today : prevDayIso(start);
  const startingBalance = computeLiquidTotal(accounts, transactions, baseAsOf);

  const occurrences: ForecastOccurrence[] = [];
  let incomeMinor = 0;
  let expenseMinor = 0;

  if (isCurrentMonth && today) {
    // Include any future-dated transactions already recorded inside (today, end] in planned totals.
    for (const tx of transactions) {
      if (tx.deleted_at || tx.kind === 'transfer') continue;
      if (tx.occurred_on > today && tx.occurred_on <= end) {
        if (tx.kind === 'income') incomeMinor += Number(tx.amount_minor);
        else expenseMinor += Number(tx.amount_minor);
      }
    }
  }

  for (const tpl of recurring) {
    if (tpl.deleted_at || !tpl.active) continue;
    let cursor = tpl.next_occurrence;
    let guard = 0;
    while (cursor <= end && guard < 1000) {
      if (tpl.end_date && cursor > tpl.end_date) break;
      const amount = Number(tpl.amount_minor);
      occurrences.push({
        recurring_id: tpl.id,
        kind: tpl.kind,
        amount_minor: amount,
        account_id: tpl.account_id,
        category_id: tpl.category_id,
        note: tpl.note,
        occurrence_date: cursor,
        overdue: today ? cursor < today : cursor < start,
      });
      if (tpl.kind === 'income') incomeMinor += amount;
      else expenseMinor += amount;
      const next = nextRecurringDate(cursor, tpl.anchor_date, tpl.freq, tpl.interval);
      if (next <= cursor) break;
      cursor = next;
      guard += 1;
    }
  }

  occurrences.sort((a, b) => a.occurrence_date.localeCompare(b.occurrence_date));

  return {
    month: monthKey(start),
    starting_balance_minor: startingBalance,
    planned_income_minor: incomeMinor,
    planned_expense_minor: expenseMinor,
    forecast_end_balance_minor: startingBalance + incomeMinor - expenseMinor,
    occurrences,
  };
}

export function computeFundProgressMinor(
  fundId: string,
  contributions: Pick<LifeFundContributionRow, 'fund_id' | 'amount_minor' | 'deleted_at'>[],
): number {
  let sum = 0;
  for (const c of contributions) {
    if (c.deleted_at || c.fund_id !== fundId) continue;
    sum += Number(c.amount_minor);
  }
  return sum;
}

export function computeAssetValueAsOf(
  assetId: string,
  valuations: Pick<LifeAssetValuationRow, 'asset_id' | 'valued_on' | 'value_minor' | 'created_at' | 'deleted_at'>[],
  asOfDate: string,
): number {
  let latest: (typeof valuations)[number] | null = null;
  for (const v of valuations) {
    if (v.deleted_at || v.asset_id !== assetId || v.valued_on > asOfDate) continue;
    if (
      !latest ||
      v.valued_on > latest.valued_on ||
      (v.valued_on === latest.valued_on && v.created_at > latest.created_at)
    ) {
      latest = v;
    }
  }
  return latest ? Number(latest.value_minor) : 0;
}

export type NetWorthPoint = {
  month: string; // YYYY-MM (or today date for current)
  liquid_minor: number;
  assets_minor: number;
  receivables_minor: number;
  debts_minor: number;
  net_minor: number;
};

export function computeNetWorthSnapshot(
  params: {
    accounts: Pick<LifeAccountRow, 'id' | 'opening_balance_minor' | 'deleted_at'>[];
    transactions: Pick<
      LifeTransactionRow,
      'kind' | 'amount_minor' | 'account_id' | 'to_account_id' | 'occurred_on' | 'deleted_at'
    >[];
    assets: Pick<LifeAssetRow, 'id' | 'acquired_on' | 'deleted_at'>[];
    valuations: Pick<LifeAssetValuationRow, 'asset_id' | 'valued_on' | 'value_minor' | 'created_at' | 'deleted_at'>[];
    debts: Array<{
      id: string;
      direction: 'owe' | 'owed_to_me';
      principal_minor: number;
      start_date: string;
      deleted_at: string | null;
    }>;
    debtPayments: Array<{
      principal_minor?: number;
      debt_id: string;
      amount_minor: number;
      paid_on: string;
      deleted_at: string | null;
    }>;
  },
  asOfDate: string,
  label: string,
): NetWorthPoint {
  const liquidMinor = computeLiquidTotal(params.accounts, params.transactions, asOfDate);

  let assetsMinor = 0;
  for (const asset of params.assets) {
    if (asset.deleted_at || asset.acquired_on > asOfDate) continue;
    assetsMinor += computeAssetValueAsOf(asset.id, params.valuations, asOfDate);
  }

  let debtsMinor = 0;
  let receivablesMinor = 0;
  for (const debt of params.debts) {
    if (debt.deleted_at || debt.start_date > asOfDate) continue;
    let paid = 0;
    for (const p of params.debtPayments) {
      if (p.deleted_at || p.debt_id !== debt.id || p.paid_on > asOfDate) continue;
      paid += Number(p.principal_minor ?? p.amount_minor);
    }
    const remaining = Math.max(0, Number(debt.principal_minor) - paid);
    if (debt.direction === 'owe') debtsMinor += remaining;
    else receivablesMinor += remaining;
  }

  return {
    month: label,
    liquid_minor: liquidMinor,
    assets_minor: assetsMinor,
    receivables_minor: receivablesMinor,
    debts_minor: debtsMinor,
    net_minor: liquidMinor + assetsMinor + receivablesMinor - debtsMinor,
  };
}

export function computeNetWorthSeries(
  params: Parameters<typeof computeNetWorthSnapshot>[0],
  today: string,
  months: number,
): { series: NetWorthPoint[]; current: NetWorthPoint } {
  const safeMonths = Math.max(1, Math.min(60, Math.floor(months)));
  const currentMonthStart = toMonthStart(today);
  const series: NetWorthPoint[] = [];
  for (let i = safeMonths - 1; i >= 0; i -= 1) {
    const ms = addMonthsToMonthStart(currentMonthStart, -i);
    const end = monthEndDate(ms);
    series.push(computeNetWorthSnapshot(params, end, monthKey(ms)));
  }
  const current = computeNetWorthSnapshot(params, today, today);
  return { series, current };
}

export type AnalyticsCategoryItem = {
  category_id: string;
  category_name: string;
  kind: CategoryKind;
  color: string | null;
  total_minor: number;
};

export type AnalyticsMonthItem = {
  month: string;
  income_minor: number;
  expense_minor: number;
  net_minor: number;
};

export function computeAnalyticsByCategory(
  categories: Pick<LifeCategoryRow, 'id' | 'name' | 'kind' | 'color' | 'deleted_at'>[],
  transactions: Pick<LifeTransactionRow, 'kind' | 'category_id' | 'amount_minor' | 'occurred_on' | 'deleted_at'>[],
  from: string,
  to: string,
): AnalyticsCategoryItem[] {
  const catMap = new Map(categories.filter((c) => !c.deleted_at).map((c) => [c.id, c]));
  const totals = new Map<string, number>();
  for (const tx of transactions) {
    if (tx.deleted_at || tx.kind === 'transfer' || !tx.category_id) continue;
    if (tx.occurred_on < from || tx.occurred_on > to) continue;
    totals.set(tx.category_id, (totals.get(tx.category_id) ?? 0) + Number(tx.amount_minor));
  }
  const items: AnalyticsCategoryItem[] = [];
  for (const [catId, total] of totals.entries()) {
    const cat = catMap.get(catId);
    if (!cat) continue;
    items.push({
      category_id: cat.id,
      category_name: cat.name,
      kind: cat.kind,
      color: cat.color,
      total_minor: total,
    });
  }
  return items.sort((a, b) => b.total_minor - a.total_minor);
}

export function computeAnalyticsByMonth(
  transactions: Pick<LifeTransactionRow, 'kind' | 'amount_minor' | 'occurred_on' | 'deleted_at'>[],
  from: string,
  to: string,
): AnalyticsMonthItem[] {
  const buckets = new Map<string, { income: number; expense: number }>();
  for (const tx of transactions) {
    if (tx.deleted_at || tx.kind === 'transfer') continue;
    if (tx.occurred_on < from || tx.occurred_on > to) continue;
    const mk = monthKey(tx.occurred_on);
    const cur = buckets.get(mk) ?? { income: 0, expense: 0 };
    if (tx.kind === 'income') cur.income += Number(tx.amount_minor);
    else cur.expense += Number(tx.amount_minor);
    buckets.set(mk, cur);
  }
  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      income_minor: v.income,
      expense_minor: v.expense,
      net_minor: v.income - v.expense,
    }));
}
