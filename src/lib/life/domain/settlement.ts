import { isValidIsoDate } from './dates';

export function interestQuote(
  debt:{start_date:string;remaining_minor:number;interest_rate_bps:number|null},
  history:readonly {paid_on:string;carry_minor?:number;deleted_at?:string|null}[], date:string,
) {
  // History is ordered by paid_on, created_at and id, all descending.
  const last = history.find(p=>!p.deleted_at);
  const start = last && last.paid_on>debt.start_date ? last.paid_on : debt.start_date;
  if (!isValidIsoDate(date) || date<start) throw new Error('Невірна дата платежу');
  const days = (Date.parse(date)-Date.parse(start))/86400000;
  const product = BigInt(debt.remaining_minor)*BigInt(debt.interest_rate_bps ?? 0)*BigInt(days);
  const interest = Number((product+BigInt(1825000))/BigInt(3650000))+Number(last?.carry_minor ?? 0);
  if (!Number.isSafeInteger(interest)) throw new Error('Завелика сума');
  return {days,interest};
}

export function splitPayment(amount:number, due:number, fee:number, balance:number) {
  if (![amount,due,fee,balance].every(Number.isSafeInteger) || fee<0 || amount<=fee || due<0 || balance<=0) return null;
  const interest=Math.min(amount-fee,due);
  const principal=amount-fee-interest;
  return principal>balance ? null : {principal,interest,carry:due-interest};
}
