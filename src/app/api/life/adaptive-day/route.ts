import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { loadAdaptiveDay } from '@/lib/life/services/adaptive-day';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export async function POST(request: Request) {
  try {
    const {user,supabase} = await requireLifeApiUser(request);
    const {settings:{timezone}} = await getOrCreateSettings(supabase,user.id);
    const result = await loadAdaptiveDay(supabase,user.id,timezone,await request.json().catch(() => null));
    return ok(result);
  } catch (error) {
    return errorResponse(error);
  }
}
