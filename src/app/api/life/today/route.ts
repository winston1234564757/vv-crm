import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { getTodayData } from '@/lib/life/services/today';
import { todayQuerySchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const url = new URL(request.url);
    const query = todayQuerySchema.parse({
      date: url.searchParams.get('date') ?? undefined,
    });
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const date = query.date ?? dateInTimeZone(settings.timezone);
    const data = await getTodayData(supabase, user.id, settings.timezone, date);
    return ok(data);
  } catch (error) {
    return errorResponse(error);
  }
}
