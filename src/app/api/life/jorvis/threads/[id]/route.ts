import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { getAiThread, listAiMessages, softDeleteAiThread } from '@/lib/life/ai/store';

export const dynamic = 'force-dynamic';

const uuidSchema = z.uuid('Некоректний ID розмови');

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const { id } = await context.params;
    const threadId = uuidSchema.parse(id);
    const thread = await getAiThread(supabase, user.id, threadId);
    if (!thread) {
      throw new LifeApiError('NOT_FOUND', 'Розмову не знайдено', 404);
    }
    const messages = await listAiMessages(supabase, user.id, threadId, 80);
    const res = ok({ thread, messages });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const { id } = await context.params;
    const threadId = uuidSchema.parse(id);
    await softDeleteAiThread(supabase, user.id, threadId);
    const res = ok({ deleted: true });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
