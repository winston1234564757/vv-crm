import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { walletForDay } from '@/lib/life/services/overview';
import { loadReserves } from '@/lib/life/services/reserves';
import { listRecurring } from '@/lib/life/services/finance';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const date = dateInTimeZone(settings.timezone);
    const [wallet, plan, recurring] = await Promise.all([
      walletForDay(supabase, user.id, date),
      loadReserves(supabase, user.id, date).catch(() => null),
      listRecurring(supabase,user.id).catch(()=>null),
    ]);
    const res = ok({
      ...wallet,
      recurring:recurring?.filter(r=>r.active).map(r=>({
        id:r.id,kind:r.kind,amount:r.amount_minor,account:r.account_id,category:r.category_id,
        note:r.note,freq:r.freq,interval:r.interval,date:r.next_occurrence,
      }))??null,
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
