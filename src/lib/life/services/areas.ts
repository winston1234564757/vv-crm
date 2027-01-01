import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type {
  LifeAreaEntityRow,
  LifeAreaEventRow,
  LifeMealRow,
  LifeMeasurementRow,
} from '@/lib/life/domain/areas';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import type { Json } from '@/types/database';

const AREA_VALUES = [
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

const ENTITY_KIND_VALUES = ['person', 'vehicle', 'household', 'recipe', 'skill'] as const;

const uuidSchema = z.uuid({ error: 'Некоректний ідентифікатор' });
const isoDateSchema = z.string().refine(isValidIsoDate, 'Очікується дата YYYY-MM-DD');

export const areaEntityCreateSchema = z.object({
  id: uuidSchema.optional(),
  area: z.enum(AREA_VALUES),
  kind: z.enum(ENTITY_KIND_VALUES),
  title: z.string().trim().min(1, 'Вкажи назву').max(150, 'Назва до 150 символів'),
  notes: z.string().max(2000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const areaEntityUpdateSchema = z.object({
  title: z.string().trim().min(1).max(150).optional(),
  notes: z.string().max(2000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  archived: z.boolean().optional(),
});

export const areaEventCreateSchema = z.object({
  id: uuidSchema.optional(),
  area: z.enum(AREA_VALUES),
  kind: z.string().trim().min(1).max(32),
  entity_id: uuidSchema.nullable().optional(),
  project_id: uuidSchema.nullable().optional(),
  task_id: uuidSchema.nullable().optional(),
  title: z.string().trim().min(1, 'Вкажи назву').max(200, 'Назва до 200 символів'),
  body: z.string().max(4000).optional(),
  occurred_on: isoDateSchema,
  due_date: isoDateSchema.nullable().optional(),
  completed: z.boolean().optional(),
  metric_value: z.number().finite().nullable().optional(),
  estimate_minor: z.number().int().nonnegative().nullable().optional(),
  reserve_in_budget: z.boolean().optional(),
  facts: z.record(z.string(), z.unknown()).optional(),
});

export const measurementUpsertSchema = z.object({
  day: isoDateSchema,
  source: z.enum(['manual', 'health_connect']).default('manual'),
  weight_grams: z.number().int().min(10000).max(500000).nullable().optional(),
  steps: z.number().int().min(0).max(500000).nullable().optional(),
  sleep_minutes: z.number().int().min(1).max(1440).nullable().optional(),
  energy: z.number().int().min(1).max(5).nullable().optional(),
  training_minutes: z.number().int().min(0).max(1440).nullable().optional(),
  note: z.string().max(400).optional(),
  synced_at: z.string().datetime({ offset: true }).nullable().optional(),
});

export const mealCreateSchema = z.object({
  id: uuidSchema.optional(),
  day: isoDateSchema,
  recipe_key: z.string().trim().max(100).nullable().optional(),
  title: z.string().trim().min(1, 'Вкажи страву').max(160),
  tenths: z.number().int().min(1).max(1000).default(10),
  kcal: z.number().int().min(0).max(50000).nullable().optional(),
  protein_g: z.number().int().min(0).max(5000).nullable().optional(),
});

function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'));
}

function asObject(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export async function listAreaEntities(
  supabase: LifeSupabase,
  userId: string,
  area?: string,
): Promise<LifeAreaEntityRow[]> {
  let q = supabase
    .from('life_area_entities')
    .select('id, user_id, area, kind, title, notes, metadata, archived_at, created_at, updated_at, deleted_at')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('archived_at', null)
    .order('created_at', { ascending: false });
  if (area) q = q.eq('area', area);
  const { data, error } = await q;
  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    metadata: asObject(row.metadata),
  }));
}

export async function listAreaEvents(
  supabase: LifeSupabase,
  userId: string,
  area?: string,
  limit = 400,
): Promise<LifeAreaEventRow[]> {
  let q = supabase
    .from('life_area_events')
    .select(
      'id, user_id, area, kind, entity_id, project_id, aim_id, task_id, transaction_id, title, body, occurred_on, due_date, completed_at, metric_value, estimate_minor, reserve_in_budget, facts, archived_at, created_at, updated_at, deleted_at',
    )
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('archived_at', null)
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (area) q = q.eq('area', area);
  const { data, error } = await q;
  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    facts: asObject(row.facts),
  }));
}

