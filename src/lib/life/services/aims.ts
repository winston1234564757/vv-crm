import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import {
  getDreamGradientPreset,
  inferAreaFromTitle,
  type AimKind,
  type AimProjectLink,
  type LifeAimRow,
} from '@/lib/life/domain/aims';
import { emptyPlan, readStoredPlan } from '@/lib/life/domain/plan';
import type { LifeSupabase } from '@/lib/life/supabase/server';

const AIM_LEGACY_COLUMNS =
  'id, user_id, kind, parent_id, title, description, motivation, area, horizon_years, cover_preset, cover_url, target_date, target_value, current_value, unit, estimated_cost_minor, sinking_fund_id, sort_order, done_at, archived_at, created_at, updated_at, deleted_at';
const AIM_COLUMNS =
  `${AIM_LEGACY_COLUMNS}, complexity_tier, sprint_weeks, obstacle, if_then_plan`;

const uuidSchema = z.uuid({ error: 'Некоректний ідентифікатор' });
const isoDateSchema = z.string().refine(isValidIsoDate, 'Очікується дата YYYY-MM-DD');

const AIM_AREA_ENUM = z.enum([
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
]);

export const aimCreateSchema = z.object({
  id: uuidSchema.optional(),
  kind: z.enum(['dream', 'goal']),
  parent_id: uuidSchema.nullable().optional(),
  title: z.string().trim().min(1, 'Вкажіть назву').max(150, 'Назва до 150 символів'),
  description: z.string().max(2000).optional(),
  motivation: z.string().max(2000).optional(),
  area: AIM_AREA_ENUM.optional(),
  horizon_years: z.union([z.literal(1), z.literal(3), z.literal(5), z.literal(10)]).nullable().optional(),
  complexity_tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  sprint_weeks: z.union([z.literal(4), z.literal(12), z.literal(52)]).nullable().optional(),
  obstacle: z.string().max(600).optional(),
  if_then_plan: z.string().max(600).optional(),
  cover_preset: z.string().trim().min(1).max(40).optional(),
  cover_url: z
    .string()
    .trim()
    .max(800)
    .refine((val) => /^https?:\/\//i.test(val), 'Посилання має починатися з http:// або https://')
    .nullable()
    .optional(),
  target_date: isoDateSchema.nullable().optional(),
  target_value: z.number().nonnegative().nullable().optional(),
  current_value: z.number().nonnegative().optional(),
  unit: z.string().max(24).optional(),
  estimated_cost_minor: z.number().int().nonnegative().nullable().optional(),
  sinking_fund_id: uuidSchema.nullable().optional(),
  sort_order: z.number().int().optional(),
});

export const aimUpdateSchema = aimCreateSchema
  .omit({ id: true, kind: true })
  .extend({
    done: z.boolean().optional(),
    archived: z.boolean().optional(),
  })
  .partial();

export type AimCreateInput = z.infer<typeof aimCreateSchema>;
export type AimUpdateInput = z.infer<typeof aimUpdateSchema>;

export type LegacyPlanItemLike = {
  id: string;
  kind: AimKind;
  title: string;
  parent?: string | null;
  description?: string;
  note?: string;
  area?: string;
  horizon?: string | number | null;
  date?: string;
  target?: number;
  current?: number;
  unit?: string;
  projects?: string[];
  done?: boolean;
  archived?: boolean;
};

function isMissingTableError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42P01' || error.code === 'PGRST205';
}

function isMissingColumnError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === '42703' || error.code === 'PGRST204';
}

function parseHorizonYears(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  return num === 1 || num === 3 || num === 5 || num === 10 ? num : null;
}

export function mapLegacyPlanItemsToAims(
  userId: string,
  items: readonly LegacyPlanItemLike[],
): { aims: LifeAimRow[]; links: AimProjectLink[] } {
  const now = new Date().toISOString();
  const aims: LifeAimRow[] = [];
  const links: AimProjectLink[] = [];

  items.forEach((item, index) => {
    const area = item.area?.trim() || inferAreaFromTitle(item.title, index);
    const preset = getDreamGradientPreset(null, area);
    const parentId = item.parent && item.parent.trim().length > 0 ? item.parent.trim() : null;
    const targetValue = typeof item.target === 'number' && item.target > 0 ? item.target : null;

    aims.push({
      id: item.id,
      user_id: userId,
      kind: item.kind,
      parent_id: parentId,
      title: item.title,
      description: item.description ?? item.note ?? '',
      motivation: item.note ?? '',
      area,
      horizon_years: parseHorizonYears(item.horizon),
      complexity_tier: 2,
      sprint_weeks: item.kind === 'goal' ? 12 : null,
      obstacle: '',
      if_then_plan: '',
      cover_preset: preset.id,
      cover_url: null,
      target_date: item.date && isValidIsoDate(item.date) ? item.date : null,
      target_value: targetValue,
      current_value: typeof item.current === 'number' ? item.current : 0,
      unit: item.unit ?? '',
      estimated_cost_minor: null,
      sinking_fund_id: null,
      sort_order: index,
      done_at: item.done ? now : null,
      archived_at: item.archived ? now : null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    });

    for (const projectId of item.projects ?? []) {
      links.push({ aim_id: item.id, project_id: projectId });
    }
  });

  return { aims, links };
}

