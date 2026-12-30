'use server';
import {revalidatePath} from 'next/cache';
import {requireLifePageUser} from '@/lib/life/auth';
import {planSnapshot} from '@/lib/life/services/plan';
import {createTask} from '@/lib/life/services/tasks';
import {taskCreateSchema} from '@/lib/life/validation/tasks';

export async function taskFromEntry(revision:number,id:string,project:string){
  const {user,supabase}=await requireLifePageUser();
  const snapshot=await planSnapshot(supabase,user.id);
  const entry=snapshot.body.journal?.find(e=>e.id===id&&!e.archived);
  if(!entry||snapshot.revision!==revision)return 'Запис змінився. Онови сторінку.';
  // Same owner + same UUID represents the link. No second write after a network retry.
  await createTask(supabase,user.id,taskCreateSchema.parse({
    id:entry.id,title:entry.title,notes:entry.text||null,due_date:entry.due||null,project_id:project||null,
  }));
  revalidatePath('/life','layout');
  return '';
}
