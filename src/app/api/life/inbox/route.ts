import {z} from 'zod';
import {lifeOwner} from '@/lib/life/api/owner';
import {ok,fail,errorResponse} from '@/lib/life/api/response';
import {planSnapshot,savePlan} from '@/lib/life/services/plan';
import {isValidIsoDate} from '@/lib/life/domain/dates';
import type {Entry} from '@/lib/life/domain/journal';

const capture=z.object({
  id:z.string().uuid(),day:z.string().refine(isValidIsoDate),title:z.string().trim().min(1).max(140),
  owner:z.string().uuid().optional(),
}).strict();

export async function POST(request:Request){
  try{
    const {user,supabase}=await lifeOwner(request);
    const input=capture.parse(await request.json().catch(()=>null));
    if(!request.headers.has('authorization')&&input.owner!==user.id)
      return fail('OWNER_CHANGED','Змінився обліковий запис.',403);
    const {body,revision}=await planSnapshot(supabase,user.id);
    const existing=body.journal??[];
    if(existing.some(e=>e.id===input.id))return ok({id:input.id});
    if(existing.length>=300)return fail('FULL','У журналі вже 300 записів.',409);
    const row:Entry={id:input.id,day:input.day,kind:'thought',area:'personal',title:input.title,
      archived:false,due:'',completed:'',text:''};
    await savePlan(supabase,user.id,{revision,body:{...body,journal:[row,...existing]}});
    return ok({id:row.id});
  }catch(e){return errorResponse(e);}
}