export async function listAimsWithLinks(
  supabase: LifeSupabase,
  userId: string,
): Promise<{ aims: LifeAimRow[]; links: AimProjectLink[]; source: 'v2' | 'legacy_fallback' }> {
  const [aimsRes, linksRes] = await Promise.all([
    supabase
      .from('life_aims')
      .select(AIM_COLUMNS)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('life_aim_projects')
      .select('aim_id, project_id')
      .eq('user_id', userId),
  ]);

  if (isMissingTableError(aimsRes.error) || isMissingTableError(linksRes.error)) {
    const planRes = await supabase
      .from('life_plans')
      .select('body, sleep_history')
      .eq('user_id', userId)
      .maybeSingle();
    if (planRes.error) throw planRes.error;
    const { plan } = readStoredPlan(planRes.data?.body ?? emptyPlan, planRes.data?.sleep_history);
    const mapped = mapLegacyPlanItemsToAims(userId, plan.items ?? []);
    return { ...mapped, source: 'legacy_fallback' };
  }

  if (isMissingColumnError(aimsRes.error)) {
    const legacyAims = await supabase
      .from('life_aims')
      .select(AIM_LEGACY_COLUMNS)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (legacyAims.error) throw legacyAims.error;
    if (linksRes.error) throw linksRes.error;
    return {
      aims: (legacyAims.data ?? []) as LifeAimRow[],
      links: (linksRes.data ?? []) as AimProjectLink[],
      source: 'v2',
    };
  }

  if (aimsRes.error) throw aimsRes.error;
  if (linksRes.error) throw linksRes.error;

  return {
    aims: (aimsRes.data ?? []) as unknown as LifeAimRow[],
    links: (linksRes.data ?? []) as AimProjectLink[],
    source: 'v2',
  };
}

export async function createAim(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<LifeAimRow> {
  const input = aimCreateSchema.parse(raw);
  const area = input.area ?? 'personal';
  const preset = getDreamGradientPreset(input.cover_preset, area);
  const now = new Date().toISOString();

  const basePayload = {
    id: input.id ?? crypto.randomUUID(),
    user_id: userId,
    kind: input.kind,
    parent_id: input.parent_id ?? null,
    title: input.title,
    description: input.description ?? '',
    motivation: input.motivation ?? '',
    area,
    horizon_years: input.horizon_years ?? null,
    cover_preset: preset.id,
    cover_url: input.cover_url ?? null,
    target_date: input.target_date ?? null,
    target_value: input.target_value ?? null,
    current_value: input.current_value ?? 0,
    unit: input.unit ?? '',
    estimated_cost_minor: input.estimated_cost_minor ?? null,
    sinking_fund_id: input.sinking_fund_id ?? null,
    sort_order: input.sort_order ?? 0,
    created_at: now,
    updated_at: now,
  };
  const v2Payload = {
    ...basePayload,
    complexity_tier: input.complexity_tier ?? 2,
    sprint_weeks: input.sprint_weeks ?? (input.kind === 'goal' ? 12 : null),
    obstacle: input.obstacle ?? '',
    if_then_plan: input.if_then_plan ?? '',
  };

  const v2Res = await supabase
    .from('life_aims')
    .insert(v2Payload)
    .select(AIM_COLUMNS)
    .single();
  const res = isMissingColumnError(v2Res.error)
    ? await supabase
        .from('life_aims')
        .insert(basePayload)
        .select(AIM_LEGACY_COLUMNS)
        .single()
    : v2Res;
  const { data, error } = res;

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для таблиці цілей', 503);
  }
  if (error) throw error;
  return data as unknown as LifeAimRow;
}

