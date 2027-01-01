import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type { LifeSupabase } from '@/lib/life/supabase/server';

export type HabitType = 'build' | 'break';

export type LifeHabitRow = {
  id: string;
  user_id: string;
  title: string;
  type: HabitType;
  area: string;
  target_per_week: number;
  icon: string;
  color: string;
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
  day: string;
  status: 'done' | 'skipped' | 'relapse';
  note: string;
  created_at: string;
};

const isoDateSchema = z.string().refine(isValidIsoDate, 'Очікується дата YYYY-MM-DD');

export const habitCreateSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, 'Вкажіть назву звички').max(120),
  type: z.enum(['build', 'break']).optional(),
  area: z.string().trim().min(1).max(32).optional(),
  target_per_week: z.number().int().min(1).max(7).optional(),
  icon: z.string().trim().max(32).optional(),
  color: z.string().trim().max(32).optional(),
  sort_order: z.number().int().optional(),
});

export const habitLogToggleSchema = z.object({
  habit_id: z.uuid(),
  day: isoDateSchema,
  status: z.enum(['done', 'skipped', 'relapse']).optional(),
  note: z.string().max(240).optional(),
});

function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205';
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
      .select('id, user_id, title, type, area, target_per_week, icon, color, sort_order, archived_at, created_at, updated_at, deleted_at')
      .eq('user_id', userId)
      .is('deleted_at', null)
      .is('archived_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('life_habit_logs')
      .select('id, user_id, habit_id, day, status, note, created_at')
      .eq('user_id', userId)
      .gte('day', fromDate)
      .lte('day', toDate),
  ]);

  if (isMissingTableError(habitsRes.error) || isMissingTableError(logsRes.error)) {
    return { habits: [], logs: [] };
  }
  if (habitsRes.error) throw habitsRes.error;
  if (logsRes.error) throw logsRes.error;

  return {
    habits: (habitsRes.data ?? []) as LifeHabitRow[],
    logs: (logsRes.data ?? []) as LifeHabitLogRow[],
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
      type: input.type ?? 'build',
      area: input.area ?? 'health',
      target_per_week: input.target_per_week ?? 5,
      icon: input.icon ?? 'flame',
      color: input.color ?? 'emerald',
      sort_order: input.sort_order ?? 0,
      created_at: now,
      updated_at: now,
    })
    .select('id, user_id, title, type, area, target_per_week, icon, color, sort_order, archived_at, created_at, updated_at, deleted_at')
    .single();

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звичок', 503);
  }
  if (error) throw error;
  return data as LifeHabitRow;
}

export async function toggleHabitLog(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<{ logged: boolean; log: LifeHabitLogRow | null }> {
  const input = habitLogToggleSchema.parse(raw);
  const { data: existing, error: findError } = await supabase
    .from('life_habit_logs')
    .select('id, user_id, habit_id, day, status, note, created_at')
    .eq('user_id', userId)
    .eq('habit_id', input.habit_id)
    .eq('day', input.day)
    .maybeSingle();

  if (isMissingTableError(findError)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звичок', 503);
  }
  if (findError) throw findError;

  if (existing && (!input.status || existing.status === input.status)) {
    const { error: delError } = await supabase
      .from('life_habit_logs')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', userId);
    if (delError) throw delError;
    return { logged: false, log: null };
  }

  if (existing) {
    const { data, error } = await supabase
      .from('life_habit_logs')
      .update({ status: input.status ?? 'done', note: input.note ?? existing.note })
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select('id, user_id, habit_id, day, status, note, created_at')
      .single();
    if (error) throw error;
    return { logged: true, log: data as LifeHabitLogRow };
  }

  const { data, error } = await supabase
    .from('life_habit_logs')
    .insert({
      user_id: userId,
      habit_id: input.habit_id,
      day: input.day,
      status: input.status ?? 'done',
      note: input.note ?? '',
    })
    .select('id, user_id, habit_id, day, status, note, created_at')
    .single();
  if (error) throw error;
  return { logged: true, log: data as LifeHabitLogRow };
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
