import {requireLifePageUser} from '@/lib/life/auth';
import {dateInTimeZone} from '@/lib/life/domain/dates';
import {getOrCreateSettings} from '@/lib/life/services/settings';
import {planSnapshot} from '@/lib/life/services/plan';
import {PersonalWorkspace} from './PersonalWorkspace';

export async function PersonalPage({habits,area}:{habits:boolean;area?:string}) {
  const {user,supabase}=await requireLifePageUser();
  const [{settings},snapshot]=await Promise.all([
    getOrCreateSettings(supabase,user.id),planSnapshot(supabase,user.id),
  ]);
  return <PersonalWorkspace key={area??''} habits={habits} start={area} date={dateInTimeZone(settings.timezone)} {...snapshot}/>;
}
