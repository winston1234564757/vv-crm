'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  CheckSquare,
  Compass,
  Flame,
  Inbox,
  Search,
  Target,
  X,
} from 'lucide-react';
import { BentoCard } from '@/components/life/ui/BentoCard';
import { EmptyState } from '@/components/life/ui/EmptyState';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/components/life/ui/SegmentedControl';
import { getAreaBentoTheme } from '@/lib/life/domain/aims';
import {
  buildGlobalSearchResults,
  formatShortUkDate,
  isInboxPending,
  JOURNAL_AREAS,
  normalizeV2Area,
  type GlobalSearchCategory,
  type GlobalSearchHit,
  type GlobalSearchInput,
} from '@/lib/life/domain/inbox-notes';
import type { Entry } from '@/lib/life/domain/journal';
import { areaNames } from '@/lib/life/domain/plan';

type Props = Omit<GlobalSearchInput, 'linkedTaskIds'> & {
  initialQuery?: string;
};

function categoryIcon(category: GlobalSearchHit['category']) {
  switch (category) {
    case 'tasks':
      return <CheckSquare className="h-4 w-4" aria-hidden="true" />;
    case 'notes':
      return <BookOpen className="h-4 w-4" aria-hidden="true" />;
    case 'plans':
      return <Target className="h-4 w-4" aria-hidden="true" />;
    case 'habits':
      return <Flame className="h-4 w-4" aria-hidden="true" />;
    default:
      return <Compass className="h-4 w-4" aria-hidden="true" />;
  }
}

