'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { z, ZodError } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone, isValidIsoDate } from '@/lib/life/domain/dates';
import {
  normalizeJournalArea,
  normalizeV2Area,
} from '@/lib/life/domain/inbox-notes';
import {
  blankDetails,
  entrySchema,
  journalSchema,
  type Entry,
} from '@/lib/life/domain/journal';
import type { Plan } from '@/lib/life/domain/plan';
import { createAim } from '@/lib/life/services/aims';
import { planSnapshot, savePlan } from '@/lib/life/services/plan';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { createTask } from '@/lib/life/services/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import {
  complexityTierSchema,
  idSchema,
  taskCreateSchema,
} from '@/lib/life/validation/tasks';

export type InboxActionResult = {
  ok: boolean;
  id?: string;
  error?: string;
};

const isoDateOrEmpty = z
  .string()
  .refine((v) => v === '' || isValidIsoDate(v), 'Очікується дата у форматі YYYY-MM-DD');

const saveEntryInputSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(['thought', 'note', 'diary', 'win', 'experiment']),
  area: z.string().min(1).max(32),
  title: z.string().trim().min(1, 'Введи заголовок').max(140, 'Заголовок до 140 символів'),
  text: z.string().trim().max(1000, 'Текст до 1000 символів').optional().default(''),
  day: isoDateOrEmpty.optional(),
  due: isoDateOrEmpty.optional(),
  link: z
    .string()
    .trim()
    .max(800)
    .refine(
      (v) => v === '' || /^https:\/\/.+/i.test(v),
      'Посилання має починатися з https://',
    )
    .optional(),
  outcome: z.string().trim().max(400).optional(),
  result: z.string().trim().max(400).optional(),
  source: z.string().uuid().optional(),
  archived: z.boolean().optional(),
});

const convertToTaskInputSchema = z.object({
  entryId: idSchema,
  projectId: z.string().uuid().nullable().optional(),
  dueDate: z
    .string()
    .refine(isValidIsoDate, 'Некоректна дата')
    .nullable()
    .optional(),
  estimatedMinutes: z.number().int().min(1).max(1440).nullable().optional(),
  priority: z.number().int().min(0).max(3).optional(),
  complexityTier: complexityTierSchema.optional(),
});

const promoteToAimInputSchema = z.object({
  entryId: idSchema,
  kind: z.enum(['goal', 'dream']).default('goal'),
  sprintWeeks: z.union([z.literal(4), z.literal(12), z.literal(52)]).nullable().optional(),
});

function toError(error: unknown, fallback = 'Не вдалося зберегти. Спробуй ще раз.'): InboxActionResult {
  unstable_rethrow(error);
  if (error instanceof ZodError) {
    return { ok: false, error: error.issues[0]?.message ?? fallback };
  }
  if (error instanceof LifeApiError) {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: fallback };
}

function revalidateInboxRoutes(): void {
  revalidatePath('/life', 'layout');
  revalidatePath('/life');
  revalidatePath('/life/inbox');
  revalidatePath('/life/notes');
  revalidatePath('/life/search');
  revalidatePath('/life/tasks');
  revalidatePath('/life/plans');
}

async function mutateJournalWithRetry<T>(
  supabase: LifeSupabase,
  userId: string,
  mutator: (entries: Entry[], body: Plan) => { nextEntries: Entry[]; result: T; patch?: Partial<Plan> },
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const snapshot = await planSnapshot(supabase, userId);
    const current = snapshot.body.journal ?? [];
    const { nextEntries, result, patch } = mutator(current, snapshot.body);
    const validated = journalSchema.safeParse(nextEntries);
    if (!validated.success) {
      throw new LifeApiError(
        'JOURNAL_INVALID',
        'Перевір поля. Журнал вміщує до 300 записів разом з архівом.',
        400,
      );
    }
    try {
      await savePlan(supabase, userId, {
        revision: snapshot.revision,
        body: { ...snapshot.body, ...patch, journal: validated.data },
      });
      return result;
    } catch (error) {
      if (attempt === 0 && error instanceof LifeApiError && error.status === 409) {
        continue;
      }
      throw error;
    }
  }
  throw new LifeApiError('STALE_PLAN', 'Дані щойно оновилися. Спробуй ще раз.', 409);
}

export async function saveJournalEntryAction(
  raw: z.input<typeof saveEntryInputSchema>,
): Promise<InboxActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const input = saveEntryInputSchema.parse(raw);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const area = normalizeJournalArea(input.area);
    const entryId = input.id ?? crypto.randomUUID();

    const savedId = await mutateJournalWithRetry(supabase, user.id, (entries) => {
      const existing = entries.find((e) => e.id === entryId);
      const hasDetailInput =
        input.link !== undefined || input.outcome !== undefined || input.result !== undefined;
      const mergedDetail = hasDetailInput || existing?.detail
        ? {
            ...blankDetails,
            ...(existing?.detail ?? {}),
            ...(input.link !== undefined ? { link: input.link } : {}),
            ...(input.outcome !== undefined ? { outcome: input.outcome } : {}),
            ...(input.result !== undefined ? { result: input.result } : {}),
          }
        : undefined;

      const candidate = entrySchema.parse({
        ...(existing ?? {}),
        id: entryId,
        kind: input.kind,
        area,
        title: input.title,
        text: input.text ?? '',
        day: input.day || existing?.day || today,
        due: input.due ?? existing?.due ?? '',
        archived: input.archived ?? existing?.archived ?? false,
        completed: existing?.completed ?? '',
        ...(input.source ? { source: input.source } : existing?.source ? { source: existing.source } : {}),
        ...(mergedDetail ? { detail: mergedDetail } : {}),
      });

      const nextEntries = existing
        ? entries.map((e) => (e.id === entryId ? candidate : e))
        : [candidate, ...entries];

      return { nextEntries, result: entryId };
    });

    revalidateInboxRoutes();
    return { ok: true, id: savedId };
  } catch (error) {
    return toError(error);
  }
}

