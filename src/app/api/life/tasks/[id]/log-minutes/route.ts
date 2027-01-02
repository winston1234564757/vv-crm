import { z } from 'zod';
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { logTaskMinutes } from '@/lib/life/services/tasks';
import { idSchema } from '@/lib/life/validation/tasks';

export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

const logMinutesSchema = z
  .object({
    add_minutes: z
      .number({ error: 'Вкажіть хвилини' })
      .int('Хвилини мають бути цілим числом')
      .min(1, 'Мінімум 1 хвилина')
      .max(240, 'Максимум 240 хвилин за один крок'),
  })
  .strict();

export async function POST(request: Request, context: RouteContext) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { id } = await context.params;
    const parsedId = idSchema.safeParse(id);
    if (!parsedId.success) {
      throw new LifeApiError('VALIDATION_ERROR', 'Некоректний ідентифікатор задачі', 400, {
        id: 'Некоректний ідентифікатор задачі',
      });
    }

    const input = logMinutesSchema.parse(await request.json().catch(() => ({})));
    const { task, appliedDelta } = await logTaskMinutes(
      supabase,
      user.id,
      parsedId.data,
      input.add_minutes,
    );

    return ok({
      task_id: task.id,
      logged_minutes: task.logged_minutes ?? 0,
      applied_delta: appliedDelta,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
