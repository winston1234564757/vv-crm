'use server';

import { revalidatePath } from 'next/cache';
import { unstable_rethrow } from 'next/navigation';
import { z, ZodError } from 'zod';
import { requireLifePageUser } from '@/lib/life/auth';
import { LifeApiError } from '@/lib/life/api/response';
import { savePlan } from '@/lib/life/services/plan';
import { removeItem, type Plan } from '@/lib/life/domain/plan';
import { projectPassportSchema } from '@/lib/life/domain/project-passport';
import {
  complexityTierSchema,
  idSchema,
  lifeAreaEnum,
  projectCreateSchema,
  projectUpdateSchema,
  taskCreateSchema,
} from '@/lib/life/validation/tasks';
import { createProject, updateProject } from '@/lib/life/services/projects';
import { loadAdaptiveDay } from '@/lib/life/services/adaptive-day';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { createAim, deleteAim, setAimProjects, updateAim } from '@/lib/life/services/aims';
import { createTask, updateTask } from '@/lib/life/services/tasks';
import type { AimKind } from '@/lib/life/domain/aims';

function planErrorMessage(error: unknown, fallback: string): string {
  unstable_rethrow(error);
  if (error instanceof LifeApiError) return error.message;
  if (error instanceof ZodError) return error.issues[0]?.message ?? fallback;
  return fallback;
}

function revalidateAllLife(): void {
  revalidatePath('/life', 'layout');
  revalidatePath('/life');
  revalidatePath('/life/plans');
  revalidatePath('/life/tasks');
}

export async function writePlan(revision: number, body: Plan) {
  const { user, supabase } = await requireLifePageUser();
  try {
    await savePlan(supabase, user.id, { revision, body });
    revalidateAllLife();
    return '';
  } catch (e) {
    return planErrorMessage(e, 'Не вдалося зберегти. Перевір поля та з’єднання.');
  }
}

export async function writeProjectPassport(projectId: string, input: unknown): Promise<{ error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = idSchema.parse(projectId);
    const passport = projectPassportSchema.parse(input);
    await updateProject(supabase, user.id, id, { passport });
    revalidateAllLife();
    return {};
  } catch (error) {
    return {
      error: planErrorMessage(
        error,
        'Не вдалося зберегти паспорт. Перевір поля та спробуй ще раз.',
      ),
    };
  }
}

export async function previewAdaptiveDay(input: unknown) {
  const { user, supabase } = await requireLifePageUser();
  try {
    const { settings } = await getOrCreateSettings(supabase, user.id);
    return { day: await loadAdaptiveDay(supabase, user.id, settings.timezone, input) };
  } catch (error) {
    return {
      error: planErrorMessage(error, 'Не вдалося порахувати день. Перевір час і хвилини.'),
    };
  }
}

export type SaveAimV2Payload = {
  id?: string;
  isNew?: boolean;
  kind: AimKind;
  parent_id?: string | null;
  title: string;
  description?: string;
  motivation?: string;
  area?: string;
  horizon_years?: 1 | 3 | 5 | 10 | null;
  complexity_tier?: 1 | 2 | 3;
  sprint_weeks?: 4 | 12 | 52 | null;
  obstacle?: string;
  if_then_plan?: string;
  estimated_cost_minor?: number | null;
  cover_preset?: string;
  target_date?: string | null;
  target_value?: number | null;
  current_value?: number;
  unit?: string;
  projectIds?: string[];
  done?: boolean;
  legacyRevision?: number;
  legacyBody?: Plan;
};

