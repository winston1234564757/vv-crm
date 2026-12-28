'use server';

import { revalidatePath } from 'next/cache';
import { requireLifePageUser } from '@/lib/life/auth';
import { LifeApiError } from '@/lib/life/api/response';
import { savePlan } from '@/lib/life/services/plan';
import type {Plan} from '@/lib/life/domain/plan';
import { projectPassportSchema } from '@/lib/life/domain/project-passport';
import { idSchema } from '@/lib/life/validation/tasks';
import { updateProject } from '@/lib/life/services/projects';
import { loadAdaptiveDay } from '@/lib/life/services/adaptive-day';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export async function writePlan(revision:number,body:Plan){
  const {user,supabase}=await requireLifePageUser();
  try{
    await savePlan(supabase,user.id,{revision,body});
    revalidatePath('/life');
    revalidatePath('/life/plans');
    return '';
  }catch(e){return e instanceof LifeApiError?e.message:'Не вдалося зберегти. Перевір поля та з’єднання.';}
}

export async function writeProjectPassport(projectId: string, input: unknown): Promise<{ error?: string }> {
  const { user, supabase } = await requireLifePageUser();
  try {
    const id = idSchema.parse(projectId);
    const passport = projectPassportSchema.parse(input);
    await updateProject(supabase, user.id, id, { passport });
    revalidatePath('/life/plans');
    revalidatePath('/life/tasks');
    revalidatePath('/life');
    return {};
  } catch (error) {
    return { error: error instanceof LifeApiError ? error.message : 'Не вдалося зберегти паспорт. Перевір поля та спробуй ще раз.' };
  }
}

export async function previewAdaptiveDay(input: unknown) {
  const { user, supabase } = await requireLifePageUser();
  try {
    const { settings } = await getOrCreateSettings(supabase, user.id);
    return { day: await loadAdaptiveDay(supabase, user.id, settings.timezone, input) };
  } catch (error) {
    return { error: error instanceof LifeApiError ? error.message : 'Не вдалося порахувати день. Перевір час і хвилини.' };
  }
}
