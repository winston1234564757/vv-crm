'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { z, ZodError } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { AREA_DEFINITIONS, type AreaKey } from '@/lib/life/domain/areas';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getLifeProfile, saveLifeProfile } from '@/lib/life/services/profile-rules';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export type ProfileActionResult = {
  ok: boolean;
  error?: string;
};

const VALID_AREA_KEYS = new Set<string>(AREA_DEFINITIONS.map((a) => a.key));
const chipListSchema = z
  .array(z.string().trim().min(1, 'Пункт не може бути порожнім').max(60, 'Пункт до 60 символів'))
  .max(12, 'Максимум 12 пунктів');

function toError(error: unknown): ProfileActionResult {
  unstable_rethrow(error);
  if (error instanceof ZodError) {
    const msg = error.issues[0]?.message;
    const isUkrainian = msg && /[А-Яа-яІіЇїЄєҐґ]/.test(msg);
    return { ok: false, error: isUkrainian ? msg : 'Перевір заповнені поля' };
  }
  if (error instanceof LifeApiError) {
    return { ok: false, error: error.message };
  }
  return { ok: false, error: 'Не вдалося зберегти профіль. Спробуй ще раз.' };
}

function revalidateProfileRoutes() {
  revalidatePath('/life/me');
  revalidatePath('/life/progress');
  revalidatePath('/life');
}

export async function savePortraitAction(input: {
  displayName: string;
  tagline: string;
  values: string[];
  strengths: string[];
  growthEdges: string[];
  energySources: string[];
  energyDrains: string[];
}): Promise<ProfileActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsed = z
      .object({
        displayName: z.string().trim().max(80, 'Ім’я до 80 символів'),
        tagline: z.string().trim().max(180, 'Орієнтир до 180 символів'),
        values: chipListSchema,
        strengths: chipListSchema,
        growthEdges: chipListSchema,
        energySources: chipListSchema,
        energyDrains: chipListSchema,
      })
      .parse(input);
    const current = await getLifeProfile(supabase, user.id);
    await saveLifeProfile(
      supabase,
      user.id,
      {
        ...current,
        portrait: parsed,
      },
      current.updatedAt,
    );
    revalidateProfileRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function togglePriorityAreaAction(area: string): Promise<ProfileActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    if (!VALID_AREA_KEYS.has(area)) {
      return { ok: false, error: 'Невідома сфера' };
    }
    const key = area as AreaKey;
    const current = await getLifeProfile(supabase, user.id);
    const isPriority = current.priorityAreas.includes(key);
    if (!isPriority && current.priorityAreas.length >= 3) {
      return { ok: false, error: 'Обирай до 3 головних пріоритетів одночасно' };
    }
    const nextPrioritySet = new Set(current.priorityAreas);
    if (isPriority) nextPrioritySet.delete(key);
    else nextPrioritySet.add(key);

    const existingByArea = new Map(current.visions.map((v) => [v.area, v]));
    const allAreas = new Set<AreaKey>([...existingByArea.keys(), ...nextPrioritySet]);
    const nextVisions = [...allAreas].map((a) => ({
      area: a,
      priority: nextPrioritySet.has(a),
      horizon1y: existingByArea.get(a)?.horizon1y ?? '',
      horizon3y: existingByArea.get(a)?.horizon3y ?? '',
    }));

    await saveLifeProfile(
      supabase,
      user.id,
      {
        ...current,
        visions: nextVisions,
        priorityAreas: [...nextPrioritySet],
      },
      current.updatedAt,
    );
    revalidateProfileRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function addPrincipleAction(input: {
  title: string;
  detail: string;
}): Promise<ProfileActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsed = z
      .object({
        title: z.string().trim().min(1, 'Вкажи принцип').max(140, 'Назва принципу до 140 символів'),
        detail: z.string().trim().max(400, 'Пояснення до 400 символів'),
      })
      .parse(input);
    const current = await getLifeProfile(supabase, user.id);
    if (current.principles.length >= 30) {
      return { ok: false, error: 'Максимум 30 принципів' };
    }
    await saveLifeProfile(
      supabase,
      user.id,
      {
        ...current,
        principles: [
          { id: crypto.randomUUID(), title: parsed.title, detail: parsed.detail },
          ...current.principles,
        ],
      },
      current.updatedAt,
    );
    revalidateProfileRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function deletePrincipleAction(id: string): Promise<ProfileActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = z.string().trim().min(1, 'Некоректний ідентифікатор').max(80).parse(id);
    const current = await getLifeProfile(supabase, user.id);
    if (!current.principles.some((p) => p.id === validId)) {
      return { ok: false, error: 'Принцип не знайдено' };
    }
    await saveLifeProfile(
      supabase,
      user.id,
      {
        ...current,
        principles: current.principles.filter((p) => p.id !== validId),
      },
      current.updatedAt,
    );
    revalidateProfileRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function addObservationAction(input: {
  text: string;
}): Promise<ProfileActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsed = z
      .object({
        text: z
          .string()
          .trim()
          .min(2, 'Запиши спостереження (мінімум 2 символи)')
          .max(300, 'Спостереження до 300 символів'),
      })
      .parse(input);
    const [current, settingsRes] = await Promise.all([
      getLifeProfile(supabase, user.id),
      getOrCreateSettings(supabase, user.id),
    ]);
    const today = dateInTimeZone(settingsRes.settings.timezone);
    await saveLifeProfile(
      supabase,
      user.id,
      {
        ...current,
        observations: [
          {
            id: crypto.randomUUID(),
            text: parsed.text,
            status: 'confirmed' as const,
            createdAt: today,
          },
          ...current.observations,
        ].slice(0, 40),
      },
      current.updatedAt,
    );
    revalidateProfileRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}

export async function updateObservationStatusAction(
  id: string,
  status: 'confirmed' | 'dismissed',
): Promise<ProfileActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = z.string().trim().min(1, 'Некоректний ідентифікатор').max(80).parse(id);
    const validStatus = z.enum(['confirmed', 'dismissed']).parse(status);
    const current = await getLifeProfile(supabase, user.id);
    if (!current.observations.some((o) => o.id === validId)) {
      return { ok: false, error: 'Спостереження не знайдено' };
    }
    await saveLifeProfile(
      supabase,
      user.id,
      {
        ...current,
        observations: current.observations.map((o) =>
          o.id === validId ? { ...o, status: validStatus } : o,
        ),
      },
      current.updatedAt,
    );
    revalidateProfileRoutes();
    return { ok: true };
  } catch (error) {
    return toError(error);
  }
}
