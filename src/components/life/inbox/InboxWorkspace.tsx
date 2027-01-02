'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckSquare,
  Clock,
  NotebookPen,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import {
  convertInboxToTaskAction,
  convertThoughtToNoteAction,
  promoteInboxToAimAction,
  saveJournalEntryAction,
  toggleJournalArchiveAction,
} from '@/app/life/(app)/inbox/actions';
import { Dictation } from '@/components/life/Dictation';
import {
  entryToDraft,
  JournalEntryDrawer,
  type DrawerEntryDraft,
} from '@/components/life/inbox/JournalEntryDrawer';
import { BentoCard } from '@/components/life/ui/BentoCard';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { HeroBanner } from '@/components/life/ui/HeroBanner';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { getAreaBentoTheme } from '@/lib/life/domain/aims';
import {
  filterInboxEntries,
  formatShortUkDate,
  isNoteSectionEntry,
  JOURNAL_AREAS,
} from '@/lib/life/domain/inbox-notes';
import type { Area, Entry } from '@/lib/life/domain/journal';
import { areaNames } from '@/lib/life/domain/plan';
import { addDaysIso } from '@/lib/life/domain/recurrence';

type LinkedTaskSummary = {
  id: string;
  title: string;
  status: string;
};

type Props = {
  today: string;
  entries: Entry[];
  linkedTasks: LinkedTaskSummary[];
  projects: { id: string; name: string }[];
  initialEntryId?: string;
};

