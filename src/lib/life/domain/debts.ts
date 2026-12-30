import { daysInMonth } from './recurrence';

export type DebtDirection = 'owe' | 'owed_to_me';
export type DebtStatus = 'open' | 'closed';
export type ScheduleMode = 'annuity' | 'differentiated' | 'minimum';
export type DebtStrategyType = 'snowball' | 'avalanche';

export type LifeDebtRow = {
  id: string;
  user_id: string;
  direction: DebtDirection;
  counterparty: string;
  principal_minor: number;
  interest_rate_bps: number | null;
  start_date: string;
  due_date: string | null;
  minimum_payment_minor: number | null;
  payment_day: number | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type DebtTermsRevision = Pick<LifeDebtRow,
  'interest_rate_bps' | 'minimum_payment_minor' | 'payment_day' | 'due_date'> & {
  debt_id: string;
  revision: number;
  previous_revision: number | null;
  recorded_at: string;
  partial_start: boolean;
};

export type LifeDebtPaymentRow = {
  principal_minor?: number;
  interest_minor?: number | null;
  fee_minor?: number;
  carry_minor?: number;
  manual_interest_minor?: number | null;
  id: string;
  user_id: string;
  debt_id: string;
  amount_minor: number;
  paid_on: string;
  account_id: string | null;
  transaction_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type DebtWithBalance = LifeDebtRow & {
  deadline?: DebtDeadline;
  interest_today?: number;
  interest_days?: number;
  last_payment?: string;
  paid_minor: number;
  remaining_minor: number;
  status: DebtStatus;
};

export type DebtScheduleErrorCode =
  | 'TERM_REQUIRED'
  | 'MIN_PAYMENT_REQUIRED'
  | 'PAYMENT_TOO_SMALL'
  | 'SCHEDULE_TOO_LONG';

export type DebtScheduleRow = {
  date: string;
  payment_minor: number;
  interest_minor: number;
  principal_minor: number;
  remaining_minor: number;
};

export type DebtScheduleResult =
  | {
      ok: true;
      mode: ScheduleMode;
      months: number;
      total_payment_minor: number;
      total_interest_minor: number;
      rows: DebtScheduleRow[];
    }
  | {
      ok: false;
      code: DebtScheduleErrorCode;
      message: string;
    };

export const MAX_SCHEDULE_MONTHS = 600;

/** Half-up rounding to integer kopecks for non-negative values. */
export function roundHalfUp(value: number): number {
  if (value <= 0) return 0;
  return Math.floor(value + 0.5 + Number.EPSILON);
}

export function monthlyRateFromBps(interestRateBps: number | null): number {
  if (!interestRateBps || interestRateBps <= 0) return 0;
  return interestRateBps / 10000 / 12;
}

export function computeDebtBalance(
  debt: Pick<LifeDebtRow, 'id' | 'principal_minor'>,
  payments: Pick<LifeDebtPaymentRow, 'debt_id' | 'amount_minor' | 'interest_minor' | 'fee_minor' | 'deleted_at'>[],
): { paid_minor: number; remaining_minor: number; status: DebtStatus } {
  let paid = 0;
  for (const p of payments) {
    if (p.deleted_at || p.debt_id !== debt.id) continue;
    paid += Number(p.amount_minor) - Number(p.interest_minor ?? 0) - Number(p.fee_minor ?? 0);
  }
  const remaining = Math.max(0, Number(debt.principal_minor) - paid);
  return {
    paid_minor: paid,
    remaining_minor: remaining,
    status: remaining === 0 ? 'closed' : 'open',
  };
}

function clampDate(year: number, month: number, day: number): string {
  const clamped = Math.min(day, daysInMonth(year, month));
  return `${year}-${String(month).padStart(2, '0')}-${String(clamped).padStart(2, '0')}`;
}

function addMonthClamped(year: number, month: number, anchorDay: number, delta: number): {
  year: number;
  month: number;
  date: string;
} {
  const total = year * 12 + (month - 1) + delta;
  const targetYear = Math.floor(total / 12);
  const targetMonth = (total % 12) + 1;
  return {
    year: targetYear,
    month: targetMonth,
    date: clampDate(targetYear, targetMonth, anchorDay),
  };
}

/** First payment date per spec §7.6. */
export function firstPaymentDate(today: string, paymentDay: number | null): {
  year: number;
  month: number;
  anchorDay: number;
  date: string;
} {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(today);
  if (!m) throw new Error(`Invalid today date: ${today}`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);

  if (paymentDay !== null && paymentDay >= 1 && paymentDay <= 31) {
    const candidateThisMonth = clampDate(y, mo, paymentDay);
    if (candidateThisMonth >= today) {
      return { year: y, month: mo, anchorDay: paymentDay, date: candidateThisMonth };
    }
    const next = addMonthClamped(y, mo, paymentDay, 1);
    return { ...next, anchorDay: paymentDay };
  }

  const next = addMonthClamped(y, mo, d, 1);
  return { ...next, anchorDay: d };
}

export type DebtDeadline = {
  id: string;
  date: string;
  final: boolean;
  paidToday?: number;
  coveredDate?: string;
};

/** Only contractual dates. Earlier payments do not identify the installment they covered. */
export function debtDeadlines(
  debts: (Pick<DebtWithBalance, 'id' | 'direction' | 'status' | 'payment_day' | 'start_date' | 'due_date'> &
    Partial<Pick<DebtWithBalance, 'minimum_payment_minor'>>)[],
  today: string,
  payments: Pick<LifeDebtPaymentRow,'debt_id'|'paid_on'|'amount_minor'|'fee_minor'|'deleted_at'>[] = [],
) {
  const paid = new Map<string, number>();
  for (const p of payments) {
    if (p.deleted_at || p.paid_on !== today) continue;
    const net = Math.max(0, Number(p.amount_minor) - Number(p.fee_minor ?? 0));
    paid.set(p.debt_id, (paid.get(p.debt_id) ?? 0) + net);
  }
  const dates: DebtDeadline[] = [];
  for (const debt of debts) {
    if (debt.direction !== 'owe' || debt.status !== 'open') continue;
    const start = debt.start_date > today ? debt.start_date : today;
    const paidToday = paid.get(debt.id) ?? 0;
    let monthly = debt.payment_day ? firstPaymentDate(start, debt.payment_day) : null;
    const covered = monthly?.date === today && (!debt.due_date || debt.due_date > today) &&
      !!debt.minimum_payment_minor && paidToday >= debt.minimum_payment_minor;
    if (covered && monthly) {
      monthly = {...monthly, ...addMonthClamped(monthly.year, monthly.month, monthly.anchorDay, 1)};
    }
    const final = !!debt.due_date && (!monthly || debt.due_date <= monthly.date);
    const date = final ? debt.due_date : monthly?.date;
    if (date) dates.push({id:debt.id, date, final, ...(paidToday ? {paidToday} : {}),
      ...(covered ? {coveredDate:today} : {})});
  }
  return dates.sort((a, b) => a.date.localeCompare(b.date));
}

export function orderDebtCards(debts: DebtWithBalance[]) {
  return [...debts].sort((a,b) =>
    Number(a.status === 'closed') - Number(b.status === 'closed') ||
    Number(a.direction !== 'owe') - Number(b.direction !== 'owe') ||
    (a.deadline?.date ?? '9999').localeCompare(b.deadline?.date ?? '9999'));
}

function monthsUntilDueDate(first: { year: number; month: number; anchorDay: number; date: string }, dueDate: string): number {
  if (dueDate <= first.date) return 1;
  let count = 1;
  while (count < MAX_SCHEDULE_MONTHS) {
    const next = addMonthClamped(first.year, first.month, first.anchorDay, count);
    if (next.date > dueDate) break;
    count += 1;
  }
  return count;
}

/** Computes payoff schedule per spec §7.6. */
export function computeDebtSchedule(params: {
  remaining_minor: number;
  interest_rate_bps: number | null;
  minimum_payment_minor: number | null;
  payment_day: number | null;
  due_date: string | null;
  today: string;
  mode: ScheduleMode;
  term_months?: number | null;
  extra_minor?: number;
}): DebtScheduleResult {
  const balanceStart = Math.max(0, Math.floor(params.remaining_minor));
  if (balanceStart === 0) {
    return { ok: true, mode: params.mode, months: 0, total_payment_minor: 0, total_interest_minor: 0, rows: [] };
  }

  const extra = Math.max(0, Math.floor(params.extra_minor ?? 0));
  const r = monthlyRateFromBps(params.interest_rate_bps);
  const first = firstPaymentDate(params.today, params.payment_day);

  let term: number | null = null;
  if (params.term_months !== undefined && params.term_months !== null) {
    term = Math.max(1, Math.min(MAX_SCHEDULE_MONTHS, Math.floor(params.term_months)));
  } else if (params.due_date) {
    term = monthsUntilDueDate(first, params.due_date);
  }

  if ((params.mode === 'annuity' || params.mode === 'differentiated') && term === null) {
    return {
      ok: false,
      code: 'TERM_REQUIRED',
      message: 'Вкажіть термін у місяцях або дату погашення боргу',
    };
  }

  if (params.mode === 'minimum' && (!params.minimum_payment_minor || params.minimum_payment_minor <= 0)) {
    return {
      ok: false,
      code: 'MIN_PAYMENT_REQUIRED',
      message: 'Для цього режиму вкажіть мінімальний щомісячний платіж',
    };
  }

  const annuityBase =
    params.mode === 'annuity' && term !== null
      ? r === 0
        ? roundHalfUp(balanceStart / term)
        : roundHalfUp((balanceStart * r * Math.pow(1 + r, term)) / (Math.pow(1 + r, term) - 1))
      : 0;

  const diffBasePrincipal =
    params.mode === 'differentiated' && term !== null ? roundHalfUp(balanceStart / term) : 0;

  const rows: DebtScheduleRow[] = [];
  let prevBalance = balanceStart;
  let totalPayment = 0;
  let totalInterest = 0;

  for (let i = 0; i < MAX_SCHEDULE_MONTHS; i += 1) {
    const date = addMonthClamped(first.year, first.month, first.anchorDay, i).date;
    const interest = monthlyCharge(prevBalance,params.interest_rate_bps??null);
    let payment = 0;
    let principal = 0;

    if (params.mode === 'annuity') {
      if (term !== null && extra === 0 && i === term - 1) {
        payment = prevBalance + interest;
        principal = prevBalance;
      } else {
        const planned = annuityBase + extra;
        payment = Math.min(prevBalance + interest, planned);
        principal = payment - interest;
      }
      if (principal <= 0) {
        return {
          ok: false,
          code: 'PAYMENT_TOO_SMALL',
          message: 'Щомісячний платіж не покриває відсотки',
        };
      }
    } else if (params.mode === 'differentiated') {
      if (term !== null && extra === 0 && i === term - 1) {
        principal = prevBalance;
      } else {
        principal = Math.min(prevBalance, diffBasePrincipal + extra);
      }
      payment = interest + principal;
    } else {
      const planned = Math.floor(params.minimum_payment_minor ?? 0) + extra;
      payment = Math.min(prevBalance + interest, planned);
      principal = payment - interest;
      if (principal <= 0) {
        return {
          ok: false,
          code: 'PAYMENT_TOO_SMALL',
          message: 'Мінімальний платіж не покриває відсотки',
        };
      }
    }

    const remaining = prevBalance - principal;
    rows.push({
      date,
      payment_minor: payment,
      interest_minor: interest,
      principal_minor: principal,
      remaining_minor: remaining,
    });
    totalPayment += payment;
    totalInterest += interest;
    prevBalance = remaining;

    if (prevBalance <= 0) {
      return {
        ok: true,
        mode: params.mode,
        months: rows.length,
        total_payment_minor: totalPayment,
        total_interest_minor: totalInterest,
        rows,
      };
    }
  }

  return {
    ok: false,
    code: 'SCHEDULE_TOO_LONG',
    message: `Погашення перевищує ${MAX_SCHEDULE_MONTHS} місяців`,
  };
}

export type StrategyDebtItem = {
  id: string;
  counterparty: string;
  remaining_minor: number;
  interest_rate_bps: number | null;
  minimum_payment_minor: number | null;
  payoff_month: number | null;
};

export type DebtSavings = {
  baseline_months: number | null;
  months_saved: number | null;
  days_saved_approx: number | null;
  interest_saved_minor: number | null;
};

export type DebtStrategyResult = {
  strategy: DebtStrategyType;
  extra_minor: number;
  months: number | null;
  total_interest_minor: number | null;
  total_paid_minor: number | null;
  reason: 'shortfall' | 'no_progress' | 'horizon' | null;
  shortfall_minor: number;
  first_interest_minor: number;
  budget_minor: number;
  feasible: boolean;
  debts: StrategyDebtItem[];
  savings?: DebtSavings | null;
};

/** Compares an accelerated debt strategy against the extra=0 baseline (Q&A 27.7). */
export function computeDebtSavings(
  baseline: Pick<DebtStrategyResult, 'feasible' | 'months' | 'total_interest_minor'>,
  scenario: Pick<DebtStrategyResult, 'feasible' | 'months' | 'total_interest_minor' | 'extra_minor'>,
): DebtSavings | null {
  if (scenario.extra_minor <= 0 || !baseline.feasible || !scenario.feasible) return null;
  if (
    baseline.months === null ||
    scenario.months === null ||
    baseline.total_interest_minor === null ||
    scenario.total_interest_minor === null
  ) {
    return null;
  }
  const monthsSaved = Math.max(0, baseline.months - scenario.months);
  const interestSaved = Math.max(0, baseline.total_interest_minor - scenario.total_interest_minor);
  return {
    baseline_months: baseline.months,
    months_saved: monthsSaved,
    days_saved_approx: monthsSaved * 30,
    interest_saved_minor: interestSaved,
  };
}

/** Computes snowball/avalanche strategy per spec §7.7. */
export function computeDebtStrategy(
  openOweDebts: Array<{
    id: string;
    counterparty: string;
    remaining_minor: number;
    interest_rate_bps: number | null;
    minimum_payment_minor: number | null;
  }>,
  strategy: DebtStrategyType,
  extraMinor: number,
): DebtStrategyResult {
  const extra = Math.max(0, Math.floor(extraMinor));
  const active = openOweDebts
    .filter((d) => d.remaining_minor > 0)
    .map((d) => ({
      ...d,
      balance: Math.floor(d.remaining_minor),

      baseMin: d.minimum_payment_minor && d.minimum_payment_minor > 0 ? Math.floor(d.minimum_payment_minor) : null,
      payoffMonth: null as number | null,
    }));

  if (strategy === 'snowball') {
    active.sort((a, b) => a.balance - b.balance);
  } else {
    active.sort((a, b) => {
      const rateDiff = (b.interest_rate_bps ?? 0) - (a.interest_rate_bps ?? 0);
      return rateDiff !== 0 ? rateDiff : a.balance - b.balance;
    });
  }


  const budget = active.reduce((sum,d)=>sum+(d.baseMin??0),extra);
  let totalInterest = 0;
  let totalPaid = 0;
  let monthsUsed = 0;
  let shortfall = 0;
  let firstInterest = 0;
  let reason: DebtStrategyResult['reason'] = null;

  for (let m=1; m<=MAX_SCHEDULE_MONTHS; m++) {
    const rows = active.filter(d=>d.balance>0).map(d=>{
      const interest = monthlyCharge(d.balance,d.interest_rate_bps);
      const payment = Math.min(d.balance+interest,Math.max(d.baseMin??0,interest));
      return {d,interest,payment};
    });
    if (!rows.length) break;
    const charges = rows.reduce((sum,r)=>sum+r.interest,0);
    if (m===1) firstInterest=charges;
    // Protect all interest and minimums before applying the remainder in priority order.
    let pool=budget-rows.reduce((sum,r)=>sum+r.payment,0);
    if (pool<0) { reason='shortfall'; shortfall=-pool; break; }
    if (budget<=charges) { reason='no_progress'; break; }
    monthsUsed=m;
    totalInterest+=charges;
    for (const {d,interest,payment} of rows) {
      d.balance-=payment-interest;
      const bonus=Math.min(d.balance,pool);
      d.balance-=bonus;
      pool-=bonus;
      totalPaid+=payment+bonus;
      if (!d.balance) d.payoffMonth=m;
    }
  }
  const feasible=active.every(d=>!d.balance);
  return {
    strategy,extra_minor:extra,feasible,budget_minor:budget,first_interest_minor:firstInterest,
    reason:feasible?null:reason??'horizon', shortfall_minor:shortfall,
    months:feasible?monthsUsed:null,
    total_interest_minor:feasible?totalInterest:null,
    total_paid_minor:feasible?totalPaid:null,
    debts:active.map(({id,counterparty,remaining_minor,interest_rate_bps,minimum_payment_minor,payoffMonth})=>({
      id,counterparty,remaining_minor,interest_rate_bps,minimum_payment_minor,
      payoff_month:feasible?payoffMonth:null,
    })),
  };
}

export function monthlyCharge(balance:number,bps:number|null) {
  return Number((BigInt(balance)*BigInt(bps??0)+BigInt(60000))/BigInt(120000));
}
