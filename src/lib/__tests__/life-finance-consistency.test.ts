import { describe, expect, it } from 'vitest';
import {
  computeAccountBalances,
  computeAnalyticsByCategory,
  computeBudgetLines,
  computeCashForecast,
  partitionLedgerByDate,
  withRunningBalances,
  type LifeAccountRow,
  type LifeRecurringRow,
  type LifeTransactionRow,
} from '@/lib/life/domain/finance';

function makeAccount(id: string, opening = 0): LifeAccountRow {
  return {
    id,
    user_id: 'u1',
    name: id,
    type: 'card',
    opening_balance_minor: opening,
    color: null,
    sort_order: 0,
    archived_at: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    deleted_at: null,
  };
}

function makeTx(overrides: Partial<LifeTransactionRow>): LifeTransactionRow {
  return {
    id: 'tx-1',
    user_id: 'u1',
    kind: 'expense',
    amount_minor: 200000,
    account_id: 'mono',
    to_account_id: null,
    category_id: 'cat-1',
    occurred_on: '2027-01-01',
    note: null,
    recurring_id: null,
    created_at: '2027-01-01T10:00:00Z',
    updated_at: '2027-01-01T10:00:00Z',
    deleted_at: null,
    crm_payout_id: null,
    ...overrides,
  };
}

describe('finance math consistency (fact <= today vs future scheduled)', () => {
  it('separates future-dated transactions from actual ledger so balances and running balances match 1:1', () => {
    const today = '2027-01-01';
    const accounts = [makeAccount('mono', 500000), makeAccount('cash', 0)];
    const allTx = [
      makeTx({ id: 't-fact', account_id: 'mono', amount_minor: 100000, occurred_on: '2027-01-01' }),
      makeTx({ id: 't-future-1', account_id: 'mono', amount_minor: 200000, occurred_on: '2027-01-10', recurring_id: 'rec-1' }),
      makeTx({ id: 't-future-2', account_id: 'mono', amount_minor: 1000000, occurred_on: '2027-01-25', recurring_id: 'rec-2' }),
    ];

    const { actual, future } = partitionLedgerByDate(allTx, today);
    expect(actual.map((t) => t.id)).toEqual(['t-fact']);
    expect(future.map((t) => t.id)).toEqual(['t-future-1', 't-future-2']);

    const balancesToday = computeAccountBalances(accounts, allTx, today);
    const runningActual = withRunningBalances(accounts, actual);
    expect(balancesToday.mono).toBe(400000);
    expect(runningActual[0].account_balance_after_minor).toBe(balancesToday.mono);
  });

  it('excludes future-dated transactions from current-month category analytics and budget fact when asOfDate is provided', () => {
    const today = '2027-01-01';
    const categories = [
      { id: 'cat-1', name: 'Продукти', kind: 'expense' as const, color: null, is_system: false, archived_at: null, deleted_at: null },
    ];
    const budgets = [{ category_id: 'cat-1', month: '2027-01-01', planned_minor: 1000000 }];
    const allTx = [
      makeTx({ id: 't-now', amount_minor: 50000, occurred_on: '2027-01-01' }),
      makeTx({ id: 't-future', amount_minor: 200000, occurred_on: '2027-01-10' }),
    ];

    const analytics = computeAnalyticsByCategory(categories, allTx, '2027-01-01', today);
    expect(analytics[0].total_minor).toBe(50000);

    const budget = computeBudgetLines(categories, budgets, allTx, '2027-01', today);
    expect(budget.total_spent_minor).toBe(50000);
    expect(budget.total_remaining_minor).toBe(950000);
  });

  it('computes honest current-month forecast starting from today liquid balance including already posted actuals and pending future items', () => {
    const today = '2027-01-15';
    const accounts = [makeAccount('mono', 100000)]; // 1 000 UAH on Dec 31
    const allTx = [
      // Already received +30 000 UAH and spent -10 000 UAH in Jan 1..15 -> liquid today = 21 000 UAH
      makeTx({ id: 'inc-1', kind: 'income', amount_minor: 3000000, occurred_on: '2027-01-05' }),
      makeTx({ id: 'exp-1', kind: 'expense', amount_minor: 1000000, occurred_on: '2027-01-10' }),
    ];
    const recurring: LifeRecurringRow[] = [
      {
        id: 'rec-1',
        user_id: 'u1',
        kind: 'expense',
        amount_minor: 400000, // 4 000 UAH remaining on Jan 25
        account_id: 'mono',
        category_id: 'cat-1',
        note: 'Комуналка',
        freq: 'monthly',
        interval: 1,
        anchor_date: '2027-01-25',
        next_occurrence: '2027-01-25',
        end_date: null,
        active: true,
        created_at: '',
        updated_at: '',
        deleted_at: null,
      },
    ];

    const forecast = computeCashForecast(accounts, allTx, recurring, '2027-01', today);
    expect(forecast.starting_balance_minor).toBe(2100000);
    expect(forecast.planned_expense_minor).toBe(400000);
    expect(forecast.forecast_end_balance_minor).toBe(1700000);
  });
});
