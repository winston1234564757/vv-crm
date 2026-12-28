'use client';

import { useState, useTransition } from 'react';
import { writeProjectPassport } from '@/app/life/(app)/plans/actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type { ProjectPassport } from '@/lib/life/domain/project-passport';
import rhythm from './rhythm.module.css';
import { generateClientUuid } from './tasks/types';

type Check = ProjectPassport['stages'][number] & { key: string };
const empty: ProjectPassport = { result: '', criteria: [], stages: [], budget_minor: null, next_action: '', pause_reason: '', metric: '' };

function Checklist({ label, items, onChange }: { label: string; items: Check[]; onChange: (items: Check[]) => void }) {
  function update(key: string, values: Partial<Omit<Check, 'key'>>) {
    onChange(items.map((item) => item.key === key ? { ...item, ...values } : item));
  }
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="mb-2 font-semibold">{label}</legend>
      {items.map((item, index) => (
        <div key={item.key} className="flex flex-wrap items-center gap-2">
          <label className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--life-radius-control)] border border-[var(--life-separator)]">
            <input type="checkbox" checked={item.done} aria-label={`Позначити виконаним: ${item.title || index + 1}`} onChange={(event) => update(item.key, { done: event.target.checked })} className="h-5 w-5 accent-[var(--life-accent)]" />
          </label>
          <input required value={item.title} className={`${rhythm.field} !w-auto min-w-40 flex-1`} maxLength={200} aria-label={`${label}, пункт ${index + 1}`} onChange={(event) => update(item.key, { title: event.target.value })} />
          <button type="button" className={`${rhythm.action} text-sm`} data-variant="quiet" aria-label={`Прибрати: ${item.title || index + 1}`} onClick={() => onChange(items.filter((entry) => entry.key !== item.key))}>Прибрати</button>
        </div>
      ))}
      <button type="button" className={`${rhythm.action} text-sm`} data-variant="secondary" disabled={items.length >= 50} onClick={() => {
        const key = generateClientUuid();
        if (key) onChange([...items, { key, title: '', done: false }]);
      }}>Додати пункт</button>
    </fieldset>
  );
}

export function ProjectPassportForm({ id, current }: { id: string; current?: ProjectPassport | null }) {
  const initial = current ?? empty;
  const [draft, setDraft] = useState(initial);
  const [stages, setStages] = useState<Check[]>(() => initial.stages.map((item, index) => ({ ...item, key: `stage-${index}` })));
  const [criteria, setCriteria] = useState<Check[]>(() => initial.criteria.map((item, index) => ({ ...item, key: `criterion-${index}` })));
  const [budget, setBudget] = useState(initial.budget_minor === null ? '' : formatMinor(initial.budget_minor).replace(/\s*₴$/, ''));
  const [pending, start] = useTransition();
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'positive'; message: string }>();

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
          stages: stages.map(({ title, done }) => ({ title, done })),
          criteria: criteria.map(({ title, done }) => ({ title, done })),
        });
        setFeedback(result.error ? { tone: 'error', message: result.error } : { tone: 'positive', message: 'Паспорт збережено' });
      } catch {
        setFeedback({ tone: 'error', message: 'Не вдалося підтвердити збереження. Повтори спробу.' });
      }
    });
  }

  return (
    <details className="border-t border-[var(--life-separator)] pt-2">
      <summary className="min-h-[var(--life-touch-min)] cursor-pointer py-2 font-semibold">Паспорт проєкту</summary>
      {current?.next_action && <p className="text-sm [overflow-wrap:anywhere]"><strong>Наступна дія:</strong> {current.next_action}</p>}
      {current && current.criteria.length > 0 && <p className={`${rhythm.muted} text-sm`}>Виконано критеріїв: {current.criteria.filter(({done}) => done).length} із {current.criteria.length}</p>}
      <form className="mt-3" aria-busy={pending} onSubmit={(event) => { event.preventDefault(); save(); }}>
        <fieldset disabled={pending} className="min-w-0 space-y-3">
          <label><span className="block text-sm">Опис проєкту</span><textarea className={rhythm.field} rows={3} maxLength={1500} value={draft.description ?? ''} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
          <label><span className="block text-sm">Очікуваний результат</span><textarea className={rhythm.field} rows={3} maxLength={1500} value={draft.result} onChange={(event) => setDraft({ ...draft, result: event.target.value })} /></label>
          <label><span className="block text-sm">Кінцева дата</span><input className={rhythm.field} type="date" value={draft.deadline ?? ''} onChange={(event) => setDraft({ ...draft, deadline: event.target.value })} /></label>
          <label><span className="block text-sm">Наступна дія</span><input className={rhythm.field} maxLength={500} value={draft.next_action} onChange={(event) => setDraft({ ...draft, next_action: event.target.value })} /></label>
          <label><span className="block text-sm">Бюджет, ₴</span><input className={rhythm.field} inputMode="decimal" value={budget} onChange={(event) => setBudget(event.target.value)} /></label>
          <label><span className="block text-sm">Показник результату</span><input className={rhythm.field} maxLength={500} value={draft.metric} onChange={(event) => setDraft({ ...draft, metric: event.target.value })} /></label>
          <label><span className="block text-sm">Причина паузи</span><input className={rhythm.field} maxLength={500} value={draft.pause_reason} onChange={(event) => setDraft({ ...draft, pause_reason: event.target.value })} /></label>
          <label><span className="block text-sm">Ресурси й матеріали</span><textarea className={rhythm.field} rows={2} maxLength={1500} value={draft.resources ?? ''} onChange={(event) => setDraft({ ...draft, resources: event.target.value })} /></label>
          <label><span className="block text-sm">Ризики</span><textarea className={rhythm.field} rows={2} maxLength={1500} value={draft.risks ?? ''} onChange={(event) => setDraft({ ...draft, risks: event.target.value })} /></label>
          <label><span className="block text-sm">Рішення й нотатки</span><textarea className={rhythm.field} rows={2} maxLength={1500} value={draft.notes ?? ''} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></label>
          <Checklist label="Етапи" items={stages} onChange={setStages} />
          <Checklist label="Критерії завершення" items={criteria} onChange={setCriteria} />
          <button type="submit" className={rhythm.action}>{pending ? 'Зберігаємо…' : 'Зберегти паспорт'}</button>
        </fieldset>
        {feedback && <p role={feedback.tone === 'error' ? 'alert' : 'status'} className={`${rhythm.notice} mt-2`} data-tone={feedback.tone}>{feedback.message}</p>}
      </form>
    </details>
  );
}
