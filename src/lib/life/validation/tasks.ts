import { z } from 'zod';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import { projectPassportSchema } from '../domain/project-passport';
import { postponementReasons } from '../domain/postponement';

const isoDate = z
  .string({ error: 'Очікується дата у форматі YYYY-MM-DD' })
  .refine(isValidIsoDate, 'Очікується дата у форматі YYYY-MM-DD');

const isoDateTime = z.iso.datetime({ offset: true, error: 'Некоректна дата й час' });

export const idSchema = z.uuid({ error: 'Некоректний ідентифікатор' });

export const taskStatusSchema = z.enum(['todo', 'done', 'cancelled'], {
  error: 'Некоректний статус задачі',
});

export const recurrenceRuleSchema = z
  .object({
    freq: z.enum(['daily', 'weekly', 'monthly', 'yearly'], {
      error: 'Некоректна частота повторення',
    }),
    interval: z
      .number({ error: 'Вкажіть інтервал повторення' })
      .int('Інтервал має бути цілим числом')
      .min(1, 'Інтервал від 1 до 99')
      .max(99, 'Інтервал від 1 до 99'),
  })
  .strict();

const projectName = z
  .string({ error: 'Вкажіть назву проєкту' })
  .trim()
  .min(1, 'Вкажіть назву проєкту')
  .max(200, 'Назва проєкту задовга');

const taskTitle = z
  .string({ error: 'Вкажіть назву задачі' })
  .trim()
  .min(1, 'Вкажіть назву задачі')
  .max(500, 'Назва задачі задовга');

const priority = z
  .number({ error: 'Пріоритет має бути числом' })
  .int('Пріоритет має бути цілим числом')
  .min(0, 'Пріоритет від 0 до 3')
  .max(3, 'Пріоритет від 0 до 3');

const sortOrder = z.number({ error: 'Порядок має бути числом' }).int('Порядок має бути цілим числом');

const estimatedMinutes = z
  .number({ error: 'Тривалість має бути числом у хвилинах' })
  .int('Тривалість має бути цілим числом')
  .min(1, 'Тривалість від 1 до 1440 хв')
  .max(1440, 'Тривалість від 1 до 1440 хв');

export const LIFE_AREA_VALUES = [
  'personal',
  'money',
  'finance',
  'shop',
  'health',
  'kitchen',
  'car',
  'home',
  'people',
  'growth',
] as const;

export const complexityTierSchema = z.union([z.literal(1), z.literal(2), z.literal(3)], {
  error: 'Рівень складності від 1 до 3',
});

export const loggedMinutesSchema = z
  .number({ error: 'Відпрацьований час має бути числом у хвилинах' })
  .int('Відпрацьований час має бути цілим числом')
  .min(0, 'Відпрацьований час від 0 до 10080 хв')
  .max(10080, 'Відпрацьований час від 0 до 10080 хв');

export const lifeAreaEnum = z.enum(LIFE_AREA_VALUES, {
  error: 'Некоректна сфера життя',
});

const energyLevel = z.union([z.literal(1), z.literal(2), z.literal(3)], {
  error: 'Рівень енергії від 1 до 3',
});

const areaKey = lifeAreaEnum;

const waitingOn = z
  .string({ error: 'Некоректний опис очікування' })
  .trim()
  .max(200, 'Опис очікування задовгий');

const timeBlockPairMessage = 'Вкажіть і початок, і завершення тайм-блоку';
const timeBlockOrderMessage = 'Час завершення має бути пізніше за початок';

export const projectCreateSchema = z.object({
  id: idSchema,
  name: projectName,
  passport: projectPassportSchema.nullable().optional(),
  color: z.string({ error: 'Некоректний колір' }).nullable().optional(),
  complexity_tier: complexityTierSchema.optional(),
  area: lifeAreaEnum.nullable().optional(),
  sort_order: sortOrder.optional(),
});

export const projectUpdateSchema = z
  .object({
    name: projectName.optional(),
    passport: projectPassportSchema.nullable().optional(),
    color: z.string({ error: 'Некоректний колір' }).nullable().optional(),
    complexity_tier: complexityTierSchema.optional(),
    area: lifeAreaEnum.nullable().optional(),
    sort_order: sortOrder.optional(),
    archived: z.boolean({ error: 'Некоректне значення архіву' }).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), 'Немає змін');

