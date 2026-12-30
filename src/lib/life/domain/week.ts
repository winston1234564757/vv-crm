import { addDaysIso } from './recurrence';

export type Rhythm = { shifts: string[]; sessions: string[]; blocks: number; minutes: number };
export const initialRhythm: Rhythm = { shifts: [], sessions: [], blocks: 2, minutes: 30 };

export function thisWeek(days: string[], date: string) {
  const monday = addDaysIso(date, -((new Date(date+'T12:00:00Z').getUTCDay()+6)%7));
  return days.filter(d => d >= monday && d <= date).length;
}

export function toggleShift(rhythm: Rhythm, date: string): Rhythm {
  const shifts = rhythm.shifts.includes(date)
    ? rhythm.shifts.filter(d => d !== date)
    : [...rhythm.shifts, date].sort().slice(-366);
  return {...rhythm, shifts};
}

export type Purchase = {accountId: string; categoryId: string; amount: number; quick: boolean};
export function purchaseKey(p: Purchase) {
  return [p.accountId,p.categoryId,p.amount].join('/');
}

type Movement = {account_id:string; category_id:string|null; amount_minor:number; kind:string};
export function repeatPurchases(posted: readonly Movement[]) {
  const counts = new Map<string,number>();
  const result: Purchase[] = [];
  for (const row of posted) {
    if (row.kind !== 'expense' || !row.category_id || row.amount_minor <= 0) continue;
    const item = {accountId:row.account_id, categoryId:row.category_id, amount:row.amount_minor, quick:false};
    const key = purchaseKey(item);
    const count = (counts.get(key) ?? 0)+1;
    counts.set(key,count);
    if (count===3) result.push(item);
  }
  return result;
}
