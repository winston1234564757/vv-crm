import { z } from 'zod';
import { isValidIsoDate } from './dates';
import { addDaysIso } from './recurrence';

export const budgetSchema = z.object({
  occurrences:z.array(z.string().refine(key=>{
    const [id,date,...rest]=key.split('/');
    return !rest.length&&z.string().uuid().safeParse(id).success&&!!date&&isValidIsoDate(date);
  })).max(600).refine(rows=>new Set(rows).size===rows.length).optional(),
  days: z.number().int().min(1).max(365),
  items: z.array(z.object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(150),
    due: z.number().int().positive().max(1e12),
    date: z.string().refine(isValidIsoDate),
    fundId: z.string().uuid().nullable().optional(),
  }).strict()).max(300).refine(rows => new Set(rows.map(r => r.id)).size === rows.length),
}).strict();

export function forecastBudget(plan: z.infer<typeof budgetSchema>, liquid: number, today: string) {
  const through = addDaysIso(today, plan.days - 1);
  let planned = 0;
  let deficitDate: string | null = liquid < 0 ? today : null;
  // Unpaid past-due items remain outstanding until explicitly removed.
  for (const item of [...plan.items].sort((a,b) => a.date.localeCompare(b.date))) {
    if (item.date > through) break;
    planned += item.due;
    if (planned > liquid) deficitDate ??= item.date < today ? today : item.date;
  }
  if (!Number.isSafeInteger(liquid) || !Number.isSafeInteger(liquid - planned)) {
    throw new RangeError('Сума поза межами точного розрахунку');
  }
  return {liquid, planned, free: liquid - planned, through, deficitDate};
}

type Reserve = { id: string; saved_minor: number };

export function summarizeFreeMoney(
  plan: z.infer<typeof budgetSchema>,
  liquid: number | null,
  today: string,
  reserves: readonly Reserve[] | null = [],
) {
  const through = addDaysIso(today, plan.days - 1);
  const obligations = plan.items.filter((item) => item.date <= through);
  const nextPaymentDate = obligations.reduce<string | null>((nearest, {date}) =>
    date >= today && (nearest === null || date < nearest) ? date : nearest, null);
  const status = liquid === null || reserves === null ? 'unknown'
    : plan.items.length === 0 ? 'unconfigured' : 'ready';
  if (status !== 'ready' || liquid === null || reserves === null) {
    return {status, nextPaymentDate, freeUntilNextMinor: null, dailySafeMinor: null};
  }

  const remaining = new Map(reserves.map(({id, saved_minor}) => [id, Math.max(0, saved_minor)]));
  const reserved = [...remaining.values()].reduce((sum, amount) => sum + amount, 0);
  let uncovered = 0;
  let nearestUncovered = 0;
  for (const item of obligations.sort((a, b) => a.date.localeCompare(b.date))) {
    const available = item.fundId ? remaining.get(item.fundId) ?? 0 : 0;
    const covered = Math.min(item.due, available);
    if (item.fundId) remaining.set(item.fundId, available - covered);
    const unpaid = item.due - covered;
    uncovered += unpaid;
    if (item.date < today || item.date === nextPaymentDate) nearestUncovered += unpaid;
  }
  const freeUntilNextMinor = liquid - reserved - nearestUncovered;
  const freeThroughMinor = liquid - reserved - uncovered;
  if (![liquid, reserved, freeUntilNextMinor, freeThroughMinor].every(Number.isSafeInteger)) {
    throw new RangeError('Сума поза межами точного розрахунку');
  }
  return {status, nextPaymentDate, freeUntilNextMinor, dailySafeMinor: Math.floor(freeThroughMinor / plan.days)};
}
