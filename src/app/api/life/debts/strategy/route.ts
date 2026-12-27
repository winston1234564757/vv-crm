import { NextRequest } from 'next/server';
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { getDebtsStrategy } from '@/lib/life/services/debts';
import { strategySchema } from '@/lib/life/validation/debts';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { user, supabase } = await requireLifeApiUser(request);
    const sp = request.nextUrl.searchParams;
    const strategy = strategySchema.parse(sp.get('strategy') ?? 'snowball');
    const extraMinor = sp.get('extra_minor') ? Number(sp.get('extra_minor')) : 0;
    const result = await getDebtsStrategy(supabase, user.id, strategy, Number.isFinite(extraMinor) ? extraMinor : 0);
    return ok(result);
  } catch (error) {
    return errorResponse(error);
  }
}
