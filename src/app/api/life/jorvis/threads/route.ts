import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, ok } from '@/lib/life/api/response';
import { createAiThread, listAiThreads } from '@/lib/life/ai/store';

export const dynamic = 'force-dynamic';

const createThreadSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  contextRoute: z.string().trim().max(120).nullable().optional(),
});

export async function GET(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const threads = await listAiThreads(supabase, user.id, 40);
    const res = ok({ threads });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = createThreadSchema.parse(await request.json().catch(() => ({})));
    const thread = await createAiThread(supabase, user.id, {
      title: input.title ?? 'Нова розмова з Джорвісом',
      contextRoute: input.contextRoute ?? null,
    });
    const res = ok({ thread }, 201);
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
