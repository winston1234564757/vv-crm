import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getNetWorth } from '@/lib/life/services/finance';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const rawMonths = request.nextUrl.searchParams.get('months');
    const months = rawMonths ? Number(rawMonths) : 12;
    const data = await getNetWorth(supabase, user.id, today, Number.isFinite(months) ? months : 12);
    return ok(data);
  } catch (error) {
    return errorResponse(error);
  }
}
