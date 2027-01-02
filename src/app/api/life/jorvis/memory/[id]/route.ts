import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, ok } from '@/lib/life/api/response';
import { deleteAiMemory, updateAiMemory } from '@/lib/life/ai/store';

export const dynamic = 'force-dynamic';

const uuidSchema = z.uuid('Некоректний ID запису пам’яті');
const patchSchema = z.object({
  category: z.enum(['pattern', 'excuse', 'strength', 'commitment', 'preference']).optional(),
  fact: z.string().trim().min(3).max(400).optional(),
  evidence: z.string().trim().max(400).optional(),
  importance: z.number().int().min(1).max(5).optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const { id } = await context.params;
    const memoryId = uuidSchema.parse(id);
    const input = patchSchema.parse(await request.json().catch(() => ({})));
    const memory = await updateAiMemory(supabase, user.id, memoryId, input);
    const res = ok({ memory });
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
    const memoryId = uuidSchema.parse(id);
    await deleteAiMemory(supabase, user.id, memoryId);
    const res = ok({ deleted: true });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
