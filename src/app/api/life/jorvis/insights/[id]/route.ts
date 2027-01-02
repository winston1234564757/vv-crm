import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, ok } from '@/lib/life/api/response';
import { updateInsightState } from '@/lib/life/ai/store';

export const dynamic = 'force-dynamic';

const uuidSchema = z.uuid('Некоректний ID інсайту');
const patchSchema = z.object({
  dismissed: z.boolean(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const { id } = await context.params;
    const insightId = uuidSchema.parse(id);
    const input = patchSchema.parse(await request.json().catch(() => ({})));
    const insight = await updateInsightState(supabase, user.id, insightId, {
      dismissed: input.dismissed,
    });
    const res = ok({ insight });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
