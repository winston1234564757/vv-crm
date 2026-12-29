'use client';

import { useEffect, useSyncExternalStore, useState } from 'react';
import { useRouter } from 'next/navigation';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { defaultEveningWindow, inEveningWindow, isEveningWindow, type EveningWindow } from '@/lib/life/domain/evening-review';
import { Sheet } from './Plans';
import rhythm from './rhythm.module.css';

const storageEvent = 'life:evening-review';
const getServerSnapshot = () => '';

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  window.addEventListener(storageEvent, listener);
  return () => {
    window.removeEventListener('storage', listener);
    window.removeEventListener(storageEvent, listener);
  };
}

function subscribeClock(listener: () => void) {
  let timer: number;
  function tick() {
    window.clearTimeout(timer);
    listener();
    timer = window.setTimeout(tick, 60_000 - Date.now() % 60_000);
  }
  tick();
  document.addEventListener('visibilitychange', tick);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', tick);
  };
}

type ReviewSettings = { window: EveningWindow; hiddenDate?: string };

function readSettings(raw: string): ReviewSettings {
  try {
    const value = JSON.parse(raw);
    if (value?.window && isEveningWindow(value.window)) return value;
  } catch {
    // Storage may be empty or unavailable.
  }
  return { window: defaultEveningWindow };
}

export function useEveningReview(profile: string) {
  const key = 'life:evening:' + profile;
  const [local, setLocal] = useState<{ key: string; settings: ReviewSettings }>();
  const raw = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) ?? ''; } catch { return ''; }
  }, getServerSnapshot);
  const settings = local?.key === key ? local.settings : readSettings(raw);
  function save(updates: Partial<ReviewSettings>) {
    const next = { ...settings, ...updates };
    try {
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(storageEvent));
    } catch {
      setLocal({ key, settings: next });
    }
  }
  return { settings, save };
}

export function EveningReviewOptions({ window, save }: { window: EveningWindow; save: (window: EveningWindow) => void }) {
  const [draft, setDraft] = useState(window);
  const [saved, setSaved] = useState(false);
  const valid = isEveningWindow(draft);

  return (
    <form className="mb-4 grid gap-2 text-sm" onSubmit={(event) => {
      event.preventDefault();
      if (valid) { save(draft); setSaved(true); }
    }}>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="font-semibold">Час вечірнього огляду</legend>
        <label>З<input type="time" required className={rhythm.field} value={draft.start}
          onChange={(event) => { setSaved(false); setDraft({ ...draft, start: event.target.value }); }} /></label>
        <label>До<input type="time" required className={rhythm.field} value={draft.end}
          onChange={(event) => { setSaved(false); setDraft({ ...draft, end: event.target.value }); }} /></label>
      </fieldset>
      {!valid && <p role="alert">Вкажи час завершення пізніше за початок у межах дня.</p>}
      <button type="submit" className={rhythm.action} data-variant="secondary" disabled={!valid}>Зберегти час огляду</button>
      {saved && <p role="status">Час збережено</p>}
    </form>
  );
}

export function EveningReview({ timezone, date, completed, remaining, settings, hide }: {
  timezone: string; date: string; completed: number; remaining: number; settings: ReviewSettings; hide: (date: string) => void;
}) {
  const router = useRouter();
  const minute = useSyncExternalStore(subscribeClock, () => String(Math.floor(Date.now() / 60_000)), getServerSnapshot);
  const [openDate, setOpenDate] = useState<string>();
  const now = new Date(Number(minute) * 60_000);
  const today = minute ? dateInTimeZone(timezone, now) : date;
  useEffect(() => {
    if (today !== date && navigator.onLine) router.refresh();
  }, [today, date, router]);
  if (!minute) return null;
  if (today !== date || settings.hiddenDate === today || !inEveningWindow(now, timezone, settings.window)) return null;

  return (
    <section className={rhythm.panel} aria-label="Вечірній огляд">
      <h2 className={rhythm.sectionTitle}>Вечірній огляд</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className={rhythm.action} data-variant="secondary" onClick={() => setOpenDate(today)}>Оглянути день</button>
        <button type="button" className={rhythm.action} data-variant="quiet" onClick={() => { setOpenDate(undefined); hide(today); }}>Приховати на сьогодні</button>
      </div>
      {openDate === today && (
        <Sheet title="Вечірній огляд" close={() => setOpenDate(undefined)}>
          <dl className="grid grid-cols-2 gap-2">
            <div><dt>Виконано сьогодні</dt><dd className="font-semibold">{completed}</dd></div>
            <div><dt>Залишилося на сьогодні</dt><dd className="font-semibold">{remaining}</dd></div>
          </dl>
        </Sheet>
      )}
    </section>
  );
}
