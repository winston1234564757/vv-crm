import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { loadPlan, savePlan } from '@/lib/life/services/plan';

export async function GET(request:Request){
  try{
    const {user,supabase}=await requireLifeApiUser(request);
    const {settings:{timezone}}=await getOrCreateSettings(supabase,user.id);
    const res=ok(await loadPlan(supabase,user.id,dateInTimeZone(timezone),timezone,{includeWeather:true}));
    res.headers.set('Cache-Control','private, no-store');
    return res;
  }catch(e){return errorResponse(e);}
}
export async function POST(request:Request){
  try{
    const {user,supabase}=await requireLifeApiUser(request);
    return ok(await savePlan(supabase,user.id,await request.json().catch(()=>null)));
  }catch(e){return errorResponse(e);}
}