export function InboxWorkspace({
  today,
  entries,
  linkedTasks,
  projects,
  initialEntryId,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  // Inline quick capture state
  const [captureTitle, setCaptureTitle] = useState('');
  const [captureText, setCaptureText] = useState('');
  const [captureArea, setCaptureArea] = useState<Area>('personal');
  const [showCaptureDetails, setShowCaptureDetails] = useState(false);

  // Filters & view state
  const [searchQuery, setSearchQuery] = useState('');
  const [areaFilter, setAreaFilter] = useState<Area | 'all'>('all');
  const [showArchived, setShowArchived] = useState(false);

  // Inline "Convert to Task" micro-panel per card
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [taskDue, setTaskDue] = useState<string>(today);
  const [taskMinutes, setTaskMinutes] = useState<number | null>(15);
  const [taskProjectId, setTaskProjectId] = useState<string>('');

  const linkedTaskMap = useMemo(
    () => new Map(linkedTasks.map((t) => [t.id, t])),
    [linkedTasks],
  );
  const linkedTaskIds = useMemo(
    () => new Set(linkedTasks.map((t) => t.id)),
    [linkedTasks],
  );

  // Drawer state (supports deep-linking ?entry=uuid from Search)
  const [drawerDraft, setDrawerDraft] = useState<DrawerEntryDraft | null>(() => {
    if (!initialEntryId) return null;
    const match = entries.find((e) => e.id === initialEntryId);
    return match ? entryToDraft(match, linkedTaskMap.get(match.id)) : null;
  });

  const allPending = useMemo(
    () => filterInboxEntries(entries, linkedTaskIds, { archived: false }),
    [entries, linkedTaskIds],
  );
  const archivedCount = useMemo(
    () => filterInboxEntries(entries, linkedTaskIds, { archived: true }).length,
    [entries, linkedTaskIds],
  );
  const todayCapturedCount = useMemo(
    () => allPending.filter((e) => e.day === today).length,
    [allPending, today],
  );
  const totalNotesCount = useMemo(
    () =>
      entries.filter((e) => !e.archived && isNoteSectionEntry(e, linkedTaskIds)).length,
    [entries, linkedTaskIds],
  );

  const visibleRows = useMemo(
    () =>
      filterInboxEntries(entries, linkedTaskIds, {
        query: searchQuery,
        area: areaFilter,
        archived: showArchived,
      }),
    [entries, linkedTaskIds, searchQuery, areaFilter, showArchived],
  );

  const tomorrow = useMemo(() => addDaysIso(today, 1), [today]);

  function handleQuickCapture(event: React.FormEvent) {
    event.preventDefault();
    const clean = captureTitle.trim();
    if (!clean) return;
    startTransition(async () => {
      const res = await saveJournalEntryAction({
        kind: 'thought',
        area: captureArea,
        title: clean,
        text: captureText.trim(),
        day: today,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати думку', tone: 'error' });
        return;
      }
      setCaptureTitle('');
      setCaptureText('');
      setShowCaptureDetails(false);
      emitLifeToast({ message: 'Думку додано у Вхідні', tone: 'ok' });
      router.refresh();
    });
  }

  function openTaskConvert(entry: Entry) {
    setConvertingId((prev) => (prev === entry.id ? null : entry.id));
    setTaskDue(entry.due || today);
    setTaskMinutes(15);
    setTaskProjectId('');
  }

  function submitConvertToTask(entryId: string) {
    startTransition(async () => {
      const res = await convertInboxToTaskAction({
        entryId,
        projectId: taskProjectId || null,
        dueDate: taskDue || null,
        estimatedMinutes: taskMinutes,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося створити задачу', tone: 'error' });
        return;
      }
      setConvertingId(null);
      emitLifeToast({ message: 'Задачу створено! Оригінал збережено в Нотатках', tone: 'ok' });
      router.refresh();
    });
  }

  function handleMoveToNotes(entry: Entry) {
    startTransition(async () => {
      const res = await convertThoughtToNoteAction(entry.id);
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося перенести в Нотатки', tone: 'error' });
        return;
      }
      emitLifeToast({
        message: 'Перенесено в Нотатки',
        tone: 'ok',
        onUndo: async () => {
          await saveJournalEntryAction({
            id: entry.id,
            kind: 'thought',
            area: entry.area,
            title: entry.title,
            text: entry.text,
            day: entry.day,
            due: entry.due,
            archived: false,
          });
          router.refresh();
        },
      });
      router.refresh();
    });
  }

  function handlePromoteToGoal(entry: Entry) {
    startTransition(async () => {
      const res = await promoteInboxToAimAction({
        entryId: entry.id,
        kind: 'goal',
        sprintWeeks: 12,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося створити ціль', tone: 'error' });
        return;
      }
      emitLifeToast({
        message: 'Ціль додано в Плани, нотатку збережено',
        tone: 'ok',
      });
      router.refresh();
    });
  }

  function handleArchive(entry: Entry, archived: boolean) {
    startTransition(async () => {
      const res = await toggleJournalArchiveAction(entry.id, archived);
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося оновити архів', tone: 'error' });
        return;
      }
      emitLifeToast({
        message: archived ? 'Думку прибрано в архів' : 'Повернуто у Вхідні',
        tone: 'ok',
        onUndo: async () => {
          await toggleJournalArchiveAction(entry.id, !archived);
          router.refresh();
        },
      });
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-[1040px] space-y-5 pb-10">
      <HeroBanner
        tone="fintech"
        eyebrow="Швидкий збір і GTD-розбір"
        title="Вхідні"
        subtitle={
          allPending.length === 0
            ? 'Усе розібрано — голова вільна. Нові думки з віджета чи кнопки «+» потраплять сюди.'
            : 'Скидай усе сюди без напруги, а потім у 1 клік перетворюй на задачу, нотатку або ціль.'
        }
        stats={[
          { label: 'У черзі', value: String(allPending.length) },
          { label: 'За сьогодні', value: String(todayCapturedCount) },
          { label: 'У Нотатках', value: String(totalNotesCount) },
          { label: 'В архіві', value: String(archivedCount) },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/life/notes"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/12 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-white/20"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>До нотаток</span>
            </Link>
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
              <span>{showArchived ? 'Назад у чергу' : `Архів (${archivedCount})`}</span>
            </button>
          </div>
        }
      />

      {/* Instant 1-line capture bar */}
      <BentoCard tone="surface" className="!p-4">
        <form onSubmit={handleQuickCapture} className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <input
                type="text"
                maxLength={140}
                value={captureTitle}
                onChange={(e) => setCaptureTitle(e.target.value)}
                placeholder="Швидка думка, ідея чи справа — Enter щоб зафіксувати…"
                aria-label="Нова думка у Вхідні"
                className="min-h-12 w-full rounded-2xl border border-[var(--life-control-border)] bg-[var(--life-surface-subtle)] px-4 text-[15px] font-medium text-[var(--life-text)] outline-none transition-colors focus:border-[var(--life-accent)] focus:bg-[var(--life-surface-v2)]"
              />
            </div>
            <button
              type="submit"
              disabled={pending || !captureTitle.trim()}
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#141518] px-5 text-sm font-semibold text-[#FCFCFA] transition-opacity hover:opacity-90 disabled:opacity-45"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Записати</span>
            </button>
          </div>

          {showCaptureDetails && (
            <textarea
              rows={2}
              maxLength={1000}
              value={captureText}
              onChange={(e) => setCaptureText(e.target.value)}
              placeholder="Додатковий контекст, нотатка або посилання (необов’язково)…"
              className="w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3.5 py-2.5 text-sm text-[var(--life-text)] outline-none focus:border-[var(--life-accent)]"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {JOURNAL_AREAS.map((a) => {
                const theme = getAreaBentoTheme(a);
                const active = captureArea === a;
                return (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCaptureArea(a)}
                    style={
                      active
                        ? { background: theme.surface, color: theme.ink }
                        : undefined
                    }
                    className={`min-h-8 rounded-full px-3 text-xs font-semibold transition-colors ${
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

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCaptureDetails((v) => !v)}
                className="min-h-8 rounded-full bg-[var(--life-surface-muted)] px-3 text-xs font-semibold text-[var(--life-text-muted)] hover:text-[var(--life-text)]"
              >
                {showCaptureDetails ? 'Сховати деталі' : '+ Деталі'}
              </button>
              <Dictation
                fill={(spoken) =>
                  setCaptureTitle((prev) => `${prev} ${spoken}`.trim().slice(0, 140))
                }
              />
            </div>
          </div>
        </form>
      </BentoCard>

      {/* Search & sphere filter strip */}
      {(allPending.length > 0 || showArchived) && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--life-text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Фільтрувати думки…"
              aria-label="Фільтрувати Вхідні"
              className="min-h-10 w-full rounded-full border border-[var(--life-separator)] bg-[var(--life-surface-v2)] pr-9 pl-10 text-sm text-[var(--life-text)] outline-none focus:border-[var(--life-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Очистити фільтр"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-2.5 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-[var(--life-surface-muted)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            <button
              type="button"
              aria-pressed={areaFilter === 'all'}
              onClick={() => setAreaFilter('all')}
              className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors ${
                areaFilter === 'all'
                  ? 'bg-[#141518] text-[#FCFCFA]'
                  : 'bg-[var(--life-surface-muted)] text-[var(--life-text-muted)]'
              }`}
            >
              Усі сфери
            </button>
            {JOURNAL_AREAS.filter((a) =>
              entries.some((e) => e.kind === 'thought' && e.area === a),
            ).map((a) => {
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
                      : 'bg-[var(--life-surface-muted)] text-[var(--life-text-muted)]'
                  }`}
                >
                  {areaNames[a]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Triage list */}
      {visibleRows.length === 0 ? (
        <EmptyState
          icon={
            showArchived ? (
              <Archive className="h-6 w-6" aria-hidden="true" />
            ) : (
              <Sparkles className="h-6 w-6" aria-hidden="true" />
            )
          }
          title={
            searchQuery || areaFilter !== 'all'
              ? 'За цим фільтром нічого немає'
              : showArchived
                ? 'Архів Вхідних порожній'
                : 'Вхідні чисті!'
          }
          description={
            searchQuery || areaFilter !== 'all'
              ? 'Спробуй скинути фільтр або перевірити розділ Нотаток.'
              : showArchived
                ? 'Архівовані думки з’являтимуться тут — їх завжди можна відновити.'
                : 'Усі думки розібрані. Додай нову вище або з Android-віджета «+ Вхідні» на робочому столі.'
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
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-3">
          {visibleRows.map((entry) => {
            const theme = getAreaBentoTheme(entry.area);
            const isConverting = convertingId === entry.id;
            return (
              <article
                key={entry.id}
                className="rounded-[20px] border border-[var(--life-separator)] bg-[var(--life-surface-v2)] p-4 shadow-[0_1px_2px_rgba(20,21,24,0.04)] transition-colors hover:border-[var(--life-border-strong)]"
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setDrawerDraft(entryToDraft(entry, linkedTaskMap.get(entry.id)))
                    }
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        style={{ background: theme.surface, color: theme.ink }}
                        className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                      >
                        {areaNames[entry.area]}
                      </span>
                      <span className="text-xs tabular-nums text-[var(--life-text-muted)]">
                        {entry.day === today ? 'Сьогодні' : formatShortUkDate(entry.day)}
                      </span>
                      {entry.due && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[11px] font-semibold text-[#92400E]">
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          до {formatShortUkDate(entry.due)}
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 text-[16px] font-semibold tracking-[-0.015em] text-[var(--life-text)]">
                      {entry.title}
                    </h2>
                    {entry.text && (
                      <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--life-text-muted)]">
                        {entry.text}
                      </p>
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label={`Редагувати «${entry.title}»`}
                    onClick={() =>
                      setDrawerDraft(entryToDraft(entry, linkedTaskMap.get(entry.id)))
                    }
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--life-text-muted)] transition-colors hover:bg-[var(--life-surface-muted)] hover:text-[var(--life-text)]"
                  >
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {/* 1-Tap GTD Triage Strip */}
                <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-[var(--life-separator)] pt-3">
                  {!showArchived ? (
                    <>
                      <button
                        type="button"
                        disabled={pending}
                        aria-expanded={isConverting}
                        onClick={() => openTaskConvert(entry)}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                          isConverting
                            ? 'bg-[#141518] text-[#FCFCFA]'
                            : 'bg-[#DBEAFE] text-[#1E3A8A] hover:bg-[#BFDBFE]'
                        }`}
                      >
                        <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>В задачу</span>
                      </button>

                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handleMoveToNotes(entry)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-muted)] px-3.5 text-xs font-semibold text-[var(--life-text)] transition-colors hover:bg-[var(--life-separator)]"
                      >
                        <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>У нотатки</span>
                      </button>

                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handlePromoteToGoal(entry)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#EDE9FE] px-3.5 text-xs font-semibold text-[#4C1D95] transition-colors hover:bg-[#DDD6FE]"
                      >
                        <Target className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>У ціль</span>
                      </button>

                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handleArchive(entry, true)}
                        className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-[var(--life-text-muted)] transition-colors hover:bg-[var(--life-surface-muted)] hover:text-[var(--life-text)]"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Архів</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => handleArchive(entry, false)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-muted)] px-3.5 text-xs font-semibold text-[var(--life-text)] hover:bg-[var(--life-separator)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Повернути у Вхідні</span>
                    </button>
                  )}
                </div>

                {/* Inline Convert-to-Task micro-panel */}
                {isConverting && (
                  <div className="mt-3 space-y-3 rounded-2xl bg-[var(--life-surface-subtle)] p-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--life-text-muted)]">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        Коли:
                      </span>
                      {[
                        { label: 'Сьогодні', value: today },
                        { label: 'Завтра', value: tomorrow },
                        { label: 'Без дати', value: '' },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          aria-pressed={taskDue === opt.value}
                          onClick={() => setTaskDue(opt.value)}
                          className={`min-h-8 rounded-full px-3 text-xs font-semibold ${
                            taskDue === opt.value
                              ? 'bg-[#141518] text-[#FCFCFA]'
                              : 'bg-[var(--life-surface-v2)] text-[var(--life-text)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--life-text-muted)]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Час:
                      </span>
                      {[10, 15, 30, 60].map((min) => (
                        <button
                          key={min}
                          type="button"
                          aria-pressed={taskMinutes === min}
                          onClick={() => setTaskMinutes(taskMinutes === min ? null : min)}
                          className={`min-h-8 rounded-full px-3 text-xs font-semibold tabular-nums ${
                            taskMinutes === min
                              ? 'bg-[#141518] text-[#FCFCFA]'
                              : 'bg-[var(--life-surface-v2)] text-[var(--life-text)]'
                          }`}
                        >
                          {min === 60 ? '1 год' : `${min} хв`}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {projects.length > 0 && (
                        <select
                          aria-label="Проєкт для задачі"
                          value={taskProjectId}
                          onChange={(e) => setTaskProjectId(e.target.value)}
                          className="min-h-10 flex-1 rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3 text-xs font-medium text-[var(--life-text)] sm:max-w-[240px]"
                        >
                          <option value="">Без проєкту</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => submitConvertToTask(entry.id)}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#141518] px-4 text-xs font-semibold text-[#FCFCFA] hover:opacity-90 disabled:opacity-50"
                      >
                        <span>Створити задачу</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConvertingId(null)}
                        className="min-h-10 rounded-xl px-3 text-xs font-semibold text-[var(--life-text-muted)] hover:text-[var(--life-text)]"
                      >
                        Скасувати
                      </button>
                    </div>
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
        allowThoughtKind
        onClose={() => setDrawerDraft(null)}
        onConvertToTask={(entryId) => {
          const found = entries.find((e) => e.id === entryId);
          setDrawerDraft(null);
          if (found) openTaskConvert(found);
        }}
      />
    </div>
  );
}
