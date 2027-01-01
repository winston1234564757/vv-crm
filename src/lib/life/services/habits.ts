import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import {
  evaluateHabitLogTier,
  type HabitTierLevel,
} from '@/lib/life/domain/habits-elastic';
import type { ComplexityTier } from '@/lib/life/domain/hierarchy';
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
  complexity_tier: ComplexityTier;
  weekly_target: number;
  mini_label: string;
  plus_label: string;
  elite_label: string;
  mini_value: number | null;
  plus_value: number | null;
  elite_value: number | null;
  steps: string[];
  linked_aim_id: string | null;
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
  tier_level: HabitTierLevel;
  note: string | null;
  created_at: string;
  updated_at: string;
};

const HABIT_LEGACY_COLUMNS =
  'id, user_id, title, area, kind, target_value, unit, cost_per_unit_minor, color, sort_order, archived_at, created_at, updated_at, deleted_at';
const HABIT_COLUMNS =
  `${HABIT_LEGACY_COLUMNS}, complexity_tier, weekly_target, mini_label, plus_label, elite_label, mini_value, plus_value, elite_value, steps, linked_aim_id`;

const LOG_LEGACY_COLUMNS = 'id, user_id, habit_id, logged_on, value, note, created_at, updated_at';
const LOG_COLUMNS = `${LOG_LEGACY_COLUMNS}, tier_level`;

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
  complexity_tier: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  weekly_target: z.number().int().min(1).max(7).optional(),
  mini_label: z.string().trim().max(120).optional(),
  plus_label: z.string().trim().max(120).optional(),
  elite_label: z.string().trim().max(120).optional(),
  mini_value: z.number().nonnegative().nullable().optional(),
  plus_value: z.number().nonnegative().nullable().optional(),
  elite_value: z.number().nonnegative().nullable().optional(),
  steps: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  linked_aim_id: z.uuid().nullable().optional(),
  sort_order: z.number().int().optional(),
});

export const habitUpdateSchema = habitCreateSchema.omit({ id: true }).partial();

export const habitLogToggleSchema = z.object({
  habit_id: z.uuid(),
  day: isoDateSchema,
  value: z.number().nonnegative().optional(),
  tier_level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
  clear: z.boolean().optional(),
  note: z.string().max(400).nullable().optional(),
});

function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01' || error?.code === 'PGRST205';
}