export const taskCreateSchema = z
  .object({
    id: idSchema,
    title: taskTitle,
    notes: z.string({ error: 'Некоректні нотатки' }).nullable().optional(),
    project_id: idSchema.nullable().optional(),
    parent_task_id: idSchema.nullable().optional(),
    priority: priority.optional(),
    due_date: isoDate.nullable().optional(),
    remind_at: isoDateTime.nullable().optional(),
    scheduled_start: isoDateTime.nullable().optional(),
    scheduled_end: isoDateTime.nullable().optional(),
    recurrence_rule: recurrenceRuleSchema.nullable().optional(),
    sort_order: sortOrder.optional(),
    estimated_minutes: estimatedMinutes.nullable().optional(),
    interruptible: z.boolean({ error: 'Некоректний прапорець переривності' }).optional(),
    area: areaKey.nullable().optional(),
    energy_level: energyLevel.nullable().optional(),
    waiting_on: waitingOn.nullable().optional(),
    depends_on_task_id: idSchema.nullable().optional(),
    complexity_tier: complexityTierSchema.optional(),
    logged_minutes: loggedMinutesSchema.optional(),
    aim_id: idSchema.nullable().optional(),
  })
  .superRefine((value, ctx) => {
    const hasStart = value.scheduled_start != null;
    const hasEnd = value.scheduled_end != null;

    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: 'custom',
        path: [hasStart ? 'scheduled_end' : 'scheduled_start'],
        message: timeBlockPairMessage,
      });
    } else if (
      hasStart &&
      hasEnd &&
      Date.parse(value.scheduled_end as string) <= Date.parse(value.scheduled_start as string)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['scheduled_end'],
        message: timeBlockOrderMessage,
      });
    }

    if (value.recurrence_rule != null && value.due_date == null) {
      ctx.addIssue({
        code: 'custom',
        path: ['due_date'],
        message: 'Для повторюваної задачі потрібна дата виконання',
      });
    }
  });

export const postponementReviewSchema = z.object({
  count: z.number().int().min(3).max(2_147_483_647),
  reason: z.enum(Object.keys(postponementReasons) as [keyof typeof postponementReasons, ...(keyof typeof postponementReasons)[]]),
}).strict();

export const taskUpdateSchema = z
  .object({
    title: taskTitle,
    notes: z.string({ error: 'Некоректні нотатки' }).nullable().optional(),
    project_id: idSchema.nullable().optional(),
    parent_task_id: idSchema.nullable().optional(),
    priority: priority.optional(),
    status: taskStatusSchema.optional(),
    postponement_review: postponementReviewSchema.optional(),
    due_date: isoDate.nullable().optional(),
    remind_at: isoDateTime.nullable().optional(),
    scheduled_start: isoDateTime.nullable().optional(),
    scheduled_end: isoDateTime.nullable().optional(),
    recurrence_rule: recurrenceRuleSchema.nullable().optional(),
    sort_order: sortOrder.optional(),
    estimated_minutes: estimatedMinutes.nullable().optional(),
    interruptible: z.boolean({ error: 'Некоректний прапорець переривності' }).optional(),
    area: areaKey.nullable().optional(),
    energy_level: energyLevel.nullable().optional(),
    waiting_on: waitingOn.nullable().optional(),
    depends_on_task_id: idSchema.nullable().optional(),
    complexity_tier: complexityTierSchema.optional(),
    logged_minutes: loggedMinutesSchema.optional(),
    aim_id: idSchema.nullable().optional(),
  })
  .partial()
  .superRefine((value, ctx) => {
    if (!Object.values(value).some((item) => item !== undefined)) {
      ctx.addIssue({ code: 'custom', message: 'Немає змін' });
      return;
    }

    if (value.postponement_review && Object.keys(value).some(key => key !== 'postponement_review')) {
      ctx.addIssue({ code: 'custom', path: ['postponement_review'], message: 'Збережи причину окремо від редагування задачі' });
    }

    // У PATCH перевіряємо тайм-блок лише коли обидва поля присутні в патчі;
    // інакше сервіс звірить їх з ефективними значеннями наявної задачі.
    if ('scheduled_start' in value && 'scheduled_end' in value) {
      const start = value.scheduled_start;
      const end = value.scheduled_end;

      if ((start == null) !== (end == null)) {
        ctx.addIssue({
          code: 'custom',
          path: [start == null ? 'scheduled_start' : 'scheduled_end'],
          message: timeBlockPairMessage,
        });
      } else if (start != null && end != null && Date.parse(end) <= Date.parse(start)) {
        ctx.addIssue({
          code: 'custom',
          path: ['scheduled_end'],
          message: timeBlockOrderMessage,
        });
      }
    }
  });

export const taskQuerySchema = z.object({
  project_id: idSchema.optional(),
  parent_task_id: idSchema.optional(),
  status: taskStatusSchema.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});
