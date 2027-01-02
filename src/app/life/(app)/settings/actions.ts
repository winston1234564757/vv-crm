'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { z, ZodError } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { emptyPlan, readStoredPlan } from '@/lib/life/domain/plan';
import { initialRhythm } from '@/lib/life/domain/week';
import { savePlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import {
  createDayRule,
  deleteDayRule,
  seedStarterDayRules,
  toggleDayRule,
  updateLifeSettings,
} from '@/lib/life/services/profile-rules';

export type SettingsActionResult = {
  ok: boolean;
  addedCount?: number;
  error?: string;
};

const uuidSchema = z.uuid({ error: 'Некоректний ідентифікатор' });

function toError(error: unknown): SettingsActionResult {
  unstable_rethrow(error);
  if (error instanceof ZodError) {
    const msg = error.issues[0]?.message;
    const isUkrainian = msg && /[А-Яа-яІіЇїЄєҐґ]/.test(msg);
    return { ok: false, error: isUkrainian ? msg : 'Перевір заповнені поля' };
  }
  if (error instanceof LifeApiError) {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: 'Не вдалося зберегти налаштування. Спробуй ще раз.' };
}

function revalidateSettingsRoutes() {
  revalidatePath('/life/settings');
  revalidatePath('/life/progress');
  revalidatePath('/life', 'layout');
}

export async function updateSettingsAndRhythmAction(input: {
  timezone: string;
  week_starts_on: 1 | 7;
  rhythmBlocks: number;
  rhythmMinutes: number;
}): Promise<SettingsActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsed = z
      .object({
        timezone: z.string().trim().min(3, 'Вкажи часовий пояс').max(64, 'Некоректний часовий пояс'),
        week_starts_on: z.union([z.literal(1), z.literal(7)], { error: 'Обери початок тижня' }),
        rhythmBlocks: z
          .number({ error: 'Кількість блоків має бути числом' })
          .int('Вкажи ціле число блоків')
          .min(1, 'Мінімум 1 стратегічний блок на тиждень')
          .max(14, 'Максимум 14 стратегічних блоків на тиждень'),
        rhythmMinutes: z
          .number({ error: 'Тривалість блоку має бути числом' })
          .int('Тривалість має бути цілим числом')
          .min(5, 'Мінімум 5 хвилин на блок')
          .max(180, 'Максимум 180 хвилин на блок')
          .multipleOf(5, 'Тривалість блоку має бути кратною 5 хв'),
      })
      .parse(input);

    // Validate timezone before mutating either table
    try {
      Intl.DateTimeFormat('uk-UA', { timeZone: parsed.timezone });
    } catch {
      return { ok: false, error: 'Некоректний часовий пояс' };
    }

    // Save plan rhythm first (with 1 automatic retry on 409 STALE_PLAN) to avoid split-brain mutations
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const [row, projects] = await Promise.all([
        supabase
          .from('life_plans')
          .select('body, revision, sleep_history')
          .eq('user_id', user.id)
          .maybeSingle(),
        listProjects(supabase, user.id),
      ]);
      if (row.error) throw row.error;

      const revision = row.data?.revision ?? 0;
      const { plan } = readStoredPlan(row.data?.body ?? emptyPlan, row.data?.sleep_history);
      const activeProjectIds = new Set(projects.map((p) => p.id));
      const rhythm = plan.rhythm ?? initialRhythm;

      try {
        await savePlan(supabase, user.id, {
          revision,
          body: {
            ...plan,
            items: plan.items.map((item) => ({
              ...item,
              projects: item.projects.filter((projectId) => activeProjectIds.has(projectId)),
            })),
            rhythm: {
              ...rhythm,
              blocks: parsed.rhythmBlocks,
              minutes: parsed.rhythmMinutes,
            },
          },
        });
        break;
      } catch (err) {
        if (attempt === 0 && err instanceof LifeApiError && err.code === 'STALE_PLAN') {
          continue;
        }
        throw err;
      }
    }

    await updateLifeSettings(supabase, user.id, {
      timezone: parsed.timezone,
      week_starts_on: parsed.week_starts_on,
    });

    revalidateSettingsRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function createDayRuleAction(input: {
  title: string;
  priority: number;
  conditions: {
    trigger: 'morning' | 'workday' | 'weekend' | 'evening';
    sleepUnderMinutes?: number | null;
    overdueTasksGte?: number | null;
    freeMoneyUnderMinor?: number | null;
    heavyShift?: boolean;
  };
  action: {
    recommendMode: 'steady' | 'shop' | 'deep' | 'heavy_shift' | 'rest';
    habitTier: 1 | 2 | 3;
    message: string;
  };
}): Promise<SettingsActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await createDayRule(supabase, user.id, {
      title: input.title,
      priority: input.priority,
      enabled: true,
      conditions: input.conditions,
      action: input.action,
    });
    revalidateSettingsRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function toggleDayRuleAction(
  id: string,
  enabled: boolean,
): Promise<SettingsActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    await toggleDayRule(supabase, user.id, validId, Boolean(enabled));
    revalidateSettingsRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function deleteDayRuleAction(id: string): Promise<SettingsActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    await deleteDayRule(supabase, user.id, validId);
    revalidateSettingsRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function seedStarterDayRulesAction(): Promise<SettingsActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const addedCount = await seedStarterDayRules(supabase, user.id);
    revalidateSettingsRoutes();
    return { ok: true, addedCount };
  } catch (error) {
    return toError(error);
  }
}
