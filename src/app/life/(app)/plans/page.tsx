import { requireLifePageUser } from '@/lib/life/auth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { loadPlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { listTasks } from '@/lib/life/services/tasks';
import { Plans } from '@/components/life/Plans';

export default async function PlansPage(){
  const {user,supabase}=await requireLifePageUser();
  const {settings:{timezone}}=await getOrCreateSettings(supabase,user.id);
  const date=dateInTimeZone(timezone);
  const [day,projects,tasks]=await Promise.all([loadPlan(supabase,user.id,date,timezone),listProjects(supabase,user.id),listTasks(supabase,user.id)]);
  return <Plans day={day} projects={projects} tasks={tasks.filter(t=>!t.parent_task_id&&t.status!=='cancelled').map(({id,title,project_id,status})=>({id,title,project_id,status}))}/>;
}
