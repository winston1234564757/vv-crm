import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { confirmPayout, pendingPayouts } from '@/lib/life/services/payouts';

export async function GET(request: Request) {
  try {
    const {supabase,user} = await requireLifeApiUser(request);
    const response = ok(await pendingPayouts(supabase,user.id));
    response.headers.set('Cache-Control','private, no-store');
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const {user} = await requireLifeApiUser(request);
    return ok(await confirmPayout(user.id,await request.json().catch(() => null)));
  } catch (error) {
    return errorResponse(error);
  }
}
