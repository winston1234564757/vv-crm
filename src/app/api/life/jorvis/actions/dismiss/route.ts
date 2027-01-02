import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, ok } from '@/lib/life/api/response';
import { updateInsightState, updateMessageActionState } from '@/lib/life/ai/store';

export const dynamic = 'force-dynamic';

const dismissSchema = z.object({
  sourceType: z.enum(['message', 'insight']),
  sourceId: z.uuid('Некоректний ідентифікатор'),
});

export async function POST(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = dismissSchema.parse(await request.json().catch(() => ({})));
    if (input.sourceType === 'message') {
      await updateMessageActionState(supabase, user.id, input.sourceId, 'dismissed');
    } else {
      await updateInsightState(supabase, user.id, input.sourceId, { actionStatus: 'dismissed' });
    }
    const res = ok({ status: 'dismissed' });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
