import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { loadReserves, saveReserves } from '@/lib/life/services/reserves';

export async function GET(request:Request){
  try{
    const {user,supabase}=await requireLifeApiUser(request);
    const {settings:{timezone}}=await getOrCreateSettings(supabase,user.id);
    const res=ok(await loadReserves(supabase,user.id,dateInTimeZone(timezone)));
    res.headers.set('Cache-Control','private, no-store');
    return res;
  }catch(e){return errorResponse(e);}
}
export async function POST(request:Request){
  try{
    const {user,supabase}=await requireLifeApiUser(request);
    return ok(await saveReserves(supabase,user.id,await request.json().catch(()=>null)));
  }catch(e){return errorResponse(e);}
}
