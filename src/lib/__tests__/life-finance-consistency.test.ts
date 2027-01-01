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
import {
  createCategory,
  listAllTransactionsRaw,
} from '@/lib/life/services/finance';
import type { LifeSupabase } from '@/lib/life/supabase/server';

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

  it('paginates listAllTransactionsRaw beyond PostgREST 1000-row cap with requireComplete=true', async () => {
    const totalRows = 2350;
    const allRows = Array.from({ length: totalRows }, (_, i) =>
      makeTx({
        id: `tx-${String(i).padStart(4, '0')}`,
        occurred_on: '2027-01-01',
        amount_minor: 100,
      }),
    );

    const db = {
      from() {
        let sliceStart = 0;
        let sliceEnd = 999; // PostgREST default cap
        const query = {
          select() { return query; },
          eq() { return query; },
          is() { return query; },
          order() { return query; },
          range(from: number, to: number) {
            sliceStart = from;
            sliceEnd = Math.min(to, from + 999);
            return query;
          },
          then(resolve: (val: { data: LifeTransactionRow[]; error: null; count: number }) => void) {
            resolve({
              data: allRows.slice(sliceStart, sliceEnd + 1),
              error: null,
              count: allRows.length,
            });
          },
        };
        return query;
      },
    } as unknown as LifeSupabase;

    const loaded = await listAllTransactionsRaw(db, 'u1', true);
    expect(loaded).toHaveLength(totalRows);
  });

  it('prevents duplicate category creation and surfaces CATEGORY_ARCHIVED for archived names', async () => {
    const categories: Array<Record<string, unknown>> = [
      {
        id: 'cat-active',
        user_id: 'u1',
        name: 'Кава',
        kind: 'expense',
        color: null,
        is_system: false,
        sort_order: 0,
        archived_at: null,
        created_at: '',
        updated_at: '',
        deleted_at: null,
      },
      {
        id: 'cat-archived',
        user_id: 'u1',
        name: 'Продукти',
        kind: 'expense',
        color: null,
        is_system: false,
        sort_order: 0,
        archived_at: '2027-01-01T00:00:00Z',
        created_at: '',
        updated_at: '',
        deleted_at: null,
      },
    ];

    const db = {
      from() {
        let rows = [...categories];
        let inserted: Record<string, unknown> | null = null;
        const query = {
          select() { return query; },
          order() { return query; },
          eq(key: string, value: unknown) {
            rows = rows.filter((r) => r[key] === value);
            return query;
          },
          is(key: string, value: unknown) {
            rows = rows.filter((r) => r[key] === value);
            return query;
          },
          insert(row: Record<string, unknown>) {
            inserted = { archived_at: null, deleted_at: null, ...row };
            categories.push(inserted);
            return query;
          },
          single: async () => ({ data: inserted ?? rows[0] ?? null, error: null }),
          maybeSingle: async () => ({ data: rows[0] ?? null, error: null }),
          then(resolve: (val: { data: Record<string, unknown>[]; error: null }) => void) {
            resolve({ data: rows, error: null });
          },
        };
        return query;
      },
    } as unknown as LifeSupabase;

    // Active duplicate -> reuses without creating a second row
    const reused = await createCategory(db, 'u1', {
      id: 'new-coffee-id',
      name: '  кава ',
      kind: 'expense',
    });
    expect(reused.created).toBe(false);
    expect(reused.category.id).toBe('cat-active');
    expect(categories).toHaveLength(2);

    // Archived duplicate -> throws 409 CATEGORY_ARCHIVED with archived id
    await expect(
      createCategory(db, 'u1', {
        id: 'new-groceries-id',
        name: 'продукти',
        kind: 'expense',
      }),
    ).rejects.toMatchObject({
      code: 'CATEGORY_ARCHIVED',
      status: 409,
      fieldErrors: { category_id: 'cat-archived' },
    });
    expect(categories).toHaveLength(2);
  });
});
