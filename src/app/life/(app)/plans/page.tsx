import { requireLifePageUser } from '@/lib/life/auth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { loadPlan } from '@/lib/life/services/plan';
import { listProjects } from '@/lib/life/services/projects';
import { listTasks } from '@/lib/life/services/tasks';
import { listAimsWithLinks } from '@/lib/life/services/aims';
import { PlansV2Workspace } from '@/components/life/plans/PlansV2Workspace';

export default async function PlansPage() {
  const { user, supabase } = await requireLifePageUser();
  const {
    settings: { timezone },
  } = await getOrCreateSettings(supabase, user.id);
  const date = dateInTimeZone(timezone);

  const [day, aimsData, projects, tasks] = await Promise.all([
    loadPlan(supabase, user.id, date, timezone),
    listAimsWithLinks(supabase, user.id),
    listProjects(supabase, user.id),
    listTasks(supabase, user.id),
  ]);

  return (
    <PlansV2Workspace
      day={day}
      aims={aimsData.aims}
      links={aimsData.links}
      projects={projects}
      tasks={tasks}
      aimsSource={aimsData.source}
    />
  );
}
