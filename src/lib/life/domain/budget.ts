import { z } from 'zod';
import { isValidIsoDate } from './dates';
import { addDaysIso } from './recurrence';

export const budgetSchema = z.object({
  days: z.number().int().min(1).max(365),
  items: z.array(z.object({
    id: z.string().uuid(),
    title: z.string().trim().min(1).max(150),
    due: z.number().int().positive().max(1e12),
    date: z.string().refine(isValidIsoDate),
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
