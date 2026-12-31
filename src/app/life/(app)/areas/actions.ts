'use server';
import {revalidatePath} from 'next/cache';
import {requireLifePageUser} from '@/lib/life/auth';
import {planSnapshot} from '@/lib/life/services/plan';
import {createTask} from '@/lib/life/services/tasks';
import {taskCreateSchema} from '@/lib/life/validation/tasks';

export async function taskFromStep(revision:number,id:string){
  const {user,supabase}=await requireLifePageUser();
  const snapshot=await planSnapshot(supabase,user.id);
  const event=snapshot.body.projectLog?.find(e=>e.id===id&&e.kind==='step');
  if(!event||snapshot.revision!==revision)return 'Крок змінився. Онови плани.';
  await createTask(supabase,user.id,taskCreateSchema.parse({
    id:event.id,title:event.text.slice(0,140),notes:event.text.length>140?event.text:null,
    due_date:null,project_id:event.project,
  }));
  revalidatePath('/life','layout');
  return '';
}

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