export async function listMeasurements(
  supabase: LifeSupabase,
  userId: string,
  fromDay: string,
  toDay: string,
): Promise<LifeMeasurementRow[]> {
  const { data, error } = await supabase
    .from('life_measurements')
    .select(
      'id, user_id, day, source, weight_grams, steps, sleep_minutes, energy, training_minutes, note, synced_at, created_at, updated_at',
    )
    .eq('user_id', userId)
    .gte('day', fromDay)
    .lte('day', toDay)
    .order('day', { ascending: false });
  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ...row,
    source: row.source === 'health_connect' ? 'health_connect' : 'manual',
  }));
}

export async function listMeals(
  supabase: LifeSupabase,
  userId: string,
  fromDay: string,
  toDay: string,
): Promise<LifeMealRow[]> {
  const { data, error } = await supabase
    .from('life_meals')
    .select('id, user_id, day, recipe_key, title, tenths, kcal, protein_g, created_at, updated_at, deleted_at')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .gte('day', fromDay)
    .lte('day', toDay)
    .order('day', { ascending: false })
    .order('created_at', { ascending: false });
  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return data ?? [];
}

export async function createAreaEntity(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<LifeAreaEntityRow> {
  const input = areaEntityCreateSchema.parse(raw);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_area_entities')
    .insert({
      id: input.id ?? crypto.randomUUID(),
      user_id: userId,
      area: input.area,
      kind: input.kind,
      title: input.title,
      notes: input.notes ?? '',
      metadata: (input.metadata ?? {}) as Json,
      created_at: now,
      updated_at: now,
    })
    .select('id, user_id, area, kind, title, notes, metadata, archived_at, created_at, updated_at, deleted_at')
    .single();
  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію таблиць Сфер', 503);
  }
  if (error) throw error;
  return { ...data, metadata: asObject(data.metadata) };
}

export async function updateAreaEntity(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  raw: unknown,
): Promise<LifeAreaEntityRow> {
  const input = areaEntityUpdateSchema.parse(raw);
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  if (input.title !== undefined) patch.title = input.title;
  if (input.notes !== undefined) patch.notes = input.notes;
  if (input.metadata !== undefined) patch.metadata = input.metadata as Json;
  if (input.archived !== undefined) patch.archived_at = input.archived ? now : null;

  const { data, error } = await supabase
    .from('life_area_entities')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select('id, user_id, area, kind, title, notes, metadata, archived_at, created_at, updated_at, deleted_at')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new LifeApiError('NOT_FOUND', 'Картку сфери не знайдено', 404);
  return { ...data, metadata: asObject(data.metadata) };
}

export async function deleteAreaEntity(
  supabase: LifeSupabase,
  userId: string,
  id: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_area_entities')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (error) throw error;
}

async function assertOwnedEntity(
  supabase: LifeSupabase,
  userId: string,
  entityId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('life_area_entities')
    .select('id')
    .eq('id', entityId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Обрану картку не знайдено', 400);
  }
}

async function assertOwnedProject(
  supabase: LifeSupabase,
  userId: string,
  projectId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('life_projects')
    .select('id')
    .eq('id', projectId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Обраний проєкт не знайдено', 400);
  }
}

async function assertOwnedTask(
  supabase: LifeSupabase,
  userId: string,
  taskId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('life_tasks')
    .select('id')
    .eq('id', taskId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Обрану задачу не знайдено', 400);
  }
}

/** Indexed lookup of areas with open due/overdue events without global 400-row truncation. */
export async function listOpenDueAreaKeys(
  supabase: LifeSupabase,
  userId: string,
  today: string,
): Promise<string[]> {
  const { data, error } = await supabase
    .from('life_area_events')
    .select('area')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('archived_at', null)
    .is('completed_at', null)
    .not('due_date', 'is', null)
    .lte('due_date', today);
  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return Array.from(new Set((data ?? []).map((row) => (row.area === 'money' ? 'finance' : row.area))));
}

