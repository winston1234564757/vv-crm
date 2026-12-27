import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getDebtSchedule } from '@/lib/life/services/debts';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { scheduleModeSchema } from '@/lib/life/validation/debts';
import { uuidSchema } from '@/lib/life/validation/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const debtId = uuidSchema.parse((await params).id);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const today = dateInTimeZone(settings.timezone);
    const sp = request.nextUrl.searchParams;
    const mode = scheduleModeSchema.parse(sp.get('mode') ?? 'annuity');
    const termMonths = sp.get('term_months') ? Number(sp.get('term_months')) : null;
    const extraMinor = sp.get('extra_minor') ? Number(sp.get('extra_minor')) : 0;
    const schedule = await getDebtSchedule(supabase, user.id, debtId, {
      today,
      mode,
      term_months: Number.isFinite(termMonths) ? termMonths : null,
      extra_minor: Number.isFinite(extraMinor) ? extraMinor : 0,
    });
    return ok(schedule);
  } catch (error) {
    return errorResponse(error);
  }
}
