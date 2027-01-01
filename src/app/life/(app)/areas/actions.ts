'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { z, ZodError } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import {
  addShoppingItemsBatch,
  createAreaEntity,
  createAreaEvent,
  createMeal,
  deleteAreaEntity,
  deleteAreaEvent,
  deleteMeal,
  toggleAreaEventCompleted,
  updateAreaEntity,
  upsertMeasurement,
} from '@/lib/life/services/areas';
import { planSnapshot } from '@/lib/life/services/plan';
import { createTask } from '@/lib/life/services/tasks';
import { lifeAreaEnum, taskCreateSchema } from '@/lib/life/validation/tasks';

export type AreaActionResult = {
  ok: boolean;
  id?: string;
  error?: string;
};

const uuidSchema = z.uuid({ error: 'Некоректний ідентифікатор' });

function toError(error: unknown): AreaActionResult {
  unstable_rethrow(error);
  if (error instanceof ZodError) {
    return { ok: false, error: error.issues[0]?.message ?? 'Перевір заповнені поля' };
  }
  if (error instanceof LifeApiError) {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: 'Не вдалося зберегти зміни. Спробуй ще раз.' };
}

function revalidateAreaRoutes() {
  revalidatePath('/life/areas');
  revalidatePath('/life');
  revalidatePath('/life/tasks');
}

// Legacy exports kept for Journal.tsx / Plans backward compatibility
export async function taskFromStep(revision: number, id: string) {
  const { user, supabase } = await requireLifePageUser();
  const snapshot = await planSnapshot(supabase, user.id);
  const event = snapshot.body.projectLog?.find((e) => e.id === id && e.kind === 'step');
  if (!event || snapshot.revision !== revision) return 'Крок змінився. Онови плани.';
  await createTask(
    supabase,
    user.id,
    taskCreateSchema.parse({
      id: event.id,
      title: event.text.slice(0, 140),
      notes: event.text.length > 140 ? event.text : null,
      due_date: null,
      project_id: event.project,
    }),
  );
  revalidatePath('/life', 'layout');
  return '';
}

export async function taskFromEntry(revision: number, id: string, project: string) {
  const { user, supabase } = await requireLifePageUser();
  const snapshot = await planSnapshot(supabase, user.id);
  const entry = snapshot.body.journal?.find((e) => e.id === id && !e.archived);
  if (!entry || snapshot.revision !== revision) return 'Запис змінився. Онови сторінку.';
  await createTask(
    supabase,
    user.id,
    taskCreateSchema.parse({
      id: entry.id,
      title: entry.title,
      notes: entry.text || null,
      due_date: entry.due || null,
      project_id: project || null,
    }),
  );
  revalidatePath('/life', 'layout');
  return '';
}

// ================= V2 AREAS SERVER ACTIONS =================

export async function createAreaEntityAction(input: {
  area: string;
  kind: 'person' | 'vehicle' | 'household' | 'recipe' | 'skill';
  title: string;
  notes?: string;
  metadata?: Record<string, unknown>;
}): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const row = await createAreaEntity(supabase, user.id, input);
    revalidateAreaRoutes();
    return { ok: true, id: row.id };
  } catch (error) {
    return toError(error);
  }
}

export async function updateAreaEntityAction(
  id: string,
  input: {
    title?: string;
    notes?: string;
    metadata?: Record<string, unknown>;
    archived?: boolean;
  },
): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    const row = await updateAreaEntity(supabase, user.id, validId, input);
    revalidateAreaRoutes();
    return { ok: true, id: row.id };
  } catch (error) {
    return toError(error);
  }
}

export async function deleteAreaEntityAction(id: string): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    await deleteAreaEntity(supabase, user.id, validId);
    revalidateAreaRoutes();
    return { ok: true, id: validId };
  } catch (error) {
    return toError(error);
  }
}

export async function createAreaEventAction(input: {
  area: string;
  kind: string;
  entity_id?: string | null;
  title: string;
  body?: string;
  occurred_on: string;
  due_date?: string | null;
  completed?: boolean;
  metric_value?: number | null;
  estimate_minor?: number | null;
  reserve_in_budget?: boolean;
  facts?: Record<string, unknown>;
}): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const row = await createAreaEvent(supabase, user.id, {
      area: input.area,
      kind: input.kind,
      entity_id: input.entity_id ?? null,
      title: input.title,
      body: input.body ?? '',
      occurred_on: input.occurred_on,
      due_date: input.due_date ?? null,
      completed: input.completed ?? false,
      metric_value: input.metric_value ?? null,
      estimate_minor: input.estimate_minor ?? null,
      reserve_in_budget: input.reserve_in_budget ?? false,
      facts: input.facts ?? {},
    });
    revalidateAreaRoutes();
    return { ok: true, id: row.id };
  } catch (error) {
    return toError(error);
  }
}

