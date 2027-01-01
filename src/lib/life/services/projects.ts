import type { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import {
  PROJECT_COLUMNS,
  PROJECT_V2_COLUMNS,
  type LifeProjectRow,
} from '@/lib/life/domain/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import { projectCreateSchema, projectUpdateSchema } from '@/lib/life/validation/tasks';

export type ProjectCreateInput = z.infer<typeof projectCreateSchema>;
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;

function isMissingColumnError(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

export async function listProjects(supabase: LifeSupabase, userId: string): Promise<LifeProjectRow[]> {
  const v2 = await supabase
    .from('life_projects')
    .select(PROJECT_V2_COLUMNS)
    .eq('user_id', userId)
    .is('deleted_at', null);

  const res = isMissingColumnError(v2.error)
    ? await supabase
        .from('life_projects')
        .select(PROJECT_COLUMNS)
        .eq('user_id', userId)
        .is('deleted_at', null)
    : v2;
  if (res.error) throw res.error;

  const projects = (res.data ?? []) as unknown as LifeProjectRow[];
  return projects.sort((a, b) => {
    const archivedDiff = (a.archived_at === null ? 0 : 1) - (b.archived_at === null ? 0 : 1);
    if (archivedDiff !== 0) return archivedDiff;
    const orderDiff = a.sort_order - b.sort_order;
    if (orderDiff !== 0) return orderDiff;
    if (a.created_at === b.created_at) return 0;
    return a.created_at < b.created_at ? -1 : 1;
  });
}

export async function createProject(
  supabase: LifeSupabase,
  userId: string,
  input: ProjectCreateInput,
): Promise<{ project: LifeProjectRow; created: boolean }> {
  const { data: existing, error: existingError } = await supabase
    .from('life_projects')
    .select(PROJECT_COLUMNS)
    .eq('id', input.id)
    .eq('user_id', userId)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) {
    const project = existing as LifeProjectRow;
    if (project.deleted_at === null) return { project, created: false };
    throw new LifeApiError('CONFLICT', 'Проєкт з таким ідентифікатором уже існує', 409);
  }

  const now = new Date().toISOString();
  const baseRow = {
    id: input.id,
    user_id: userId,
    name: input.name,
    passport: input.passport ?? null,
    color: input.color ?? null,
    sort_order: input.sort_order ?? 0,
    archived_at: null,
    deleted_at: null,
    created_at: now,
    updated_at: now,
  };
  const v2Insert = await supabase
    .from('life_projects')
    .insert({
      ...baseRow,
      complexity_tier: input.complexity_tier ?? 2,
      area: input.area ?? null,
    })
    .select(PROJECT_V2_COLUMNS)
    .single();
  const insertRes = isMissingColumnError(v2Insert.error)
    ? await supabase.from('life_projects').insert(baseRow).select(PROJECT_COLUMNS).single()
    : v2Insert;
  const { data, error } = insertRes;

  if (error) {
    if (error.code === '23505') {
      const { data: raced, error: racedError } = await supabase
        .from('life_projects')
        .select(PROJECT_COLUMNS)
        .eq('id', input.id)
        .eq('user_id', userId)
        .is('deleted_at', null)
        .maybeSingle();
      if (racedError) throw racedError;
      if (raced) return { project: raced as LifeProjectRow, created: false };
      throw new LifeApiError('CONFLICT', 'Проєкт з таким ідентифікатором уже існує', 409);
    }
    throw error;
  }

  return { project: data as unknown as LifeProjectRow, created: true };
}

export async function updateProject(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  input: ProjectUpdateInput,
): Promise<LifeProjectRow> {
  const { data: existing, error: existingError } = await supabase
    .from('life_projects')
    .select(PROJECT_COLUMNS)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (existingError) throw existingError;
  if (!existing) throw new LifeApiError('NOT_FOUND', 'Проєкт не знайдено', 404);

  const existingProject = existing as LifeProjectRow;
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };
  const v2Patch: Record<string, unknown> = {};

  if (input.name !== undefined) patch.name = input.name;
  if (input.passport !== undefined) {
    patch.passport = input.passport === null
      ? null
      : { ...existingProject.passport, ...input.passport };
  }
  if (input.color !== undefined) patch.color = input.color;
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;
  if (input.archived !== undefined) {
    patch.archived_at = input.archived ? (existingProject.archived_at ?? now) : null;
  }
  if (input.complexity_tier !== undefined) v2Patch.complexity_tier = input.complexity_tier;
  if (input.area !== undefined) v2Patch.area = input.area;

  const v2Query = supabase
    .from('life_projects')
    .update({ ...patch, ...v2Patch })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (input.passport !== undefined) v2Query.eq('updated_at', existingProject.updated_at);
  const v2Res = await v2Query.select(PROJECT_V2_COLUMNS).maybeSingle();

  let data = v2Res.data as unknown;
  let error = v2Res.error;
  if (isMissingColumnError(error)) {
    const legacyQuery = supabase
      .from('life_projects')
      .update(patch)
      .eq('id', id)
      .eq('user_id', userId)
      .is('deleted_at', null);
    if (input.passport !== undefined) legacyQuery.eq('updated_at', existingProject.updated_at);
    const legacyRes = await legacyQuery.select(PROJECT_COLUMNS).maybeSingle();
    data = legacyRes.data;
    error = legacyRes.error;
  }

  if (error) throw error;
  if (!data) throw new LifeApiError('STALE_PROJECT', 'Проєкт змінився. Онови його й повтори зміни.', 409);

  return data as LifeProjectRow;
}

export async function deleteProject(supabase: LifeSupabase, userId: string, id: string): Promise<void> {
  const { data: existing, error: existingError } = await supabase
    .from('life_projects')
    .select('id')
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (existingError) throw existingError;
  if (!existing) throw new LifeApiError('NOT_FOUND', 'Проєкт не знайдено', 404);

  const { count, error: countError } = await supabase
    .from('life_tasks')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('project_id', id)
    .is('deleted_at', null);
  if (countError) throw countError;
  if ((count ?? 0) > 0) {
    throw new LifeApiError('ARCHIVE_REQUIRED', 'Спочатку архівуйте або перенесіть задачі проєкту', 409);
  }

  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_projects')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (error) throw error;
}
