'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  ArrowUpRight,
  Check,
  CheckSquare,
  Link2,
  RotateCcw,
  Target,
  Trash2,
} from 'lucide-react';
import {
  deleteJournalEntryAction,
  promoteInboxToAimAction,
  saveJournalEntryAction,
  toggleJournalArchiveAction,
} from '@/app/life/(app)/inbox/actions';
import { Dictation } from '@/components/life/Dictation';
import { JournalMedia } from '@/components/life/JournalMedia';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { getAreaBentoTheme } from '@/lib/life/domain/aims';
import {
  formatShortUkDate,
  JOURNAL_AREAS,
  NOTE_KIND_META,
  NOTE_SECTION_KINDS,
  type NoteKind,
} from '@/lib/life/domain/inbox-notes';
import type { Area, Entry } from '@/lib/life/domain/journal';
import { areaNames } from '@/lib/life/domain/plan';

type EditableKind = 'thought' | NoteKind;

export type DrawerEntryDraft = {
  id?: string;
  kind: EditableKind;
  area: Area;
  title: string;
  text: string;
  day: string;
  due: string;
  link: string;
  outcome: string;
  result: string;
  source?: string;
  archived: boolean;
  linkedTask?: { id: string; title: string; status: string } | null;
  linkedGoalId?: string | null;
};

export function entryToDraft(
  entry: Entry,
  linkedTask?: { id: string; title: string; status: string } | null,
): DrawerEntryDraft {
  const allowed: readonly string[] = ['thought', ...NOTE_SECTION_KINDS];
  const safeKind: EditableKind = allowed.includes(entry.kind)
    ? (entry.kind as EditableKind)
    : 'note';
  return {
    id: entry.id,
    kind: safeKind,
    area: entry.area,
    title: entry.title,
    text: entry.text,
    day: entry.day,
    due: entry.due,
    link: entry.detail?.link ?? '',
    outcome: entry.detail?.outcome ?? '',
    result: entry.detail?.result ?? '',
    source: entry.source,
    archived: entry.archived,
    linkedTask: linkedTask ?? null,
    linkedGoalId: entry.detail?.goal || null,
  };
}

export function blankDrawerDraft(
  kind: EditableKind,
  area: Area,
  today: string,
  overrides: Partial<DrawerEntryDraft> = {},
): DrawerEntryDraft {
  return {
    kind,
    area,
    title: '',
    text: '',
    day: today,
    due: '',
    link: '',
    outcome: '',
    result: '',
    archived: false,
    ...overrides,
  };
}

type Props = {
  draft: DrawerEntryDraft | null;
  today: string;
  allowThoughtKind?: boolean;
  onClose: () => void;
  onConvertToTask?: (entryId: string) => void;
};

const EDITABLE_KINDS: readonly EditableKind[] = ['note', 'diary', 'win', 'experiment'];

