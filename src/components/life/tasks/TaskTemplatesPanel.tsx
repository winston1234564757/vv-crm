'use client';

import { useState, useTransition } from 'react';
import {
  Check,
  ListChecks,
  Play,
  Plus,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  createTaskTemplateAction,
  deleteTaskTemplateAction,
  runTaskTemplateAction,
  seedStarterTemplatesAction,
} from '@/app/life/(app)/tasks/actions';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitStartFocusTimer } from '@/components/life/ui/GlobalFocusTimer';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import ui from '@/components/life/ui/ui.module.css';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import {
  formatDurationUk,
  OS_MODE_META,
  OS_MODE_ORDER,
  TIER_HINTS,
  TIER_LABELS,
  type ComplexityTier,
} from '@/lib/life/domain/hierarchy';
import {
  filterTemplatesForMode,
  normalizeTemplateSteps,
  type LifeTaskTemplateRow,
} from '@/lib/life/domain/task-templates';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';

const TIER_SECTIONS: readonly { tier: ComplexityTier; title: string; subtitle: string }[] = [
  {
    tier: 1,
    title: 'Мікро-тригери (2–10 хв)',
    subtitle: '1 клік «Зроблено зараз» між клієнтами або «+ На сьогодні»',
  },
  {
    tier: 2,
    title: 'Чекліст-рутини (10–30 хв)',
    subtitle: 'Відкриття/закриття зміни та типові операції з готовими кроками',
  },
  {
    tier: 3,
    title: 'Плейбуки й процедури (30–120 хв)',
    subtitle: 'Багатокрокові робочі процедури з підзадачами та фокусом',
  },
];

