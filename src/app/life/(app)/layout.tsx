import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { resolveInitialDayMode } from '@/lib/life/domain/today-view';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { LifeShell } from '@/components/life/LifeShell';
import { OfflineInbox } from '@/components/life/OfflineInbox';
import { planSnapshot } from '@/lib/life/services/plan';
import { listAccounts, listCategories } from '@/lib/life/services/finance';
import { listProjects } from '@/lib/life/services/projects';
import { formatMinor } from '@/lib/life/domain/money';

export default async function LifeAppLayout({ children }: { children: React.ReactNode }) {
  const { user, supabase } = await requireLifePageUser();
  const [{ settings }, snapshot, quickAccounts, quickCategories, quickProjects] = await Promise.all([
    getOrCreateSettings(supabase, user.id),
    planSnapshot(supabase, user.id).catch(() => null),
    listAccounts(supabase, user.id, false).catch(() => []),
    listCategories(supabase, user.id, true).catch(() => []),
    listProjects(supabase, user.id).catch(() => []),
  ]);
  const today = dateInTimeZone(settings.timezone);
  const initialMode = resolveInitialDayMode(snapshot?.body ?? {}, today);
  const purchases = snapshot?.body.purchases ?? [];
  const activeExpenseCats = quickCategories.filter(
    (c) => !c.archived_at && !c.is_system && c.kind === 'expense',
  );
  const quick = purchases.flatMap((item, index) => {
    const category = activeExpenseCats.find((c) => c.id === item.categoryId);
    return item.quick && category
      ? [
          {
            href: '/life/finance#purchase-' + snapshot?.revision + '-' + index,
            label: category.name + ' · ' + formatMinor(item.amount),
          },
        ]
      : [];
  });
  return (
    <LifeShell
      ownerId={user.id}
      today={today}
      initialMode={initialMode}
      email={user.email ?? ''}
      timezone={settings.timezone}
      purchases={quick}
      quickAccounts={quickAccounts}
      quickCategories={quickCategories}
      quickProjects={quickProjects}
    >
      <OfflineInbox key={user.id} owner={user.id} zone={settings.timezone} />
      {children}
    </LifeShell>
  );
}