export async function updateAim(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  raw: unknown,
): Promise<LifeAimRow> {
  const input = aimUpdateSchema.parse(raw);
  const now = new Date().toISOString();
  const legacyPatch: Record<string, unknown> = { updated_at: now };

  if (input.parent_id !== undefined) legacyPatch.parent_id = input.parent_id;
  if (input.title !== undefined) legacyPatch.title = input.title;
  if (input.description !== undefined) legacyPatch.description = input.description;
  if (input.motivation !== undefined) legacyPatch.motivation = input.motivation;
  if (input.area !== undefined) legacyPatch.area = input.area;
  if (input.horizon_years !== undefined) legacyPatch.horizon_years = input.horizon_years;
  if (input.cover_preset !== undefined) legacyPatch.cover_preset = input.cover_preset;
  if (input.cover_url !== undefined) legacyPatch.cover_url = input.cover_url;
  if (input.target_date !== undefined) legacyPatch.target_date = input.target_date;
  if (input.target_value !== undefined) legacyPatch.target_value = input.target_value;
  if (input.current_value !== undefined) legacyPatch.current_value = input.current_value;
  if (input.unit !== undefined) legacyPatch.unit = input.unit;
  if (input.estimated_cost_minor !== undefined) legacyPatch.estimated_cost_minor = input.estimated_cost_minor;
  if (input.sinking_fund_id !== undefined) legacyPatch.sinking_fund_id = input.sinking_fund_id;
  if (input.sort_order !== undefined) legacyPatch.sort_order = input.sort_order;
  if (input.done !== undefined) legacyPatch.done_at = input.done ? now : null;
  if (input.archived !== undefined) legacyPatch.archived_at = input.archived ? now : null;

  const v2Patch: Record<string, unknown> = { ...legacyPatch };
  if (input.complexity_tier !== undefined) v2Patch.complexity_tier = input.complexity_tier;
  if (input.sprint_weeks !== undefined) v2Patch.sprint_weeks = input.sprint_weeks;
  if (input.obstacle !== undefined) v2Patch.obstacle = input.obstacle;
  if (input.if_then_plan !== undefined) v2Patch.if_then_plan = input.if_then_plan;

  const v2Res = await supabase
    .from('life_aims')
    .update(v2Patch)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select(AIM_COLUMNS)
    .maybeSingle();
  const res = isMissingColumnError(v2Res.error)
    ? await supabase
        .from('life_aims')
        .update(legacyPatch)
        .eq('id', id)
        .eq('user_id', userId)
        .is('deleted_at', null)
        .select(AIM_LEGACY_COLUMNS)
        .maybeSingle()
    : v2Res;
  const { data, error } = res;

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для таблиці цілей', 503);
  }
  if (error) throw error;
  if (!data) throw new LifeApiError('NOT_FOUND', 'Ціль або мрію не знайдено', 404);
  return data as unknown as LifeAimRow;
}

export async function deleteAim(supabase: LifeSupabase, userId: string, id: string): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from('life_aims')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null);

  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для таблиці цілей', 503);
  }
  if (error) throw error;
}

export async function setAimProjects(
  supabase: LifeSupabase,
  userId: string,
  aimId: string,
  projectIds: readonly string[],
): Promise<AimProjectLink[]> {
  const validAimId = uuidSchema.parse(aimId);
  const uniqueIds = [...new Set(projectIds.map((pid) => uuidSchema.parse(pid)))];
  const desiredSet = new Set(uniqueIds);

  const curRes = await supabase
    .from('life_aim_projects')
    .select('aim_id, project_id')
    .eq('user_id', userId)
    .eq('aim_id', validAimId);

  if (isMissingTableError(curRes.error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звʼязків цілей', 503);
  }
  if (curRes.error) throw curRes.error;

  const existingIds = new Set(((curRes.data ?? []) as AimProjectLink[]).map((r) => r.project_id));
  const toInsert = uniqueIds.filter((pid) => !existingIds.has(pid));
  const toDelete = [...existingIds].filter((pid) => !desiredSet.has(pid));

  // Insert missing links first so a failed FK insert never wipes existing links.
  if (toInsert.length > 0) {
    const insRes = await supabase
      .from('life_aim_projects')
      .insert(toInsert.map((project_id) => ({ user_id: userId, aim_id: validAimId, project_id })));
    if (insRes.error) throw insRes.error;
  }

  if (toDelete.length > 0) {
    const delRes = await supabase
      .from('life_aim_projects')
      .delete()
      .eq('user_id', userId)
      .eq('aim_id', validAimId)
      .in('project_id', toDelete);
    if (delRes.error) throw delRes.error;
  }

  return uniqueIds.map((project_id) => ({ aim_id: validAimId, project_id }));
}
