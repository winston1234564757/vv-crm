import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { addMonthsToMonthStart, monthEndDate, toMonthStart } from '@/lib/life/domain/finance';
import { getFinanceAnalytics } from '@/lib/life/services/finance';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const curStart = toMonthStart(today);
    const sp = request.nextUrl.searchParams;
    const from = sp.get('from') ?? addMonthsToMonthStart(curStart, -5);
    const to = sp.get('to') ?? monthEndDate(curStart);
    const groupBy = sp.get('group_by') === 'month' ? 'month' : 'category';
    const data = await getFinanceAnalytics(supabase, user.id, from, to, groupBy);
    return ok(data);
  } catch (error) {
    return errorResponse(error);
  }
}