export async function toggleAreaEventAction(
  id: string,
  completed: boolean,
): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    await toggleAreaEventCompleted(supabase, user.id, validId, completed);
    revalidateAreaRoutes();
    return { ok: true, id: validId };
  } catch (error) {
    return toError(error);
  }
}

export async function deleteAreaEventAction(id: string): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    await deleteAreaEvent(supabase, user.id, validId);
    revalidateAreaRoutes();
    return { ok: true, id: validId };
  } catch (error) {
    return toError(error);
  }
}

export async function createTaskFromAreaEventAction(eventId: string): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(eventId);
    const { data: ev, error } = await supabase
      .from('life_area_events')
      .select('id, area, title, body, due_date, task_id')
      .eq('id', validId)
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .maybeSingle();
    if (error) throw error;
    if (!ev) return { ok: false, error: 'Запис сфери не знайдено' };
    if (ev.task_id) return { ok: true, id: ev.task_id };

    const areaParsed = lifeAreaEnum.safeParse(ev.area === 'money' ? 'finance' : ev.area);
    // Deterministic task id = ev.id makes concurrent double-clicks idempotent inside createTask
    const { task } = await createTask(
      supabase,
      user.id,
      taskCreateSchema.parse({
        id: ev.id,
        title: ev.title.slice(0, 140),
        notes: ev.body || null,
        due_date: ev.due_date || null,
        area: areaParsed.success ? areaParsed.data : null,
        priority: 1,
      }),
    );

    const { error: linkError } = await supabase
      .from('life_area_events')
      .update({ task_id: task.id, updated_at: new Date().toISOString() })
      .eq('id', validId)
      .eq('user_id', user.id);
    if (linkError) throw linkError;

    revalidateAreaRoutes();
    return { ok: true, id: task.id };
  } catch (error) {
    return toError(error);
  }
}

export async function addRecipeToShoppingAction(input: {
  recipeTitle: string;
  today: string;
  items: { name: string; qty: number; unit: string }[];
}): Promise<{ ok: boolean; addedCount?: number; skippedDuplicates?: number; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsed = z
      .object({
        recipeTitle: z.string().trim().min(1).max(160),
        today: z.string().refine(isValidIsoDate, 'Некоректна дата'),
        items: z
          .array(
            z.object({
              name: z.string().trim().min(1).max(120),
              qty: z.number().positive().max(100000),
              unit: z.string().trim().max(16),
            }),
          )
          .min(1, 'Усі продукти вже є в запасах')
          .max(30),
      })
      .parse(input);

    const result = await addShoppingItemsBatch(
      supabase,
      user.id,
      parsed.today,
      parsed.recipeTitle,
      parsed.items,
    );
    revalidateAreaRoutes();
    return {
      ok: true,
      addedCount: result.addedCount,
      skippedDuplicates: result.skippedDuplicates,
    };
  } catch (error) {
    return toError(error);
  }
}

export async function logMealFromKitchenAction(input: {
  day: string;
  recipe_key?: string | null;
  title: string;
  portions?: number;
  kcal?: number | null;
  protein_g?: number | null;
}): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const tenths = Math.max(1, Math.min(1000, Math.round((input.portions ?? 1) * 10)));
    const row = await createMeal(supabase, user.id, {
      day: input.day,
      recipe_key: input.recipe_key ?? null,
      title: input.title,
      tenths,
      kcal: input.kcal ?? null,
      protein_g: input.protein_g ?? null,
    });
    revalidateAreaRoutes();
    return { ok: true, id: row.id };
  } catch (error) {
    return toError(error);
  }
}

export async function deleteMealAction(id: string): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    await deleteMeal(supabase, user.id, validId);
    revalidateAreaRoutes();
    return { ok: true, id: validId };
  } catch (error) {
    return toError(error);
  }
}

export async function saveHealthMeasurementAction(input: {
  day: string;
  weight_kg?: number | null;
  energy?: number | null;
  training_minutes?: number | null;
  steps?: number | null;
  sleep_minutes?: number | null;
  note?: string;
}): Promise<AreaActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const weightGrams =
      input.weight_kg !== undefined
        ? input.weight_kg === null
          ? null
          : Math.round(input.weight_kg * 1000)
        : undefined;
    const row = await upsertMeasurement(supabase, user.id, {
      day: input.day,
      source: 'manual',
      ...(weightGrams !== undefined ? { weight_grams: weightGrams } : {}),
      ...(input.energy !== undefined ? { energy: input.energy } : {}),
      ...(input.training_minutes !== undefined ? { training_minutes: input.training_minutes } : {}),
      ...(input.steps !== undefined ? { steps: input.steps } : {}),
      ...(input.sleep_minutes !== undefined ? { sleep_minutes: input.sleep_minutes } : {}),
      ...(input.note !== undefined ? { note: input.note } : {}),
    });
    revalidateAreaRoutes();
    return { ok: true, id: row.id };
  } catch (error) {
    return toError(error);
  }
}
