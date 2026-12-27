import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getFinanceForecast } from '@/lib/life/services/finance';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { monthSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const rawMonth = request.nextUrl.searchParams.get('month') ?? dateInTimeZone(settings.timezone).slice(0, 7);
    const month = monthSchema.parse(rawMonth);
    const forecast = await getFinanceForecast(supabase, user.id, month);
    return ok(forecast);
  } catch (error) {
    return errorResponse(error);
  }
}
