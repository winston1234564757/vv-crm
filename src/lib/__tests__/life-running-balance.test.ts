import { describe, expect, it } from 'vitest';
import {
  computeAccountBalances,
  withRunningBalances,
  type LifeAccountRow,
  type LifeTransactionRow,
} from '@/lib/life/domain/finance';

const baseAccount = (overrides: Partial<LifeAccountRow>): LifeAccountRow => ({
  id: 'acc-1',
  user_id: 'u-1',
  name: 'Mono',
  type: 'card',
  opening_balance_minor: 100_000, // 1 000,00 ₴
  color: null,
  sort_order: 0,
  archived_at: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
  ...overrides,
});

const baseTx = (overrides: Partial<LifeTransactionRow>): LifeTransactionRow => ({
  id: 'tx-1',
  user_id: 'u-1',
  kind: 'expense',
  amount_minor: 6_500,
  account_id: 'acc-1',
  to_account_id: null,
  category_id: 'cat-1',
  occurred_on: '2027-01-01',
  note: null,
  recurring_id: null,
  created_at: '2027-01-01T09:00:00Z',
  updated_at: '2027-01-01T09:00:00Z',
  deleted_at: null,
  ...overrides,
});

describe('withRunningBalances (banking feed)', () => {
  it('computes exact running balances in minor units for income, expense, transfer, and ignores soft-deleted rows', () => {
    const accounts = [
      baseAccount({ id: 'mono', name: 'Mono', opening_balance_minor: 100_000 }),
      baseAccount({ id: 'cash', name: 'Готівка', type: 'cash', opening_balance_minor: 50_000 }),
    ];

    const transactions = [
      baseTx({ id: 'tx-3', kind: 'expense', amount_minor: 12_345, account_id: 'cash', occurred_on: '2027-01-02', created_at: '2027-01-02T10:00:00Z' }),
      baseTx({ id: 'tx-1', kind: 'expense', amount_minor: 6_500, account_id: 'mono', occurred_on: '2027-01-01', created_at: '2027-01-01T08:00:00Z' }),
      baseTx({ id: 'tx-2', kind: 'transfer', amount_minor: 30_000, account_id: 'mono', to_account_id: 'cash', category_id: null, occurred_on: '2027-01-01', created_at: '2027-01-01T12:00:00Z' }),
      baseTx({ id: 'tx-del', kind: 'expense', amount_minor: 99_999, account_id: 'mono', occurred_on: '2027-01-01', created_at: '2027-01-01T13:00:00Z', deleted_at: '2027-01-01T14:00:00Z' }),
      baseTx({ id: 'tx-4', kind: 'income', amount_minor: 250_000, account_id: 'mono', occurred_on: '2027-01-02', created_at: '2027-01-02T18:00:00Z' }),
    ];

    const feed = withRunningBalances(accounts, transactions);

    // Default feed order is newest-first (banking UX), excluding soft-deleted rows.
    expect(feed.map((r) => r.id)).toEqual(['tx-4', 'tx-3', 'tx-2', 'tx-1']);

    const byId = new Map(feed.map((r) => [r.id, r]));
    expect(byId.get('tx-1')?.account_balance_after_minor).toBe(93_500);
    expect(byId.get('tx-2')?.account_balance_after_minor).toBe(63_500);
    expect(byId.get('tx-2')?.to_account_balance_after_minor).toBe(80_000);
    expect(byId.get('tx-3')?.account_balance_after_minor).toBe(67_655);
    expect(byId.get('tx-4')?.account_balance_after_minor).toBe(313_500);

    // Final running balance per account must exactly match computeAccountBalances.
    const finalBalances = computeAccountBalances(accounts, transactions);
    expect(byId.get('tx-4')?.account_balance_after_minor).toBe(finalBalances.mono);
    expect(byId.get('tx-3')?.account_balance_after_minor).toBe(finalBalances.cash);
  });

  it('includes cash reconciliation corrections chronologically up to each transaction date', () => {
    const accounts = [
      baseAccount({
        id: 'cash',
        type: 'cash',
        opening_balance_minor: 10_000,
        corrections: [{ occurred_on: '2027-01-02', correction_minor: 5_000 }],
      }),
    ];
    const transactions = [
      baseTx({ id: 'tx-before', kind: 'expense', amount_minor: 2_000, account_id: 'cash', occurred_on: '2027-01-01' }),
      baseTx({ id: 'tx-after', kind: 'expense', amount_minor: 3_000, account_id: 'cash', occurred_on: '2027-01-03' }),
    ];

    const feed = withRunningBalances(accounts, transactions);
    const byId = new Map(feed.map((r) => [r.id, r]));

    expect(byId.get('tx-before')?.account_balance_after_minor).toBe(8_000);
    expect(byId.get('tx-after')?.account_balance_after_minor).toBe(10_000);
  });
});
