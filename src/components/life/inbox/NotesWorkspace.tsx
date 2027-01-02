'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArrowUpRight,
  BookOpen,
  CheckSquare,
  FileText,
  FlaskConical,
  History,
  Inbox,
  Lightbulb,
  Link2,
  Plus,
  Search,
  Target,
  Trophy,
  X,
} from 'lucide-react';
import { convertInboxToTaskAction } from '@/app/life/(app)/inbox/actions';
import {
  blankDrawerDraft,
  entryToDraft,
  JournalEntryDrawer,
  type DrawerEntryDraft,
} from '@/components/life/inbox/JournalEntryDrawer';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { HeroBanner } from '@/components/life/ui/HeroBanner';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/components/life/ui/SegmentedControl';
import { getAreaBentoTheme } from '@/lib/life/domain/aims';
import {
  countNotesByKind,
  filterNoteEntries,
  findOnThisDayMemories,
  formatShortUkDate,
  isInboxPending,
  JOURNAL_AREAS,
  NOTE_KIND_META,
  type NoteKind,
  type NotesFilterTab,
} from '@/lib/life/domain/inbox-notes';
import type { Area, Entry } from '@/lib/life/domain/journal';
import { areaNames } from '@/lib/life/domain/plan';

type LinkedTaskSummary = {
  id: string;
  title: string;
  status: string;
};

type Props = {
  today: string;
  entries: Entry[];
  linkedTasks: LinkedTaskSummary[];
  initialEntryId?: string;
  initialArea?: Area;
  initialAddKind?: NoteKind;
};

