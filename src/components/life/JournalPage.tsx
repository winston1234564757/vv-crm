import {requireLifePageUser} from '@/lib/life/auth';
import {dateInTimeZone} from '@/lib/life/domain/dates';
import {getOrCreateSettings} from '@/lib/life/services/settings';
import {planSnapshot,journalExpenses} from '@/lib/life/services/plan';
import {listTasks} from '@/lib/life/services/tasks';
import {listProjects} from '@/lib/life/services/projects';
import {Journal,type Section} from './Journal';
import {workValue} from '@/lib/life/services/work-value';

export type JournalParams={searchParams:Promise<{area?:string;entry?:string;add?:string;view?:string}>};
export async function JournalPage({section,searchParams}:JournalParams & {section:Section}){
  const {user,supabase}=await requireLifePageUser();
  const [{settings},snapshot,tasks,projects,params]=await Promise.all([
    getOrCreateSettings(supabase,user.id),planSnapshot(supabase,user.id),
    listTasks(supabase,user.id),listProjects(supabase,user.id),searchParams,
  ]);
  const today=dateInTimeZone(settings.timezone);
  const expenses=await journalExpenses(supabase,user.id,snapshot.body);
  const work=params.area==='money'||snapshot.body.workTime?.length?
    await workValue(supabase,user.id,today,snapshot.body,expenses).catch(()=>null):null;
  return <Journal key={JSON.stringify(params)} section={section} {...snapshot}
    today={today} initial={params} expenses={expenses} work={work}
    tasks={tasks.map(({id,title,status,project_id,completed_at,due_date})=>({
      id,title,status,project_id,due_date,done:completed_at?dateInTimeZone(settings.timezone,new Date(completed_at)):'',
    }))}
    projects={projects.filter(p=>!p.archived_at).map(({id,name})=>({id,name}))}/>;
}
