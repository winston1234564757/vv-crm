import { requireLifeApiUser } from '@/lib/life/auth';
import { errorResponse, ok } from '@/lib/life/api/response';
import { reconcileCash } from '@/lib/life/services/reconciliation';

export async function POST(request:Request) {
  try {
    const {supabase}=await requireLifeApiUser(request);
    return ok(await reconcileCash(supabase,await request.json().catch(()=>null)));
  } catch(error) { return errorResponse(error); }
}