export async function saveAimV2Action(payload: SaveAimV2Payload): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  const title = payload.title.trim();
  if (!title) return { ok: false, error: 'Вкажи назву' };

  try {
    const aimId = payload.id ? idSchema.parse(payload.id) : crypto.randomUUID();
    if (payload.isNew) {
      await createAim(supabase, user.id, {
        id: aimId,
        kind: payload.kind,
        parent_id: payload.parent_id ?? null,
        title,
        description: payload.description ?? '',
        motivation: payload.motivation ?? '',
        area: payload.area ?? 'personal',
        horizon_years: payload.horizon_years ?? null,
        complexity_tier: payload.complexity_tier ?? 2,
        sprint_weeks: payload.sprint_weeks ?? (payload.kind === 'goal' ? 12 : null),
        obstacle: payload.obstacle ?? '',
        if_then_plan: payload.if_then_plan ?? '',
        estimated_cost_minor: payload.estimated_cost_minor ?? null,
        cover_preset: payload.cover_preset,
        target_date: payload.target_date ?? null,
        target_value: payload.target_value ?? null,
        current_value: payload.current_value ?? 0,
        unit: payload.unit ?? '',
      });
    } else {
      await updateAim(supabase, user.id, aimId, {
        parent_id: payload.parent_id,
        title,
        description: payload.description,
        motivation: payload.motivation,
        area: payload.area,
        horizon_years: payload.horizon_years,
        complexity_tier: payload.complexity_tier,
        sprint_weeks: payload.sprint_weeks,
        obstacle: payload.obstacle,
        if_then_plan: payload.if_then_plan,
        estimated_cost_minor: payload.estimated_cost_minor,
        cover_preset: payload.cover_preset,
        target_date: payload.target_date,
        target_value: payload.target_value,
        current_value: payload.current_value,
        unit: payload.unit,
        done: payload.done,
      });
    }

    if (payload.projectIds) {
      await setAimProjects(supabase, user.id, aimId, payload.projectIds);
    }

    revalidateAllLife();
    return { ok: true, id: aimId };
  } catch (error) {
    // Graceful fallback while V2 SQL migration hasn't been applied to live DB yet
    if (
      error instanceof LifeApiError &&
      error.code === 'MIGRATION_REQUIRED' &&
      payload.legacyBody !== undefined &&
      payload.legacyRevision !== undefined
    ) {
      try {
        const fallbackAimId = payload.id ?? crypto.randomUUID();
        const nextItem = {
          id: fallbackAimId,
          kind: payload.kind,
          title,
          description: payload.description ?? '',
          date: payload.target_date ?? '',
          parent: payload.parent_id ?? '',
          projects: payload.projectIds ?? [],
          target: payload.target_value ?? 0,
          current: payload.current_value ?? 0,
          unit: payload.unit ?? '',
          done: Boolean(payload.done),
          archived: false,
        };
        const exists = payload.legacyBody.items.some((i) => i.id === fallbackAimId);
        const items = exists
          ? payload.legacyBody.items.map((i) => (i.id === fallbackAimId ? { ...i, ...nextItem } : i))
          : [...payload.legacyBody.items, nextItem];
        await savePlan(supabase, user.id, {
          revision: payload.legacyRevision,
          body: { ...payload.legacyBody, items },
        });
        revalidateAllLife();
        return { ok: true, id: fallbackAimId };
      } catch (fallbackErr) {
        return {
          ok: false,
          error: planErrorMessage(fallbackErr, 'Не вдалося зберегти ціль.'),
        };
      }
    }

    return {
      ok: false,
      error: planErrorMessage(error, 'Не вдалося зберегти ціль.'),
    };
  }
}

export async function deleteAimV2Action(
  id: string,
  legacyRevision?: number,
  legacyBody?: Plan,
): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    await deleteAim(supabase, user.id, idSchema.parse(id));
    revalidateAllLife();
    return { ok: true };
  } catch (error) {
    if (
      error instanceof LifeApiError &&
      error.code === 'MIGRATION_REQUIRED' &&
      legacyBody !== undefined &&
      legacyRevision !== undefined
    ) {
      try {
        await savePlan(supabase, user.id, {
          revision: legacyRevision,
          body: removeItem(legacyBody, id),
        });
        revalidateAllLife();
        return { ok: true };
      } catch (fallbackErr) {
        return {
          ok: false,
          error: planErrorMessage(fallbackErr, 'Не вдалося видалити запис.'),
        };
      }
    }
    return {
      ok: false,
      error: planErrorMessage(error, 'Не вдалося видалити запис.'),
    };
  }
}

