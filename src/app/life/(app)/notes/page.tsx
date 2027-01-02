import { NotesWorkspace } from '@/components/life/inbox/NotesWorkspace';
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import {
  normalizeJournalArea,
  NOTE_SECTION_KINDS,
  type NoteKind,
} from '@/lib/life/domain/inbox-notes';
import { planSnapshot } from '@/lib/life/services/plan';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { listTasks } from '@/lib/life/services/tasks';

type Props = {
  searchParams: Promise<{ entry?: string; area?: string; add?: string }>;
};

export default async function NotesPage({ searchParams }: Props) {
  const { user, supabase } = await requireLifePageUser();
  const [{ settings }, snapshot, tasks, params] = await Promise.all([
    getOrCreateSettings(supabase, user.id),
    planSnapshot(supabase, user.id),
    listTasks(supabase, user.id),
    searchParams,
  ]);

  const today = dateInTimeZone(settings.timezone);
  const initialArea = params.area ? normalizeJournalArea(params.area) : undefined;
  const initialAddKind =
    params.add && (NOTE_SECTION_KINDS as readonly string[]).includes(params.add)
      ? (params.add as NoteKind)
      : undefined;

  return (
    <NotesWorkspace
      today={today}
      entries={snapshot.body.journal ?? []}
      linkedTasks={tasks.map(({ id, title, status }) => ({ id, title, status }))}
      initialEntryId={params.entry}
      initialArea={initialArea}
      initialAddKind={initialAddKind}
    />
  );
}
