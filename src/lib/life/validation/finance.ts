import { z } from 'zod';
import { isValidIsoDate } from '@/lib/life/domain/dates';

const uuidSchema = z.string().uuid('Некоректний ідентифікатор');
const isoDateSchema = z.string().refine(isValidIsoDate, 'Некоректна дата (YYYY-MM-DD)');
const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])(-01)?$/, 'Некоректний місяць (YYYY-MM)');
const minorNonNeg = z.number().int('Сума має бути цілим числом копійок').min(0, 'Сума не може бути відʼємною');
const minorPos = z.number().int('Сума має бути цілим числом копійок').positive('Сума має бути більшою за нуль');
const minorNonZero = z.number().int('Сума має бути цілим числом копійок').refine((v) => v !== 0, 'Сума не може дорівнювати нулю');

export const accountTypeSchema = z.enum(['cash', 'card', 'bank', 'savings']);
export const categoryKindSchema = z.enum(['income', 'expense']);
export const transactionKindSchema = z.enum(['income', 'expense', 'transfer']);
export const recurringFreqSchema = z.enum(['weekly', 'monthly', 'yearly']);
export const assetTypeSchema = z.enum(['property', 'investment', 'vehicle', 'other']);

export const accountCreateSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Вкажіть назву рахунку').max(120, 'Назва занадто довга'),
  type: accountTypeSchema,
  opening_balance_minor: z.number().int().default(0),
  color: z.string().trim().max(32).nullable().optional(),
  sort_order: z.number().int().default(0),
});

export const accountUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    type: accountTypeSchema,
    opening_balance_minor: z.number().int(),
    color: z.string().trim().max(32).nullable(),
    sort_order: z.number().int(),
    archived: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');

export const categoryCreateSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Вкажіть назву категорії').max(120, 'Назва занадто довга'),
  kind: categoryKindSchema,
  color: z.string().trim().max(32).nullable().optional(),
  sort_order: z.number().int().default(0),
});

export const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    kind: categoryKindSchema,
    color: z.string().trim().max(32).nullable(),
    sort_order: z.number().int(),
    archived: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');

export const transactionCreateSchema = z
  .object({
    id: uuidSchema,
    kind: transactionKindSchema,
    amount_minor: minorPos,
    account_id: uuidSchema,
    to_account_id: uuidSchema.nullable().optional(),
    category_id: uuidSchema.nullable().optional(),
    occurred_on: isoDateSchema,
    note: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.kind === 'transfer') {
      if (!v.to_account_id) {
        ctx.addIssue({ code: 'custom', path: ['to_account_id'], message: 'Оберіть рахунок призначення' });
      } else if (v.to_account_id === v.account_id) {
        ctx.addIssue({ code: 'custom', path: ['to_account_id'], message: 'Рахунки мають відрізнятися' });
      }
      if (v.category_id) {
        ctx.addIssue({ code: 'custom', path: ['category_id'], message: 'Для переказу категорія не вказується' });
      }
    } else {
      if (!v.category_id) {
        ctx.addIssue({ code: 'custom', path: ['category_id'], message: 'Оберіть категорію' });
      }
      if (v.to_account_id) {
        ctx.addIssue({ code: 'custom', path: ['to_account_id'], message: 'Другий рахунок лише для переказів' });
      }
    }
  });

export const transactionUpdateSchema = z
  .object({
    kind: transactionKindSchema,
    amount_minor: minorPos,
    account_id: uuidSchema,
    to_account_id: uuidSchema.nullable(),
    category_id: uuidSchema.nullable(),
    occurred_on: isoDateSchema,
    note: z.string().trim().max(500).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');

export const budgetUpsertSchema = z.object({
  id: uuidSchema.optional(),
  category_id: uuidSchema,
  month: monthSchema,
  planned_minor: minorNonNeg,
});

export const recurringCreateSchema = z.object({
  id: uuidSchema,
  kind: categoryKindSchema,
  amount_minor: minorPos,
  account_id: uuidSchema,
  category_id: uuidSchema,
  note: z.string().trim().max(500).nullable().optional(),
  freq: recurringFreqSchema,
  interval: z.number().int().min(1).max(99).default(1),
  anchor_date: isoDateSchema,
  next_occurrence: isoDateSchema.optional(),
  end_date: isoDateSchema.nullable().optional(),
});

export const recurringUpdateSchema = z
  .object({
    kind: categoryKindSchema,
    amount_minor: minorPos,
    account_id: uuidSchema,
    category_id: uuidSchema,
    note: z.string().trim().max(500).nullable(),
    freq: recurringFreqSchema,
    interval: z.number().int().min(1).max(99),
    anchor_date: isoDateSchema,
    next_occurrence: isoDateSchema,
    end_date: isoDateSchema.nullable(),
    active: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');

export const recurringConfirmSchema = z.object({
  occurrence_date: isoDateSchema,
  transaction_id: uuidSchema,
});

export const sinkingFundCreateSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Вкажіть назву цілі').max(120),
  target_minor: minorPos,
  target_date: isoDateSchema.nullable().optional(),
  color: z.string().trim().max(32).nullable().optional(),
});

export const sinkingFundUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    target_minor: minorPos,
    target_date: isoDateSchema.nullable(),
    color: z.string().trim().max(32).nullable(),
    archived: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');

export const fundContributionCreateSchema = z.object({
  id: uuidSchema,
  amount_minor: minorNonZero,
  occurred_on: isoDateSchema,
  note: z.string().trim().max(500).nullable().optional(),
});

export const assetCreateSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Вкажіть назву активу').max(120),
  type: assetTypeSchema,
  acquired_on: isoDateSchema,
  note: z.string().trim().max(500).nullable().optional(),
  valuation_id: uuidSchema.optional(),
  value_minor: minorNonNeg,
  valued_on: isoDateSchema.optional(),
});

export const assetUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    type: assetTypeSchema,
    acquired_on: isoDateSchema,
    note: z.string().trim().max(500).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');

export const assetValuationCreateSchema = z.object({
  id: uuidSchema,
  valued_on: isoDateSchema,
  value_minor: minorNonNeg,
});

export { monthSchema, isoDateSchema, uuidSchema };
