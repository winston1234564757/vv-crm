import { z } from 'zod';
import { isoDateSchema, uuidSchema } from './finance';

export const debtDirectionSchema = z.enum(['owe', 'owed_to_me']);
export const scheduleModeSchema = z.enum(['annuity', 'differentiated', 'minimum']);
export const strategySchema = z.enum(['snowball', 'avalanche']);

export const debtCreateSchema = z
  .object({
    id: uuidSchema,
    direction: debtDirectionSchema,
    counterparty: z.string().trim().min(1, 'Вкажіть контрагента').max(200),
    principal_minor: z.number().int().positive('Сума боргу має бути більшою за нуль'),
    interest_rate_bps: z.number().int().min(0).max(100000).nullable().optional(),
    start_date: isoDateSchema,
    due_date: isoDateSchema.nullable().optional(),
    minimum_payment_minor: z.number().int().positive().nullable().optional(),
    payment_day: z.number().int().min(1).max(31).nullable().optional(),
    note: z.string().trim().max(500).nullable().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.due_date && v.due_date < v.start_date) {
      ctx.addIssue({
        code: 'custom',
        path: ['due_date'],
        message: 'Дата погашення не може бути раніше дати початку',
      });
    }
  });

export const debtUpdateSchema = z
  .object({
    direction: debtDirectionSchema,
    counterparty: z.string().trim().min(1).max(200),
    principal_minor: z.number().int().positive(),
    interest_rate_bps: z.number().int().min(0).max(100000).nullable(),
    start_date: isoDateSchema,
    due_date: isoDateSchema.nullable(),
    minimum_payment_minor: z.number().int().positive().nullable(),
    payment_day: z.number().int().min(1).max(31).nullable(),
    note: z.string().trim().max(500).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');

export const debtPaymentCreateSchema = z.object({
  id: uuidSchema,
  amount_minor: z.number().int().safe().positive('Сума платежу має бути більшою за нуль'),
  fee_minor: z.number().int().safe().nonnegative().optional(),
  manual_interest_minor: z.number().int().safe().nonnegative().nullable().optional(),
  quoted_interest_minor: z.number().int().safe().nonnegative().optional(),
  quoted_balance_minor: z.number().int().safe().nonnegative().optional(),
  paid_on: isoDateSchema,
  account_id: uuidSchema,
  transaction_id: uuidSchema.optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export const debtPaymentUpdateSchema = z
  .object({
    fee_minor: z.number().int().safe().nonnegative(),
    manual_interest_minor: z.number().int().safe().nonnegative().nullable(),
    amount_minor: z.number().int().positive(),
    paid_on: isoDateSchema,
    account_id: uuidSchema.nullable(),
    note: z.string().trim().max(500).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Немає змін');
