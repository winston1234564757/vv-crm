import { z } from 'zod';
import { isValidIsoDate } from './dates';

const checklist = z.array(z.object({
  title: z.string().trim().min(1).max(200),
  done: z.boolean(),
}).strict()).max(50);

export const projectPassportSchema = z.object({
  result: z.string().trim().max(1500),
  criteria: checklist,
  stages: checklist,
  budget_minor: z.number().int().nonnegative().max(1e12).nullable(),
  next_action: z.string().trim().max(500),
  pause_reason: z.string().trim().max(500),
  metric: z.string().trim().max(500),
  description: z.string().trim().max(1500).optional(),
  deadline: z.string().refine(value => value === '' || isValidIsoDate(value)).optional(),
  resources: z.string().trim().max(1500).optional(),
  risks: z.string().trim().max(1500).optional(),
  notes: z.string().trim().max(1500).optional(),
}).strict();

export type ProjectPassport = z.infer<typeof projectPassportSchema>;
