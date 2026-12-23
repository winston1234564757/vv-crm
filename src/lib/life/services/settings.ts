import type { LifeSupabase } from '@/lib/life/supabase/server';

export const SYSTEM_CATEGORY_DEBT_PAYMENT = 'Погашення боргів';
export const SYSTEM_CATEGORY_DEBT_RETURN = 'Повернення боргів';

export type LifeSettingsRow = {
  user_id: string;
  timezone: string;
  week_starts_on: number;
};

export type LifeSystemCategories = {
  debt_payment_category_id: string;
  debt_return_category_id: string;
};

export type LifeSettingsBundle = {
  settings: LifeSettingsRow;
  systemCategories: LifeSystemCategories;
};

type SystemCategoryRow = {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  color: string | null;
  is_system: boolean;
  sort_order: number;
};

const SETTINGS_COLUMNS = 'user_id, timezone, week_starts_on';
const CATEGORY_COLUMNS = 'id, name, kind, color, is_system, sort_order';

async function ensureSettings(supabase: LifeSupabase, userId: string): Promise<LifeSettingsRow> {
  const { data, error } = await supabase
    .from('life_settings')
    .select(SETTINGS_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (data) return data as LifeSettingsRow;

  const { data: created, error: insertError } = await supabase
    .from('life_settings')
    .upsert({ user_id: userId }, { onConflict: 'user_id' })
    .select(SETTINGS_COLUMNS)
    .single();
  if (insertError) throw insertError;
  return created as LifeSettingsRow;
}

async function ensureSystemCategories(supabase: LifeSupabase, userId: string): Promise<SystemCategoryRow[]> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await supabase
      .from('life_categories')
      .select(CATEGORY_COLUMNS)
      .eq('user_id', userId)
      .eq('is_system', true)
      .is('deleted_at', null);
    if (error) throw error;

    const existing = (data ?? []) as SystemCategoryRow[];
    const hasExpense = existing.some((row) => row.kind === 'expense');
    const hasIncome = existing.some((row) => row.kind === 'income');
    if (hasExpense && hasIncome) return existing;

    const now = new Date().toISOString();
    const missing: Array<Record<string, unknown>> = [];
    if (!hasExpense) {
      missing.push({
        id: crypto.randomUUID(),
        user_id: userId,
        name: SYSTEM_CATEGORY_DEBT_PAYMENT,
        kind: 'expense',
        is_system: true,
        sort_order: 1000,
        created_at: now,
        updated_at: now,
      });
    }
    if (!hasIncome) {
      missing.push({
        id: crypto.randomUUID(),
        user_id: userId,
        name: SYSTEM_CATEGORY_DEBT_RETURN,
        kind: 'income',
        is_system: true,
        sort_order: 1000,
        created_at: now,
        updated_at: now,
      });
    }

    const { error: insertError } = await supabase.from('life_categories').insert(missing);
    if (insertError && insertError.code !== '23505') throw insertError;
  }
  throw new Error('Не вдалося створити системні категорії');
}

/** Creates settings row + the two system categories on first access. */
export async function getOrCreateSettings(
  supabase: LifeSupabase,
  userId: string
): Promise<LifeSettingsBundle> {
  const [settings, systemRows] = await Promise.all([
    ensureSettings(supabase, userId),
    ensureSystemCategories(supabase, userId),
  ]);
  const debtPayment = systemRows.find((row) => row.kind === 'expense');
  const debtReturn = systemRows.find((row) => row.kind === 'income');
  if (!debtPayment || !debtReturn) {
    throw new Error('Відсутні системні категорії боргів');
  }
  return {
    settings,
    systemCategories: {
      debt_payment_category_id: debtPayment.id,
      debt_return_category_id: debtReturn.id,
    },
  };
}
