'use client';

import { useState } from 'react';
import rhythm from './rhythm.module.css';

type Night = { day: string; minutes: number | null };

const weekday = new Intl.DateTimeFormat('uk-UA', { weekday: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const readDate = (day: string) => new Date(`${day}T00:00:00Z`);
const duration = (minutes: number | null) => minutes === null
  ? 'Немає запису'
  : `${Math.floor(minutes / 60)} год ${minutes % 60} хв`;

export function SleepWeek({ nights, edit }: { nights: Night[]; edit: () => void }) {
  const [selectedDay, setSelectedDay] = useState<string>();
  const active = nights.find((night) => night.day === selectedDay) ?? nights.at(-1);
  const scale = Math.max(8 * 60, ...nights.map((night) => night.minutes ?? 0));

  return (
    <section data-life-area="health" id="life-sleep" aria-labelledby="life-sleep-heading" className={rhythm.panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="life-sleep-heading" className={rhythm.sectionTitle}>Сон · 7 днів</h2>
        <button type="button" className={`${rhythm.action} text-sm`} data-variant="secondary" onClick={edit}>
          Записати сон
        </button>
      </div>
      {active ? (
        <>
          <p role="status" className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <strong className="text-xl">{duration(active.minutes)}</strong>
            <span className={`${rhythm.muted} text-sm`}>{fullDate.format(readDate(active.day))}</span>
          </p>
          <div className="mt-2 overflow-x-auto px-1 py-1">
            <div role="group" aria-label="Вибрати день сну" className="grid grid-cols-[repeat(7,minmax(48px,1fr))] gap-1">
              {nights.map((night) => {
                const date = readDate(night.day);
                const selected = night.day === active.day;
                return (
                  <button
                    type="button"
                    key={night.day}
                    onClick={() => setSelectedDay(night.day)}
                    aria-pressed={selected}
                    aria-label={`${fullDate.format(date)}: ${duration(night.minutes)}`}
                    className="grid min-h-24 min-w-[var(--life-touch-min)] grid-rows-[1fr_auto] place-items-center gap-1 rounded-[var(--life-radius-control)] px-1 py-1 text-xs text-[var(--life-text-muted)] hover:bg-[var(--life-surface-muted)] aria-pressed:bg-[var(--life-accent-tint)] aria-pressed:font-semibold aria-pressed:text-[var(--life-accent)]"
                  >
                    <span aria-hidden="true" className="flex h-16 w-full max-w-6 items-end justify-center">
                      {night.minutes === null
                        ? <span className="w-4 border-t-2 border-dashed border-[var(--life-control-border)]" />
                        : <span className={`min-h-1 w-full rounded-t ${selected ? 'bg-[var(--life-accent)]' : 'bg-[var(--life-control-border)]'}`} style={{ height: `${night.minutes / scale * 100}%` }} />}
                    </span>
                    <span aria-hidden="true">{weekday.format(date)}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {nights.every((night) => night.minutes === null) && <p className={`${rhythm.muted} mt-2 text-sm`}>За цей тиждень записів ще немає.</p>}
        </>
      ) : <p className={`${rhythm.muted} mt-2 text-sm`}>Історія сну недоступна.</p>}
    </section>
  );
}