function kindBadge(kind: Entry['kind']) {
  switch (kind) {
    case 'diary':
      return {
        label: 'Щоденник',
        icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'win':
      return {
        label: 'Перемога',
        icon: <Trophy className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'experiment':
      return {
        label: 'Експеримент',
        icon: <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    case 'thought':
      return {
        label: 'Розібрана думка',
        icon: <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />,
      };
    default:
      return {
        label: 'Нотатка',
        icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
      };
  }
}

export function NotesWorkspace({
  today,
  entries,
  linkedTasks,
  initialEntryId,
  initialArea,
  initialAddKind,
}: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [tab, setTab] = useState<NotesFilterTab>('all');
  const [areaFilter, setAreaFilter] = useState<Area | 'all'>(initialArea ?? 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const linkedTaskMap = useMemo(
    () => new Map(linkedTasks.map((t) => [t.id, t])),
    [linkedTasks],
  );
  const linkedTaskIds = useMemo(
    () => new Set(linkedTasks.map((t) => t.id)),
    [linkedTasks],
  );

  const [drawerDraft, setDrawerDraft] = useState<DrawerEntryDraft | null>(() => {
    if (initialEntryId) {
      const found = entries.find((e) => e.id === initialEntryId);
      if (found) return entryToDraft(found, linkedTaskMap.get(found.id));
    }
    if (initialAddKind) {
      return blankDrawerDraft(initialAddKind, initialArea ?? 'personal', today);
    }
    return null;
  });

  const counts = useMemo(
    () => countNotesByKind(entries, linkedTaskIds),
    [entries, linkedTaskIds],
  );

  const pendingInboxCount = useMemo(
    () => entries.filter((e) => isInboxPending(e, linkedTaskIds)).length,
    [entries, linkedTaskIds],
  );

  const memories = useMemo(
    () => findOnThisDayMemories(entries, today),
    [entries, today],
  );

  const visibleRows = useMemo(
    () =>
      filterNoteEntries(entries, linkedTaskIds, {
        tab,
        area: areaFilter,
        query: searchQuery,
        archived: showArchived,
      }),
    [entries, linkedTaskIds, tab, areaFilter, searchQuery, showArchived],
  );

  const tabOptions: readonly SegmentedOption<NotesFilterTab>[] = useMemo(
    () => [
      { value: 'all', label: 'Усі', count: counts.all },
      { value: 'note', label: 'Нотатки', count: counts.note },
      { value: 'diary', label: 'Щоденник', count: counts.diary },
      { value: 'win', label: 'Перемоги', count: counts.win },
      { value: 'experiment', label: 'Експерименти', count: counts.experiment },
    ],
    [counts],
  );

  function openNewNote(kind?: NoteKind) {
    const resolvedKind: NoteKind = kind ?? (tab === 'all' ? 'note' : tab);
    const resolvedArea: Area = areaFilter === 'all' ? 'personal' : areaFilter;
    setDrawerDraft(blankDrawerDraft(resolvedKind, resolvedArea, today));
  }

  function handleQuickConvertToTask(entryId: string) {
    startTransition(async () => {
      const res = await convertInboxToTaskAction({
        entryId,
        dueDate: today,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося створити задачу', tone: 'error' });
        return;
      }
      setDrawerDraft(null);
      emitLifeToast({ message: 'Задачу створено з нотатки', tone: 'ok' });
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-[1100px] space-y-5 pb-10">
      <HeroBanner
        tone="fintech"
        eyebrow="База знань і рефлексія"
        title="Нотатки та щоденник"
        subtitle="Усі збережені ідеї, хроніка дня, перемоги та експерименти — структуровані за сферами, із фото й голосом."
        stats={[
          { label: 'Активних', value: String(counts.all) },
          { label: 'Щоденник', value: String(counts.diary) },
          { label: 'Перемоги', value: String(counts.win) },
          { label: 'Експерименти', value: String(counts.experiment) },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {pendingInboxCount > 0 && (
              <Link
                href="/life/inbox"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#FFDF91] px-3.5 text-xs font-semibold text-[#141518] transition-opacity hover:opacity-90"
              >
                <Inbox className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Вхідні · {pendingInboxCount}</span>
              </Link>
            )}
            <button
              type="button"
              aria-pressed={showArchived}
              onClick={() => setShowArchived((prev) => !prev)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                showArchived
                  ? 'bg-[#FCFCFA] text-[#141518]'
                  : 'bg-white/12 text-white hover:bg-white/20'
              }`}
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showArchived ? 'До активних' : `Архів (${counts.archived})`}</span>
            </button>
            <button
              type="button"
              onClick={() => openNewNote()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#FCFCFA] px-4 text-xs font-semibold text-[#141518] shadow-sm transition-opacity hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Новий запис</span>
            </button>
          </div>
        }
      />

      {/* On This Day memory highlight */}
      {!showArchived && memories.length > 0 && (
        <section
          aria-label="Спогади цього дня"
          className="rounded-[20px] bg-[#FEF3C7]/75 p-4 text-[#141518]"
        >
          <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.06em] text-[#78350F]">
            <History className="h-4 w-4" aria-hidden="true" />
            <span>Цього дня раніше</span>
          </div>
          <div className="space-y-2">
            {memories.slice(0, 3).map((mem) => (
              <div
                key={mem.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--life-surface-v2)]/80 px-3.5 py-2.5"
              >
                <button
                  type="button"
                  onClick={() =>
                    setDrawerDraft(entryToDraft(mem, linkedTaskMap.get(mem.id)))
                  }
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="mr-2 text-xs font-bold tabular-nums text-[#92400E]">
                    {mem.day.slice(0, 4)}
                  </span>
                  <span className="text-sm font-semibold text-[#141518]">{mem.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDrawerDraft(
                      blankDrawerDraft('diary', mem.area, today, {
                        title: `Тоді й зараз · ${mem.title}`.slice(0, 140),
                        source: mem.id,
                      }),
                    )
                  }
                  className="min-h-8 shrink-0 rounded-full bg-[#141518] px-3 text-xs font-semibold text-[#FCFCFA] hover:opacity-90"
                >
                  Що змінилося?
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter bar: Kind segments + Search + Areas */}
      <div className="space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SegmentedControl
            options={tabOptions}
            value={tab}
            onChange={(next) => {
              setTab(next);
              if (showArchived) setShowArchived(false);
            }}
            ariaLabel="Типи нотаток"
          />

          <div className="relative w-full lg:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--life-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Пошук у нотатках…"
              aria-label="Пошук у нотатках"
              className="min-h-10 w-full rounded-full border border-[var(--life-separator)] bg-[var(--life-surface-v2)] pr-9 pl-10 text-sm text-[var(--life-text)] outline-none focus:border-[var(--life-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Очистити пошук"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-2.5 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-[var(--life-surface-muted)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            aria-pressed={areaFilter === 'all'}
            onClick={() => setAreaFilter('all')}
            className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
              areaFilter === 'all'
                ? 'bg-[#141518] text-[#FCFCFA]'
                : 'bg-[var(--life-surface-muted)] text-[var(--life-text-muted)] hover:text-[var(--life-text)]'
            }`}
          >
            Усі сфери
          </button>
          {JOURNAL_AREAS.map((a) => {
            const theme = getAreaBentoTheme(a);
            const active = areaFilter === a;
            return (
              <button
                key={a}
                type="button"
                aria-pressed={active}
                onClick={() => setAreaFilter(active ? 'all' : a)}
                style={active ? { background: theme.surface, color: theme.ink } : undefined}
                className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'ring-1 ring-[#141518]/15'
                    : 'bg-[var(--life-surface-muted)] text-[var(--life-text-muted)] hover:text-[var(--life-text)]'
                }`}
              >
                {areaNames[a]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick creation shortcuts when active tab is empty or general browsing */}
      {showArchived && (
        <div className="flex items-center justify-between rounded-2xl bg-[var(--life-surface-subtle)] px-4 py-2.5 text-xs font-semibold text-[var(--life-text-muted)]">
          <span>Перегляд архівних записів</span>
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className="text-[var(--life-text)] underline underline-offset-4"
          >
            Повернутися до активних
          </button>
        </div>
      )}

      {visibleRows.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-6 w-6" aria-hidden="true" />}
          title={
            searchQuery || areaFilter !== 'all'
              ? 'Записів за цим фільтром немає'
              : showArchived
                ? 'Архів нотаток порожній'
                : tab === 'all'
                  ? 'Тут поки чисто'
                  : `Поки немає записів у «${NOTE_KIND_META[tab].plural}»`
          }
          description={
            searchQuery || areaFilter !== 'all'
              ? 'Спробуй змінити запит або вибрати «Усі сфери».'
              : 'Зберігай важливі ідеї, короткий щоденник дня, перемоги та експерименти — усе прив’язується до сфер життя.'
          }
          action={
            searchQuery || areaFilter !== 'all' ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setAreaFilter('all');
                }}
                className="min-h-10 rounded-full bg-[var(--life-surface-muted)] px-4 text-xs font-semibold text-[var(--life-text)]"
              >
                Скинути фільтри
              </button>
            ) : !showArchived ? (
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openNewNote('note')}
                  className="min-h-10 rounded-full bg-[#141518] px-4 text-xs font-semibold text-[#FCFCFA]"
                >
                  + Нотатка
                </button>
                <button
                  type="button"
                  onClick={() => openNewNote('diary')}
                  className="min-h-10 rounded-full bg-[var(--life-surface-muted)] px-4 text-xs font-semibold text-[var(--life-text)]"
                >
                  + Щоденник
                </button>
                <button
                  type="button"
                  onClick={() => openNewNote('win')}
                  className="min-h-10 rounded-full bg-[var(--life-surface-muted)] px-4 text-xs font-semibold text-[var(--life-text)]"
                >
                  + Перемога
                </button>
              </div>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {visibleRows.map((entry) => {
            const theme = getAreaBentoTheme(entry.area);
            const badge = kindBadge(entry.kind);
            const linked = linkedTaskMap.get(entry.id);
            const hasGoal = Boolean(entry.detail?.goal);
            const hasLink = Boolean(entry.detail?.link);

            return (
              <article
                key={entry.id}
                className="group flex flex-col justify-between rounded-[20px] border border-[var(--life-separator)] bg-[var(--life-surface-v2)] p-4 shadow-[0_1px_2px_rgba(20,21,24,0.04)] transition-all hover:border-[var(--life-border-strong)] hover:shadow-[0_8px_24px_-12px_rgba(20,21,24,0.14)]"
              >
                <button
                  type="button"
                  onClick={() => setDrawerDraft(entryToDraft(entry, linked))}
                  className="block w-full text-left"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        style={{ background: theme.surface, color: theme.ink }}
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      >
                        {areaNames[entry.area]}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--life-surface-muted)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--life-text-muted)]">
                        {badge.icon}
                        <span>{badge.label}</span>
                      </span>
                    </div>
                    <span className="text-xs tabular-nums text-[var(--life-text-muted)]">
                      {entry.day === today ? 'Сьогодні' : formatShortUkDate(entry.day)}
                    </span>
                  </div>

                  <h2 className="mt-2.5 text-[16px] font-semibold tracking-[-0.015em] text-[var(--life-text)] group-hover:text-[var(--life-accent)]">
                    {entry.title}
                  </h2>

                  {entry.text && (
                    <p className="mt-1.5 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-[var(--life-text-muted)]">
                      {entry.text}
                    </p>
                  )}

                  {entry.kind === 'experiment' && entry.detail?.result && (
                    <p className="mt-2 rounded-xl bg-[var(--life-surface-subtle)] px-3 py-1.5 text-xs text-[var(--life-text)]">
                      <strong className="font-semibold">Висновок:</strong>{' '}
                      {entry.detail.result}
                    </p>
                  )}
                </button>

                {(linked || hasGoal || hasLink) && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[var(--life-separator)] pt-2.5 text-xs">
                    {linked && (
                      <Link
                        href={`/life/tasks/${linked.id}`}
                        className="inline-flex items-center gap-1 rounded-full bg-[#DBEAFE] px-2.5 py-1 font-semibold text-[#1E3A8A] hover:opacity-85"
                      >
                        <CheckSquare className="h-3 w-3" aria-hidden="true" />
                        <span>
                          Задача · {linked.status === 'done' ? 'Виконано' : 'В роботі'}
                        </span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    )}
                    {hasGoal && (
                      <Link
                        href="/life/plans"
                        className="inline-flex items-center gap-1 rounded-full bg-[#EDE9FE] px-2.5 py-1 font-semibold text-[#4C1D95] hover:opacity-85"
                      >
                        <Target className="h-3 w-3" aria-hidden="true" />
                        <span>Ціль у Планах</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    )}
                    {hasLink && (
                      <a
                        href={entry.detail!.link}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-[var(--life-surface-muted)] px-2.5 py-1 font-semibold text-[var(--life-text-muted)] hover:text-[var(--life-text)]"
                      >
                        <Link2 className="h-3 w-3" aria-hidden="true" />
                        <span>Посилання</span>
                      </a>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <JournalEntryDrawer
        draft={drawerDraft}
        today={today}
        onClose={() => setDrawerDraft(null)}
        onConvertToTask={handleQuickConvertToTask}
      />
    </div>
  );
}
