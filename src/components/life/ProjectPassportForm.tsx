'use client';

import { useState, useTransition } from 'react';
import { ChevronDown, FileText, Plus, SlidersHorizontal, Trash2 } from 'lucide-react';
import { writeProjectPassport } from '@/app/life/(app)/plans/actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import {
  basicLayouts,
  layoutSchema,
  passportSections,
  projectScope,
  type PassportLayout,
  type PassportSection,
  type ProjectPassport,
} from '@/lib/life/domain/project-passport';
import { generateClientUuid } from './tasks/types';

type Check = ProjectPassport['stages'][number] & { key: string };
const empty: ProjectPassport = {
  result: '',
  criteria: [],
  stages: [],
  budget_minor: null,
  next_action: '',
  pause_reason: '',
  metric: '',
};

function Checklist({
  label,
  items,
  onChange,
}: {
  label: string;
  items: Check[];
  onChange: (items: Check[]) => void;
}) {
  function update(key: string, values: Partial<Omit<Check, 'key'>>) {
    onChange(items.map((item) => (item.key === key ? { ...item, ...values } : item)));
  }
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="text-[12.5px] font-semibold text-[#141518]">{label}</legend>
      {items.map((item, index) => (
        <div key={item.key} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={item.done}
            aria-label={`Позначити виконаним: ${item.title || index + 1}`}
            onChange={(event) => update(item.key, { done: event.target.checked })}
            className="h-4 w-4 shrink-0 accent-[#141518]"
          />
          <input
            required
            value={item.title}
            maxLength={200}
            aria-label={`${label}, пункт ${index + 1}`}
            onChange={(event) => update(item.key, { title: event.target.value })}
            className="min-h-9 min-w-0 flex-1 rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
          />
          <button
            type="button"
            aria-label={`Прибрати: ${item.title || index + 1}`}
            onClick={() => onChange(items.filter((entry) => entry.key !== item.key))}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-white hover:text-[var(--life-error)]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={items.length >= 50}
        onClick={() => {
          const key = generateClientUuid();
          if (key) onChange([...items, { key, title: '', done: false }]);
        }}
        className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518] hover:bg-black/[0.04]"
      >
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        Додати пункт
      </button>
    </fieldset>
  );
}

export function ProjectReadiness({
  current,
  tasks,
}: {
  current?: ProjectPassport | null;
  tasks: { status: string }[];
}) {
  const criteria = current?.criteria ?? [];
  const scope = projectScope(criteria, current?.baseline);
  const open = criteria.find((c) => !c.done);
  const visible = (key: PassportSection) => !current?.hidden?.includes(key);
  const doneTasks = tasks.filter((t) => t.status === 'done').length;
  const doneCriteria = criteria.filter((c) => c.done).length;

  return (
    <div className="space-y-3 text-sm">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <div className="rounded-[16px] bg-[var(--life-surface-subtle)] p-3 tabular-nums">
          <div className="text-[11.5px] text-[var(--life-text-muted)]">Задачі</div>
          <div className="mt-0.5 text-[16px] font-bold text-[#141518]">
            {doneTasks} / {tasks.length}
          </div>
        </div>
        <div className="rounded-[16px] bg-[var(--life-surface-subtle)] p-3 tabular-nums">
          <div className="text-[11.5px] text-[var(--life-text-muted)]">Критерії</div>
          <div className="mt-0.5 text-[16px] font-bold text-[#141518]">
            {criteria.length ? `${doneCriteria} / ${criteria.length}` : 'Не задано'}
          </div>
        </div>
        {visible('budget') && current?.budget_minor != null && (
          <div className="rounded-[16px] bg-[#C8DFFE] p-3 tabular-nums">
            <div className="text-[11.5px] text-[#324259]">Бюджет</div>
            <div className="mt-0.5 text-[16px] font-bold text-[#141518] whitespace-nowrap">
              {formatMinor(current.budget_minor)}
            </div>
          </div>
        )}
      </div>

      {current?.result && <p className="text-[13.5px] text-[#141518]">{current.result}</p>}
      {open && (
        <p className="text-[13px] text-[var(--life-text-muted)]">
          Ще перевірити: <strong className="text-[#141518]">{open.title}</strong>
        </p>
      )}
      {Boolean(scope.added.length || scope.removed.length) && (
        <p className="text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
          Зміни від старту: +{scope.added.length} / −{scope.removed.length}
        </p>
      )}
      {current?.next_action && (
        <p className="rounded-[12px] bg-[#C9F0C4]/65 px-3 py-2 text-[13px] font-medium text-[#141518]">
          Наступний крок: {current.next_action}
        </p>
      )}
      {current?.metric && <p className="text-[13px] text-[var(--life-text-muted)]">Результат: {current.metric}</p>}
      {visible('fields') &&
        current?.fields?.map(
          (f, i) =>
            f.value && (
              <p key={i} className="text-[13px] text-[var(--life-text-muted)]">
                {f.label}: <strong className="text-[#141518]">{f.value}</strong>
              </p>
            ),
        )}
      {current?.pause_reason && (
        <p className="text-[13px] text-[var(--life-warning)]">Причина паузи: {current.pause_reason}</p>
      )}
    </div>
  );
}

export function ProjectPassportForm({
  id,
  current,
  layouts = [],
  saveLayouts,
  busy = false,
}: {
  id: string;
  current?: ProjectPassport | null;
  layouts?: PassportLayout[];
  busy?: boolean;
  saveLayouts?: (list: PassportLayout[], done: () => void) => void;
}) {
  const [open, setOpen] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSections, setShowSections] = useState(false);
  const [name, setName] = useState('');
  const [removing, remove] = useState('');

  const initial = current ?? empty;
  const [draft, setDraft] = useState(initial);
  const [stages, setStages] = useState<Check[]>(() =>
    initial.stages.map((item, index) => ({ ...item, key: `stage-${index}` })),
  );
  const [criteria, setCriteria] = useState<Check[]>(() =>
    initial.criteria.map((item, index) => ({ ...item, key: `criterion-${index}` })),
  );
  const [budget, setBudget] = useState(
    initial.budget_minor === null ? '' : formatMinor(initial.budget_minor).replace(/\s*₴$/, ''),
  );
  const [pending, start] = useTransition();
  const [later, setLater] = useState<Check[]>(() =>
    (initial.later ?? []).map((item, i) => ({ ...item, key: `later-${i}` })),
  );
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'positive'; message: string }>();

  const hidden = draft.hidden ?? [];
  const fields = draft.fields ?? [];
  const scope = projectScope(criteria, draft.baseline);

  function move(row: Check, defer: boolean) {
    if (defer) {
      setLater([...later, row]);
      setCriteria(criteria.filter((c) => c.key !== row.key));
    } else {
      setCriteria([...criteria, row]);
      setLater(later.filter((c) => c.key !== row.key));
    }
  }

  function storeLayout() {
    const result = layoutSchema.safeParse({
      id: crypto.randomUUID(),
      name,
      hidden,
      fields: fields.map((f) => f.label),
      criteria: criteria.map((c) => c.title),
      stages: stages.map((s) => s.title),
    });
    if (!result.success) {
      return setFeedback({ tone: 'error', message: 'Заповни назву шаблону та назви всіх полів і пунктів.' });
    }
    saveLayouts?.([...layouts, result.data], () => {
      setName('');
      setFeedback({ tone: 'positive', message: 'Шаблон збережено' });
    });
  }

  function applyLayout(row: PassportLayout) {
    const extra = (values: string[], existing: string[]) =>
      [...new Set(values)].filter((v) => !existing.some((old) => old.trim() === v));
    const more = (values: string[], old: Check[]) => [
      ...old,
      ...extra(values, old.map((c) => c.title)).map((title) => ({
        title,
        done: false,
        key: crypto.randomUUID(),
      })),
    ];
    const c = more(row.criteria, criteria);
    const s = more(row.stages, stages);
    const f = [...fields, ...extra(row.fields, fields.map((x) => x.label)).map((label) => ({ label, value: '' }))];
    if (c.length > 50 || s.length > 50 || f.length > 12) {
      return setFeedback({ tone: 'error', message: 'Забагато полів або пунктів. Паспорт не змінено.' });
    }
    setDraft({ ...draft, fields: f, hidden: row.hidden });
    setCriteria(c);
    setStages(s);
    setFeedback({ tone: 'positive', message: 'Шаблон додано до чернетки — збережи паспорт нижче.' });
  }

  function save() {
    const amount = budget.trim() ? parseMoneyToMinor(budget) : null;
    if (budget.trim() && amount === null) {
      setFeedback({ tone: 'error', message: 'Вкажи бюджет з точністю до копійок.' });
      return;
    }
    setFeedback(undefined);
    start(async () => {
      try {
        const result = await writeProjectPassport(id, {
          ...draft,
          budget_minor: amount,
          later: later.map(({ title, done }) => ({ title, done })),
          stages: stages.map(({ title, done }) => ({ title, done })),
          criteria: criteria.map(({ title, done }) => ({ title, done })),
        });
        setFeedback(
          result.error
            ? { tone: 'error', message: result.error }
            : { tone: 'positive', message: 'Паспорт збережено' },
        );
      } catch {
        setFeedback({ tone: 'error', message: 'Не вдалося підтвердити збереження. Повтори спробу.' });
      }
    });
  }

  return (
    <div className="rounded-[18px] bg-[var(--life-surface-subtle)] p-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-[14px] px-3.5 py-2.5 text-left font-semibold text-[#141518]"
      >
        <span className="inline-flex items-center gap-2 text-[13.5px]">
          <FileText className="h-4 w-4 text-[var(--life-text-muted)]" aria-hidden="true" />
          Паспорт проєкту
        </span>
        <ChevronDown
          className={`h-4 w-4 text-[var(--life-text-muted)] transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <form
          className="px-3.5 pb-3.5 pt-1"
          aria-busy={pending}
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <fieldset disabled={pending || busy} className="min-w-0 space-y-3.5">
            {/* Compact template / visible blocks toggles */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setShowTemplates((v) => !v)}
                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518]"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Шаблони
              </button>
              <button
                type="button"
                onClick={() => setShowSections((v) => !v)}
                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518]"
              >
                Видимі блоки
              </button>
            </div>

            {showTemplates && (
              <div className="space-y-2 rounded-[14px] bg-white p-3">
                <div className="flex flex-wrap gap-1.5">
                  {[...basicLayouts, ...layouts].map((row) => (
                    <div key={row.id} className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => applyLayout(row)}
                        className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[#141518] hover:bg-[#141518] hover:text-white"
                      >
                        + {row.name}
                      </button>
                      {saveLayouts && layouts.includes(row) && (
                        <button
                          type="button"
                          onClick={() =>
                            removing === row.id
                              ? saveLayouts(layouts.filter((x) => x.id !== row.id), () => remove(''))
                              : remove(row.id)
                          }
                          className="text-[11.5px] text-[var(--life-error)]"
                        >
                          {removing === row.id ? 'Підтвердити' : '×'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {saveLayouts && layouts.length < 20 && (
                  <div className="flex gap-2 pt-1">
                    <input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      maxLength={60}
                      placeholder="Назва нового шаблону"
                      className="min-h-9 flex-1 rounded-[10px] bg-[var(--life-surface-subtle)] px-3 text-[12.5px] text-[#141518]"
                    />
                    <button
                      type="button"
                      disabled={!name.trim()}
                      onClick={storeLayout}
                      className="min-h-9 rounded-full bg-[#141518] px-3.5 text-[12px] font-medium text-[#FCFCFA] disabled:opacity-40"
                    >
                      Зберегти
                    </button>
                  </div>
                )}
              </div>
            )}

            {showSections && (
              <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-[14px] bg-white p-3">
                {(Object.keys(passportSections) as PassportSection[]).map((key) => (
                  <label className="inline-flex items-center gap-1.5 text-[12.5px] text-[#141518]" key={key}>
                    <input
                      type="checkbox"
                      checked={!hidden.includes(key)}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          hidden: e.target.checked
                            ? hidden.filter((k) => k !== key)
                            : [...hidden, key],
                        })
                      }
                      className="accent-[#141518]"
                    />
                    {passportSections[key]}
                  </label>
                ))}
              </div>
            )}

            {!hidden.includes('description') && (
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Опис проєкту</span>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={draft.description ?? ''}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="w-full rounded-[12px] bg-white p-3 text-[13.5px] text-[#141518]"
                />
              </label>
            )}

            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Очікуваний результат</span>
              <textarea
                rows={2}
                maxLength={1500}
                value={draft.result}
                onChange={(e) => setDraft({ ...draft, result: e.target.value })}
                className="w-full rounded-[12px] bg-white p-3 text-[13.5px] text-[#141518]"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Кінцева дата</span>
                <input
                  type="date"
                  value={draft.deadline ?? ''}
                  onChange={(e) => setDraft({ ...draft, deadline: e.target.value })}
                  className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13.5px] text-[#141518]"
                />
              </label>
              {!hidden.includes('budget') && (
                <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Бюджет, ₴</span>
                  <input
                    inputMode="decimal"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="0,00"
                    className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13.5px] font-semibold text-[#141518] tabular-nums"
                  />
                </label>
              )}
            </div>

            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Наступна дія</span>
              <input
                maxLength={500}
                value={draft.next_action}
                onChange={(e) => setDraft({ ...draft, next_action: e.target.value })}
                className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13.5px] text-[#141518]"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Показник результату</span>
                <input
                  maxLength={500}
                  value={draft.metric}
                  onChange={(e) => setDraft({ ...draft, metric: e.target.value })}
                  className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13.5px] text-[#141518]"
                />
              </label>
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Причина паузи</span>
                <input
                  maxLength={500}
                  value={draft.pause_reason}
                  onChange={(e) => setDraft({ ...draft, pause_reason: e.target.value })}
                  className="min-h-10 w-full rounded-[12px] bg-white px-3 text-[13.5px] text-[#141518]"
                />
              </label>
            </div>

            {!hidden.includes('resources') && (
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Ресурси й матеріали</span>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={draft.resources ?? ''}
                  onChange={(e) => setDraft({ ...draft, resources: e.target.value })}
                  className="w-full rounded-[12px] bg-white p-3 text-[13px] text-[#141518]"
                />
              </label>
            )}

            {!hidden.includes('risks') && (
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Ризики</span>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={draft.risks ?? ''}
                  onChange={(e) => setDraft({ ...draft, risks: e.target.value })}
                  className="w-full rounded-[12px] bg-white p-3 text-[13px] text-[#141518]"
                />
              </label>
            )}

            {!hidden.includes('notes') && (
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Рішення й нотатки</span>
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={draft.notes ?? ''}
                  onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                  className="w-full rounded-[12px] bg-white p-3 text-[13px] text-[#141518]"
                />
              </label>
            )}

            {!hidden.includes('stages') && <Checklist label="Етапи" items={stages} onChange={setStages} />}
            <Checklist label="Критерії завершення" items={criteria} onChange={setCriteria} />

            {!draft.baseline?.length && criteria.length > 0 && (
              <button
                type="button"
                disabled={criteria.some((c) => !c.title.trim())}
                onClick={() => setDraft({ ...draft, baseline: criteria.map((c) => c.title.trim()) })}
                className="min-h-9 rounded-full bg-white px-3.5 text-[12.5px] font-medium text-[#141518]"
              >
                Зафіксувати початкові критерії
              </button>
            )}

            {Boolean(draft.baseline?.length) && (
              <div className="space-y-1.5 rounded-[14px] bg-white p-3 text-[12.5px]">
                <div className="font-semibold text-[#141518] tabular-nums">
                  На старті: {draft.baseline!.length} · Зараз: {criteria.length}
                </div>
                {scope.removed.map((text, i) => (
                  <p key={i} className="text-[var(--life-text-muted)]">
                    Прибрано/змінено: {text}
                  </p>
                ))}
                {scope.added.map((i) => (
                  <div key={criteria[i].key} className="flex items-center justify-between gap-2">
                    <span>Додано: {criteria[i].title}</span>
                    <button
                      type="button"
                      disabled={later.length >= 50}
                      onClick={() => move(criteria[i], true)}
                      className="rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[#141518]"
                    >
                      На потім
                    </button>
                  </div>
                ))}
              </div>
            )}

            {later.length > 0 && (
              <div className="space-y-1 rounded-[14px] bg-white p-3 text-[12.5px]">
                <strong className="text-[#141518]">На наступний етап · {later.length}</strong>
                {later.map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-2">
                    <span>{row.title}</span>
                    <button
                      type="button"
                      disabled={criteria.length >= 50}
                      onClick={() => move(row, false)}
                      className="text-[12px] font-medium text-[#1646CB]"
                    >
                      Повернути
                    </button>
                  </div>
                ))}
              </div>
            )}

            {!hidden.includes('fields') && (
              <div className="space-y-2">
                {fields.map((f, i) => (
                  <div className="flex flex-wrap gap-2" key={i}>
                    <input
                      required
                      maxLength={60}
                      placeholder="Назва поля"
                      aria-label={`Назва поля ${i + 1}`}
                      value={f.label}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          fields: fields.map((item, j) => (j === i ? { ...item, label: e.target.value } : item)),
                        })
                      }
                      className="min-h-9 min-w-0 flex-1 rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
                    />
                    <input
                      maxLength={500}
                      placeholder="Значення"
                      aria-label={`Значення поля ${i + 1}`}
                      value={f.value}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          fields: fields.map((item, j) => (j === i ? { ...item, value: e.target.value } : item)),
                        })
                      }
                      className="min-h-9 min-w-0 flex-1 rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
                    />
                    <button
                      type="button"
                      aria-label="Прибрати поле"
                      onClick={() => setDraft({ ...draft, fields: fields.filter((_, j) => j !== i) })}
                      className="grid h-9 w-9 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-white hover:text-[var(--life-error)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={fields.length >= 12}
                  onClick={() => setDraft({ ...draft, fields: [...fields, { label: '', value: '' }] })}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Власне поле
                </button>
              </div>
            )}

            <button
              type="submit"
              className="min-h-11 w-full rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA] hover:bg-[#23252a]"
            >
              {pending ? 'Зберігаю…' : 'Зберегти паспорт'}
            </button>

            {feedback && (
              <p
                role={feedback.tone === 'error' ? 'alert' : 'status'}
                className={`rounded-[12px] px-3 py-2 text-[12.5px] font-medium ${
                  feedback.tone === 'error'
                    ? 'bg-[var(--life-error-tint)] text-[var(--life-error)]'
                    : 'bg-[#C9F0C4] text-[#141518]'
                }`}
              >
                {feedback.message}
              </p>
            )}
          </fieldset>
        </form>
      )}
    </div>
  );
}
