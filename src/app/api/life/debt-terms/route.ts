import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { saveTerms } from '@/lib/life/services/debts';

export async function POST(request:Request) {
  try {
    const {user,supabase}=await requireLifeApiUser(request);
    return ok(await saveTerms(supabase,user.id,await request.json().catch(()=>null)));
  } catch(e) {return errorResponse(e);}
}
