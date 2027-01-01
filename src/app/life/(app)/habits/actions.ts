'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type { HabitTierLevel } from '@/lib/life/domain/habits-elastic';
import {
  createHabit,
  deleteHabit,
  habitCreateSchema,
  habitUpdateSchema,
  toggleHabitLog,
  updateHabit,
} from '@/lib/life/services/habits';

export type HabitActionResult = {
  ok: boolean;
  error?: string;
};

const uuidSchema = z.uuid('Некоректний ідентифікатор');
const isoDateSchema = z.string().refine(isValidIsoDate, 'Некоректна дата');

function errorMessage(error: unknown): string {
  unstable_rethrow(error);
  if (error instanceof LifeApiError) return error.message;
  if (error instanceof z.ZodError) return error.issues[0]?.message ?? 'Перевір заповнені поля';
  console.error('[life-habits-actions]', error);
  return 'Не вдалося зберегти звичку. Спробуй ще раз';
}

function revalidateHabitPaths() {
  revalidatePath('/life');
  revalidatePath('/life/habits');
  revalidatePath('/life/plans');
  revalidatePath('/life/progress');
  revalidatePath('/life/analytics');
}

export async function createElasticHabitAction(
  input: z.infer<typeof habitCreateSchema>,
): Promise<HabitActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsed = habitCreateSchema.parse(input);
    await createHabit(supabase, user.id, parsed);
    revalidateHabitPaths();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function updateElasticHabitAction(
  id: string,
  input: z.infer<typeof habitUpdateSchema>,
): Promise<HabitActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    const parsed = habitUpdateSchema.parse(input);
    await updateHabit(supabase, user.id, validId, parsed);
    revalidateHabitPaths();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function deleteElasticHabitAction(id: string): Promise<HabitActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validId = uuidSchema.parse(id);
    await deleteHabit(supabase, user.id, validId);
    revalidateHabitPaths();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function logHabitTierAction(input: {
  habitId: string;
  day: string;
  tierLevel?: HabitTierLevel;
  value?: number;
  clear?: boolean;
}): Promise<HabitActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const habit_id = uuidSchema.parse(input.habitId);
    const day = isoDateSchema.parse(input.day);
    await toggleHabitLog(supabase, user.id, {
      habit_id,
      day,
      ...(input.tierLevel !== undefined ? { tier_level: input.tierLevel } : {}),
      ...(input.value !== undefined ? { value: input.value } : {}),
      ...(input.clear ? { clear: true } : {}),
    });
    revalidateHabitPaths();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
