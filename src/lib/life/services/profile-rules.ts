import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import {
  normalizeDayRule,
  STARTER_DAY_RULES,
  type DayRuleRow,
} from '@/lib/life/domain/day-rules';
import {
  normalizeLifeProfile,
  type LifeProfileData,
} from '@/lib/life/domain/profile';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import type { Json } from '@/types/database';

const DAY_MODE_VALUES = ['steady', 'shop', 'deep', 'heavy_shift', 'rest'] as const;
const TRIGGER_VALUES = ['morning', 'workday', 'weekend', 'evening'] as const;
const uuidSchema = z.uuid({ error: 'Некоректний ідентифікатор' });

export const dayRuleCreateSchema = z.object({
  title: z.string().trim().min(1, 'Вкажи назву правила').max(120, 'Назва до 120 символів'),
  enabled: z.boolean().optional(),
  priority: z
    .number({ error: 'Пріоритет має бути числом' })
    .int('Пріоритет має бути цілим числом')
    .min(0, 'Пріоритет не може бути від’ємним')
    .max(999, 'Пріоритет до 999')
    .optional(),
  conditions: z.object({
    trigger: z.enum(TRIGGER_VALUES, { error: 'Обери контекст часу' }),
    sleepUnderMinutes: z
      .number({ error: 'Вкажи поріг сну числом' })
      .int()
      .min(60, 'Сон має бути від 1 год')
      .max(900, 'Сон має бути до 15 год')
      .nullable()
      .optional(),
    overdueTasksGte: z
      .number({ error: 'Вкажи кількість задач числом' })
      .int()
      .min(1, 'Мінімум 1 прострочена задача')
      .max(200, 'Максимум 200 задач')
      .nullable()
      .optional(),
    freeMoneyUnderMinor: z
      .number({ error: 'Вкажи суму числом' })
      .int()
      .min(0, 'Сума не може бути від’ємною')
      .max(1000000000, 'Занадто велика сума')
      .nullable()
      .optional(),
    heavyShift: z.boolean().optional(),
  }),
  action: z.object({
    recommendMode: z.enum(DAY_MODE_VALUES, { error: 'Обери режим OS' }),
    habitTier: z.union([z.literal(1), z.literal(2), z.literal(3)], {
      error: 'Обери рівень звичок',
    }),
    message: z.string().trim().max(240, 'Підказка до 240 символів').default(''),
  }),
});

export const settingsUpdateSchema = z.object({
  timezone: z.string().trim().min(3, 'Вкажи часовий пояс').max(64, 'Некоректний часовий пояс'),
  week_starts_on: z.union([z.literal(1), z.literal(7)], {
    error: 'Обери початок тижня',
  }),
});

function isMissingTableError(error: { code?: string } | null | undefined): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'));
}

export async function getLifeProfile(
  supabase: LifeSupabase,
  userId: string,
): Promise<LifeProfileData> {
  const { data, error } = await supabase
    .from('life_profile')
    .select('user_id, portrait, visions, observations, principles, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (isMissingTableError(error)) return normalizeLifeProfile(null);
  if (error) throw error;
  return normalizeLifeProfile(data);
}

export async function saveLifeProfile(
  supabase: LifeSupabase,
  userId: string,
  next: LifeProfileData,
  expectedUpdatedAt?: string | null,
): Promise<LifeProfileData> {
  const clean = normalizeLifeProfile(next);
  const now = new Date().toISOString();
  const payload = {
    portrait: clean.portrait as unknown as Json,
    visions: clean.visions as unknown as Json,
    observations: clean.observations as unknown as Json,
    principles: clean.principles as unknown as Json,
    updated_at: now,
  };

  if (expectedUpdatedAt) {
    const { data, error } = await supabase
      .from('life_profile')
      .update(payload)
      .eq('user_id', userId)
      .eq('updated_at', expectedUpdatedAt)
      .select('user_id, portrait, visions, observations, principles, updated_at')
      .maybeSingle();
    if (isMissingTableError(error)) {
      throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію профілю', 503);
    }
    if (error) throw error;
    if (!data) {
      throw new LifeApiError(
        'CONFLICT',
        'Профіль щойно оновився в іншій вкладці. Спробуй ще раз.',
        409,
      );
    }
    return normalizeLifeProfile(data);
  }

  const { data, error } = await supabase
    .from('life_profile')
    .upsert(
      {
        user_id: userId,
        ...payload,
      },
      { onConflict: 'user_id' },
    )
    .select('user_id, portrait, visions, observations, principles, updated_at')
    .single();
  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію профілю', 503);
  }
  if (error) throw error;
  return normalizeLifeProfile(data);
}

