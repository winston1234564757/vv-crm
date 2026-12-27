import { describe, expect, it } from 'vitest';
import {
  computeAccountBalances,
  computeBudgetLines,
  computeCashForecast,
  computeFundProgressMinor,
  computeNetWorthSeries,
  nextRecurringDate,
  type LifeRecurringRow,
} from '@/lib/life/domain/finance';

describe('life finance domain', () => {
  it('computes account balances with income, expense, transfer and archived accounts', () => {
    const accounts = [
      { id: 'a1', opening_balance_minor: 10000, deleted_at: null },
      { id: 'a2', opening_balance_minor: 5000, deleted_at: null },
      { id: 'a3', opening_balance_minor: 2000, deleted_at: '2026-01-01T00:00:00Z' },
    ];
    const txs = [
      { kind: 'income' as const, amount_minor: 3000, account_id: 'a1', to_account_id: null, occurred_on: '2026-12-01', deleted_at: null },
      { kind: 'expense' as const, amount_minor: 1500, account_id: 'a1', to_account_id: null, occurred_on: '2026-12-02', deleted_at: null },
      { kind: 'transfer' as const, amount_minor: 4000, account_id: 'a1', to_account_id: 'a2', occurred_on: '2026-12-03', deleted_at: null },
      { kind: 'expense' as const, amount_minor: 9999, account_id: 'a1', to_account_id: null, occurred_on: '2026-12-04', deleted_at: '2026-12-04T01:00:00Z' },
    ];
    const balances = computeAccountBalances(accounts, txs);
    expect(balances.a1).toBe(7500);
    expect(balances.a2).toBe(9000);
    expect(balances.a3).toBeUndefined();
  });

  it('computes budget plan/fact only for expense categories inside month bounds', () => {
    const categories = [
      { id: 'c1', name: 'Їжа', kind: 'expense' as const, color: null, is_system: false, archived_at: null, deleted_at: null },
      { id: 'c2', name: 'Зарплата', kind: 'income' as const, color: null, is_system: false, archived_at: null, deleted_at: null },
    ];
    const budgets = [{ category_id: 'c1', month: '2026-12-01', planned_minor: 100000 }];
    const txs = [
      { kind: 'expense' as const, category_id: 'c1', amount_minor: 40000, occurred_on: '2026-12-01', deleted_at: null },
      { kind: 'expense' as const, category_id: 'c1', amount_minor: 30000, occurred_on: '2026-12-31', deleted_at: null },
      { kind: 'expense' as const, category_id: 'c1', amount_minor: 5000, occurred_on: '2027-01-01', deleted_at: null },
      { kind: 'income' as const, category_id: 'c2', amount_minor: 200000, occurred_on: '2026-12-10', deleted_at: null },
    ];
    const res = computeBudgetLines(categories, budgets, txs, '2026-12');
    expect(res.lines).toHaveLength(1);
    expect(res.lines[0].spent_minor).toBe(70000);
    expect(res.lines[0].remaining_minor).toBe(30000);
    expect(res.lines[0].percent).toBe(70);
  });

  it('clamps recurring monthly dates via anchor_date', () => {
    expect(nextRecurringDate('2026-01-31', '2026-01-31', 'monthly', 1)).toBe('2026-02-28');
    expect(nextRecurringDate('2026-02-28', '2026-01-31', 'monthly', 1)).toBe('2026-03-31');
    expect(nextRecurringDate('2024-01-31', '2024-01-31', 'monthly', 1)).toBe('2024-02-29');
    expect(nextRecurringDate('2026-12-01', '2026-12-01', 'weekly', 2)).toBe('2026-12-15');
  });

  it('includes overdue recurring occurrences and respects end_date in forecast', () => {
    const accounts = [{ id: 'a1', opening_balance_minor: 50000, deleted_at: null }];
    const recurring: LifeRecurringRow[] = [
      {
        id: 'r1',
        user_id: 'u1',
        kind: 'expense',
        amount_minor: 10000,
        account_id: 'a1',
        category_id: 'c1',
        note: 'Оренда',
        freq: 'monthly',
        interval: 1,
        anchor_date: '2026-11-15',
        next_occurrence: '2026-11-15',
        end_date: '2026-12-20',
        active: true,
        created_at: '',
        updated_at: '',
        deleted_at: null,
      },
    ];
    const f = computeCashForecast(accounts, [], recurring, '2026-12');
    expect(f.starting_balance_minor).toBe(50000);
    expect(f.occurrences).toHaveLength(2);
    expect(f.occurrences[0].overdue).toBe(true);
    expect(f.planned_expense_minor).toBe(20000);
    expect(f.forecast_end_balance_minor).toBe(30000);
  });

  it('computes sinking fund progress and net worth series', () => {
    const progress = computeFundProgressMinor('f1', [
      { fund_id: 'f1', amount_minor: 5000, deleted_at: null },
      { fund_id: 'f1', amount_minor: -1000, deleted_at: null },
      { fund_id: 'f1', amount_minor: 9000, deleted_at: '2026-12-01' },
    ]);
    expect(progress).toBe(4000);

    const nw = computeNetWorthSeries(
      {
        accounts: [{ id: 'a1', opening_balance_minor: 100000, deleted_at: null }],
        transactions: [],
        assets: [{ id: 'as1', acquired_on: '2026-11-01', deleted_at: null }],
        valuations: [{ asset_id: 'as1', valued_on: '2026-11-15', value_minor: 500000, created_at: '2026-11-15T10:00:00Z', deleted_at: null }],
        debts: [{ id: 'd1', direction: 'owe', principal_minor: 200000, start_date: '2026-11-01', deleted_at: null }],
        debtPayments: [{ debt_id: 'd1', amount_minor: 50000, paid_on: '2026-12-05', deleted_at: null }],
      },
      '2026-12-26',
      2,
    );
    expect(nw.series).toHaveLength(2);
    expect(nw.series[0].net_minor).toBe(400000); // Nov end: 100k + 500k - 200k
    expect(nw.series[1].net_minor).toBe(450000); // Dec end: 100k + 500k - 150k
    expect(nw.current.net_minor).toBe(450000);
  });
});
