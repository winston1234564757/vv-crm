import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, ok } from '@/lib/life/api/response';
import { getOrCreateAiSettings, updateAiSettings } from '@/lib/life/ai/store';

export const dynamic = 'force-dynamic';

const patchSettingsSchema = z.object({
  tone: z.enum(['brother', 'coach', 'calm']).optional(),
  auto_daily_pulse: z.boolean().optional(),
  show_home_card: z.boolean().optional(),
  custom_instructions: z.string().max(1000).optional(),
});

export async function GET(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const settings = await getOrCreateAiSettings(supabase, user.id);
    const res = ok({ settings });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = patchSettingsSchema.parse(await request.json().catch(() => ({})));
    const settings = await updateAiSettings(supabase, user.id, input);
    const res = ok({ settings });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
