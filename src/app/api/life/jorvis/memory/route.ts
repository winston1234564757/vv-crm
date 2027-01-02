import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, ok } from '@/lib/life/api/response';
import { createAiMemory, listAiMemory } from '@/lib/life/ai/store';

export const dynamic = 'force-dynamic';

const createMemorySchema = z.object({
  category: z.enum(['pattern', 'excuse', 'strength', 'commitment', 'preference']),
  fact: z.string().trim().min(3, 'Запис закороткий').max(400, 'Максимум 400 символів'),
  evidence: z.string().trim().max(400).optional(),
  importance: z.number().int().min(1).max(5).optional(),
  pinned: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const memories = await listAiMemory(supabase, user.id, 80);
    const res = ok({ memories });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = createMemorySchema.parse(await request.json().catch(() => ({})));
    const memory = await createAiMemory(supabase, user.id, input);
    const res = ok({ memory }, 201);
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
