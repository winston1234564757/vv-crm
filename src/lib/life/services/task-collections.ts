import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import {
  BUILTIN_SMART_COLLECTIONS,
  type SmartTaskCollection,
  type TaskCollectionFilter,
} from '@/lib/life/domain/task-collections';
import type { LifeSupabase } from '@/lib/life/supabase/server';

const filterSchema = z.object({
  status: z.enum(['todo', 'done', 'cancelled']).optional(),
  maxMinutes: z.number().int().min(1).max(1440).optional(),
  minMinutes: z.number().int().min(1).max(1440).optional(),
  interruptible: z.boolean().optional(),
  readyOnly: z.boolean().optional(),
  waitingOnly: z.boolean().optional(),
  area: z.string().trim().min(1).max(32).optional(),
  projectId: z.uuid().nullable().optional(),
  maxEnergy: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  minPriority: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
  dueBucket: z.enum(['today', 'overdue', 'today_or_overdue', 'upcoming', 'no_date']).optional(),
  query: z.string().trim().max(120).optional(),
});

export const taskCollectionCreateSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, 'Вкажіть назву списку').max(60, 'Назва до 60 символів'),
  icon: z.string().trim().min(1).max(32).optional(),
  filters: filterSchema,
  sort_order: z.number().int().optional(),
});

function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205';
}

type DbCollectionRow = {
  id: string;
  name: string;
  icon: string;
  filters: unknown;
};

function colorForIcon(icon: string): string {
  if (icon === 'zap') return 'amber';
  if (icon === 'flame') return 'coral';
  if (icon === 'check') return 'emerald';
  return 'slate';
}

export async function listTaskCollections(
  supabase: LifeSupabase,
  userId: string,
): Promise<SmartTaskCollection[]> {
  const { data, error } = await supabase
    .from('life_task_collections')
    .select('id, name, icon, filters')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (isMissingTableError(error)) {
    return [...BUILTIN_SMART_COLLECTIONS];
  }
  if (error) throw error;

  const custom: SmartTaskCollection[] = ((data ?? []) as DbCollectionRow[]).map((row) => {
    const parsed = filterSchema.safeParse(row.filters);
    const icon = row.icon || 'filter';
    return {
      id: row.id,
      name: row.name,
      icon,
      color: colorForIcon(icon),
      builtin: false,
      filters: (parsed.success ? parsed.data : {}) as TaskCollectionFilter,
    };
  });

  return [...BUILTIN_SMART_COLLECTIONS, ...custom];
}

export async function createTaskCollection(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<SmartTaskCollection> {
  const input = taskCollectionCreateSchema.parse(raw);
  const now = new Date().toISOString();
  const icon = input.icon ?? 'filter';
  const { data, error } = await supabase
    .from('life_task_collections')
    .insert({
      id: input.id ?? crypto.randomUUID(),
      user_id: userId,
      name: input.name,
      icon,
      filters: input.filters,
      sort_order: input.sort_order ?? 0,
      created_at: now,
      updated_at: now,
    })
    .select('id, name, icon, filters')
    .single();

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для списків задач', 503);
  }
  if (error) throw error;

  const row = data as DbCollectionRow;
  return {
    id: row.id,
    name: row.name,
    icon: row.icon,
    color: colorForIcon(row.icon),
    builtin: false,
    filters: input.filters,
  };
}

export async function deleteTaskCollection(
  supabase: LifeSupabase,
  userId: string,
  id: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_task_collections')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для списків задач', 503);
  }
  if (error) throw error;
}
