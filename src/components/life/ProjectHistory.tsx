'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { ChevronDown, Clock, HelpCircle, History, Trash2 } from 'lucide-react';
import { taskFromStep } from '@/app/life/(app)/areas/actions';
import { JournalMedia } from './JournalMedia';
import type { DayPlan } from '@/lib/life/services/plan';
import type { Plan } from '@/lib/life/domain/plan';
import { eventNames, type ProjectEvent } from '@/lib/life/domain/project-history';

type Props = {
  day: DayPlan;
  id: string;
  projects: { id: string; name: string }[];
  tasks: { id: string; status: string }[];
  busy: boolean;
  save: (body: Plan, done?: () => void) => void;
};

const STATES = { pause: 'На паузі', finish: 'Завершено', active: 'У роботі' } as const;

export function ProjectHistory({ day, id, projects, busy, save, tasks }: Props) {
  const [pending, start] = useTransition();
  const [stuckOpen, setStuckOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [step, write] = useState('');
  const [reason, pick] = useState('size');
  const [kind, select] = useState<ProjectEvent['kind']>('work');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [message, report] = useState('');

  const h = day.histories?.[id];
  if (!h) return null;
  const all = day.body.projectLog ?? [];
  const rows = all.filter((e) => e.project === id);

  return (
    <section className="space-y-3 text-sm">
      {/* Compact Craft Status Strip */}
      <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-3.5">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] tabular-nums">
          <span
            className="rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-[#141518]"
            style={{
              backgroundColor:
                h.state === 'active' ? '#C9F0C4' : h.state === 'pause' ? '#FFDF91' : '#C8DFFE',
            }}
          >
            {STATES[h.state as keyof typeof STATES]}
          </span>
          <span className="text-[var(--life-text-muted)]">Днів · <strong className="text-[#141518]">{h.elapsed}</strong></span>
          <span className="opacity-35">·</span>
          <span className="text-[var(--life-text-muted)]">
            {h.minutes
              ? `${Math.floor(h.minutes / 60)} год ${h.minutes % 60} хв`
              : 'Час ще не записано'}
          </span>
          <span className="opacity-35">·</span>
          <span className="text-[var(--life-text-muted)]">Рух {h.moved}</span>
        </div>

        {h.state === 'active' && h.next && (
          <p className="mt-2 text-[13px] text-[#141518]">
            <span className="text-[var(--life-text-muted)]">Далі:</span> {h.next}
          </p>
        )}
        {h.state !== 'active' && (
          <p className="mt-2 text-[13px] text-[var(--life-text-muted)]">
            {h.reason} · Задач: {h.missing.length} · Критеріїв: {h.criteria.length}
          </p>
        )}
        {h.stuck && (
          <p role="status" className="mt-2 rounded-[10px] bg-[#FFDF91]/70 px-3 py-2 text-[12.5px] font-medium text-[#53401A]">
            Були повторні перенесення або тиждень без руху. Який крок займе до 10 хвилин?
          </p>
        )}
      </div>

      {/* Latest step → convert to task */}
      {h.state === 'active' &&
        rows
          .filter((e) => e.kind === 'step')
          .slice(0, 1)
          .map((e) =>
            tasks.some((t) => t.id === e.id) ? (
              <Link
                key={e.id}
                href={`/life/tasks/${e.id}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#C8DFFE] px-3.5 text-[12.5px] font-semibold text-[#141518]"
              >
                Відкрити задачу кроку →
              </Link>
            ) : (
              <button
                key={e.id}
                type="button"
                disabled={busy || pending}
                onClick={() =>
                  start(async () => {
                    try {
                      report((await taskFromStep(day.revision, e.id)) || 'Задачу створено');
                    } catch {
                      report('Не вдалося створити задачу. Повтори з цього кроку.');
                    }
                  })
                }
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[12.5px] font-medium text-[#FCFCFA]"
              >
                Створити задачу · {e.text}
              </button>
            ),
          )}

      {message && (
        <p role="status" className="text-[12.5px] font-medium text-[#007650]">
          {message}
        </p>
      )}

      {/* Accordion 1: "Я застряг" */}
      {h.state === 'active' && (
        <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-1">
          <button
            type="button"
            onClick={() => setStuckOpen((v) => !v)}
            aria-expanded={stuckOpen}
            className="flex w-full items-center justify-between gap-2 rounded-[14px] px-3.5 py-2.5 text-left font-semibold text-[#141518]"
          >
            <span className="inline-flex items-center gap-2 text-[13.5px]">
              <HelpCircle className="h-4 w-4 text-[var(--life-text-muted)]" aria-hidden="true" />
              Я застряг
            </span>
            <ChevronDown
              className={`h-4 w-4 text-[var(--life-text-muted)] transition-transform ${stuckOpen ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>

          {stuckOpen && (
            <div className="space-y-3 px-3.5 pb-3.5 pt-1">
              <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Що заважає?</span>
                <select
                  value={reason}
                  onChange={(e) => pick(e.target.value)}
                  className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13.5px] text-[#141518]"
                >
                  <option value="size">Надто велика справа</option>
                  <option value="wait">Чекаю відповіді</option>
                  <option value="energy">Мало сил</option>
                  <option value="unclear">Неясно, з чого почати</option>
                </select>
              </label>

              <p className="text-[12.5px] text-[var(--life-text-muted)]">
                {reason === 'size'
                  ? 'Обери один результат, який побачиш за 10 хвилин.'
                  : reason === 'wait'
                    ? 'Кому й про що можна нагадати одним повідомленням?'
                    : reason === 'energy'
                      ? 'Підготуй один матеріал і зроби паузу.'
                      : 'Запиши одне питання, відповідь на яке дозволить рухатись далі.'}
              </p>

              <div className="flex gap-2">
                <input
                  aria-label="Найменший крок"
                  value={step}
                  maxLength={140}
                  placeholder="Найменший крок на 10 хв…"
                  onChange={(e) => write(e.target.value)}
                  className="min-h-10 min-w-0 flex-1 rounded-[12px] bg-white px-3 text-[13.5px] text-[#141518]"
                />
                <button
                  type="button"
                  disabled={!step.trim() || busy}
                  onClick={() => {
                    const event: ProjectEvent = {
                      id: crypto.randomUUID(),
                      kind: 'step',
                      day: day.date,
                      project: id,
                      text: step.trim(),
                      minutes: 0,
                      link: '',
                      dependency: '',
                    };
                    save({ ...day.body, projectLog: [event, ...all] }, () => write(''));
                  }}
                  className="min-h-10 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] disabled:opacity-45"
                >
                  Записати
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Accordion 2: "Час, рішення й історія" */}
      <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-1">
        <button
          type="button"
          onClick={() => setLogOpen((v) => !v)}
          aria-expanded={logOpen}
          className="flex w-full items-center justify-between gap-2 rounded-[14px] px-3.5 py-2.5 text-left font-semibold text-[#141518]"
        >
          <span className="inline-flex items-center gap-2 text-[13.5px]">
            <History className="h-4 w-4 text-[var(--life-text-muted)]" aria-hidden="true" />
            Час, рішення й історія · {rows.length}
          </span>
          <ChevronDown
            className={`h-4 w-4 text-[var(--life-text-muted)] transition-transform ${logOpen ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>

        {logOpen && (
          <div className="space-y-4 px-3.5 pb-3.5 pt-1">
            <form
              onSubmit={(ev) => {
                ev.preventDefault();
                const form = ev.currentTarget;
                const data = new FormData(form);
                const field = (k: string) => String(data.get(k) ?? '').trim();
                if (!field('text')) return report('Опиши результат або причину.');
                const entry = {
                  id: crypto.randomUUID(),
                  day: day.date,
                  kind,
                  project: id,
                  text: field('text'),
                  minutes: Number(field('minutes')),
                  link: field('link'),
                  dependency: field('dependency'),
                };
                save({ ...day.body, projectLog: [entry, ...all] }, () => {
                  form.reset();
                  select('work');
                  report('Збережено');
                });
              }}
            >
              <fieldset disabled={busy} className="grid min-w-0 gap-2.5 sm:grid-cols-2">
                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Подія</span>
                  <select
                    value={kind}
                    onChange={(e) => {
                      select(e.target.value as ProjectEvent['kind']);
                      report('');
                    }}
                    className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13px] text-[#141518]"
                  >
                    {Object.entries(eventNames).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Витрачено хвилин</span>
                  <input
                    name="minutes"
                    type="number"
                    min="1"
                    max="1440"
                    required={kind === 'work'}
                    placeholder="30"
                    className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13px] text-[#141518] tabular-nums"
                  />
                </label>

                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)] sm:col-span-2">
                  <span>
                    {kind === 'pause'
                      ? 'Чому зупиняєшся?'
                      : kind === 'finish'
                        ? 'Результат і висновки'
                        : kind === 'step'
                          ? 'Що зробиш за 10 хвилин?'
                          : 'Що змінилося?'}
                  </span>
                  <textarea
                    required
                    name="text"
                    rows={2}
                    maxLength={600}
                    className="w-full rounded-[12px] bg-white p-3 text-[13px] text-[#141518]"
                  />
                </label>

                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Посилання</span>
                  <input
                    type="url"
                    name="link"
                    pattern="https://.+"
                    placeholder="https://"
                    maxLength={800}
                    className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13px] text-[#141518]"
                  />
                </label>

                <label className="space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Залежить від</span>
                  <select name="dependency" className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13px] text-[#141518]">
                    <option value="">Без залежності</option>
                    {projects
                      .filter((p) => p.id !== id)
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                </label>

                <button
                  type="submit"
                  className="min-h-10 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] sm:col-span-2"
                >
                  {['finish', 'pause', 'resume'].includes(kind) ? eventNames[kind] : 'Додати запис'}
                </button>
              </fieldset>
            </form>

            {rows.length > 0 && (
              <div className="divide-y divide-black/[0.06] border-t border-black/[0.06] pt-2">
                {rows.map((e) => (
                  <article key={e.id} className="space-y-1 py-2.5 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-[#141518]">
                        <Clock className="h-3.5 w-3.5 text-[var(--life-text-muted)]" aria-hidden="true" />
                        {e.day} · {eventNames[e.kind]}
                        {e.minutes ? ` · ${e.minutes} хв` : ''}
                      </span>
                      {confirmDeleteId === e.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setConfirmDeleteId(null);
                              save({ ...day.body, projectLog: all.filter((x) => x.id !== e.id) });
                            }}
                            className="min-h-7 rounded-full bg-[var(--life-error)] px-2.5 text-[11px] font-semibold text-white"
                          >
                            Видалити
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-7 rounded-full bg-white px-2 text-[11px] font-medium text-[#141518]"
                          >
                            Ні
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label="Видалити запис"
                          onClick={() => setConfirmDeleteId(e.id)}
                          className="grid h-7 w-7 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-white hover:text-[var(--life-error)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap text-[var(--life-text-muted)]">{e.text}</p>
                    <JournalMedia entry={e.id} />
                    {e.link && (
                      <a
                        rel="noreferrer"
                        target="_blank"
                        href={e.link}
                        className="inline-block text-[12.5px] font-medium text-[#1646CB] hover:underline"
                      >
                        Відкрити матеріал →
                      </a>
                    )}
                    {e.dependency && (
                      <p className="text-[12px] text-[var(--life-text-muted)]">
                        Залежність: {projects.find((p) => p.id === e.dependency)?.name ?? 'Недоступний проєкт'}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