export async function convertThoughtToNoteAction(entryId: string): Promise<InboxActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = idSchema.parse(entryId);
    await mutateJournalWithRetry(supabase, user.id, (entries) => {
      const target = entries.find((e) => e.id === id);
      if (!target) {
        throw new LifeApiError('NOT_FOUND', 'Запис не знайдено', 404);
      }
      const nextEntries = entries.map((e) =>
        e.id === id ? { ...e, kind: 'note' as const, archived: false } : e,
      );
      return { nextEntries, result: id };
    });

    revalidateInboxRoutes();
    return { ok: true, id };
  } catch (error) {
    return toError(error);
  }
}

export async function toggleJournalArchiveAction(
  entryId: string,
  archived: boolean,
): Promise<InboxActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = idSchema.parse(entryId);
    await mutateJournalWithRetry(supabase, user.id, (entries) => {
      if (!entries.some((e) => e.id === id)) {
        throw new LifeApiError('NOT_FOUND', 'Запис не знайдено', 404);
      }
      const nextEntries = entries.map((e) => (e.id === id ? { ...e, archived } : e));
      return { nextEntries, result: id };
    });

    revalidateInboxRoutes();
    return { ok: true, id };
  } catch (error) {
    return toError(error);
  }
}

export async function deleteJournalEntryAction(entryId: string): Promise<InboxActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = idSchema.parse(entryId);
    await mutateJournalWithRetry(supabase, user.id, (entries) => {
      const hasRelated = entries.some((e) => e.detail?.card === id);
      if (hasRelated) {
        throw new LifeApiError(
          'HAS_RELATED',
          'Перед видаленням від’єднай пов’язані записи.',
          409,
        );
      }
      const nextEntries = entries.filter((e) => e.id !== id);
      return { nextEntries, result: id };
    });

    revalidateInboxRoutes();
    return { ok: true, id };
  } catch (error) {
    return toError(error);
  }
}

export async function convertInboxToTaskAction(
  raw: z.input<typeof convertToTaskInputSchema>,
): Promise<InboxActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const input = convertToTaskInputSchema.parse(raw);
    const [{ settings }, snapshot] = await Promise.all([
      getOrCreateSettings(supabase, user.id),
      planSnapshot(supabase, user.id),
    ]);
    const today = dateInTimeZone(settings.timezone);
    const entry = (snapshot.body.journal ?? []).find(
      (e) => e.id === input.entryId && !e.archived,
    );
    if (!entry) {
      return { ok: false, error: 'Запис не знайдено або вже в архіві.' };
    }

    await createTask(
      supabase,
      user.id,
      taskCreateSchema.parse({
        id: entry.id,
        title: entry.title,
        notes: entry.text || null,
        due_date: input.dueDate !== undefined ? input.dueDate : entry.due || null,
        project_id: input.projectId ?? null,
        area: normalizeV2Area(entry.area),
        estimated_minutes: input.estimatedMinutes ?? null,
        priority: input.priority ?? 0,
        complexity_tier: input.complexityTier ?? 1,
      }),
    );

    // Mark original thought completed so Inbox queue AND Android widgets immediately stay in sync
    if (entry.kind === 'thought' && !entry.completed) {
      await mutateJournalWithRetry(supabase, user.id, (entries) => ({
        nextEntries: entries.map((e) =>
          e.id === entry.id ? { ...e, completed: today } : e,
        ),
        result: entry.id,
      }));
    }

    revalidateInboxRoutes();
    return { ok: true, id: entry.id };
  } catch (error) {
    return toError(error, 'Не вдалося створити задачу. Онови сторінку й спробуй ще раз.');
  }
}

export async function promoteInboxToAimAction(
  raw: z.input<typeof promoteToAimInputSchema>,
): Promise<InboxActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const input = promoteToAimInputSchema.parse(raw);
    const snapshot = await planSnapshot(supabase, user.id);
    const entry = (snapshot.body.journal ?? []).find(
      (e) => e.id === input.entryId && !e.archived,
    );
    if (!entry) {
      return { ok: false, error: 'Запис не знайдено або він в архіві.' };
    }

    const aim = await createAim(supabase, user.id, {
      kind: input.kind,
      title: entry.title,
      description: entry.text,
      area: normalizeV2Area(entry.area),
      target_date: entry.due || null,
      sprint_weeks: input.kind === 'goal' ? (input.sprintWeeks ?? 12) : null,
      complexity_tier: 2,
    });

    await mutateJournalWithRetry(supabase, user.id, (entries) => ({
      nextEntries: entries.map((e) =>
        e.id === entry.id
          ? {
              ...e,
              kind: e.kind === 'thought' ? ('note' as const) : e.kind,
              detail: {
                ...blankDetails,
                ...(e.detail ?? {}),
                goal: aim.id,
              },
            }
          : e,
      ),
      result: aim.id,
    }));

    revalidateInboxRoutes();
    return { ok: true, id: aim.id };
  } catch (error) {
    return toError(error, 'Не вдалося створити ціль у V2.');
  }
}
