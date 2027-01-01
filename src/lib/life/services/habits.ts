import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type { LifeSupabase } from '@/lib/life/supabase/server';

export type HabitKind = 'boolean' | 'count' | 'duration' | 'limit';

export const HABIT_AREAS = [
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

export type LifeHabitRow = {
  id: string;
  user_id: string;
  title: string;
  area: string;
  kind: HabitKind;
  target_value: number | null;
  unit: string;
  cost_per_unit_minor: number | null;
  color: string | null;
  sort_order: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type LifeHabitLogRow = {
  id: string;
  user_id: string;
  habit_id: string;
  logged_on: string;
  value: number;
  note: string | null;
  created_at: string;
  updated_at: string;
};

const HABIT_COLUMNS =
  'id, user_id, title, area, kind, target_value, unit, cost_per_unit_minor, color, sort_order, archived_at, created_at, updated_at, deleted_at';
const LOG_COLUMNS = 'id, user_id, habit_id, logged_on, value, note, created_at, updated_at';

const isoDateSchema = z.string().refine(isValidIsoDate, 'Очікується дата YYYY-MM-DD');

export const habitCreateSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, 'Вкажіть назву звички').max(150),
  kind: z.enum(['boolean', 'count', 'duration', 'limit']).optional(),
  area: z.enum(HABIT_AREAS).optional(),
  target_value: z.number().nonnegative().nullable().optional(),
  unit: z.string().trim().max(24).optional(),
  cost_per_unit_minor: z.number().int().nonnegative().nullable().optional(),
  color: z.string().trim().max(32).nullable().optional(),
  sort_order: z.number().int().optional(),
});

export const habitLogToggleSchema = z.object({
  habit_id: z.uuid(),
  day: isoDateSchema,
  value: z.number().nonnegative().optional(),
  note: z.string().max(400).nullable().optional(),
});

function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205';
}

function normalizeHabit(raw: Record<string, unknown>): LifeHabitRow {
  return {
    ...(raw as unknown as LifeHabitRow),
    target_value: raw.target_value === null || raw.target_value === undefined ? null : Number(raw.target_value),
    cost_per_unit_minor:
      raw.cost_per_unit_minor === null || raw.cost_per_unit_minor === undefined
        ? null
        : Number(raw.cost_per_unit_minor),
  };
}

function normalizeLog(raw: Record<string, unknown>): LifeHabitLogRow {
  return {
    ...(raw as unknown as LifeHabitLogRow),
    value: Number(raw.value ?? 0),
  };
}

export async function listHabitsWithLogs(
  supabase: LifeSupabase,
  userId: string,
  fromDate: string,
  toDate: string,
): Promise<{ habits: LifeHabitRow[]; logs: LifeHabitLogRow[] }> {
  const [habitsRes, logsRes] = await Promise.all([
    supabase
      .from('life_habits')
      .select(HABIT_COLUMNS)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .is('archived_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('life_habit_logs')
      .select(LOG_COLUMNS)
      .eq('user_id', userId)
      .gte('logged_on', fromDate)
      .lte('logged_on', toDate),
  ]);

  if (isMissingTableError(habitsRes.error) || isMissingTableError(logsRes.error)) {
    return { habits: [], logs: [] };
  }
  if (habitsRes.error) throw habitsRes.error;
  if (logsRes.error) throw logsRes.error;

  return {
    habits: (habitsRes.data ?? []).map((row) => normalizeHabit(row as Record<string, unknown>)),
    logs: (logsRes.data ?? []).map((row) => normalizeLog(row as Record<string, unknown>)),
  };
}

export async function createHabit(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<LifeHabitRow> {
  const input = habitCreateSchema.parse(raw);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_habits')
    .insert({
      id: input.id ?? crypto.randomUUID(),
      user_id: userId,
      title: input.title,
      kind: input.kind ?? 'boolean',
      area: input.area ?? 'health',
      target_value: input.target_value ?? null,
      unit: input.unit ?? '',
      cost_per_unit_minor: input.cost_per_unit_minor ?? null,
      color: input.color ?? 'emerald',
      sort_order: input.sort_order ?? 0,
      created_at: now,
      updated_at: now,
    })
    .select(HABIT_COLUMNS)
    .single();

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звичок', 503);
  }
  if (error) throw error;
  return normalizeHabit(data as Record<string, unknown>);
}

export async function toggleHabitLog(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<{ logged: boolean; log: LifeHabitLogRow | null }> {
  const input = habitLogToggleSchema.parse(raw);
  const { data: existing, error: findError } = await supabase
    .from('life_habit_logs')
    .select(LOG_COLUMNS)
    .eq('user_id', userId)
    .eq('habit_id', input.habit_id)
    .eq('logged_on', input.day)
    .maybeSingle();

  if (isMissingTableError(findError)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звичок', 503);
  }
  if (findError) throw findError;

  if (existing && input.value === undefined) {
    const { error: delError } = await supabase
      .from('life_habit_logs')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', userId);
    if (delError) throw delError;
    return { logged: false, log: null };
  }

  const now = new Date().toISOString();
  if (existing) {
    const { data, error } = await supabase
      .from('life_habit_logs')
      .update({
        value: input.value ?? 1,
        note: input.note !== undefined ? input.note : existing.note,
        updated_at: now,
      })
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select(LOG_COLUMNS)
      .single();
    if (error) throw error;
    return { logged: true, log: normalizeLog(data as Record<string, unknown>) };
  }

  const { data, error } = await supabase
    .from('life_habit_logs')
    .insert({
      id: crypto.randomUUID(),
      user_id: userId,
      habit_id: input.habit_id,
      logged_on: input.day,
      value: input.value ?? 1,
      note: input.note ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(LOG_COLUMNS)
    .single();
  if (error) throw error;
  return { logged: true, log: normalizeLog(data as Record<string, unknown>) };
}

export async function deleteHabit(supabase: LifeSupabase, userId: string, id: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_habits')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звичок', 503);
  }
  if (error) throw error;
}
