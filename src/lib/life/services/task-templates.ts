import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import type { ComplexityTier } from '@/lib/life/domain/hierarchy';
import {
  STARTER_TASK_TEMPLATES,
  type LifeTaskTemplateRow,
} from '@/lib/life/domain/task-templates';
import { TASK_V2_COLUMNS, type LifeTaskRow } from '@/lib/life/domain/tasks';
import {
  complexityTierSchema,
  idSchema,
  lifeAreaEnum,
} from '@/lib/life/validation/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';

const TEMPLATE_COLUMNS =
  'id, user_id, title, complexity_tier, estimated_minutes, interruptible, area, project_id, steps, preferred_modes, sort_order, archived_at, created_at, updated_at, deleted_at';

const DAY_MODE_VALUES = ['steady', 'shop', 'deep', 'heavy_shift', 'rest'] as const;

export const taskTemplateCreateSchema = z.object({
  id: idSchema.optional(),
  title: z.string().trim().min(1, 'Вкажи назву шаблону').max(150),
  complexity_tier: complexityTierSchema.optional(),
  estimated_minutes: z.number().int().min(1).max(1440).optional(),
  interruptible: z.boolean().optional(),
  area: lifeAreaEnum.nullable().optional(),
  project_id: idSchema.nullable().optional(),
  steps: z.array(z.string().trim().min(1).max(200)).max(30).optional(),
  preferred_modes: z.array(z.enum(DAY_MODE_VALUES)).min(1).max(5).optional(),
  sort_order: z.number().int().optional(),
});

export type TaskTemplateCreateInput = z.infer<typeof taskTemplateCreateSchema>;

export function isMissingTaskTemplatesTableError(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  return error.code === '42P01' || error.code === 'PGRST205';
}

const isMissingTableError = isMissingTaskTemplatesTableError;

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
    throw new LifeApiError('VALIDATION_ERROR', 'Обраний проєкт не знайдено', 400, {
      project_id: 'Обраний проєкт не знайдено',
    });
  }
}

function normalizeTemplate(raw: Record<string, unknown>): LifeTaskTemplateRow {
  const tierRaw = Number(raw.complexity_tier);
  const complexity_tier: ComplexityTier = tierRaw === 1 || tierRaw === 2 || tierRaw === 3 ? tierRaw : 1;
  const stepsRaw = Array.isArray(raw.steps)
    ? raw.steps.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];
  const modesRaw = Array.isArray(raw.preferred_modes)
    ? raw.preferred_modes.filter(
        (m): m is DayFocusMode =>
          m === 'steady' || m === 'shop' || m === 'deep' || m === 'heavy_shift' || m === 'rest',
      )
    : (['shop', 'steady'] as DayFocusMode[]);

  return {
    id: String(raw.id),
    user_id: String(raw.user_id),
    title: String(raw.title ?? ''),
    complexity_tier,
    estimated_minutes: Math.max(1, Math.min(1440, Number(raw.estimated_minutes ?? 10))),
    interruptible: Boolean(raw.interruptible),
    area: typeof raw.area === 'string' ? raw.area : null,
    project_id: typeof raw.project_id === 'string' ? raw.project_id : null,
    steps: stepsRaw,
    preferred_modes: modesRaw.length > 0 ? modesRaw : ['shop', 'steady'],
    sort_order: Number(raw.sort_order ?? 0),
    archived_at: typeof raw.archived_at === 'string' ? raw.archived_at : null,
    created_at: String(raw.created_at ?? ''),
    updated_at: String(raw.updated_at ?? ''),
    deleted_at: typeof raw.deleted_at === 'string' ? raw.deleted_at : null,
  };
}

export async function listTaskTemplates(
  supabase: LifeSupabase,
  userId: string,
): Promise<LifeTaskTemplateRow[]> {
  const { data, error } = await supabase
    .from('life_task_templates')
    .select(TEMPLATE_COLUMNS)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .is('archived_at', null)
    .order('complexity_tier', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return (data ?? []).map((row) => normalizeTemplate(row as unknown as Record<string, unknown>));
}

export async function createTaskTemplate(
  supabase: LifeSupabase,
  userId: string,
  rawInput: TaskTemplateCreateInput,
): Promise<LifeTaskTemplateRow> {
  const input = taskTemplateCreateSchema.parse(rawInput);
  if (input.project_id) {
    await assertOwnedProject(supabase, userId, input.project_id);
  }
  const tier: ComplexityTier = input.complexity_tier ?? 1;
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('life_task_templates')
    .insert({
      id: input.id ?? crypto.randomUUID(),
      user_id: userId,
      title: input.title,
      complexity_tier: tier,
      estimated_minutes: input.estimated_minutes ?? (tier === 1 ? 10 : tier === 2 ? 20 : 45),
      interruptible: input.interruptible ?? tier === 1,
      area: input.area ?? null,
      project_id: input.project_id ?? null,
      steps: input.steps ?? [],
      preferred_modes: input.preferred_modes ?? (tier === 3 ? ['steady', 'deep'] : ['shop', 'steady']),
      sort_order: input.sort_order ?? 0,
      created_at: now,
      updated_at: now,
    })
    .select(TEMPLATE_COLUMNS)
    .single();

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію шаблонів задач', 503);
  }
  if (error) throw error;
  return normalizeTemplate(data as unknown as Record<string, unknown>);
}

