import { z } from 'zod';
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone, isValidIsoDate } from '@/lib/life/domain/dates';
import { toggleHabitLog } from '@/lib/life/services/habits';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { idSchema } from '@/lib/life/validation/tasks';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

const bodySchema = z
  .object({
    day: z.string().refine(isValidIsoDate, 'Очікується дата YYYY-MM-DD').optional(),
    tier_level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  })
  .strict();

export async function POST(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      throw new LifeApiError('VALIDATION_ERROR', 'Некоректний ідентифікатор звички', 400, {
        id: 'Некоректний ідентифікатор звички',
      });
    }

    const input = bodySchema.parse(await request.json().catch(() => ({})));
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const day = input.day ?? dateInTimeZone(settings.timezone);

    await toggleHabitLog(supabase, user.id, {
      habit_id: parsedId.data,
      day,
      tier_level: input.tier_level,
    });

    return ok({
      habit_id: parsedId.data,
      day,
      tier_level: input.tier_level,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
