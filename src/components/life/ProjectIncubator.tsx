'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, Clock, Play, Plus, Trash2 } from 'lucide-react';
import { pendingIdeas, reviewIn72Hours, type Incubator } from '@/lib/life/domain/plan';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';

type Idea = Incubator['ideas'][number];
type Props = {
  data: Incubator;
  histories?: Record<string, { state: string }>;
  projects: LifeProjectRow[];
  tasks: { project_id: string | null; status: string }[];
  busy: boolean;
  save: (value: Incubator, done?: () => void) => void;
  launch: (idea: Idea) => void;
};

export function ProjectIncubator({ data, projects, tasks, busy, save, launch, histories }: Props) {
  const [open, setOpen] = useState(true);
  const [name, setName] = useState('');
  const [limit, setLimit] = useState('');
  const [now, setNow] = useState(0);
  const [confirm, setConfirm] = useState('');

  useEffect(() => {
    const update = () => setNow(Date.now());
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(update, 60000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const ideas = pendingIdeas(data, projects);
  const active = projects.filter(
    (p) => !p.archived_at && (histories?.[p.id]?.state ?? 'active') === 'active',
  );
  const activeIds = new Set(active.map((p) => p.id));
  const openTasks = tasks.filter(
    (t) => t.status === 'todo' && t.project_id && activeIds.has(t.project_id),
  ).length;
  const deadlines = active.map((p) => p.passport?.deadline).filter(Boolean).sort();
  const ready = ideas.filter((i) => i.reviewAt <= now).length;

  function replace(idea: Idea, reviewAt: number) {
    save({ limit: data.limit, ideas: ideas.map((i) => (i.id === idea.id ? { ...i, reviewAt } : i)) });
  }

  return (
    <div className="space-y-3 text-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 rounded-[16px] bg-[var(--life-surface-subtle)] px-4 py-3 text-left transition-colors hover:bg-[var(--life-surface-muted)]"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 font-semibold text-[#141518]">
            <span>Інкубатор · {ideas.length}</span>
            {ready > 0 && (
              <span className="rounded-full bg-[#FFDF91] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#141518]">
                До перегляду {ready}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
            У роботі {active.length} із {data.limit} проєктів · Відкритих задач {openTasks}
            {deadlines[0] ? ` · Найближчий строк ${deadlines[0]}` : ''}
          </p>
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[var(--life-text-muted)] transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <fieldset disabled={busy} className="min-w-0 space-y-3.5 pt-1">
          {active.length >= data.limit && (
            <p className="rounded-[14px] bg-[var(--life-warning-tint)] px-3.5 py-2.5 text-[12.5px] text-[var(--life-warning)]">
              Досягнуто ліміту активних проєктів ({data.limit}). Перед стартом нового перевір, коли буде час на перший крок.
            </p>
          )}

          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || ideas.length >= 100) return;
              save(
                { limit: data.limit, ideas: [...ideas, { id: crypto.randomUUID(), name: name.trim(), reviewAt: 0 }] },
                () => setName(''),
              );
            }}
          >
            <input
              aria-label="Ідея проєкту"
              required
              maxLength={150}
              placeholder="Записати ідею в інкубатор… Enter"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-10 min-w-0 flex-1 basis-48 rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
            />
            <button
              type="submit"
              disabled={!name.trim() || ideas.length >= 100}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Додати
            </button>
          </form>

          {ideas.length === 0 ? (
            <p className="text-[13px] text-[var(--life-text-muted)]">
              Ідей в інкубаторі поки немає — сюди зручно скидати імпульсивні проєкти на 72 години.
            </p>
          ) : (
            <div className="divide-y divide-[var(--life-separator)]/70 rounded-[16px] bg-[var(--life-surface-subtle)] px-3.5">
              {ideas.map((idea) => (
                <div key={idea.id} className="flex flex-wrap items-center justify-between gap-2.5 py-3">
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="font-medium text-[#141518]">{idea.name}</div>
                    <div className="mt-0.5 text-[12px] text-[var(--life-text-muted)]">
                      {idea.reviewAt > now
                        ? now > 0 &&
                          `Переглянути ${new Date(idea.reviewAt).toLocaleString('uk-UA', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}`
                        : 'Готово до перегляду'}
                    </div>
                  </div>

                  {confirm === idea.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          save({ limit: data.limit, ideas: ideas.filter((i) => i.id !== idea.id) }, () => setConfirm(''))
                        }
                        className="min-h-8 rounded-full bg-[var(--life-error)] px-3 text-[12px] font-medium text-white"
                      >
                        Видалити
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirm('')}
                        className="min-h-8 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518]"
                      >
                        Ні
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => launch(idea)}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[#141518] px-3 text-[12px] font-medium text-[#FCFCFA]"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" />
                        Почати
                      </button>
                      <button
                        type="button"
                        onClick={() => replace(idea, idea.reviewAt > now ? 0 : reviewIn72Hours(Date.now()))}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518]"
                      >
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {idea.reviewAt > now ? 'Зараз' : '+72 год'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Прибрати ідею ${idea.name}`}
                        onClick={() => setConfirm(idea.id)}
                        className="grid h-8 w-8 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-white hover:text-[var(--life-error)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <form
            className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--life-separator)]/70 pt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!limit) return;
              save({ ideas, limit: Number(limit) }, () => setLimit(''));
            }}
          >
            <label className="flex items-center gap-2 text-[12.5px] text-[var(--life-text-muted)]">
              <span>Ліміт активних проєктів:</span>
              <input
                type="number"
                min={1}
                max={99}
                step={1}
                required
                placeholder={String(data.limit)}
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
                className="min-h-8 w-16 rounded-[10px] bg-[var(--life-surface-subtle)] px-2.5 text-center text-[13px] font-semibold text-[#141518] tabular-nums"
              />
            </label>
            <button
              type="submit"
              disabled={!limit}
              className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[12.5px] font-medium text-[#141518] hover:bg-[var(--life-surface-muted)] disabled:opacity-40"
            >
              Змінити ліміт
            </button>
          </form>
        </fieldset>
      )}
    </div>
  );
}
