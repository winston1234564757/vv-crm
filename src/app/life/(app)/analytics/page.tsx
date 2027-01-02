import { AnalyticsWorkspace } from '@/components/life/insights/AnalyticsWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { computePeriodAnalytics } from '@/lib/life/domain/insights';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import { listMeasurements } from '@/lib/life/services/areas';
import { listAllTransactionsRaw } from '@/lib/life/services/finance';
import { listHabitsWithLogs } from '@/lib/life/services/habits';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';

export const dynamic = 'force-dynamic';

export default async function AnalyticsPage() {
  const { user, supabase } = await requireLifePageUser();
  const {
    settings: { timezone },
  } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(timezone);
  const from180 = addDaysIso(today, -180);

  const [tasks, habitsData, allTransactions, measurements] = await Promise.all([
    listTasks(supabase, user.id),
    listHabitsWithLogs(supabase, user.id, from180, today),
    listAllTransactionsRaw(supabase, user.id),
    listMeasurements(supabase, user.id, from180, today),
  ]);

  const transactions = allTransactions.filter(
    (t) => t.occurred_on >= from180 && t.occurred_on <= today,
  );

  const common = {
    today,
    timezone,
    tasks,
    habits: habitsData.habits,
    habitLogs: habitsData.logs,
    transactions,
    measurements,
  };

  return (
    <AnalyticsWorkspace
      analytics7={computePeriodAnalytics({ ...common, days: 7 })}
      analytics30={computePeriodAnalytics({ ...common, days: 30 })}
      analytics90={computePeriodAnalytics({ ...common, days: 90 })}
    />
  );
}
