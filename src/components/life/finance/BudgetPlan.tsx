'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import { saveBudgetPlanAction } from '@/app/life/(app)/finance/planning-actions';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import type { loadReserves } from '@/lib/life/services/reserves';
import ui from '@/components/life/ui/ui.module.css';
import { formatCalendarDateLabel, generateClientUuid } from '../tasks/types';

export type BudgetPlanData = Awaited<ReturnType<typeof loadReserves>>;
type Draft = { id: string; title: string; amount: string; date: string; fundId: string | null };

export function BudgetPlan({ plan, today }: { plan: BudgetPlanData; today: string }) {
  const router = useRouter();
  const [showCalendar, setShowCalendar] = useState(true);
  const [calendarDay, setCalendarDay] = useState('');
  const [occurrences, setOccurrences] = useState(plan.occurrences ?? []);
  const [days, setDays] = useState(plan.days);
  const [items, setItems] = useState<Draft[]>(() =>
    plan.items.map(({ id, title, date, due, fundId }) => ({
      id,
      title,
      date,
      fundId: fundId ?? null,
      amount: formatMinor(due).replace(/\s*₴$/, ''),
    })),
  );
  const [revision, setRevision] = useState(plan.revision);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function update(id: string, values: Partial<Omit<Draft, 'id'>>) {
    setSaved(false);
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...values } : item)));
  }

  function save() {
    const payload = items.map(({ amount, ...item }) => ({ ...item, due: parseMoneyToMinor(amount) ?? 0 }));
    if (
      !Number.isInteger(days) ||
      days < 1 ||
      days > 365 ||
      payload.some((item) => item.due <= 0 || !item.title.trim() || !item.date)
    ) {
      setError('Вкажи період 1–365 днів, назву, дату й додатну суму до копійок для кожної витрати.');
      return;
    }
    setError('');
    setSaved(false);
    startTransition(async () => {
      try {
        const response = await saveBudgetPlanAction({ days, revision, items: payload, occurrences });
        if (response.revision === undefined) {
          setError(response.error ?? 'Не вдалося зберегти план резервів.');
          return;
        }
        setRevision(response.revision);
        setSaved(true);
        router.refresh();
      } catch {
        setError('Не вдалося підтвердити збереження. Онови сторінку перед повтором.');
      }
    });
  }

  return (
    <section className={ui.studioTile} aria-label="Календар платежів і резервів">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
            Календар майбутніх платежів і резервів
          </h2>
          <p className="mt-0.5 text-[13px] text-[var(--life-text-muted)]">
            Горизонт до {formatCalendarDateLabel(plan.through)} · Заплановано{' '}
            <strong className="text-[#141518] tabular-nums">{formatMinor(plan.planned)}</strong> · Залишиться{' '}
            <strong className={`tabular-nums ${plan.free < 0 ? 'text-[#B62539]' : 'text-[#007650]'}`}>
              {plan.hasAccounts === false || plan.status === 'unconfigured' ? 'Невідомо' : formatMinor(plan.free)}
            </strong>
          </p>
        </div>

        {plan.calendar && (
          <button
            type="button"
            onClick={() => setShowCalendar((v) => !v)}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-3.5 text-[12.5px] font-medium text-[#141518]"
          >
            <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
            {showCalendar ? 'Сховати календар' : 'Показати календар'}
          </button>
        )}
      </div>

      {plan.deficitDate && (
        <div className="mt-3 rounded-[14px] bg-[var(--life-error-tint)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--life-error)]">
          За планом може забракнути грошей {formatCalendarDateLabel(plan.deficitDate)}.
        </div>
      )}

      {plan.calendar && showCalendar && (
        <div className="mt-4 rounded-[18px] bg-[var(--life-surface-subtle)] p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[13px] font-semibold text-[#141518]">
              Події календаря ({plan.calendar.events.length})
            </span>
            <select
              aria-label="Фільтр дати календаря"
              className="min-h-8 rounded-full bg-white px-3 text-[12.5px] font-medium text-[#141518]"
              value={calendarDay}
              onChange={(e) => setCalendarDay(e.target.value)}
            >
              <option value="">Весь період</option>
              {[...new Set(plan.calendar.events.map((e) => e.date))].map((date) => (
                <option key={date} value={date}>
                  {formatCalendarDateLabel(date)}
                </option>
              ))}
            </select>
          </div>

          {!plan.calendar.events.length ? (
            <p className="text-[13px] text-[var(--life-text-muted)]">У цьому періоді запланованих подій немає.</p>
          ) : (
            <div className="divide-y divide-black/[0.06]">
              {plan.calendar.events
                .filter((e) => !calendarDay || calendarDay === e.date)
                .map((e) => (
                  <div key={e.source + e.id + e.date} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-[13px]">
                    <div className="min-w-0">
                      <div className="font-medium text-[#141518]">{e.title}</div>
                      <div className="text-[11.5px] text-[var(--life-text-muted)]">
                        {formatCalendarDateLabel(e.date)} ·{' '}
                        {e.source === 'manual' ? 'Ручний план' : e.source === 'journal' ? 'Із сфер' : 'Регулярний'}
                        {e.date < today ? ' · минув термін' : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 tabular-nums">
                      <strong className={e.income ? 'text-[#007650]' : 'text-[#141518]'}>
                        {e.income ? '+' : '−'}
                        {formatMinor(e.amount)}
                      </strong>
                      {e.source === 'recurring' && !e.income && (
                        <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--life-text-muted)]">
                          <input
                            type="checkbox"
                            disabled={pending}
                            checked={occurrences.includes(`${e.id}/${e.date}`)}
                            onChange={(ev) => {
                              const key = `${e.id}/${e.date}`;
                              setSaved(false);
                              setOccurrences(
                                ev.target.checked
                                  ? [...occurrences, key]
                                  : occurrences.filter((k) => k !== key),
                              );
                            }}
                          />
                          Резервувати
                        </label>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      {Boolean(plan.journalItems?.length) && (
        <div className="mt-4 space-y-1.5 text-[13px]">
          <div className="font-semibold text-[#141518]">Із журналу сфер</div>
          {plan.journalItems.map((e) => (
            <a
              key={e.id}
              href={`/life/areas?entry=${e.id}`}
              className="flex items-center justify-between gap-2 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 py-2 text-[#141518] hover:bg-[var(--life-surface-muted)]"
            >
              <span className="truncate font-medium">{e.title}</span>
              <span className="shrink-0 text-xs text-[var(--life-text-muted)] tabular-nums">
                {formatCalendarDateLabel(e.date)} · {formatMinor(e.due)}
              </span>
            </a>
          ))}
        </div>
      )}

      <form
        className="mt-5 space-y-3.5"
        aria-busy={pending}
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <fieldset disabled={pending} className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span className="block">Горизонт плану (днів)</span>
              <input
                type="number"
                min={1}
                max={365}
                required
                value={Number.isNaN(days) ? '' : days}
                onChange={(event) => {
                  setSaved(false);
                  setDays(event.target.valueAsNumber);
                }}
                className="min-h-10 w-28 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[14px] font-semibold text-[#141518] tabular-nums"
              />
            </label>

            <button
              type="button"
              disabled={items.length >= 300}
              onClick={() => {
                const id = generateClientUuid();
                if (!id) {
                  setError('Онови сторінку перед додаванням.');
                  return;
                }
                setSaved(false);
                setItems((current) => [...current, { id, title: '', amount: '', date: today, fundId: null }]);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-4 text-[13px] font-medium text-[#141518] hover:bg-[var(--life-surface-muted)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Додати витрату в резерв
            </button>
          </div>

          {items.map((item) => (
            <div
              key={item.id}
              className="grid gap-2 rounded-[16px] bg-[var(--life-surface-subtle)] p-3 sm:grid-cols-[1fr_110px_140px_auto] sm:items-center"
            >
              <input
                aria-label="Назва запланованої витрати"
                placeholder="Напр. оренда або страховка"
                value={item.title}
                required
                maxLength={150}
                onChange={(e) => update(item.id, { title: e.target.value })}
                className="min-h-10 rounded-[10px] bg-white px-3 text-[13.5px] text-[#141518]"
              />
              <input
                aria-label="Сума, ₴"
                placeholder="0,00"
                inputMode="decimal"
                value={item.amount}
                required
                onChange={(e) => update(item.id, { amount: e.target.value })}
                className="min-h-10 rounded-[10px] bg-white px-3 text-[13.5px] font-semibold text-[#141518] tabular-nums"
              />
              <input
                aria-label="Дата"
                type="date"
                value={item.date}
                required
                onChange={(e) => update(item.id, { date: e.target.value })}
                className="min-h-10 rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
              />
              <button
                type="button"
                aria-label="Прибрати з плану"
                onClick={() => {
                  setSaved(false);
                  setItems((current) => current.filter((entry) => entry.id !== item.id));
                }}
                className="grid h-10 w-10 place-items-center rounded-full text-[var(--life-text-muted)] hover:bg-white hover:text-[#B62539]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>

              {(plan.funds?.length > 0 || item.fundId) && (
                <select
                  aria-label="Пов’язаний резерв"
                  value={item.fundId ?? ''}
                  onChange={(e) => update(item.id, { fundId: e.target.value || null })}
                  className="min-h-9 rounded-[10px] bg-white px-3 text-[12.5px] text-[#141518] sm:col-span-4"
                >
                  <option value="">Без пов’язаної скарбнички</option>
                  {plan.funds?.map((fund) => (
                    <option key={fund.id} value={fund.id}>
                      Скарбничка: {fund.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          ))}

          {items.length > 0 || occurrences.length > 0 ? (
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                className="min-h-10 rounded-full bg-[#141518] px-5 text-[13.5px] font-medium text-[#FCFCFA] hover:bg-[#23252a]"
              >
                {pending ? 'Зберігаю…' : 'Зберегти календар резервів'}
              </button>
              {saved && (
                <span role="status" className="text-[13px] font-medium text-[#007650]">
                  Збережено
                </span>
              )}
            </div>
          ) : null}

          {error && (
            <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[13px] text-[var(--life-error)]">
              {error}
            </p>
          )}
        </fieldset>
      </form>
    </section>
  );
}