/** Deduplicates against open kitchen/buy rows and inserts new shopping items in one atomic batch. */
export async function addShoppingItemsBatch(
  supabase: LifeSupabase,
  userId: string,
  today: string,
  recipeTitle: string,
  items: readonly { name: string; qty: number; unit: string }[],
): Promise<{ addedCount: number; skippedDuplicates: number }> {
  const { data: openBuy, error: readErr } = await supabase
    .from('life_area_events')
    .select('id, title, facts')
    .eq('user_id', userId)
    .eq('area', 'kitchen')
    .eq('kind', 'buy')
    .is('deleted_at', null)
    .is('archived_at', null)
    .is('completed_at', null);
  if (isMissingTableError(readErr)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію таблиць Сфер', 503);
  }
  if (readErr) throw readErr;

  const existingKeys = new Set<string>();
  for (const row of openBuy ?? []) {
    const facts = asObject(row.facts);
    const name = typeof facts.name === 'string' ? facts.name : row.title.split('·')[0] ?? row.title;
    const unit = typeof facts.unit === 'string' ? facts.unit : '';
    existingKeys.add(`${name.trim().toLocaleLowerCase('uk')}::${unit.trim().toLocaleLowerCase('uk')}`);
  }

  const now = new Date().toISOString();
  const safeRecipe = recipeTitle.trim().slice(0, 140);
  const rowsToInsert = [];
  let skippedDuplicates = 0;

  for (const item of items) {
    const key = `${item.name.trim().toLocaleLowerCase('uk')}::${item.unit.trim().toLocaleLowerCase('uk')}`;
    if (existingKeys.has(key)) {
      skippedDuplicates += 1;
      continue;
    }
    existingKeys.add(key);
    rowsToInsert.push({
      id: crypto.randomUUID(),
      user_id: userId,
      area: 'kitchen',
      kind: 'buy',
      title: `${item.name.trim()} · ${String(item.qty).replace('.', ',')} ${item.unit.trim()}`.trim().slice(0, 200),
      body: `Для страви: ${safeRecipe}`,
      occurred_on: today,
      due_date: null,
      completed_at: null,
      metric_value: item.qty,
      estimate_minor: null,
      reserve_in_budget: false,
      facts: {
        name: item.name.trim(),
        qty: item.qty,
        unit: item.unit.trim(),
        recipeTitle: safeRecipe,
      } as Json,
      created_at: now,
      updated_at: now,
    });
  }

  if (rowsToInsert.length > 0) {
    const { error: insertErr } = await supabase.from('life_area_events').insert(rowsToInsert);
    if (insertErr) throw insertErr;
  }

  return { addedCount: rowsToInsert.length, skippedDuplicates };
}

export async function createAreaEvent(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<LifeAreaEventRow> {
  const input = areaEventCreateSchema.parse(raw);
  if (input.entity_id) {
    await assertOwnedEntity(supabase, userId, input.entity_id);
  }
  if (input.project_id) {
    await assertOwnedProject(supabase, userId, input.project_id);
  }
  if (input.task_id) {
    await assertOwnedTask(supabase, userId, input.task_id);
  }
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_area_events')
    .insert({
      id: input.id ?? crypto.randomUUID(),
      user_id: userId,
      area: input.area,
      kind: input.kind,
      entity_id: input.entity_id ?? null,
      project_id: input.project_id ?? null,
      task_id: input.task_id ?? null,
      title: input.title,
      body: input.body ?? '',
      occurred_on: input.occurred_on,
      due_date: input.due_date ?? null,
      completed_at: input.completed ? now : null,
      metric_value: input.metric_value ?? null,
      estimate_minor: input.estimate_minor ?? null,
      reserve_in_budget: input.reserve_in_budget ?? false,
      facts: (input.facts ?? {}) as Json,
      created_at: now,
      updated_at: now,
    })
    .select(
      'id, user_id, area, kind, entity_id, project_id, aim_id, task_id, transaction_id, title, body, occurred_on, due_date, completed_at, metric_value, estimate_minor, reserve_in_budget, facts, archived_at, created_at, updated_at, deleted_at',
    )
    .single();
  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію таблиць Сфер', 503);
  }
  if (error) throw error;
  return { ...data, facts: asObject(data.facts) };
}

