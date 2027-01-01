'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import { emptyPlan, readStoredPlan } from '@/lib/life/domain/plan';
import { initialRhythm } from '@/lib/life/domain/week';
import { createHabit, toggleHabitLog } from '@/lib/life/services/habits';
import { savePlan } from '@/lib/life/services/plan';
import { updateTask } from '@/lib/life/services/tasks';

export type TodayActionResult = {
  ok: boolean;
  error?: string;
};

const isoDateSchema = z.string().refine(isValidIsoDate, 'Некоректна дата');
const uuidSchema = z.uuid('Некоректний ідентифікатор');
const modeSchema = z.enum(['steady', 'shop', 'heavy_shift', 'rest', 'deep']);

function errorMessage(error: unknown): string {
  if (error instanceof LifeApiError) return error.message;
  console.error('[life-today-actions]', error);
  return 'Не вдалося зберегти дію. Спробуй ще раз';
}

export async function toggleTodayHabitAction(
  habitId: string,
  day: string,
): Promise<TodayActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await toggleHabitLog(supabase, user.id, { habit_id: habitId, day });
    revalidatePath('/life');
    revalidatePath('/life/habits');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function createQuickHabitAction(title: string): Promise<TodayActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await createHabit(supabase, user.id, { title, area: 'health', target_per_week: 5 });
    revalidatePath('/life');
    revalidatePath('/life/habits');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function setTodayModeAction(
  mode: DayFocusMode,
  today: string,
): Promise<TodayActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsedMode = modeSchema.parse(mode);
    const parsedDay = isoDateSchema.parse(today);

    const row = await supabase
      .from('life_plans')
      .select('body, revision, sleep_history')
      .eq('user_id', user.id)
      .maybeSingle();
    if (row.error) throw row.error;

    const revision = row.data?.revision ?? 0;
    const { plan } = readStoredPlan(row.data?.body ?? emptyPlan, row.data?.sleep_history);
    const rhythm = plan.rhythm ?? initialRhythm;

    const nextShifts =
      parsedMode === 'heavy_shift'
        ? Array.from(new Set([...rhythm.shifts, parsedDay])).sort().slice(-366)
        : rhythm.shifts.filter((d) => d !== parsedDay);

    const prevChoices = (plan.dayChoices ?? []).filter((c) => c.day !== parsedDay);
    const template = (plan.dayChoices ?? [])[0];
    const nextChoice = {
      day: parsedDay,
      appliedAt: Date.now(),
      mode:
        parsedMode === 'heavy_shift' || parsedMode === 'rest'
          ? ('light' as const)
          : parsedMode === 'deep'
            ? ('deep' as const)
            : ('steady' as const),
      focus:
        parsedMode === 'rest' || parsedMode === 'heavy_shift'
          ? ('rest' as const)
          : parsedMode === 'shop'
            ? ('income' as const)
            : ('balance' as const),
      label:
        parsedMode === 'shop'
          ? 'На зміні'
          : parsedMode === 'rest'
            ? 'Вихідний'
            : parsedMode === 'heavy_shift'
              ? 'Важка зміна'
              : '',
      minutes: parsedMode === 'shop' ? 60 : parsedMode === 'rest' ? 15 : 120,
      busyMinutes: template?.busyMinutes ?? 0,
      endTime: template?.endTime ?? '19:00',
      receiptLimit: template?.receiptLimit ?? 8,
    };

    await savePlan(supabase, user.id, {
      revision,
      body: {
        ...plan,
        rhythm: { ...rhythm, shifts: nextShifts },
        dayChoices: [nextChoice, ...prevChoices].slice(0, 366),
      },
    });

    revalidatePath('/life');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function logWeeklyRhythmBlockAction(today: string): Promise<TodayActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsedDay = isoDateSchema.parse(today);
    const row = await supabase
      .from('life_plans')
      .select('body, revision, sleep_history')
      .eq('user_id', user.id)
      .maybeSingle();
    if (row.error) throw row.error;

    const revision = row.data?.revision ?? 0;
    const { plan } = readStoredPlan(row.data?.body ?? emptyPlan, row.data?.sleep_history);
    const rhythm = plan.rhythm ?? initialRhythm;

    await savePlan(supabase, user.id, {
      revision,
      body: {
        ...plan,
        rhythm: {
          ...rhythm,
          sessions: [...rhythm.sessions, parsedDay].slice(-1000),
        },
      },
    });

    revalidatePath('/life');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function rescheduleTasksDateAction(
  taskIds: string[],
  targetDate: string,
): Promise<TodayActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsedIds = z.array(uuidSchema).min(1).max(50).parse(taskIds);
    const parsedDate = isoDateSchema.parse(targetDate);

    await Promise.all(
      parsedIds.map((id) => updateTask(supabase, user.id, id, { due_date: parsedDate })),
    );

    revalidatePath('/life');
    revalidatePath('/life/tasks');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