export async function quickCreateProjectAction(input: {
  name: string;
  color?: string | null;
  complexity_tier?: 1 | 2 | 3;
  area?: string | null;
  linkToAimId?: string | null;
  existingAimProjectIds?: string[];
  legacyRevision?: number;
  legacyBody?: Plan;
}): Promise<{ ok: boolean; projectId?: string; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validatedProject = projectCreateSchema.parse({
      id: crypto.randomUUID(),
      name: input.name,
      color: input.color ?? null,
      complexity_tier: input.complexity_tier ?? 2,
      area: input.area ? lifeAreaEnum.parse(input.area) : null,
      sort_order: 0,
    });
    const linkAimId = input.linkToAimId ? idSchema.parse(input.linkToAimId) : null;
    const existingIds = input.existingAimProjectIds
      ? z.array(idSchema).parse(input.existingAimProjectIds)
      : [];

    await createProject(supabase, user.id, validatedProject);

    if (linkAimId) {
      const merged = [...new Set([...existingIds, validatedProject.id])];
      try {
        await setAimProjects(supabase, user.id, linkAimId, merged);
      } catch (linkErr) {
        unstable_rethrow(linkErr);
        if (
          linkErr instanceof LifeApiError &&
          linkErr.code === 'MIGRATION_REQUIRED' &&
          input.legacyBody &&
          input.legacyRevision !== undefined
        ) {
          const items = input.legacyBody.items.map((item) =>
            item.id === linkAimId ? { ...item, projects: merged } : item,
          );
          await savePlan(supabase, user.id, {
            revision: input.legacyRevision,
            body: { ...input.legacyBody, items },
          });
        }
      }
    }

    revalidateAllLife();
    return { ok: true, projectId: validatedProject.id };
  } catch (error) {
    return {
      ok: false,
      error: planErrorMessage(error, 'Не вдалося створити проєкт.'),
    };
  }
}

export async function updateProjectMetaAction(
  projectId: string,
  input: {
    name?: string;
    color?: string | null;
    complexity_tier?: 1 | 2 | 3;
    area?: string | null;
  },
): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = idSchema.parse(projectId);
    const validated = projectUpdateSchema.parse({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.complexity_tier !== undefined
        ? { complexity_tier: complexityTierSchema.parse(input.complexity_tier) }
        : {}),
      ...(input.area !== undefined
        ? { area: input.area === null || input.area === '' ? null : lifeAreaEnum.parse(input.area) }
        : {}),
    });
    await updateProject(supabase, user.id, id, validated);
    revalidateAllLife();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: planErrorMessage(error, 'Не вдалося оновити проєкт.'),
    };
  }
}

export async function quickCreateTaskV2Action(input: {
  title: string;
  projectId?: string | null;
  aimId?: string | null;
  complexityTier?: 1 | 2 | 3;
  estimatedMinutes?: number | null;
  interruptible?: boolean;
  area?: string | null;
  priority?: number;
}): Promise<{ ok: boolean; taskId?: string; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validatedTask = taskCreateSchema.parse({
      id: crypto.randomUUID(),
      title: input.title,
      project_id: input.projectId ?? null,
      aim_id: input.aimId ?? null,
      priority: input.priority ?? 1,
      ...(input.complexityTier !== undefined
        ? { complexity_tier: complexityTierSchema.parse(input.complexityTier) }
        : {}),
      estimated_minutes: input.estimatedMinutes ?? null,
      interruptible: input.interruptible ?? false,
      area: input.area ? lifeAreaEnum.parse(input.area) : null,
    });
    const { task } = await createTask(supabase, user.id, validatedTask);
    revalidateAllLife();
    return { ok: true, taskId: task.id };
  } catch (error) {
    return {
      ok: false,
      error: planErrorMessage(error, 'Не вдалося додати задачу.'),
    };
  }
}

export async function toggleTaskStatusV2Action(
  taskId: string,
  nextStatus: 'todo' | 'done',
): Promise<{ ok: boolean; error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const validStatus = z.enum(['todo', 'done']).parse(nextStatus);
    await updateTask(supabase, user.id, idSchema.parse(taskId), { status: validStatus });
    revalidateAllLife();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: planErrorMessage(error, 'Не вдалося оновити задачу.'),
    };
  }
}
