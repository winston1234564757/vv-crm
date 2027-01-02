import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import {
  createSupabaseActionExecutorDeps,
  executeProposalActions,
} from '@/lib/life/ai/action-executor';
import {
  getAiInsight,
  getAiMessage,
  updateInsightState,
  updateMessageActionState,
} from '@/lib/life/ai/store';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

const applySchema = z.object({
  sourceType: z.enum(['message', 'insight']),
  sourceId: z.uuid('Некоректний ідентифікатор'),
  actionIds: z.array(z.string().min(1).max(40)).min(1, 'Обери хоча б одну дію').max(25),
});

export async function POST(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = applySchema.parse(await request.json().catch(() => ({})));
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);

    if (input.sourceType === 'message') {
      const msg = await getAiMessage(supabase, user.id, input.sourceId);
      if (!msg || !msg.action_proposal) {
        throw new LifeApiError('NOT_FOUND', 'Пакет дій не знайдено', 404);
      }
      if (msg.action_status === 'applied' && msg.applied_result) {
        return ok({ status: msg.action_status, result: msg.applied_result, idempotent: true });
      }
      const deps = createSupabaseActionExecutorDeps(supabase, user.id, today, settings.timezone);
      const result = await executeProposalActions(msg.action_proposal, input.actionIds, deps);
      const nextStatus = result.failed === 0 ? 'applied' : result.succeeded > 0 ? 'partial' : 'pending';
      await updateMessageActionState(supabase, user.id, msg.id, nextStatus, result);
      revalidatePath('/life', 'layout');
      const res = ok({ status: nextStatus, result });
      res.headers.set('Cache-Control', 'private, no-store');
      return res;
    }

    const insight = await getAiInsight(supabase, user.id, input.sourceId);
    if (!insight || !insight.action_proposal) {
      throw new LifeApiError('NOT_FOUND', 'Пакет дій не знайдено', 404);
    }
    if (insight.action_status === 'applied' && insight.applied_result) {
      return ok({ status: insight.action_status, result: insight.applied_result, idempotent: true });
    }
    const deps = createSupabaseActionExecutorDeps(supabase, user.id, today, settings.timezone);
    const result = await executeProposalActions(insight.action_proposal, input.actionIds, deps);
    const nextStatus = result.failed === 0 ? 'applied' : result.succeeded > 0 ? 'partial' : 'pending';
    await updateInsightState(supabase, user.id, insight.id, {
      actionStatus: nextStatus,
      appliedResult: result,
    });
    revalidatePath('/life', 'layout');
    const res = ok({ status: nextStatus, result });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
