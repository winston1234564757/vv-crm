'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { LifeApiError } from '@/lib/life/api/response';
import { requireLifePageUser } from '@/lib/life/auth';
import { isValidIsoDate } from '@/lib/life/domain/dates';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import { emptyPlan, readStoredPlan } from '@/lib/life/domain/plan';
import { initialRhythm } from '@/lib/life/domain/week';
import { createHabit, toggleHabitLog } from '@/lib/life/services/habits';
import { savePlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { updateTask } from '@/lib/life/services/tasks';
import type { LifeSupabase } from '@/lib/life/supabase/server';

export type TodayActionResult = {
  ok: boolean;
  error?: string;
};

const isoDateSchema = z.string().refine(isValidIsoDate, 'Некоректна дата');
const uuidSchema = z.uuid('Некоректний ідентифікатор');
const modeSchema = z.enum(['steady', 'shop', 'heavy_shift', 'rest', 'deep']);

function errorMessage(error: unknown): string {
  unstable_rethrow(error);
  if (error instanceof LifeApiError) return error.message;
  console.error('[life-today-actions]', error);
  return 'Не вдалося зберегти дію. Спробуй ще раз';
}

async function loadSanitizedPlanForWrite(supabase: LifeSupabase, userId: string) {
  const [row, projects] = await Promise.all([
    supabase
      .from('life_plans')
      .select('body, revision, sleep_history')
      .eq('user_id', userId)
      .maybeSingle(),
    listProjects(supabase, userId),
  ]);
  if (row.error) throw row.error;

  const revision = row.data?.revision ?? 0;
  const { plan } = readStoredPlan(row.data?.body ?? emptyPlan, row.data?.sleep_history);
  const activeProjectIds = new Set(projects.map((project) => project.id));
  const cleanPlan = {
    ...plan,
    items: plan.items.map((item) => ({
      ...item,
      projects: item.projects.filter((projectId) => activeProjectIds.has(projectId)),
    })),
  };

  return { revision, plan: cleanPlan };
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
    await createHabit(supabase, user.id, { title, area: 'health', target_value: 5 });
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
    const { revision, plan } = await loadSanitizedPlanForWrite(supabase, user.id);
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
    const { revision, plan } = await loadSanitizedPlanForWrite(supabase, user.id);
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

export async function undoWeeklyRhythmBlockAction(today: string): Promise<TodayActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsedDay = isoDateSchema.parse(today);
    const { revision, plan } = await loadSanitizedPlanForWrite(supabase, user.id);
    const rhythm = plan.rhythm ?? initialRhythm;
    const lastIndex = rhythm.sessions.lastIndexOf(parsedDay);
    if (lastIndex < 0) return { ok: true };

    const nextSessions = [...rhythm.sessions];
    nextSessions.splice(lastIndex, 1);

    await savePlan(supabase, user.id, {
      revision,
      body: {
        ...plan,
        rhythm: {
          ...rhythm,
          sessions: nextSessions,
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
    const parsedIds = Array.from(new Set(z.array(uuidSchema).min(1).max(200).parse(taskIds)));
    const parsedDate = isoDateSchema.parse(targetDate);

    for (let index = 0; index < parsedIds.length; index += 25) {
      const batch = parsedIds.slice(index, index + 25);
      await Promise.all(
        batch.map((id) => updateTask(supabase, user.id, id, { due_date: parsedDate })),
      );
    }

    revalidatePath('/life');
    revalidatePath('/life/tasks');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}

export async function createQuickThoughtAction(input: {
  title: string;
  text?: string;
  today: string;
}): Promise<TodayActionResult> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const parsed = z
      .object({
        title: z.string().trim().min(1, 'Вкажи думку').max(140, 'Заголовок задовгий (до 140 символів)'),
        text: z.string().trim().max(1000, 'Нотатка задовга').optional(),
        today: isoDateSchema,
      })
      .parse(input);

    const { revision, plan } = await loadSanitizedPlanForWrite(supabase, user.id);
    const nextEntry = {
      id: crypto.randomUUID(),
      area: 'personal' as const,
      kind: 'thought' as const,
      title: parsed.title,
      text: parsed.text ?? '',
      day: parsed.today,
      due: '' as const,
      archived: false,
      completed: '' as const,
    };

    const existing = plan.journal ?? [];
    if (existing.length >= 300) {
      return {
        ok: false,
        error: 'У Вхідних досягнуто ліміту 300 записів — заархівуй старі записи у розділі «Вхідні».',
      };
    }

    await savePlan(supabase, user.id, {
      revision,
      body: {
        ...plan,
        journal: [nextEntry, ...existing],
      },
    });

    revalidatePath('/life');
    revalidatePath('/life/inbox');
    return { ok: true };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
