import { z } from 'zod';
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone, isValidIsoDate } from '@/lib/life/domain/dates';
import { buildDayModePlanPatch } from '@/lib/life/domain/today-view';
import { planSnapshot, savePlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

const dayModeSchema = z
  .object({
    mode: z.enum(['steady', 'shop', 'deep', 'heavy_shift', 'rest']),
    day: z.string().refine(isValidIsoDate, 'Очікується дата YYYY-MM-DD').optional(),
  })
  .strict();

export async function POST(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const input = dayModeSchema.parse(await request.json().catch(() => ({})));
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const day = input.day ?? dateInTimeZone(settings.timezone);
    const projects = await listProjects(supabase, user.id);
    const activeProjectIds = new Set(projects.map((p) => p.id));

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { revision, body } = await planSnapshot(supabase, user.id);
      const cleanPlan = {
        ...body,
        items: body.items.map((item) => ({
          ...item,
          projects: item.projects.filter((projectId) => activeProjectIds.has(projectId)),
        })),
      };
      const nextBody = buildDayModePlanPatch(cleanPlan, input.mode, day);
      try {
        await savePlan(supabase, user.id, { revision, body: nextBody });
        return ok({ mode: input.mode, day });
      } catch (error) {
        if (attempt === 0 && error instanceof LifeApiError && error.status === 409) {
          continue;
        }
        throw error;
      }
    }

    throw new LifeApiError('STALE_PLAN', 'План щойно оновився, спробуй ще раз', 409);
  } catch (error) {
    return errorResponse(error);
  }
}