export async function listDayRules(
  supabase: LifeSupabase,
  userId: string,
): Promise<DayRuleRow[]> {
  const { data, error } = await supabase
    .from('life_day_rules')
    .select('id, user_id, title, enabled, priority, conditions, action, created_at, updated_at, deleted_at')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('priority', { ascending: true })
    .order('created_at', { ascending: true });
  if (isMissingTableError(error)) return [];
  if (error) throw error;
  return (data ?? []).map((row) => normalizeDayRule(row as unknown as Record<string, unknown>));
}

export async function createDayRule(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<DayRuleRow> {
  const input = dayRuleCreateSchema.parse(raw);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_day_rules')
    .insert({
      id: crypto.randomUUID(),
      user_id: userId,
      title: input.title,
      enabled: input.enabled ?? true,
      priority: input.priority ?? 10,
      conditions: input.conditions as unknown as Json,
      action: input.action as unknown as Json,
      created_at: now,
      updated_at: now,
    })
    .select('id, user_id, title, enabled, priority, conditions, action, created_at, updated_at, deleted_at')
    .single();
  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію правил дня', 503);
  }
  if (error) throw error;
  return normalizeDayRule(data as unknown as Record<string, unknown>);
}

export async function toggleDayRule(
  supabase: LifeSupabase,
  userId: string,
  id: string,
  enabled: boolean,
): Promise<DayRuleRow> {
  const validId = uuidSchema.parse(id);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_day_rules')
    .update({ enabled, updated_at: now })
    .eq('id', validId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select('id, user_id, title, enabled, priority, conditions, action, created_at, updated_at, deleted_at')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new LifeApiError('NOT_FOUND', 'Правило не знайдено', 404);
  return normalizeDayRule(data as unknown as Record<string, unknown>);
}

export async function deleteDayRule(
  supabase: LifeSupabase,
  userId: string,
  id: string,
): Promise<void> {
  const validId = uuidSchema.parse(id);
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('life_day_rules')
    .update({ deleted_at: now, updated_at: now })
    .eq('id', validId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new LifeApiError('NOT_FOUND', 'Правило не знайдено', 404);
}

export async function seedStarterDayRules(
  supabase: LifeSupabase,
  userId: string,
): Promise<number> {
  const existing = await listDayRules(supabase, userId);
  const titles = new Set(existing.map((r) => r.title.trim().toLocaleLowerCase('uk')));
  const baseMs = Date.now();
  const rows = STARTER_DAY_RULES.filter(
    (s) => !titles.has(s.title.trim().toLocaleLowerCase('uk')),
  ).map((s, idx) => {
    const ts = new Date(baseMs + idx).toISOString();
    return {
      id: crypto.randomUUID(),
      user_id: userId,
      title: s.title,
      enabled: true,
      priority: s.priority,
      conditions: s.conditions as unknown as Json,
      action: s.action as unknown as Json,
      created_at: ts,
      updated_at: ts,
    };
  });
  if (rows.length === 0) return 0;
  const { error } = await supabase.from('life_day_rules').insert(rows);
  if (isMissingTableError(error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Потрібно застосувати міграцію правил дня', 503);
  }
  if (error) throw error;
  return rows.length;
}

export async function updateLifeSettings(
  supabase: LifeSupabase,
  userId: string,
  raw: unknown,
): Promise<void> {
  const input = settingsUpdateSchema.parse(raw);
  try {
    Intl.DateTimeFormat('uk-UA', { timeZone: input.timezone });
  } catch {
    throw new LifeApiError('VALIDATION_ERROR', 'Некоректний часовий пояс', 400);
  }
  const { error } = await supabase
    .from('life_settings')
    .upsert(
      {
        user_id: userId,
        timezone: input.timezone,
        week_starts_on: input.week_starts_on,
      },
      { onConflict: 'user_id' },
    );
  if (error) throw error;
}
