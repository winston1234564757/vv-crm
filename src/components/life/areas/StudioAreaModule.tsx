'use client';

import { useMemo, useState, useTransition, type KeyboardEvent } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Circle,
  Home,
  Plus,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import {
  createAreaEntityAction,
  createAreaEventAction,
  createTaskFromAreaEventAction,
  deleteAreaEntityAction,
  deleteAreaEventAction,
  toggleAreaEventAction,
} from '@/app/life/(app)/areas/actions';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import ui from '@/components/life/ui/ui.module.css';
import type { LifeAreaEntityRow, LifeAreaEventRow } from '@/lib/life/domain/areas';

type StudioArea = 'home' | 'shop' | 'growth' | 'personal';

const STUDIO_CONFIG: Record<
  StudioArea,
  {
    title: string;
    subtitle: string;
    plaque: string;
    inkMuted: string;
    kinds: readonly { key: string; label: string; actionable: boolean }[];
    placeholder: string;
    entityKind?: 'skill' | 'household';
    entityTitle?: string;
    entityPlaceholder?: string;
  }
> = {
  home: {
    title: 'Дім і побут',
    subtitle: 'Покупки в дім, регулярне обслуговування, ремонти й показники лічильників.',
    plaque: '#FFD6C4',
    inkMuted: '#583425',
    kinds: [
      { key: 'buy', label: 'Купити в дім', actionable: true },
      { key: 'upkeep', label: 'Обслуговування', actionable: true },
      { key: 'repair', label: 'Ремонт', actionable: true },
      { key: 'meter', label: 'Лічильник / показник', actionable: false },
    ],
    placeholder: 'Напр. фільтр води, лампочка або показання світла…',
  },
  shop: {
    title: 'Магазин · CEO-пульт',
    subtitle: 'Рішення власника, делеговане команді та нотатки змін — без дублювання CRM.',
    plaque: '#FFDF91',
    inkMuted: '#53401A',
    kinds: [
      { key: 'decision', label: 'Рішення', actionable: true },
      { key: 'delegate', label: 'Делеговано', actionable: true },
      { key: 'shift', label: 'Нотатка зміни', actionable: false },
    ],
    placeholder: 'Зафіксуй рішення, кому що передав або висновок зі зміни…',
  },
  growth: {
    title: 'Розвиток і навички',
    subtitle: 'Полиця навичок, книг і курсів + фіксація практики й експериментів.',
    plaque: '#DFD4FF',
    inkMuted: '#392D5C',
    kinds: [
      { key: 'practice', label: 'Практика', actionable: false },
      { key: 'experiment', label: 'Експеримент', actionable: true },
      { key: 'insight', label: 'Інсайт / нотатка', actionable: false },
    ],
    placeholder: 'Що практикував сьогодні або який інсайт зафіксував…',
    entityKind: 'skill',
    entityTitle: 'Полиця навичок, книг і курсів',
    entityPlaceholder: 'Додати книгу, курс або навичку… Enter',
  },
  personal: {
    title: 'Особисте і спогади',
    subtitle: 'Тихий студійний щоденник, маленькі перемоги й капсула важливих моментів.',
    plaque: '#F4D8EC',
    inkMuted: '#502D46',
    kinds: [
      { key: 'diary', label: 'Щоденник', actionable: false },
      { key: 'win', label: 'Перемога дня', actionable: false },
      { key: 'memory', label: 'Спогад', actionable: false },
    ],
    placeholder: 'Що з цього дня хочеш зберегти для себе…',
  },
};

