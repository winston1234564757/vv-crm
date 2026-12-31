import {requireLifePageUser} from '@/lib/life/auth';
import {dateInTimeZone} from '@/lib/life/domain/dates';
import {getOrCreateSettings} from '@/lib/life/services/settings';
import {loadPlan} from '@/lib/life/services/plan';
import {Growth} from './Growth';
import {PersonalWorkspace} from './PersonalWorkspace';

export async function PersonalPage({habits,area}:{habits:boolean;area?:string}) {
  const {user,supabase}=await requireLifePageUser();
  const {settings}=await getOrCreateSettings(supabase,user.id);
  const date=dateInTimeZone(settings.timezone);
  const snapshot=await loadPlan(supabase,user.id,date,settings.timezone);
  return <>
    <PersonalWorkspace key={area??''} habits={habits} start={area} date={date} body={snapshot.body} revision={snapshot.revision}/>
    {habits&&<div className="mx-auto mt-4 max-w-5xl"><Growth body={snapshot.body} date={date} area={area} revision={snapshot.revision} report={snapshot.report}/></div>}
  </>;
}