export function SearchWorkspace({
  tasks,
  aims,
  projects,
  habits,
  entities,
  events,
  journal,
  initialQuery = '',
}: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<GlobalSearchCategory>('all');

  const linkedTaskIds = useMemo(
    () => new Set(tasks.map((t) => t.id)),
    [tasks],
  );

  const searchInput: GlobalSearchInput = useMemo(
    () => ({
      tasks,
      aims,
      projects,
      habits,
      entities,
      events,
      journal,
      linkedTaskIds,
    }),
    [tasks, aims, projects, habits, entities, events, journal, linkedTaskIds],
  );

  const trimmed = query.trim();

  const allHits = useMemo(
    () => (trimmed ? buildGlobalSearchResults(searchInput, trimmed, 'all') : []),
    [searchInput, trimmed],
  );

  const visibleHits = useMemo(
    () =>
      category === 'all'
        ? allHits
        : allHits.filter((hit) => hit.category === category),
    [allHits, category],
  );

  const counts = useMemo(() => {
    const map: Record<GlobalSearchCategory, number> = {
      all: allHits.length,
      tasks: 0,
      notes: 0,
      plans: 0,
      habits: 0,
      areas: 0,
    };
    for (const hit of allHits) {
      map[hit.category] += 1;
    }
    return map;
  }, [allHits]);

  const segmentOptions: readonly SegmentedOption<GlobalSearchCategory>[] = useMemo(
    () => [
      { value: 'all', label: 'Усі', count: trimmed ? counts.all : undefined },
      { value: 'tasks', label: 'Задачі', count: trimmed ? counts.tasks : undefined },
      { value: 'notes', label: 'Нотатки', count: trimmed ? counts.notes : undefined },
      { value: 'plans', label: 'Плани', count: trimmed ? counts.plans : undefined },
      { value: 'habits', label: 'Звички', count: trimmed ? counts.habits : undefined },
      { value: 'areas', label: 'Сфери', count: trimmed ? counts.areas : undefined },
    ],
    [counts, trimmed],
  );

  const recentOpenTasks = useMemo(
    () => tasks.filter((t) => t.status === 'todo').slice(0, 5),
    [tasks],
  );

  const recentJournal: Entry[] = useMemo(
    () =>
      [...journal]
        .filter((e) => !e.archived)
        .sort((a, b) => b.day.localeCompare(a.day))
        .slice(0, 5),
    [journal],
  );

  return (
    <div className="mx-auto max-w-[1040px] space-y-5 pb-10">
      {/* Craft Obsidian Search Header */}
      <section className="rounded-[24px] bg-[#141518] p-5 text-[#FCFCFA] shadow-[0_14px_34px_-16px_rgba(20,21,24,0.45)] sm:p-6">
        <div className="text-xs font-semibold uppercase tracking-[0.08em] text-white/60">
          Єдиний пошук Life OS
        </div>
        <h1 className="mt-1 text-[1.625rem] font-bold tracking-[-0.03em]">Пошук</h1>

        <div className="relative mt-4">
          <Search
            className="pointer-events-none absolute top-1/2 left-4 h-5 w-5 -translate-y-1/2 text-white/55"
            aria-hidden="true"
          />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Задачі, нотатки, вхідні, цілі, проєкти, звички, люди, авто…"
            aria-label="Глобальний пошук по Life OS"
            className="min-h-[52px] w-full rounded-2xl border border-white/15 bg-white/10 pr-12 pl-12 text-base font-medium text-white placeholder:text-white/50 outline-none transition-colors focus:border-white/35 focus:bg-white/14"
          />
          {query && (
            <button
              type="button"
              aria-label="Очистити запит"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-3 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-white/70 hover:bg-white/12 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-white/65">
          <span>
            У базі: {tasks.length} задач · {journal.filter((e) => !e.archived).length} записів ·{' '}
            {aims.filter((a) => !a.archived_at && !a.deleted_at).length} цілей ·{' '}
            {habits.filter((h) => !h.archived_at).length} звичок · {entities.length} карток сфер
          </span>
        </div>
      </section>

      {trimmed ? (
        <>
          <SegmentedControl
            options={segmentOptions}
            value={category}
            onChange={setCategory}
            ariaLabel="Категорії пошуку"
          />

          {visibleHits.length === 0 ? (
            <EmptyState
              icon={<Search className="h-6 w-6" aria-hidden="true" />}
              title={`За запитом «${trimmed}» нічого не знайдено`}
              description="Спробуй коротше слово або перемкни вкладку на «Усі»."
              action={
                category !== 'all' ? (
                  <button
                    type="button"
                    onClick={() => setCategory('all')}
                    className="min-h-10 rounded-full bg-[var(--life-surface-muted)] px-4 text-xs font-semibold text-[var(--life-text)]"
                  >
                    Показати всі категорії
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-2.5">
              {visibleHits.map((hit) => {
                const theme = hit.area ? getAreaBentoTheme(hit.area) : null;
                return (
                  <Link
                    key={hit.id}
                    href={hit.href}
                    className="group flex items-center justify-between gap-3 rounded-[18px] border border-[var(--life-separator)] bg-[var(--life-surface-v2)] px-4 py-3.5 transition-all hover:border-[var(--life-border-strong)] hover:shadow-[0_6px_18px_-10px_rgba(20,21,24,0.16)]"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--life-surface-muted)] text-[var(--life-text)]">
                        {categoryIcon(hit.category)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--life-text-muted)]">
                            {hit.kindLabel}
                          </span>
                          {theme && (
                            <span
                              style={{ background: theme.surface, color: theme.ink }}
                              className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                            >
                              {theme.label}
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-0.5 text-[15px] font-semibold text-[var(--life-text)] group-hover:text-[var(--life-accent)] ${
                            hit.done ? 'line-through opacity-65' : ''
                          }`}
                        >
                          {hit.title}
                        </div>
                        {hit.subtitle && (
                          <p className="mt-0.5 line-clamp-1 text-xs text-[var(--life-text-muted)]">
                            {hit.subtitle}
                          </p>
                        )}
                      </div>
                    </div>
                    <ArrowUpRight
                      className="h-4 w-4 shrink-0 text-[var(--life-text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--life-text)]"
                      aria-hidden="true"
                    />
                  </Link>
                );
              })}
            </div>
          )}
        </>
      ) : (
        <div className="space-y-5">
          {/* Quick access to 9 spheres */}
          <BentoCard title="Швидкий перехід по сферах" subtitle="Натисни, щоб відкрити відповідний модуль">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {JOURNAL_AREAS.map((area) => {
                const theme = getAreaBentoTheme(area);
                return (
                  <Link
                    key={area}
                    href={`/life/areas?area=${normalizeV2Area(area)}`}
                    style={{ background: theme.surface, color: theme.ink }}
                    className="flex min-h-12 items-center justify-between rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-transform hover:-translate-y-0.5"
                  >
                    <span>{areaNames[area]}</span>
                    <ArrowUpRight className="h-4 w-4 opacity-70" aria-hidden="true" />
                  </Link>
                );
              })}
            </div>
          </BentoCard>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <BentoCard
              title="Останні відкриті задачі"
              action={
                <Link
                  href="/life/tasks"
                  className="text-xs font-semibold text-[var(--life-accent)] hover:underline"
                >
                  Усі задачі
                </Link>
              }
            >
              {recentOpenTasks.length === 0 ? (
                <p className="text-sm text-[var(--life-text-muted)]">Немає відкритих задач.</p>
              ) : (
                <div className="space-y-2">
                  {recentOpenTasks.map((t) => (
                    <Link
                      key={t.id}
                      href={`/life/tasks/${t.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[var(--life-surface-subtle)] px-3 py-2.5 text-sm font-medium text-[var(--life-text)] hover:bg-[var(--life-surface-muted)]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[var(--life-text-muted)]"
                          aria-hidden="true"
                        />
                        <span className="truncate">{t.title}</span>
                      </span>
                      {t.due_date && (
                        <span className="shrink-0 text-xs tabular-nums text-[var(--life-text-muted)]">
                          {formatShortUkDate(t.due_date)}
                        </span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </BentoCard>

            <BentoCard
              title="Останні думки й нотатки"
              action={
                <Link
                  href="/life/notes"
                  className="text-xs font-semibold text-[var(--life-accent)] hover:underline"
                >
                  Усі нотатки
                </Link>
              }
            >
              {recentJournal.length === 0 ? (
                <p className="text-sm text-[var(--life-text-muted)]">Поки немає записів.</p>
              ) : (
                <div className="space-y-2">
                  {recentJournal.map((entry) => {
                    const pending = isInboxPending(entry, linkedTaskIds);
                    return (
                      <Link
                        key={entry.id}
                        href={
                          pending
                            ? `/life/inbox?entry=${entry.id}`
                            : `/life/notes?entry=${entry.id}`
                        }
                        className="flex items-center justify-between gap-2 rounded-xl bg-[var(--life-surface-subtle)] px-3 py-2.5 text-sm font-medium text-[var(--life-text)] hover:bg-[var(--life-surface-muted)]"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {pending ? (
                            <Inbox
                              className="h-4 w-4 shrink-0 text-[#B45309]"
                              aria-hidden="true"
                            />
                          ) : (
                            <BookOpen
                              className="h-4 w-4 shrink-0 text-[var(--life-text-muted)]"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{entry.title}</span>
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-[var(--life-text-muted)]">
                          {formatShortUkDate(entry.day)}
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </BentoCard>
          </div>
        </div>
      )}
    </div>
  );
}
