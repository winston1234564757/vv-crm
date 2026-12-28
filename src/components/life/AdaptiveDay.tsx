'use client';

import { useState, useTransition } from 'react';
import { previewAdaptiveDay } from '@/app/life/(app)/plans/actions';
import type { loadAdaptiveDay } from '@/lib/life/services/adaptive-day';
import rhythm from './rhythm.module.css';

type Preview = Awaited<ReturnType<typeof loadAdaptiveDay>>;

export function AdaptiveDay() {
  const [preview, setPreview] = useState<Preview>();
  const [scenarioId, selectScenario] = useState('balance');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const scenario = preview?.scenarios.find((option) => option.id === scenarioId);

  function calculate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setError('');
    setPreview(undefined);
    start(async () => {
      try {
        const result = await previewAdaptiveDay({
          endTime: fields.get('endTime'),
          busyMinutes: Number(fields.get('busyMinutes')),
          strategicMinutes: Number(fields.get('strategicMinutes')),
        });
        if (!result.day) { setError(result.error ?? 'Не вдалося порахувати день.'); return; }
        setPreview(result.day);
      } catch {
        setError('Не вдалося порахувати день. Спробуй ще раз.');
      }
    });
  }

  return (
    <details data-life-area="plans" className={rhythm.panel}>
      <summary className="min-h-[var(--life-touch-min)] cursor-pointer py-2 text-lg font-semibold">Сценарії дня</summary>
      <p className={`${rhythm.muted} mb-3 text-sm`}>Попередній розподіл часу з урахуванням запланованих блоків і часу на клієнтів. Задачі залишаються у своєму розкладі.</p>
      <form aria-busy={pending} onSubmit={calculate}>
        <fieldset disabled={pending} className="grid min-w-0 gap-3 sm:grid-cols-3">
          <label><span className="block text-sm">Кінець робочого дня</span><input type="time" name="endTime" defaultValue="19:00" required className={rhythm.field} /></label>
          <label><span className="block text-sm">Клієнти й перерви, хв</span><input type="number" name="busyMinutes" min={0} max={1440} defaultValue={0} required className={rhythm.field} /></label>
          <label><span className="block text-sm">Мінімум на стратегічні справи, хв</span><input type="number" name="strategicMinutes" min={0} max={480} defaultValue={30} required className={rhythm.field} /></label>
          <button type="submit" className={`${rhythm.action} sm:col-span-3 sm:justify-self-start`}>{pending ? 'Рахуємо…' : 'Порахувати сценарії'}</button>
        </fieldset>
      </form>
      {error && <p role="alert" className={`${rhythm.notice} mt-3`} data-tone="error">{error}</p>}
      {preview && (
        <div className="mt-4 space-y-2">
          <p>Вільний час: <strong>{preview.freeMinutes} хв</strong> · Захищений мінімум: <strong>{preview.strategicMinutes} хв</strong></p>
          {preview.conflict && <p role="status" className={rhythm.notice}>Вільного часу менше за вказаний стратегічний мінімум.</p>}
          <div role="group" aria-label="Вибрати сценарій" className="flex flex-wrap gap-2">
            {preview.scenarios.map((option) => (
              <button key={option.id} type="button" aria-pressed={scenarioId === option.id} onClick={() => selectScenario(option.id)} className={rhythm.action} data-variant={scenarioId === option.id ? 'secondary' : 'quiet'}>{option.label}</button>
            ))}
          </div>
          {scenario && <p role="status" className={rhythm.notice}>Стратегічні справи: <strong>{scenario.strategyMinutes} хв</strong> · Решта справ: <strong>{scenario.flexibleMinutes} хв</strong></p>}
        </div>
      )}
    </details>
  );
}