function isMissingColumnError(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42703' || error?.code === 'PGRST204';
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function normalizeHabit(raw: Record<string, unknown>): LifeHabitRow {
  const tierNum = Number(raw.complexity_tier);
  const complexity_tier: ComplexityTier = tierNum === 1 || tierNum === 2 || tierNum === 3 ? tierNum : 1;
  const targetValue = toNullableNumber(raw.target_value);
  const rawWeekly = toNullableNumber(raw.weekly_target);
  const weekly_target =
    rawWeekly !== null && rawWeekly >= 1 && rawWeekly <= 7
      ? Math.round(rawWeekly)
      : targetValue !== null && targetValue >= 1 && targetValue <= 7
        ? Math.round(targetValue)
        : 7;

  const steps = Array.isArray(raw.steps)
    ? raw.steps.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
    : [];

  return {
    ...(raw as unknown as LifeHabitRow),
    target_value: targetValue,
    cost_per_unit_minor: toNullableNumber(raw.cost_per_unit_minor),
    complexity_tier,
    weekly_target,
    mini_label: typeof raw.mini_label === 'string' ? raw.mini_label : '',
    plus_label: typeof raw.plus_label === 'string' ? raw.plus_label : '',
    elite_label: typeof raw.elite_label === 'string' ? raw.elite_label : '',
    mini_value: toNullableNumber(raw.mini_value),
    plus_value: toNullableNumber(raw.plus_value),
    elite_value: toNullableNumber(raw.elite_value),
    steps,
    linked_aim_id: typeof raw.linked_aim_id === 'string' ? raw.linked_aim_id : null,
  };
}

function normalizeLog(raw: Record<string, unknown>): LifeHabitLogRow {
  const value = Number(raw.value ?? 0);
  const rawTier = raw.tier_level;
  const tier_level: HabitTierLevel =
    rawTier === 0 || rawTier === 1 || rawTier === 2 || rawTier === 3
      ? rawTier
      : value > 0
        ? 2
        : 0;
  return {
    ...(raw as unknown as LifeHabitLogRow),
    value,
    tier_level,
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

  let finalHabits = habitsRes;
  if (isMissingColumnError(habitsRes.error)) {
    finalHabits = await supabase
      .from('life_habits')
      .select(HABIT_LEGACY_COLUMNS)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .is('archived_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }) as typeof habitsRes;
  }

  let finalLogs = logsRes;
  if (isMissingColumnError(logsRes.error)) {
    finalLogs = await supabase
      .from('life_habit_logs')
      .select(LOG_LEGACY_COLUMNS)
      .eq('user_id', userId)
      .gte('logged_on', fromDate)
      .lte('logged_on', toDate) as typeof logsRes;
  }

  if (finalHabits.error) throw finalHabits.error;
  if (finalLogs.error) throw finalLogs.error;

  return {
    habits: (finalHabits.data ?? []).map((row) =>
      normalizeHabit(row as unknown as Record<string, unknown>),
    ),
    logs: (finalLogs.data ?? []).map((row) =>
      normalizeLog(row as unknown as Record<string, unknown>),
    ),
  };
}

async function assertOwnedAim(
  supabase: LifeSupabase,
  userId: string,
  aimId: string,
): Promise<void> {
  const { data, error } = await supabase
    .from('life_aims')
    .select('id')
    .eq('id', aimId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle();
  if (isMissingTableError(error)) return;
  if (error) throw error;
  if (!data) {
    throw new LifeApiError('VALIDATION_ERROR', 'Обрану ціль не знайдено', 400, {
      linked_aim_id: 'Обрану ціль не знайдено',
    });
  }
}

export async function createHabit(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<LifeHabitRow> {
  const input = habitCreateSchema.parse(raw);
  if (input.linked_aim_id) {
    await assertOwnedAim(supabase, userId, input.linked_aim_id);
  }
  const now = new Date().toISOString();
  const weeklyTarget =
    input.weekly_target ??
    (input.target_value !== null &&
    input.target_value !== undefined &&
    input.target_value >= 1 &&
    input.target_value <= 7
      ? Math.round(input.target_value)
      : 7);

  const basePayload = {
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
  };
  const v2Payload = {
    ...basePayload,
    complexity_tier: input.complexity_tier ?? 1,
    weekly_target: weeklyTarget,
    mini_label: input.mini_label ?? '',
    plus_label: input.plus_label ?? '',
    elite_label: input.elite_label ?? '',
    mini_value: input.mini_value ?? null,
    plus_value: input.plus_value ?? null,
    elite_value: input.elite_value ?? null,
    steps: input.steps ?? [],
    linked_aim_id: input.linked_aim_id ?? null,
  };

  const v2Res = await supabase
    .from('life_habits')
    .insert(v2Payload)
    .select(HABIT_COLUMNS)
    .single();

  const res = isMissingColumnError(v2Res.error)
    ? await supabase
        .from('life_habits')
        .insert(basePayload)
        .select(HABIT_LEGACY_COLUMNS)
        .single()
    : v2Res;

  if (isMissingTableError(res.error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звичок', 503);
  }
  if (res.error) throw res.error;
  return normalizeHabit(res.data as unknown as Record<string, unknown>);
}

export async function updateHabit(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  raw: unknown,
): Promise<LifeHabitRow> {
  const input = habitUpdateSchema.parse(raw);
  const now = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: now };

  if (input.title !== undefined) patch.title = input.title;
  if (input.kind !== undefined) patch.kind = input.kind;
  if (input.area !== undefined) patch.area = input.area;
  if (input.target_value !== undefined) patch.target_value = input.target_value;
  if (input.unit !== undefined) patch.unit = input.unit;
  if (input.cost_per_unit_minor !== undefined) patch.cost_per_unit_minor = input.cost_per_unit_minor;
  if (input.color !== undefined) patch.color = input.color;
  if (input.complexity_tier !== undefined) patch.complexity_tier = input.complexity_tier;
  if (input.weekly_target !== undefined) patch.weekly_target = input.weekly_target;
  if (input.mini_label !== undefined) patch.mini_label = input.mini_label;
  if (input.plus_label !== undefined) patch.plus_label = input.plus_label;
  if (input.elite_label !== undefined) patch.elite_label = input.elite_label;
  if (input.mini_value !== undefined) patch.mini_value = input.mini_value;
  if (input.plus_value !== undefined) patch.plus_value = input.plus_value;
  if (input.elite_value !== undefined) patch.elite_value = input.elite_value;
  if (input.steps !== undefined) patch.steps = input.steps;
  if (input.linked_aim_id !== undefined) {
    if (input.linked_aim_id !== null) {
      await assertOwnedAim(supabase, userId, input.linked_aim_id);
    }
    patch.linked_aim_id = input.linked_aim_id;
  }
  if (input.sort_order !== undefined) patch.sort_order = input.sort_order;

  const { data, error } = await supabase
    .from('life_habits')
    .update(patch)
    .eq('id', id)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select(HABIT_COLUMNS)
    .single();

  if (isMissingTableError(error) || isMissingColumnError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Elastic Habits', 503);
  }
  if (error) throw error;
  return normalizeHabit(data as unknown as Record<string, unknown>);
}

export async function toggleHabitLog(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<{ logged: boolean; log: LifeHabitLogRow | null }> {
  const input = habitLogToggleSchema.parse(raw);

  const [existingRes, habitRes] = await Promise.all([
    supabase
      .from('life_habit_logs')
      .select(LOG_COLUMNS)
      .eq('user_id', userId)
      .eq('habit_id', input.habit_id)
      .eq('logged_on', input.day)
      .maybeSingle(),
    supabase
      .from('life_habits')
      .select(HABIT_COLUMNS)
      .eq('id', input.habit_id)
      .eq('user_id', userId)
      .is('deleted_at', null)
      .maybeSingle(),
  ]);

  let existing = existingRes.data as Record<string, unknown> | null;
  let findError = existingRes.error;
  if (isMissingColumnError(findError)) {
    const legacy = await supabase
      .from('life_habit_logs')
      .select(LOG_LEGACY_COLUMNS)
      .eq('user_id', userId)
      .eq('habit_id', input.habit_id)
      .eq('logged_on', input.day)
      .maybeSingle();
    existing = legacy.data as Record<string, unknown> | null;
    findError = legacy.error;
  }

  if (isMissingTableError(findError)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію Life OS V2 для звичок', 503);
  }
  if (findError) throw findError;

  const habit =
    habitRes.data && !habitRes.error
      ? normalizeHabit(habitRes.data as unknown as Record<string, unknown>)
      : null;

  // Clear log explicitly, OR toggle off when tapping an already-logged checkbox without changing tier/value
  if (
    existing &&
    (input.clear ||
      (input.value === undefined &&
        (input.tier_level === undefined || Number(existing.tier_level ?? 2) === input.tier_level)))
  ) {
    const { error: delError } = await supabase
      .from('life_habit_logs')
      .delete()
      .eq('id', String(existing.id))
      .eq('user_id', userId);
    if (delError) throw delError;
    return { logged: false, log: null };
  }

  let resolvedTier: HabitTierLevel = input.tier_level ?? 2;
  let resolvedValue: number = input.value ?? 1;

  if (habit) {
    if (input.value !== undefined && input.tier_level === undefined) {
      resolvedTier = evaluateHabitLogTier(habit, input.value);
    } else if (input.value === undefined && input.tier_level !== undefined) {
      if (input.tier_level === 3 && habit.elite_value !== null) resolvedValue = habit.elite_value;
      else if (input.tier_level === 2 && habit.plus_value !== null) resolvedValue = habit.plus_value;
      else if (input.tier_level === 1 && habit.mini_value !== null) resolvedValue = habit.mini_value;
      else if (habit.kind === 'limit' && input.tier_level === 3) resolvedValue = 0;
    }
  }

  const now = new Date().toISOString();
  if (existing) {
    const v2Upd = await supabase
      .from('life_habit_logs')
      .update({
        value: resolvedValue,
        tier_level: resolvedTier,
        note: input.note !== undefined ? input.note : (existing.note as string | null),
        updated_at: now,
      })
      .eq('id', String(existing.id))
      .eq('user_id', userId)
      .select(LOG_COLUMNS)
      .single();

    const upd = isMissingColumnError(v2Upd.error)
      ? await supabase
          .from('life_habit_logs')
          .update({
            value: resolvedValue,
            note: input.note !== undefined ? input.note : (existing.note as string | null),
            updated_at: now,
          })
          .eq('id', String(existing.id))
          .eq('user_id', userId)
          .select(LOG_LEGACY_COLUMNS)
          .single()
      : v2Upd;

    if (upd.error) throw upd.error;
    return { logged: true, log: normalizeLog(upd.data as unknown as Record<string, unknown>) };
  }

  const newId = crypto.randomUUID();
  const v2Ins = await supabase
    .from('life_habit_logs')
    .insert({
      id: newId,
      user_id: userId,
      habit_id: input.habit_id,
      logged_on: input.day,
      value: resolvedValue,
      tier_level: resolvedTier,
      note: input.note ?? null,
      created_at: now,
      updated_at: now,
    })
    .select(LOG_COLUMNS)
    .single();

  const ins = isMissingColumnError(v2Ins.error)
    ? await supabase
        .from('life_habit_logs')
        .insert({
          id: newId,
          user_id: userId,
          habit_id: input.habit_id,
          logged_on: input.day,
          value: resolvedValue,
          note: input.note ?? null,
          created_at: now,
          updated_at: now,
        })
        .select(LOG_LEGACY_COLUMNS)
        .single()
    : v2Ins;

  if (ins.error) throw ins.error;
  return { logged: true, log: normalizeLog(ins.data as unknown as Record<string, unknown>) };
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
