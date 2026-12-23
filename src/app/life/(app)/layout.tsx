import { requireLifePageUser } from '@/lib/life/auth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { LifeShell } from '@/components/life/LifeShell';

export default async function LifeAppLayout({ children }: { children: React.ReactNode }) {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  return (
    <LifeShell email={user.email ?? ''} timezone={settings.timezone}>
      {children}
    </LifeShell>
  );
}
