import { SettingsWorkspace } from '@/components/life/settings/SettingsWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import { initialRhythm } from '@/lib/life/domain/week';
import { listMeasurements } from '@/lib/life/services/areas';
import { planSnapshot } from '@/lib/life/services/plan';
import { listDayRules } from '@/lib/life/services/profile-rules';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

export default async function LifeSettingsPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  const from30 = addDaysIso(today, -30);

  const [snapshot, rules, measurements] = await Promise.all([
    planSnapshot(supabase, user.id),
    listDayRules(supabase, user.id),
    listMeasurements(supabase, user.id, from30, today),
  ]);

  const rhythm = snapshot.body.rhythm ?? initialRhythm;
  const latestHealthSync = measurements.find((m) => m.source === 'health_connect') ?? null;
  const weekStartsOn: 1 | 7 = settings.week_starts_on === 7 ? 7 : 1;

  return (
    <SettingsWorkspace
      email={user.email ?? ''}
      todayLabel={today.split('-').reverse().join('.')}
      initialTimezone={settings.timezone}
      initialWeekStartsOn={weekStartsOn}
      initialRhythmBlocks={rhythm.blocks}
      initialRhythmMinutes={rhythm.minutes}
      initialRules={rules}
      healthSyncInfo={{
        synced: Boolean(latestHealthSync),
        lastDay: latestHealthSync?.day ?? null,
        lastSteps: latestHealthSync?.steps ?? null,
        lastSleepMinutes: latestHealthSync?.sleep_minutes ?? null,
      }}
    />
  );
}
