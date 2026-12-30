import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { walletForDay } from '@/lib/life/services/overview';
import { loadReserves } from '@/lib/life/services/reserves';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const date = dateInTimeZone(settings.timezone);
    const [wallet, plan] = await Promise.all([
      walletForDay(supabase, user.id, date),
      loadReserves(supabase, user.id, date).catch(() => null),
    ]);
    const res = ok({
      ...wallet,
      freeUntilNextMinor: plan?.freeUntilNextMinor ?? null,
      nextPaymentDate: plan?.nextPaymentDate ?? null,
      freeMoneyStatus: plan?.status ?? 'unknown',
    });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
