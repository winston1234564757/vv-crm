'use server';

import { revalidatePath } from 'next/cache';
import { requireLifePageUser } from '@/lib/life/auth';
import { LifeApiError } from '@/lib/life/api/response';
import { savePlan } from '@/lib/life/services/plan';
import type {Plan} from '@/lib/life/domain/plan';

export async function writePlan(revision:number,body:Plan){
  const {user,supabase}=await requireLifePageUser();
  try{
    await savePlan(supabase,user.id,{revision,body});
    revalidatePath('/life');
    revalidatePath('/life/plans');
    return '';
  }catch(e){return e instanceof LifeApiError?e.message:'Не вдалося зберегти. Перевір поля та з’єднання.';}
}
