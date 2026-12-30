import {z} from 'zod';
import {requireLifeApiUser} from '@/lib/life/auth';
import {ok,errorResponse,LifeApiError} from '@/lib/life/api/response';
import {categoryCreateSchema,recurringCreateSchema} from '@/lib/life/validation/finance';
import {isValidIsoDate,dateInTimeZone} from '@/lib/life/domain/dates';
import {getOrCreateSettings} from '@/lib/life/services/settings';
import {createRecurring,confirmRecurringOccurrence,deleteRecurring} from '@/lib/life/services/finance';

const command=z.discriminatedUnion('action',[
  recurringCreateSchema.omit({next_occurrence:true}).extend({
    action:z.literal('create'),new_category:z.string().trim().min(1).optional(),
  }).strict(),
  z.object({action:z.literal('confirm'),id:z.string().uuid(),date:z.string().refine(isValidIsoDate)}).strict(),
  z.object({action:z.literal('stop'),id:z.string().uuid()}).strict(),
]);

export async function POST(request:Request){
  try{
    const {user,supabase}=await requireLifeApiUser(request);
    const input=command.parse(await request.json().catch(()=>null));
    if(input.action==='create'){
      if(input.end_date && input.end_date<input.anchor_date)throw new LifeApiError('VALIDATION_ERROR','Перевір останню дату.',400);
      const name=input.new_category && categoryCreateSchema.parse({
        id:input.category_id,kind:input.kind,name:input.new_category,
      }).name;
      await createRecurring(supabase,user.id,recurringCreateSchema.parse(input),name);
    }else if(input.action==='confirm'){
      const {settings}=await getOrCreateSettings(supabase,user.id);
      if(input.date>dateInTimeZone(settings.timezone))throw new LifeApiError('VALIDATION_ERROR','Дата ще не настала.',400);
      await confirmRecurringOccurrence(supabase,user.id,input.id,{occurrence_date:input.date});
    }else{
      await deleteRecurring(supabase,user.id,input.id);
    }
    return ok({id:input.id});
  }catch(error){return errorResponse(error);}
}
