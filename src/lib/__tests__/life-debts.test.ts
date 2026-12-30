import { describe, expect, it } from 'vitest';
import {
  computeDebtBalance,
  computeDebtSavings,
  computeDebtSchedule,
  computeDebtStrategy,
  roundHalfUp,
} from '@/lib/life/domain/debts';

describe('life debts domain', () => {
  it('rounds half-up to minor units', () => {
    expect(roundHalfUp(10.49)).toBe(10);
    expect(roundHalfUp(10.5)).toBe(11);
    expect(roundHalfUp(0)).toBe(0);
  });

  it('computes debt remaining balance and status', () => {
    const open = computeDebtBalance(
      { id: 'd1', principal_minor: 10000 },
      [{ debt_id: 'd1', amount_minor: 4000, deleted_at: null }],
    );
    expect(open.remaining_minor).toBe(6000);
    expect(open.status).toBe('open');

    const closed = computeDebtBalance(
      { id: 'd1', principal_minor: 10000 },
      [{ debt_id: 'd1', amount_minor: 10000, deleted_at: null }],
    );
    expect(closed.remaining_minor).toBe(0);
    expect(closed.status).toBe('closed');
  });

  it('computes 0% annuity schedule closing to zero', () => {
    const s = computeDebtSchedule({
      remaining_minor: 100000,
      interest_rate_bps: 0,
      minimum_payment_minor: null,
      payment_day: 15,
      due_date: null,
      today: '2026-12-01',
      mode: 'annuity',
      term_months: 3,
    });
    expect(s.ok).toBe(true);
    if (!s.ok) return;
    expect(s.months).toBe(3);
    expect(s.rows[s.rows.length - 1].remaining_minor).toBe(0);
    expect(s.total_payment_minor).toBe(100000);
    expect(s.total_interest_minor).toBe(0);
  });

  it('computes differentiated and minimum schedules with extra payments', () => {
    const diff = computeDebtSchedule({
      remaining_minor: 120000,
      interest_rate_bps: 1200,
      minimum_payment_minor: null,
      payment_day: null,
      due_date: null,
      today: '2026-12-26',
      mode: 'differentiated',
      term_months: 6,
      extra_minor: 10000,
    });
    expect(diff.ok).toBe(true);
    if (!diff.ok) return;
    expect(diff.rows[diff.rows.length - 1].remaining_minor).toBe(0);
    expect(diff.months).toBeLessThan(6);

    const min = computeDebtSchedule({
      remaining_minor: 50000,
      interest_rate_bps: 1200,
      minimum_payment_minor: 10000,
      payment_day: 10,
      due_date: null,
      today: '2026-12-26',
      mode: 'minimum',
    });
    expect(min.ok).toBe(true);
    if (!min.ok) return;
    expect(min.rows[min.rows.length - 1].remaining_minor).toBe(0);
  });

  it('returns proper validation errors for schedules', () => {
    const termReq = computeDebtSchedule({
      remaining_minor: 50000,
      interest_rate_bps: 1200,
      minimum_payment_minor: null,
      payment_day: null,
      due_date: null,
      today: '2026-12-26',
      mode: 'annuity',
    });
    expect(termReq.ok).toBe(false);
    if (!termReq.ok) expect(termReq.code).toBe('TERM_REQUIRED');

    const minReq = computeDebtSchedule({
      remaining_minor: 50000,
      interest_rate_bps: 1200,
      minimum_payment_minor: null,
      payment_day: null,
      due_date: null,
      today: '2026-12-26',
      mode: 'minimum',
    });
    expect(minReq.ok).toBe(false);
    if (!minReq.ok) expect(minReq.code).toBe('MIN_PAYMENT_REQUIRED');

    const tooSmall = computeDebtSchedule({
      remaining_minor: 100000,
      interest_rate_bps: 2400, // 2% / month = 2000 minor interest
      minimum_payment_minor: 1500,
      payment_day: null,
      due_date: null,
      today: '2026-12-26',
      mode: 'minimum',
    });
    expect(tooSmall.ok).toBe(false);
    if (!tooSmall.ok) expect(tooSmall.code).toBe('PAYMENT_TOO_SMALL');
  });

  it('computes snowball and avalanche strategies with rollover', () => {
    const debts = [
      { id: 'small', counterparty: 'Картка A', remaining_minor: 30000, interest_rate_bps: 1000, minimum_payment_minor: 10000 },
      { id: 'high', counterparty: 'Кредит B', remaining_minor: 100000, interest_rate_bps: 3000, minimum_payment_minor: 10000 },
    ];
    const snow = computeDebtStrategy(debts, 'snowball', 10000);
    expect(snow.feasible).toBe(true);
    expect(snow.debts[0].id).toBe('small');

    const aval = computeDebtStrategy(debts, 'avalanche', 10000);
    expect(aval.feasible).toBe(true);
    expect(aval.debts[0].id).toBe('high');
    expect(aval.total_interest_minor).toBeLessThanOrEqual(snow.total_interest_minor!);
  });
});

describe('monthly budget limits', () => {
  const d = {id:'a', counterparty:'A', remaining_minor:120000, interest_rate_bps:1200, minimum_payment_minor:1000};
  it('rejects uncovered interest without reporting the simulation cap as a payoff', () => {
    for (const mode of ['avalanche','snowball'] as const) {
      expect(computeDebtStrategy([d],mode,0)).toMatchObject({feasible:false,months:null,total_interest_minor:null,shortfall_minor:200});
      expect(computeDebtStrategy([d],mode,200).reason).toBe('no_progress');
      expect(computeDebtStrategy([{...d,minimum_payment_minor:null}],mode,0).shortfall_minor).toBe(1200);
    }
  });
  it('covers interest before priority debt and rolls the residual through the same month', () => {
    const free = {...d,id:'b',remaining_minor:100,interest_rate_bps:0, minimum_payment_minor:null};
    const r = computeDebtStrategy([free,d],'snowball',120300);
    expect(r).toMatchObject({months:1,total_interest_minor:1200,total_paid_minor:121300});
    expect(computeDebtStrategy([free],'snowball',0).reason).toBe('no_progress');
  });
  it('computes months and interest saved against baseline (Q&A 27.7)', () => {
    const loan = {id:'loan', counterparty:'Mono', remaining_minor:1000000, interest_rate_bps:3600, minimum_payment_minor:60000};
    const base = computeDebtStrategy([loan], 'avalanche', 0);
    const faster = computeDebtStrategy([loan], 'avalanche', 50000);
    const savings = computeDebtSavings(base, faster);
    expect(savings).not.toBeNull();
    expect(savings!.months_saved).toBeGreaterThan(0);
    expect(savings!.days_saved_approx).toBe(savings!.months_saved! * 30);
    expect(savings!.interest_saved_minor).toBeGreaterThan(0);
    expect(computeDebtSavings(base, base)).toBeNull();
    expect(computeDebtSavings({feasible:false, months:null, total_interest_minor:null}, faster)).toBeNull();
  });
});
