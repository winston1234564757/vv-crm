import { JorvisWorkspace } from '@/components/life/jorvis/JorvisWorkspace';
import {
  getOrCreateAiSettings,
  listAiInsights,
  listAiMemory,
  listAiMessages,
  listAiThreads,
} from '@/lib/life/ai/store';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { resolveInitialDayMode } from '@/lib/life/domain/today-view';
import { planSnapshot } from '@/lib/life/services/plan';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

type PageProps = {
  searchParams: Promise<{ tab?: string; prompt?: string }>;
};

export default async function LifeJorvisPage({ searchParams }: PageProps) {
  const { user, supabase } = await requireLifePageUser();
  const params = await searchParams;

  const [{ settings: lifeSettings }, snapshot, aiSettings, threads, insights, memories] =
    await Promise.all([
      getOrCreateSettings(supabase, user.id),
      planSnapshot(supabase, user.id).catch(() => null),
      getOrCreateAiSettings(supabase, user.id),
      listAiThreads(supabase, user.id, 30),
      listAiInsights(supabase, user.id, undefined, 20),
      listAiMemory(supabase, user.id, 60),
    ]);

  const today = dateInTimeZone(lifeSettings.timezone);
  const mode = resolveInitialDayMode(snapshot?.body ?? {}, today);
  const initialMessages =
    !params.prompt && threads[0]
      ? await listAiMessages(supabase, user.id, threads[0].id, 60)
      : [];

  const initialTab =
    params.tab === 'insights' || params.tab === 'memory' ? params.tab : 'chat';

  return (
    <JorvisWorkspace
      today={today}
      mode={mode}
      initialTab={initialTab}
      initialPrompt={params.prompt?.trim() || null}
      initialSettings={aiSettings}
      initialThreads={threads}
      initialMessages={initialMessages}
      initialInsights={insights}
      initialMemories={memories}
    />
  );
}
