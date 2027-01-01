'use client';

import { useId, useMemo, useState, useTransition, type KeyboardEvent } from 'react';
import {
  ArrowUpRight,
  Cake,
  CheckCircle2,
  Circle,
  Gift,
  Handshake,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import {
  createAreaEntityAction,
  createAreaEventAction,
  createTaskFromAreaEventAction,
  deleteAreaEntityAction,
  deleteAreaEventAction,
  toggleAreaEventAction,
  updateAreaEntityAction,
} from '@/app/life/(app)/areas/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import ui from '@/components/life/ui/ui.module.css';
import {
  computePeopleAlerts,
  isValidBirthdayInput,
  type LifeAreaEntityRow,
  type LifeAreaEventRow,
} from '@/lib/life/domain/areas';
import { pluralUk } from '@/lib/utils/plural';

function metaStr(meta: Record<string, unknown>, key: string): string {
  return typeof meta[key] === 'string' ? meta[key] : '';
}

export function PeopleAreaModule({
  entities,
  events,
  today,
}: {
  entities: readonly LifeAreaEntityRow[];
  events: readonly LifeAreaEventRow[];
  today: string;
}) {
  const people = useMemo(
    () => entities.filter((e) => !e.deleted_at && !e.archived_at && e.area === 'people' && e.kind === 'person'),
    [entities],
  );
  const peopleEvents = useMemo(
    () => events.filter((e) => !e.deleted_at && !e.archived_at && e.area === 'people'),
    [events],
  );
  const alerts = useMemo(
    () => computePeopleAlerts(people, peopleEvents, today),
    [people, peopleEvents, today],
  );

  const [query, setQuery] = useState('');
  const [quickName, setQuickName] = useState('');
  const [activePersonId, setActivePersonId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Profile edit drafts
  const [editTitle, setEditTitle] = useState('');
  const [editRelation, setEditRelation] = useState('');
  const [editContact, setEditContact] = useState('');
  const [editBirthday, setEditBirthday] = useState('');
  const [birthdayError, setBirthdayError] = useState<string | null>(null);
  const birthdayErrorId = useId();
  const [editGifts, setEditGifts] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Quick promise inside person drawer
  const [promiseTitle, setPromiseTitle] = useState('');
  const [promiseDue, setPromiseDue] = useState('');
  const [pending, startTransition] = useTransition();

  const activePerson = useMemo(
    () => people.find((p) => p.id === activePersonId) ?? null,
    [people, activePersonId],
  );

  const personEvents = useMemo(
    () => (activePerson ? peopleEvents.filter((e) => e.entity_id === activePerson.id) : []),
    [peopleEvents, activePerson],
  );

  const filteredPeople = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('uk');
    if (!q) return people;
    return people.filter((p) =>
      `${p.title} ${p.notes} ${metaStr(p.metadata, 'relation')} ${metaStr(p.metadata, 'gifts')}`
        .toLocaleLowerCase('uk')
        .includes(q),
    );
  }, [people, query]);

  function openPerson(person: LifeAreaEntityRow) {
    setActivePersonId(person.id);
    setConfirmDelete(false);
    setEditTitle(person.title);
    setEditRelation(metaStr(person.metadata, 'relation'));
    setEditContact(metaStr(person.metadata, 'contact'));
    setEditBirthday(metaStr(person.metadata, 'birthday'));
    setBirthdayError(null);
    setEditGifts(metaStr(person.metadata, 'gifts'));
    setEditNotes(person.notes);
    setPromiseTitle('');
    setPromiseDue('');
  }

  function handleQuickAddPerson() {
    const clean = quickName.trim();
    if (!clean || pending) return;
    startTransition(async () => {
      const res = await createAreaEntityAction({
        area: 'people',
        kind: 'person',
        title: clean,
      });
      if (res.ok) {
        setQuickName('');
        emitLifeToast({ message: `Додано контакт «${clean}»`, tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати контакт', tone: 'error' });
      }
    });
  }

  function handleQuickKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleQuickAddPerson();
    }
  }

  function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!activePerson || !editTitle.trim() || pending) return;
    if (!isValidBirthdayInput(editBirthday)) {
      setBirthdayError('Формат: YYYY-MM-DD (напр. 1995-05-14) або MM-DD');
      return;
    }
    setBirthdayError(null);
    startTransition(async () => {
      const res = await updateAreaEntityAction(activePerson.id, {
        title: editTitle.trim(),
        notes: editNotes.trim(),
        metadata: {
          ...activePerson.metadata,
          relation: editRelation.trim(),
          contact: editContact.trim(),
          birthday: editBirthday.trim(),
          gifts: editGifts.trim(),
        },
      });
      if (res.ok) {
        emitLifeToast({ message: 'Профіль оновлено', tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося зберегти', tone: 'error' });
      }
    });
  }

  function handleAddPromise(e: React.FormEvent) {
    e.preventDefault();
    if (!activePerson || !promiseTitle.trim() || pending) return;
    startTransition(async () => {
      const res = await createAreaEventAction({
        area: 'people',
        kind: 'promise',
        entity_id: activePerson.id,
        title: promiseTitle.trim(),
        occurred_on: today,
        due_date: promiseDue || null,
      });
      if (res.ok) {
        setPromiseTitle('');
        setPromiseDue('');
        emitLifeToast({ message: 'Обіцянку записано', tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося записати', tone: 'error' });
      }
    });
  }

  function handleSendToTasks(eventId: string) {
    startTransition(async () => {
      const res = await createTaskFromAreaEventAction(eventId);
      if (res.ok) {
        emitLifeToast({ message: 'Додано в Задачі та план дня', tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося створити задачу', tone: 'error' });
      }
    });
  }

  const nameById = useMemo(() => new Map(people.map((p) => [p.id, p.title])), [people]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[22px] font-bold tracking-[-0.028em] text-[#141518]">
            Люди й домовленості
          </h2>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Близькі, обіцянки, ідеї подарунків і дні народження в одному теплому просторі.
          </p>
        </div>
      </div>

      {/* Attention strip: Birthdays & Open Promises */}
      {(alerts.upcomingBirthdays.length > 0 || alerts.openPromises.length > 0) && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {alerts.upcomingBirthdays.length > 0 && (
            <div className="rounded-[24px] bg-[#FAD1DF] p-5 space-y-3">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#141518]">
                <Cake className="h-4 w-4 text-[#B32458]" aria-hidden="true" />
                Найближчі дні народження (30 дн.)
              </div>
              <ul className="space-y-2">
                {alerts.upcomingBirthdays.map((b) => {
                  const targetPerson = people.find((p) => p.id === b.entityId);
                  return (
                    <li key={b.entityId}>
                      <button
                        type="button"
                        onClick={() => {
                          if (targetPerson) openPerson(targetPerson);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-[14px] bg-white/70 px-3 py-2 text-left text-[13.5px] transition-colors hover:bg-white"
                      >
                        <span className="font-semibold text-[#141518]">
                          {b.name}
                          {b.relation ? <span className="font-normal text-[#56293B]"> · {b.relation}</span> : null}
                        </span>
                        <span className="text-[12px] font-semibold text-[#B32458] tabular-nums">
                          {b.daysUntil === 0 ? 'Сьогодні!' : `через ${b.daysUntil} дн. (${b.dateMd})`}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {alerts.openPromises.length > 0 && (
            <div className={`${ui.studioTile} space-y-3`}>
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#141518]">
                <Handshake className="h-4 w-4 text-[#B32458]" aria-hidden="true" />
                Активні обіцянки ({alerts.openPromises.length})
              </div>
              <ul className="divide-y divide-[var(--life-separator)]">
                {alerts.openPromises.slice(0, 6).map((ev) => (
                  <li key={ev.id} className="flex items-center justify-between gap-2 py-2">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await toggleAreaEventAction(ev.id, true);
                          if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося закрити обіцянку', tone: 'error' });
                        })
                      }
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <Circle className="h-4 w-4 shrink-0 text-[#c5c5c0]" aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-[#141518]">{ev.title}</p>
                        <p className="text-[11.5px] text-[var(--life-text-muted)]">
                          {[ev.entity_id ? nameById.get(ev.entity_id) : null, ev.due_date ? `до ${ev.due_date}` : null]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                    </button>
                    {!ev.task_id ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handleSendToTasks(ev.id)}
                        className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] font-medium text-[#141518] hover:bg-black/8"
                      >
                        У Задачі
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="text-[11px] font-medium text-[#0A7A53]">У задачах</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Quick 1-line Add Person + Search */}
      <div className={`${ui.studioTile} flex flex-wrap items-center gap-2.5`}>
        <div className="flex min-w-[220px] flex-1 items-center gap-2 rounded-[12px] bg-[var(--life-surface-subtle)] px-3">
          <Plus className="h-4 w-4 text-[var(--life-text-subtle)]" aria-hidden="true" />
          <input
            type="text"
            maxLength={120}
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            onKeyDown={handleQuickKey}
            placeholder="Додати людину (імʼя)… Enter"
            className="min-h-10 w-full bg-transparent text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
          />
          <button
            type="button"
            disabled={pending || !quickName.trim()}
            onClick={handleQuickAddPerson}
            className="min-h-8 shrink-0 rounded-full bg-[#141518] px-3.5 text-[12px] font-medium text-[#FCFCFA] disabled:opacity-40"
          >
            Додати
          </button>
        </div>

        <div className="relative min-w-[180px] flex-1 sm:max-w-[260px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--life-text-subtle)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Пошук людини або ідеї..."
            className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] pr-3 pl-9 text-[13.5px] text-[#141518]"
          />
        </div>
      </div>

      {/* People Grid */}
      {filteredPeople.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="Контактів поки немає"
          description="Додай близьких, друзів або важливих партнерів — зберігай дати, ідеї подарунків і свої обіцянки."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredPeople.map((person) => {
            const relation = metaStr(person.metadata, 'relation');
            const birthday = metaStr(person.metadata, 'birthday');
            const gifts = metaStr(person.metadata, 'gifts');
            const openCount = peopleEvents.filter((e) => e.entity_id === person.id && !e.completed_at).length;

            return (
              <button
                key={person.id}
                type="button"
                onClick={() => openPerson(person)}
                className="flex flex-col justify-between gap-3 rounded-[22px] bg-[#FAD1DF]/75 p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#FAD1DF]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-[11.5px] font-medium text-[#56293B]">
                      {relation || 'Контакт'}
                    </span>
                    {openCount > 0 ? (
                      <span className="text-[11.5px] font-semibold text-[#B32458] tabular-nums">
                        {openCount} {pluralUk(openCount, 'обіцянка', 'обіцянки', 'обіцянок')}
                      </span>
                    ) : null}
                  </div>
                  <h3 className="text-[18px] font-semibold tracking-[-0.025em] text-[#141518]">
                    {person.title}
                  </h3>
                  {person.notes ? (
                    <p className="line-clamp-2 text-[12.5px] text-[#56293B]">{person.notes}</p>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#56293B]">
                  {birthday ? (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Cake className="h-3.5 w-3.5" aria-hidden="true" />
                      {birthday}
                    </span>
                  ) : null}
                  {gifts ? (
                    <span className="inline-flex items-center gap-1 truncate">
                      <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{gifts}</span>
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Person Profile Drawer */}
      <DrawerSheet
        open={Boolean(activePerson)}
        onClose={() => setActivePersonId(null)}
        title={activePerson?.title ?? 'Контакт'}
        subtitle={editRelation || 'Особиста картка'}
      >
        {activePerson ? (
          <div className="space-y-5">
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Імʼя</span>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="min-h-9 w-full rounded-[10px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
                  />
                </label>
                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Хто це</span>
                  <input
                    type="text"
                    value={editRelation}
                    onChange={(e) => setEditRelation(e.target.value)}
                    placeholder="Друг, родина, майстер..."
                    className="min-h-9 w-full rounded-[10px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>День народження (YYYY-MM-DD або MM-DD)</span>
                  <input
                    type="text"
                    value={editBirthday}
                    aria-invalid={birthdayError ? true : undefined}
                    aria-describedby={birthdayError ? birthdayErrorId : undefined}
                    onChange={(e) => {
                      setEditBirthday(e.target.value);
                      if (birthdayError) setBirthdayError(null);
                    }}
                    placeholder="1995-05-14"
                    className={`min-h-9 w-full rounded-[10px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518] tabular-nums ${
                      birthdayError ? 'ring-2 ring-[var(--life-error)]' : ''
                    }`}
                  />
                  {birthdayError ? (
                    <span id={birthdayErrorId} role="alert" className="block text-[11px] text-[#B62539]">
                      {birthdayError}
                    </span>
                  ) : null}
                </label>
                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Контакт (тел / @telegram)</span>
                  <input
                    type="text"
                    value={editContact}
                    onChange={(e) => setEditContact(e.target.value)}
                    placeholder="@username або номер"
                    className="min-h-9 w-full rounded-[10px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Ідеї подарунків</span>
                <input
                  type="text"
                  value={editGifts}
                  onChange={(e) => setEditGifts(e.target.value)}
                  placeholder="Що згадували або хотіли..."
                  className="min-h-9 w-full rounded-[10px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
                />
              </label>

              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Нотатки</span>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-[10px] bg-[var(--life-surface-subtle)] p-2.5 text-[13.5px] text-[#141518]"
                />
              </label>

              <button
                type="submit"
                disabled={pending}
                className="min-h-10 w-full rounded-full bg-[#141518] px-4 text-[13.5px] font-semibold text-[#FCFCFA] disabled:opacity-50"
              >
                Зберегти профіль
              </button>
            </form>

            {/* Promises & history */}
            <div className="space-y-3 rounded-[18px] bg-[var(--life-surface-subtle)] p-4">
              <h4 className="text-[13.5px] font-semibold text-[#141518]">Обіцянки й події</h4>
              <form onSubmit={handleAddPromise} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  required
                  value={promiseTitle}
                  onChange={(e) => setPromiseTitle(e.target.value)}
                  placeholder="Обіцяв зробити / написати..."
                  className="min-h-9 min-w-[160px] flex-1 rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
                />
                <input
                  type="date"
                  value={promiseDue}
                  onChange={(e) => setPromiseDue(e.target.value)}
                  aria-label="Термін обіцянки"
                  className="min-h-9 rounded-[10px] bg-white px-2.5 text-[12.5px] text-[#141518]"
                />
                <button
                  type="submit"
                  disabled={pending || !promiseTitle.trim()}
                  className="min-h-9 rounded-full bg-[#141518] px-3.5 text-[12px] font-medium text-[#FCFCFA]"
                >
                  + Запис
                </button>
              </form>

              {personEvents.length > 0 && (
                <ul className="space-y-1.5">
                  {personEvents.map((ev) => {
                    const done = Boolean(ev.completed_at);
                    return (
                      <li
                        key={ev.id}
                        className="flex items-center justify-between gap-2 rounded-[10px] bg-white px-3 py-2 text-[13px]"
                      >
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() =>
                            startTransition(async () => {
                              const res = await toggleAreaEventAction(ev.id, !done);
                              if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося оновити обіцянку', tone: 'error' });
                            })
                          }
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          {done ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0A7A53]" aria-hidden="true" />
                          ) : (
                            <Circle className="h-4 w-4 shrink-0 text-[#c5c5c0]" aria-hidden="true" />
                          )}
                          <span className={done ? 'truncate text-[var(--life-text-subtle)] line-through' : 'truncate text-[#141518]'}>
                            {ev.title}
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          {!done && !ev.task_id ? (
                            <button
                              type="button"
                              disabled={pending}
                              onClick={() => handleSendToTasks(ev.id)}
                              className="rounded-full bg-[var(--life-surface-subtle)] px-2 py-0.5 text-[11px] font-medium text-[#141518]"
                            >
                              У Задачі
                            </button>
                          ) : null}
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() =>
                              startTransition(async () => {
                                const res = await deleteAreaEventAction(ev.id);
                                if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося видалити запис', tone: 'error' });
                              })
                            }
                            aria-label="Видалити запис"
                            className="p-1 text-[var(--life-text-subtle)] hover:text-[#B62539]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* 2-click inline delete confirmation */}
            <div className="pt-2">
              {confirmDelete ? (
                <div className="flex items-center justify-between gap-2 rounded-[14px] bg-[#FEE2E2] px-3.5 py-2.5 text-[13px] text-[#991B1B]">
                  <span>Видалити картку контакту?</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="rounded-full bg-white px-3 py-1 text-[12px] font-medium text-[#141518]"
                    >
                      Скасувати
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        startTransition(async () => {
                          const res = await deleteAreaEntityAction(activePerson.id);
                          if (!res.ok) {
                            emitLifeToast({ message: res.error ?? 'Не вдалося видалити контакт', tone: 'error' });
                            return;
                          }
                          setActivePersonId(null);
                          emitLifeToast({ message: 'Контакт видалено', tone: 'default' });
                        })
                      }
                      className="rounded-full bg-[#B62539] px-3 py-1 text-[12px] font-semibold text-white"
                    >
                      Підтвердити
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="text-[12.5px] font-medium text-[#B62539] hover:underline"
                >
                  Видалити контакт
                </button>
              )}
            </div>
          </div>
        ) : null}
      </DrawerSheet>
    </div>
  );
}