function DrawerFormContent({
  draft,
  today,
  allowThoughtKind,
  onClose,
  onConvertToTask,
}: {
  draft: DrawerEntryDraft;
  today: string;
  allowThoughtKind?: boolean;
  onClose: () => void;
  onConvertToTask?: (entryId: string) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [kind, setKind] = useState<EditableKind>(draft.kind);
  const [area, setArea] = useState<Area>(draft.area);
  const [title, setTitle] = useState(draft.title);
  const [text, setText] = useState(draft.text);
  const [day, setDay] = useState(draft.day);
  const [due, setDue] = useState(draft.due);
  const [link, setLink] = useState(draft.link);
  const [outcome, setOutcome] = useState(draft.outcome);
  const [result, setResult] = useState(draft.result);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');

  const availableKinds: readonly EditableKind[] =
    allowThoughtKind || draft.kind === 'thought'
      ? ['thought', ...EDITABLE_KINDS]
      : EDITABLE_KINDS;

  const meta = NOTE_KIND_META[kind];

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError('Введи заголовок запису.');
      return;
    }
    setError('');
    startTransition(async () => {
      const res = await saveJournalEntryAction({
        id: draft.id,
        kind,
        area,
        title: cleanTitle,
        text,
        day,
        due,
        link: link.trim(),
        outcome: kind === 'experiment' ? outcome.trim() : undefined,
        result: kind === 'experiment' ? result.trim() : undefined,
        source: draft.source,
        archived: draft.archived,
      });
      if (!res.ok) {
        setError(res.error ?? 'Не вдалося зберегти запис.');
        return;
      }
      emitLifeToast({
        message: draft.id ? 'Запис оновлено' : `${meta.label} збережено`,
        tone: 'ok',
      });
      router.refresh();
      onClose();
    });
  }

  function handleArchiveToggle() {
    if (!draft.id) return;
    const targetArchived = !draft.archived;
    setError('');
    startTransition(async () => {
      const res = await toggleJournalArchiveAction(draft.id!, targetArchived);
      if (!res.ok) {
        setError(res.error ?? 'Не вдалося оновити архів.');
        return;
      }
      emitLifeToast({
        message: targetArchived ? 'Перенесено в архів' : 'Відновлено з архіву',
        tone: 'ok',
        onUndo: async () => {
          await toggleJournalArchiveAction(draft.id!, !targetArchived);
          router.refresh();
        },
      });
      router.refresh();
      onClose();
    });
  }

  function handleDelete() {
    if (!draft.id) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setError('');
    startTransition(async () => {
      const res = await deleteJournalEntryAction(draft.id!);
      if (!res.ok) {
        setError(res.error ?? 'Не вдалося видалити запис.');
        setConfirmDelete(false);
        return;
      }
      emitLifeToast({ message: 'Запис видалено назавжди', tone: 'default' });
      router.refresh();
      onClose();
    });
  }

  function handlePromoteGoal() {
    if (!draft.id) return;
    setError('');
    startTransition(async () => {
      const res = await promoteInboxToAimAction({
        entryId: draft.id!,
        kind: 'goal',
        sprintWeeks: 12,
      });
      if (!res.ok) {
        setError(res.error ?? 'Не вдалося створити ціль.');
        return;
      }
      emitLifeToast({
        message: 'Ціль створено у Планах, а текст збережено в Нотатках',
        tone: 'ok',
      });
      router.refresh();
      onClose();
    });
  }

  return (
    <form onSubmit={handleSave} className="space-y-4">
      {draft.linkedTask && (
        <Link
          href={`/life/tasks/${draft.linkedTask.id}`}
          className="flex items-center justify-between gap-2 rounded-2xl bg-[#DBEAFE] px-3.5 py-2.5 text-sm font-medium text-[#1E3A8A] transition-opacity hover:opacity-90"
        >
          <span className="flex min-w-0 items-center gap-2">
            <CheckSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Задача · {draft.linkedTask.status === 'done' ? 'Виконано' : 'В роботі'}
            </span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      )}

      {draft.linkedGoalId && (
        <Link
          href="/life/plans"
          className="flex items-center justify-between gap-2 rounded-2xl bg-[#EDE9FE] px-3.5 py-2.5 text-sm font-medium text-[#4C1D95] transition-opacity hover:opacity-90"
        >
          <span className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Пов’язано з ціллю у Планах</span>
          </span>
          <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      )}

      <div className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--life-text-muted)]">
          Тип запису
        </span>
        <div className="flex flex-wrap gap-1.5">
          {availableKinds.map((k) => {
            const active = kind === k;
            return (
              <button
                key={k}
                type="button"
                aria-pressed={active}
                onClick={() => setKind(k)}
                className={`min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#141518] text-[#FCFCFA]'
                    : 'bg-[var(--life-surface-muted)] text-[var(--life-text)] hover:bg-[var(--life-separator)]'
                }`}
              >
                {NOTE_KIND_META[k].label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--life-text-muted)]">
          Сфера
        </span>
        <div className="flex flex-wrap gap-1.5">
          {JOURNAL_AREAS.map((a) => {
            const theme = getAreaBentoTheme(a);
            const active = area === a;
            return (
              <button
                key={a}
                type="button"
                aria-pressed={active}
                onClick={() => setArea(a)}
                style={
                  active
                    ? { background: theme.surface, color: theme.ink }
                    : undefined
                }
                className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold transition-all ${
                  active
                    ? 'ring-2 ring-[#141518]/20'
                    : 'bg-[var(--life-surface-muted)] text-[var(--life-text-muted)] hover:text-[var(--life-text)]'
                }`}
              >
                {active && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                <span>{areaNames[a]}</span>
              </button>
            );
          })}
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--life-text-muted)]">
          Заголовок
        </span>
        <input
          type="text"
          required
          maxLength={140}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={meta.placeholder}
          className="min-h-11 w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3.5 py-2.5 text-[15px] font-medium text-[var(--life-text)] outline-none focus:border-[var(--life-accent)]"
        />
      </label>

      <div className="space-y-1.5">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--life-text-muted)]">
            Текст і деталі
          </span>
          <textarea
            rows={5}
            maxLength={1000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Контекст, думки, кроки або посилання…"
            className="w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3.5 py-2.5 text-sm leading-relaxed text-[var(--life-text)] outline-none focus:border-[var(--life-accent)]"
          />
        </label>
        <div className="flex items-center justify-between gap-2">
          <Dictation
            fill={(spoken) =>
              setText((prev) => `${prev} ${spoken}`.trim().slice(0, 1000))
            }
          />
          <span className="text-xs tabular-nums text-[var(--life-text-muted)]">
            {text.length}/1000
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[var(--life-text-muted)]">
            Дата запису
          </span>
          <input
            type="date"
            max={today}
            value={day}
            onChange={(e) => setDay(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3 text-sm text-[var(--life-text)]"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[var(--life-text-muted)]">
            Орієнтир / термін (опц.)
          </span>
          <input
            type="date"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="min-h-11 w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3 text-sm text-[var(--life-text)]"
          />
        </label>
      </div>

      <label className="block space-y-1">
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--life-text-muted)]">
          <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          Посилання (https://)
        </span>
        <input
          type="url"
          maxLength={800}
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://…"
          className="min-h-11 w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3.5 text-sm text-[var(--life-text)]"
        />
      </label>

      {kind === 'experiment' && (
        <div className="grid grid-cols-1 gap-3 rounded-2xl bg-[var(--life-surface-subtle)] p-3.5">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--life-text-muted)]">
              Очікуваний результат (гіпотеза)
            </span>
            <textarea
              rows={2}
              maxLength={400}
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
              placeholder="Що має змінитися за 1–2 тижні?"
              className="w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3 py-2 text-sm text-[var(--life-text)]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--life-text-muted)]">
              Фактичний висновок
            </span>
            <textarea
              rows={2}
              maxLength={400}
              value={result}
              onChange={(e) => setResult(e.target.value)}
              placeholder="Що спрацювало, а що ні?"
              className="w-full rounded-xl border border-[var(--life-control-border)] bg-[var(--life-surface-v2)] px-3 py-2 text-sm text-[var(--life-text)]"
            />
          </label>
        </div>
      )}

      {draft.id && (
        <div className="rounded-2xl bg-[var(--life-surface-subtle)] p-3.5">
          <div className="mb-2 text-xs font-semibold uppercase tracking-[0.06em] text-[var(--life-text-muted)]">
            Фото, голос або PDF
          </div>
          <JournalMedia key={draft.id} entry={draft.id} />
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-[#FEE2E2] px-3.5 py-2.5 text-sm font-medium text-[#991B1B]"
        >
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--life-separator)] pt-4">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#141518] px-5 text-sm font-semibold text-[#FCFCFA] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          {pending ? 'Зберігаю…' : 'Зберегти'}
        </button>

        {draft.id && !draft.archived && !draft.linkedTask && onConvertToTask && (
          <button
            type="button"
            disabled={pending}
            onClick={() => onConvertToTask(draft.id!)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--life-surface-muted)] px-3.5 text-sm font-semibold text-[var(--life-text)] hover:bg-[var(--life-separator)]"
          >
            <CheckSquare className="h-4 w-4" aria-hidden="true" />
            <span>В задачу</span>
          </button>
        )}

        {draft.id && !draft.archived && !draft.linkedGoalId && (
          <button
            type="button"
            disabled={pending}
            onClick={handlePromoteGoal}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--life-surface-muted)] px-3.5 text-sm font-semibold text-[var(--life-text)] hover:bg-[var(--life-separator)]"
          >
            <Target className="h-4 w-4" aria-hidden="true" />
            <span>У ціль</span>
          </button>
        )}
      </div>

      {draft.id && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={pending}
            onClick={handleArchiveToggle}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--life-text-muted)] hover:bg-[var(--life-surface-muted)] hover:text-[var(--life-text)]"
          >
            {draft.archived ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Відновити з архіву</span>
              </>
            ) : (
              <>
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>В архів</span>
              </>
            )}
          </button>

          {draft.archived && (
            <button
              type="button"
              disabled={pending}
              onClick={handleDelete}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                confirmDelete
                  ? 'bg-[#B62539] text-white'
                  : 'text-[#B62539] hover:bg-[#FEE2E2]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{confirmDelete ? 'Підтвердити видалення' : 'Видалити назавжди'}</span>
            </button>
          )}
        </div>
      )}
    </form>
  );
}

export function JournalEntryDrawer({
  draft,
  today,
  allowThoughtKind = false,
  onClose,
  onConvertToTask,
}: Props) {
  const title = draft
    ? draft.id
      ? NOTE_KIND_META[draft.kind].label
      : `Новий запис · ${NOTE_KIND_META[draft.kind].label}`
    : 'Запис';
  const subtitle = draft?.id
    ? `${areaNames[draft.area]} · ${formatShortUkDate(draft.day)}`
    : draft
      ? NOTE_KIND_META[draft.kind].shortHint
      : undefined;

  return (
    <DrawerSheet open={draft !== null} onClose={onClose} title={title} subtitle={subtitle}>
      {draft && (
        <DrawerFormContent
          key={`${draft.id ?? 'new'}:${draft.kind}:${draft.area}:${draft.day}`}
          draft={draft}
          today={today}
          allowThoughtKind={allowThoughtKind}
          onClose={onClose}
          onConvertToTask={onConvertToTask}
        />
      )}
    </DrawerSheet>
  );
}