export function StudioAreaModule({
  area,
  entities,
  events,
  today,
}: {
  area: StudioArea;
  entities: readonly LifeAreaEntityRow[];
  events: readonly LifeAreaEventRow[];
  today: string;
}) {
  const cfg = STUDIO_CONFIG[area];
  const [selectedKind, setSelectedKind] = useState<string>(cfg.kinds[0].key);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftDue, setDraftDue] = useState('');
  const [entityDraft, setEntityDraft] = useState('');
  const [pending, startTransition] = useTransition();

  const areaEntities = useMemo(
    () =>
      entities.filter(
        (e) =>
          !e.deleted_at &&
          !e.archived_at &&
          e.area === area &&
          (!cfg.entityKind || e.kind === cfg.entityKind),
      ),
    [entities, area, cfg.entityKind],
  );

  const areaEvents = useMemo(
    () => events.filter((e) => !e.deleted_at && !e.archived_at && e.area === area),
    [events, area],
  );

  const kindLabelMap = useMemo(
    () => new Map(cfg.kinds.map((k) => [k.key, k])),
    [cfg.kinds],
  );

  function handleAddEvent(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const clean = draftTitle.trim();
    if (!clean || pending) return;
    startTransition(async () => {
      const res = await createAreaEventAction({
        area,
        kind: selectedKind,
        title: clean,
        body: draftBody.trim(),
        occurred_on: today,
        due_date: draftDue || null,
      });
      if (res.ok) {
        setDraftTitle('');
        setDraftBody('');
        setDraftDue('');
        emitLifeToast({ message: 'Запис збережено', tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося зберегти', tone: 'error' });
      }
    });
  }

  function handleAddEntity() {
    const clean = entityDraft.trim();
    if (!clean || !cfg.entityKind || pending) return;
    startTransition(async () => {
      const res = await createAreaEntityAction({
        area,
        kind: cfg.entityKind!,
        title: clean,
      });
      if (res.ok) {
        setEntityDraft('');
        emitLifeToast({ message: `Додано на полицю: «${clean}»`, tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати', tone: 'error' });
      }
    });
  }

  function handleEntityKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddEntity();
    }
  }

  const AreaIcon = area === 'home' ? Home : area === 'shop' ? Store : area === 'growth' ? BookOpen : Sparkles;

  return (
    <div className="space-y-5">
      {/* Borderless Vibrant Sphere Banner */}
      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-[26px] p-6"
        style={{ backgroundColor: cfg.plaque }}
      >
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-[22px] font-bold tracking-[-0.028em] text-[#141518]">
            <AreaIcon className="h-5 w-5" aria-hidden="true" />
            {cfg.title}
          </h2>
          <p className="text-[13.5px]" style={{ color: cfg.inkMuted }}>
            {cfg.subtitle}
          </p>
        </div>

        {area === 'shop' && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/life/tasks"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA]"
            >
              Задачі зміни <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link
              href="/life/finance"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/75 px-4 text-[13px] font-medium text-[#141518]"
            >
              Виплати у Фінансах
            </Link>
          </div>
        )}
      </section>

      {/* Growth Shelf (books/courses/skills) */}
      {cfg.entityKind && (
        <div className={`${ui.studioTile} space-y-3`}>
          <h3 className="text-[15px] font-semibold text-[#141518]">{cfg.entityTitle}</h3>
          <div className="flex items-center gap-2 rounded-[12px] bg-[var(--life-surface-subtle)] px-3">
            <Plus className="h-4 w-4 text-[var(--life-text-subtle)]" aria-hidden="true" />
            <input
              type="text"
              maxLength={120}
              value={entityDraft}
              onChange={(e) => setEntityDraft(e.target.value)}
              onKeyDown={handleEntityKey}
              placeholder={cfg.entityPlaceholder}
              className="min-h-10 w-full bg-transparent text-[13.5px] text-[#141518] focus:outline-none"
            />
            <button
              type="button"
              disabled={pending || !entityDraft.trim()}
              onClick={handleAddEntity}
              className="min-h-8 shrink-0 rounded-full bg-[#141518] px-3 text-[12px] font-medium text-[#FCFCFA] disabled:opacity-40"
            >
              Додати
            </button>
          </div>

          {areaEntities.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {areaEntities.map((ent) => (
                <span
                  key={ent.id}
                  className="inline-flex items-center gap-2 rounded-full bg-[#DFD4FF]/65 py-1.5 pr-2 pl-3.5 text-[13px] font-medium text-[#141518]"
                >
                  {ent.title}
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await deleteAreaEntityAction(ent.id);
                        if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося прибрати елемент', tone: 'error' });
                      })
                    }
                    aria-label={`Прибрати ${ent.title}`}
                    className="flex h-6 w-6 items-center justify-center rounded-full text-[#392D5C] hover:bg-black/8 hover:text-[#B62539]"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quick 1-step Composer */}
      <form onSubmit={handleAddEvent} className={`${ui.studioTile} space-y-3`}>
        <div className="flex flex-wrap items-center gap-1.5">
          {cfg.kinds.map((k) => (
            <button
              key={k.key}
              type="button"
              onClick={() => setSelectedKind(k.key)}
              className={`min-h-8 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                selectedKind === k.key
                  ? 'bg-[#141518] text-[#FCFCFA]'
                  : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            required
            maxLength={180}
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder={cfg.placeholder}
            className="min-h-10 min-w-[220px] flex-1 rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14px] text-[#141518]"
          />
          {kindLabelMap.get(selectedKind)?.actionable && (
            <input
              type="date"
              value={draftDue}
              onChange={(e) => setDraftDue(e.target.value)}
              aria-label="Термін"
              className="min-h-10 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13px] text-[#141518]"
            />
          )}
          <button
            type="submit"
            disabled={pending || !draftTitle.trim()}
            className="min-h-10 rounded-full bg-[#141518] px-5 text-[13.5px] font-semibold text-[#FCFCFA] disabled:opacity-40"
          >
            Зберегти
          </button>
        </div>

        {draftTitle.trim().length > 0 && (
          <textarea
            rows={2}
            value={draftBody}
            onChange={(e) => setDraftBody(e.target.value)}
            placeholder="Деталі або контекст (опційно)..."
            className="w-full rounded-[12px] bg-[var(--life-surface-subtle)] p-3 text-[13px] text-[#141518]"
          />
        )}
      </form>

      {/* Stream of records */}
      <div className={`${ui.studioTile} space-y-2`}>
        {areaEvents.length === 0 ? (
          <EmptyState
            icon={<AreaIcon className="h-5 w-5" />}
            title="Поки тихо"
            description="Додай перший запис вище — все зберігається в окремій чистій таблиці Supabase без лімітів."
          />
        ) : (
          <ul className="divide-y divide-[var(--life-separator)]">
            {areaEvents.map((ev) => {
              const kindMeta = kindLabelMap.get(ev.kind);
              const done = Boolean(ev.completed_at);
              return (
                <li key={ev.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    {kindMeta?.actionable ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await toggleAreaEventAction(ev.id, !done);
                            if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося оновити статус', tone: 'error' });
                          })
                        }
                        className="mt-0.5 shrink-0"
                        aria-label={`Перемкнути ${ev.title}`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-4.5 w-4.5 text-[#0A7A53]" aria-hidden="true" />
                        ) : (
                          <Circle className="h-4.5 w-4.5 text-[#c5c5c0]" aria-hidden="true" />
                        )}
                      </button>
                    ) : null}
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[#141518]"
                          style={{ backgroundColor: cfg.plaque }}
                        >
                          {kindMeta?.label ?? ev.kind}
                        </span>
                        <span className="text-[11.5px] text-[var(--life-text-subtle)] tabular-nums">
                          {ev.due_date ? `до ${ev.due_date}` : ev.occurred_on}
                        </span>
                      </div>
                      <p className={`text-[14px] font-medium ${done ? 'text-[var(--life-text-subtle)] line-through' : 'text-[#141518]'}`}>
                        {ev.title}
                      </p>
                      {ev.body ? (
                        <p className="text-[12.5px] text-[var(--life-text-muted)] whitespace-pre-wrap">
                          {ev.body}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {kindMeta?.actionable && !done && !ev.task_id ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          startTransition(async () => {
                            const res = await createTaskFromAreaEventAction(ev.id);
                            if (res.ok) emitLifeToast({ message: 'Створено задачу', tone: 'ok' });
                            else emitLifeToast({ message: res.error ?? 'Не вдалося створити задачу', tone: 'error' });
                          })
                        }
                        className="inline-flex min-h-7 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] font-medium text-[#141518]"
                      >
                        У Задачі <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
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
                      aria-label={`Видалити ${ev.title}`}
                      className="p-1.5 text-[var(--life-text-subtle)] hover:text-[#B62539]"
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
    </div>
  );
}
