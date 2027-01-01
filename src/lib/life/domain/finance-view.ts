import {
  computeDebtSavings,
  computeDebtStrategy,
  type DebtStrategyType,
} from './debts';
import type { TransactionWithRunningBalance } from './finance';

export type SplitMinorParts = {
  sign: '' | '−';
  whole: string;
  frac: string;
};

/**
 * Splits integer minor units (kopecks) into formatted whole UAH and fractional part
 * without floating-point arithmetic, for Monobank/Tally-style display typography.
 */
export function splitMinorParts(minor: number): SplitMinorParts {
  const safe = Number.isFinite(minor) ? Math.trunc(minor) : 0;
  const sign: '' | '−' = safe < 0 ? '−' : '';
  const abs = Math.abs(safe);
  const wholeNum = Math.floor(abs / 100);
  const fracNum = abs % 100;
  const whole = wholeNum.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  const frac = `,${String(fracNum).padStart(2, '0')}`;
  return { sign, whole, frac };
}

const UK_MONTHS_GEN = [
  'січ.',
  'лют.',
  'бер.',
  'квіт.',
  'трав.',
  'черв.',
  'лип.',
  'серп.',
  'вер.',
  'жовт.',
  'лист.',
  'груд.',
] as const;

const UK_MONTHS_NOM = [
  'Січень',
  'Лютий',
  'Березень',
  'Квітень',
  'Травень',
  'Червень',
  'Липень',
  'Серпень',
  'Вересень',
  'Жовтень',
  'Листопад',
  'Грудень',
] as const;

export function formatUkMonthLabel(monthIso: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(monthIso);
  if (!m) return monthIso;
  const monthIdx = Number(m[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthIso;
  return `${UK_MONTHS_NOM[monthIdx]} ${m[1]}`;
}

export function formatUkShortMonth(monthIso: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(monthIso);
  if (!m) return monthIso;
  const monthIdx = Number(m[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthIso;
  return UK_MONTHS_GEN[monthIdx];
}

function isoDateToUtcMs(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function shiftIsoDate(iso: string, deltaDays: number): string {
  const ms = isoDateToUtcMs(iso);
  if (ms === null) return iso;
  const d = new Date(ms + deltaDays * 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function formatBankingDayLabel(dateIso: string, todayIso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m) return dateIso;
  const dayNum = Number(m[3]);
  const monthLabel = UK_MONTHS_GEN[Number(m[2]) - 1] ?? m[2];
  const shortDate = `${dayNum} ${monthLabel}`;

  if (dateIso === todayIso) return `Сьогодні, ${shortDate}`;
  if (dateIso === shiftIsoDate(todayIso, -1)) return `Вчора, ${shortDate}`;
  const todayYear = todayIso.slice(0, 4);
  return m[1] === todayYear ? shortDate : `${shortDate} ${m[1]}`;
}

export type BankingDayGroup<T extends TransactionWithRunningBalance = TransactionWithRunningBalance> = {
  date: string;
  label: string;
  expenseMinor: number;
  incomeMinor: number;
  items: T[];
};

/**
 * Groups running-balance transactions by day (Monobank-style feed) preserving newest-first order.
 */
export function groupTransactionsByDay<T extends TransactionWithRunningBalance>(
  transactions: readonly T[],
  todayIso: string,
): BankingDayGroup<T>[] {
  const groups: BankingDayGroup<T>[] = [];
  const byDate = new Map<string, BankingDayGroup<T>>();

  for (const tx of transactions) {
    let group = byDate.get(tx.occurred_on);
    if (!group) {
      group = {
        date: tx.occurred_on,
        label: formatBankingDayLabel(tx.occurred_on, todayIso),
        expenseMinor: 0,
        incomeMinor: 0,
        items: [],
      };
      byDate.set(tx.occurred_on, group);
      groups.push(group);
    }
    group.items.push(tx);
    if (tx.kind === 'expense') group.expenseMinor += Number(tx.amount_minor);
    if (tx.kind === 'income') group.incomeMinor += Number(tx.amount_minor);
  }

  return groups;
}

export type DailyGuideline = {
  daysLeft: number;
  perDayMinor: number;
};

/**
 * Computes honest daily spending allowance from free money until a target date (inclusive).
 */
export function computeDailyGuidelineMinor(
  freeMinor: number | null,
  todayIso: string,
  untilDateIso?: string | null,
): DailyGuideline | null {
  if (freeMinor === null || !Number.isFinite(freeMinor)) return null;
  const startMs = isoDateToUtcMs(todayIso);
  if (startMs === null) return null;

  let endMs = untilDateIso ? isoDateToUtcMs(untilDateIso) : null;
  if (endMs === null) {
    const year = Number(todayIso.slice(0, 4));
    const month = Number(todayIso.slice(5, 7));
    endMs = Date.UTC(year, month, 0); // last day of current month
  }

  const diffDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
  const daysLeft = Math.max(1, diffDays);
  const perDayMinor = freeMinor <= 0 ? 0 : Math.floor(freeMinor / daysLeft);
  return { daysLeft, perDayMinor };
}

export type DebtMotivatorPreset = {
  extraMinor: number;
  feasible: boolean;
  months: number | null;
  monthsSaved: number;
  daysSavedApprox: number;
  interestSavedMinor: number;
};

export function computeDebtMotivatorPresets(
  openOweDebts: Array<{
    id: string;
    counterparty: string;
    remaining_minor: number;
    interest_rate_bps: number | null;
    minimum_payment_minor: number | null;
  }>,
  strategy: DebtStrategyType,
  extraAmountsMinor: readonly number[],
): DebtMotivatorPreset[] {
  const baseline = computeDebtStrategy(openOweDebts, strategy, 0);

  return extraAmountsMinor.map((extraMinor) => {
    const scenario = computeDebtStrategy(openOweDebts, strategy, extraMinor);
    const savings = computeDebtSavings(baseline, scenario);
    return {
      extraMinor,
      feasible: scenario.feasible,
      months: scenario.months,
      monthsSaved: savings?.months_saved ?? 0,
      daysSavedApprox: savings?.days_saved_approx ?? 0,
      interestSavedMinor: savings?.interest_saved_minor ?? 0,
    };
  });
}
