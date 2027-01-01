import { describe, expect, it } from 'vitest';
import {
  computeDailyGuidelineMinor,
  computeDebtMotivatorPresets,
  groupTransactionsByDay,
  splitMinorParts,
} from '@/lib/life/domain/finance-view';
import type { TransactionWithRunningBalance } from '@/lib/life/domain/finance';

function makeTx(
  overrides: Partial<TransactionWithRunningBalance>,
): TransactionWithRunningBalance {
  return {
    id: 'tx-1',
    user_id: 'u-1',
    kind: 'expense',
    amount_minor: 10000,
    account_id: 'acc-1',
    to_account_id: null,
    category_id: 'cat-1',
    occurred_on: '2027-01-01',
    note: null,
    recurring_id: null,
    created_at: '2027-01-01T10:00:00Z',
    updated_at: '2027-01-01T10:00:00Z',
    deleted_at: null,
    crm_payout_id: null,
    account_balance_after_minor: 90000,
    to_account_balance_after_minor: null,
    ...overrides,
  };
}

describe('finance-view domain helpers', () => {
  it('splits minor units into whole UAH and muted fractional digits without floating-point drift', () => {
    expect(splitMinorParts(123456)).toEqual({ sign: '', whole: '1\u00A0234', frac: ',56' });
    expect(splitMinorParts(-50005)).toEqual({ sign: '−', whole: '500', frac: ',05' });
    expect(splitMinorParts(0)).toEqual({ sign: '', whole: '0', frac: ',00' });
  });

  it('groups banking transactions by day with human Ukrainian labels and daily net totals', () => {
    const groups = groupTransactionsByDay(
      [
        makeTx({ id: 't1', kind: 'expense', amount_minor: 45000, occurred_on: '2027-01-01' }),
        makeTx({ id: 't2', kind: 'income', amount_minor: 120000, occurred_on: '2027-01-01' }),
        makeTx({ id: 't3', kind: 'transfer', amount_minor: 30000, occurred_on: '2027-01-01', to_account_id: 'acc-2' }),
        makeTx({ id: 't4', kind: 'expense', amount_minor: 15000, occurred_on: '2026-12-31' }),
      ],
      '2027-01-01',
    );

    expect(groups).toHaveLength(2);
    expect(groups[0].date).toBe('2027-01-01');
    expect(groups[0].label).toContain('Сьогодні');
    expect(groups[0].expenseMinor).toBe(45000);
    expect(groups[0].incomeMinor).toBe(120000);
    expect(groups[0].items).toHaveLength(3);

    expect(groups[1].date).toBe('2026-12-31');
    expect(groups[1].label).toContain('Вчора');
    expect(groups[1].expenseMinor).toBe(15000);
  });

  it('computes honest daily spending guideline in minor units', () => {
    expect(computeDailyGuidelineMinor(310000, '2027-01-01', '2027-01-31')).toEqual({
      daysLeft: 31,
      perDayMinor: 10000,
    });
    expect(computeDailyGuidelineMinor(100000, '2027-01-15', '2027-01-15')).toEqual({
      daysLeft: 1,
      perDayMinor: 100000,
    });
    expect(computeDailyGuidelineMinor(-5000, '2027-01-15', '2027-01-20')).toEqual({
      daysLeft: 6,
      perDayMinor: 0,
    });
    expect(computeDailyGuidelineMinor(null, '2027-01-15', '2027-01-20')).toBeNull();
  });

  it('computes server-compatible debt freedom motivator presets showing months/days and interest saved', () => {
    const presets = computeDebtMotivatorPresets(
      [
        {
          id: 'd-1',
          counterparty: 'Кредитка',
          remaining_minor: 5000000, // 50 000 UAH
          interest_rate_bps: 3600, // 36%
          minimum_payment_minor: 250000, // 2 500 UAH/mo
        },
      ],
      'avalanche',
      [100000, 300000, 500000],
    );

    expect(presets).toHaveLength(3);
    expect(presets[0].extraMinor).toBe(100000);
    expect(presets[0].monthsSaved).toBeGreaterThan(0);
    expect(presets[0].interestSavedMinor).toBeGreaterThan(0);
    expect(presets[2].monthsSaved).toBeGreaterThanOrEqual(presets[0].monthsSaved);
    expect(presets[2].interestSavedMinor).toBeGreaterThan(presets[0].interestSavedMinor);
  });
});