export async function deleteTaskTemplate(
  supabase: LifeSupabase,
  userId: string,
  id: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_task_templates')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію шаблонів задач', 503);
  }
  if (error) throw error;
}

export async function seedStarterTaskTemplates(
  supabase: LifeSupabase,
  userId: string,
): Promise<LifeTaskTemplateRow[]> {
  const existing = await listTaskTemplates(supabase, userId);
  const existingTitles = new Set(existing.map((t) => t.title.toLocaleLowerCase('uk')));
  const toCreate = STARTER_TASK_TEMPLATES.filter(
    (tpl) => !existingTitles.has(tpl.title.toLocaleLowerCase('uk')),
  );
  if (toCreate.length === 0) return existing;

  const now = new Date().toISOString();
  const rows = toCreate.map((tpl, index) => ({
    id: crypto.randomUUID(),
    user_id: userId,
    title: tpl.title,
    complexity_tier: tpl.complexity_tier,
    estimated_minutes: tpl.estimated_minutes,
    interruptible: tpl.interruptible,
    area: tpl.area,
    project_id: null,
    steps: tpl.steps,
    preferred_modes: [...tpl.preferred_modes],
    sort_order: existing.length + index,
    created_at: now,
    updated_at: now,
  }));

  const { data, error } = await supabase
    .from('life_task_templates')
    .insert(rows)
    .select(TEMPLATE_COLUMNS);

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію шаблонів задач', 503);
  }
  if (error) throw error;
  return (data ?? []).map((row) => normalizeTemplate(row as unknown as Record<string, unknown>));
}

export async function runTaskTemplate(
  supabase: LifeSupabase,
  userId: string,
  templateId: string,
  options: { execution: 'done_now' | 'today_todo'; today: string },
): Promise<{ task: LifeTaskRow; subtasksCount: number }> {
  const { data: tplRaw, error: tplError } = await supabase
    .from('life_task_templates')
    .select(TEMPLATE_COLUMNS)
    .eq('id', templateId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (isMissingTableError(tplError)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію шаблонів задач', 503);
  }
  if (tplError) throw tplError;
  if (!tplRaw) throw new LifeApiError('NOT_FOUND', 'Шаблон не знайдено', 404);

  const tpl = normalizeTemplate(tplRaw as unknown as Record<string, unknown>);
  const now = new Date().toISOString();
  const rootId = crypto.randomUUID();
  const isDoneNow = options.execution === 'done_now';

  const { data: rootData, error: rootError } = await supabase
    .from('life_tasks')
    .insert({
      id: rootId,
      user_id: userId,
      project_id: tpl.project_id,
      parent_task_id: null,
      title: tpl.title,
      notes: null,
      status: isDoneNow ? 'done' : 'todo',
      priority: 1,
      due_date: options.today,
      completed_at: isDoneNow ? now : null,
      sort_order: 0,
      estimated_minutes: tpl.estimated_minutes,
      interruptible: tpl.interruptible,
      area: tpl.area,
      complexity_tier: tpl.complexity_tier,
      logged_minutes: isDoneNow ? tpl.estimated_minutes : 0,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    })
    .select(TASK_V2_COLUMNS)
    .single();
  if (rootError) throw rootError;

  let subtasksCount = 0;
  if (!isDoneNow && tpl.steps.length > 0) {
    const subRows = tpl.steps.map((stepTitle, idx) => ({
      id: crypto.randomUUID(),
      user_id: userId,
      project_id: tpl.project_id,
      parent_task_id: rootId,
      title: stepTitle,
      notes: null,
      status: 'todo' as const,
      priority: 1,
      due_date: options.today,
      completed_at: null,
      sort_order: idx,
      estimated_minutes: null,
      interruptible: tpl.interruptible,
      area: tpl.area,
      complexity_tier: 1,
      logged_minutes: 0,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    }));
    const { error: subError } = await supabase.from('life_tasks').insert(subRows);
    if (subError) throw subError;
    subtasksCount = subRows.length;
  }

  return { task: rootData as unknown as LifeTaskRow, subtasksCount };
}