export async function toggleAreaEventCompleted(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  completed: boolean,
): Promise<LifeAreaEventRow> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_area_events')
    .update({ completed_at: completed ? now : null, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select(
      'id, user_id, area, kind, entity_id, project_id, aim_id, task_id, transaction_id, title, body, occurred_on, due_date, completed_at, metric_value, estimate_minor, reserve_in_budget, facts, archived_at, created_at, updated_at, deleted_at',
    )
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new LifeApiError('NOT_FOUND', 'Подію не знайдено', 404);
  return { ...data, facts: asObject(data.facts) };
}

export async function deleteAreaEvent(
  supabase: LifeSupabase,
  userId: string,
  id: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_area_events')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (error) throw error;
}

export async function upsertMeasurement(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<LifeMeasurementRow> {
  const input = measurementUpsertSchema.parse(raw);
  const now = new Date().toISOString();

  // Merge non-null fields with existing record for the same (user_id, day, source)
  const { data: existing, error: readErr } = await supabase
    .from('life_measurements')
    .select(
      'id, user_id, day, source, weight_grams, steps, sleep_minutes, energy, training_minutes, note, synced_at, created_at, updated_at',
    )
    .eq('user_id', userId)
    .eq('day', input.day)
    .eq('source', input.source)
    .maybeSingle();
  if (isMissingTableError(readErr)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію таблиці замірів', 503);
  }
  if (readErr) throw readErr;

  const preserveNull = input.source === 'health_connect';
  const pick = <T,>(incoming: T | null | undefined, prev: T | null | undefined): T | null => {
    if (preserveNull) {
      return incoming != null ? incoming : (prev ?? null);
    }
    return incoming !== undefined ? incoming : (prev ?? null);
  };

  const payload = {
    id: existing?.id ?? crypto.randomUUID(),
    user_id: userId,
    day: input.day,
    source: input.source,
    weight_grams: pick(input.weight_grams, existing?.weight_grams),
    steps: pick(input.steps, existing?.steps),
    sleep_minutes: pick(input.sleep_minutes, existing?.sleep_minutes),
    energy: pick(input.energy, existing?.energy),
    training_minutes: pick(input.training_minutes, existing?.training_minutes),
    note: input.note !== undefined ? input.note : (existing?.note ?? ''),
    synced_at:
      input.source === 'health_connect'
        ? (input.synced_at ?? now)
        : (existing?.synced_at ?? null),
    updated_at: now,
  };

  const { data, error } = await supabase
    .from('life_measurements')
    .upsert(payload, { onConflict: 'user_id,day,source' })
    .select(
      'id, user_id, day, source, weight_grams, steps, sleep_minutes, energy, training_minutes, note, synced_at, created_at, updated_at',
    )
    .single();
  if (error) throw error;
  return {
    ...data,
    source: data.source === 'health_connect' ? 'health_connect' : 'manual',
  };
}

export async function createMeal(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<LifeMealRow> {
  const input = mealCreateSchema.parse(raw);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_meals')
    .insert({
      id: input.id ?? crypto.randomUUID(),
      user_id: userId,
      day: input.day,
      recipe_key: input.recipe_key ?? null,
      title: input.title,
      tenths: input.tenths,
      kcal: input.kcal ?? null,
      protein_g: input.protein_g ?? null,
      created_at: now,
      updated_at: now,
    })
    .select('id, user_id, day, recipe_key, title, tenths, kcal, protein_g, created_at, updated_at, deleted_at')
    .single();
  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію таблиці харчування', 503);
  }
  if (error) throw error;
  return data;
}

export async function deleteMeal(
  supabase: LifeSupabase,
  userId: string,
  id: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_meals')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (error) throw error;
}