export function ShopTemplatesStrip({
  templates,
  today,
}: {
  templates: LifeTaskTemplateRow[];
  today: string;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const shopMicros = filterTemplatesForMode(templates, 'shop').slice(0, 6);
  if (shopMicros.length === 0) return null;

  function trigger(tpl: LifeTaskTemplateRow) {
    const execution = tpl.complexity_tier === 1 && tpl.steps.length === 0 ? 'done_now' : 'today_todo';
    setBusyId(tpl.id);
    startTransition(async () => {
      const res = await runTaskTemplateAction({
        templateId: tpl.id,
        execution,
        today,
      });
      setBusyId(null);
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося виконати шаблон', tone: 'error' });
        return;
      }
      emitLifeToast({
        message:
          execution === 'done_now'
            ? `Виконано: «${tpl.title}»`
            : `Додано на сьогодні: «${tpl.title}»${res.subtasksCount ? ` (${res.subtasksCount} кроків)` : ''}`,
        tone: 'ok',
      });
    });
  }

  return (
    <section
      aria-label="Швидкі шаблони між клієнтами"
      className="rounded-[20px] bg-[#FFFBEB] p-3.5 shadow-[0_0_0_1px_rgba(180,83,9,0.12)]"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#78350F]">
          <Zap className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
          Шаблони між клієнтами (1 клік)
        </span>
        <span className="text-[11.5px] text-[#92400E]/80">
          Тап = зарахувати або запустити
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {shopMicros.map((tpl) => {
          const isQuickDone = tpl.complexity_tier === 1 && tpl.steps.length === 0;
          return (
            <button
              key={tpl.id}
              type="button"
              disabled={pending && busyId === tpl.id}
              onClick={() => trigger(tpl)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3 text-[12.5px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.06)] transition-colors hover:bg-[#141518] hover:text-[#FCFCFA] disabled:opacity-50"
            >
              {isQuickDone ? (
                <Check className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
              ) : (
                <ListChecks className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
              )}
              <span>{tpl.title}</span>
              <span className="text-[11px] opacity-65 tabular-nums">
                {formatDurationUk(tpl.estimated_minutes)}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function TaskTemplatesPanel({
  templates,
  projects,
  today,
}: {
  templates: LifeTaskTemplateRow[];
  projects: LifeProjectRow[];
  today: string;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [tier, setTier] = useState<ComplexityTier>(1);
  const [minutes, setMinutes] = useState('10');
  const [stepsText, setStepsText] = useState('');
  const [projectId, setProjectId] = useState('');
  const [modes, setModes] = useState<DayFocusMode[]>(['shop', 'steady']);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const activeProjects = projects.filter((p) => !p.deleted_at && !p.archived_at);

  function toggleMode(m: DayFocusMode) {
    setModes((prev) =>
      prev.includes(m)
        ? prev.length > 1
          ? prev.filter((item) => item !== m)
          : prev
        : [...prev, m],
    );
  }

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || pending) return;
    setError(null);
    const parsedMinutes = Math.max(1, Math.min(1440, Math.round(Number(minutes) || 10)));
    const steps = normalizeTemplateSteps(stepsText);

    startTransition(async () => {
      const res = await createTaskTemplateAction({
        title: title.trim(),
        complexity_tier: tier,
        estimated_minutes: parsedMinutes,
        interruptible: tier === 1,
        project_id: projectId || null,
        steps,
        preferred_modes: modes,
      });
      if (!res.ok) {
        setError(res.error ?? 'Не вдалося зберегти шаблон');
        return;
      }
      setTitle('');
      setStepsText('');
      setDrawerOpen(false);
      emitLifeToast({ message: 'Шаблон додано', tone: 'ok' });
    });
  }

  function handleRun(
    tpl: LifeTaskTemplateRow,
    execution: 'done_now' | 'today_todo',
    startTimer = false,
  ) {
    startTransition(async () => {
      const res = await runTaskTemplateAction({
        templateId: tpl.id,
        execution,
        today,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося запустити шаблон', tone: 'error' });
        return;
      }
      if (startTimer && res.taskId) {
        emitStartFocusTimer({
          title: tpl.title,
          minutes: Math.min(60, tpl.estimated_minutes),
          today,
          taskId: res.taskId,
        });
      }
      emitLifeToast({
        message:
          execution === 'done_now'
            ? `Виконано зараз: «${tpl.title}»`
            : `Створено на сьогодні: «${tpl.title}»${res.subtasksCount ? ` (${res.subtasksCount} підзадач)` : ''}`,
        tone: 'ok',
      });
    });
  }

  function handleSeed() {
    startTransition(async () => {
      const res = await seedStarterTemplatesAction();
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати стартові шаблони', tone: 'error' });
        return;
      }
      emitLifeToast({ message: 'Додано 7 стартових шаблонів для зміни', tone: 'ok' });
    });
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      const res = await deleteTaskTemplateAction(id);
      setConfirmDeleteId(null);
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося видалити шаблон', tone: 'error' });
        return;
      }
      emitLifeToast({ message: 'Шаблон видалено', tone: 'ok' });
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[13px] text-[var(--life-text-muted)]">
          Готові дії, рутини зміни та процедури — без повторного вбивання руками.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {templates.length === 0 && (
            <button
              type="button"
              disabled={pending}
              onClick={handleSeed}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.08)] hover:bg-[var(--life-surface-subtle)]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#D97706]" aria-hidden="true" />
              Додати 7 базових
            </button>
          )}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] hover:bg-[#23252a]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Новий шаблон
          </button>
        </div>
      </div>

      {templates.length === 0 ? (
        <EmptyState
          icon={<Zap className="h-5 w-5" aria-hidden="true" />}
          title="Поки немає шаблонів між клієнтами"
          description="Додай 7 базових шаблонів у 1 клік (каса, повідомлення, відкриття/закриття зміни, звірка) або створи власний."
        />
      ) : (
        TIER_SECTIONS.map((section) => {
          const items = templates.filter((t) => t.complexity_tier === section.tier);
          if (items.length === 0) return null;
          return (
            <section key={section.tier} className={ui.studioTile}>
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#141518]">
                    {section.title}
                  </h2>
                  <p className="text-[12px] text-[var(--life-text-muted)]">{section.subtitle}</p>
                </div>
                <span className="text-[12px] font-medium text-[var(--life-text-subtle)] tabular-nums">
                  {items.length}
                </span>
              </div>

              <ul className="divide-y divide-[var(--life-separator)]/70">
                {items.map((tpl) => (
                  <li key={tpl.id} className="flex flex-col gap-2.5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[14.5px] font-semibold text-[#141518]">
                          {tpl.title}
                        </span>
                        <span className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
                          {formatDurationUk(tpl.estimated_minutes)}
                        </span>
                        {tpl.steps.length > 0 && (
                          <span className="text-[11.5px] text-[var(--life-text-subtle)]">
                            · {tpl.steps.length} кроків
                          </span>
                        )}
                      </div>
                      {tpl.steps.length > 0 && (
                        <p className="truncate text-[12px] text-[var(--life-text-muted)]">
                          {tpl.steps.join(' → ')}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {tpl.complexity_tier === 1 && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => handleRun(tpl, 'done_now')}
                          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[#C9F0C4] px-3 text-[12px] font-semibold text-[#141518] hover:brightness-95 disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
                          Зроблено зараз
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => handleRun(tpl, 'today_todo')}
                        className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-semibold text-[#141518] hover:bg-[#141518] hover:text-white disabled:opacity-50"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        {tpl.complexity_tier === 1 ? 'На сьогодні' : 'Запустити'}
                      </button>

                      {tpl.complexity_tier === 3 && (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => handleRun(tpl, 'today_todo', true)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[#1E1B4B] px-3 text-[12px] font-semibold text-[#FCFCFA] hover:opacity-90 disabled:opacity-50"
                        >
                          <Play className="h-3 w-3" aria-hidden="true" />
                          + Таймер
                        </button>
                      )}

                      {confirmDeleteId === tpl.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={pending}
                            onClick={() => handleDelete(tpl.id)}
                            className="min-h-8 rounded-full bg-[var(--life-error)] px-2.5 text-[11.5px] font-semibold text-white"
                          >
                            Видалити
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[11.5px] text-[#141518]"
                          >
                            Ні
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Видалити шаблон ${tpl.title}`}
                          onClick={() => setConfirmDeleteId(tpl.id)}
                          className="grid h-8 w-8 place-items-center rounded-full text-[var(--life-text-subtle)] hover:bg-[var(--life-error-tint)] hover:text-[var(--life-error)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      <DrawerSheet
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Новий шаблон задачі"
        subtitle="Для миттєвого запуску в паузах між клієнтами або на старті зміни"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Назва шаблону</span>
            <input
              type="text"
              required
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Напр. Перевірити касу або Відкриття зміни"
              className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14.5px] font-medium text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#141518]/20"
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
              Рівень складності
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {([1, 2, 3] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTier(t);
                    setMinutes(t === 1 ? '10' : t === 2 ? '20' : '45');
                  }}
                  className={`rounded-[14px] px-2.5 py-2 text-left transition-colors ${
                    tier === t
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-black/[0.06]'
                  }`}
                >
                  <span className="block text-[12.5px] font-semibold">{TIER_LABELS.template[t]}</span>
                  <span className={`mt-0.5 block text-[10.5px] leading-snug ${tier === t ? 'text-white/75' : 'text-[var(--life-text-muted)]'}`}>
                    {t === 1 ? '2–10 хв' : t === 2 ? '10–30 хв' : '30–120 хв'}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-[var(--life-text-subtle)]">{TIER_HINTS.template[tier]}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Тривалість (хв)</span>
              <input
                type="number"
                min={1}
                max={1440}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] font-medium text-[#141518] tabular-nums"
              />
            </label>

            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Проєкт (опційно)</span>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13px] text-[#141518]"
              >
                <option value="">Без проєкту</option>
                {activeProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {tier >= 2 && (
            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Кроки чекліста (по одному в рядок)</span>
              <textarea
                rows={4}
                value={stepsText}
                onChange={(e) => setStepsText(e.target.value)}
                placeholder={'Перевірити касу\nОглянути вітрину\nВідповісти на повідомлення'}
                className="w-full rounded-[12px] bg-[var(--life-surface-subtle)] p-3 text-[13px] text-[#141518] focus:outline-none"
              />
            </label>
          )}

          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-[var(--life-text-muted)]">
              Показувати у режимах OS
            </span>
            <div className="flex flex-wrap gap-1.5">
              {OS_MODE_ORDER.map((m) => {
                const active = modes.includes(m);
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMode(m)}
                    className={`min-h-8 rounded-full px-3 text-[12px] font-medium transition-colors ${
                      active
                        ? 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)]'
                    }`}
                  >
                    {OS_MODE_META[m].shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[12.5px] text-[var(--life-error)]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending || !title.trim()}
            className="min-h-11 w-full rounded-full bg-[#141518] px-5 text-[14px] font-semibold text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
          >
            {pending ? 'Зберігаю…' : 'Зберегти шаблон'}
          </button>
        </form>
      </DrawerSheet>
    </div>
  );
}
