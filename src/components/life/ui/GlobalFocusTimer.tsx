'use client';

import { useEffect, useState, useSyncExternalStore, useTransition } from 'react';
import { CheckCircle2, Pause, Play, Timer, X } from 'lucide-react';
import {
  logWeeklyRhythmBlockAction,
  undoWeeklyRhythmBlockAction,
} from '@/app/life/(app)/actions';
import { logTaskMinutesAction } from '@/app/life/(app)/tasks/actions';
import { computeElapsedTimerMinutes } from '@/lib/life/domain/focus-timer';
import { formatDurationUk } from '@/lib/life/domain/hierarchy';
import { emitLifeToast } from './LifeToast';

export type GlobalFocusTimerState = {
  title: string;
  taskId?: string | null;
  today: string;
  totalSeconds: number;
  remainingSeconds: number;
  endsAt: number | null;
  status: 'running' | 'paused' | 'done';
};

const STORAGE_KEY = 'life.focus.timer.v1';
const TIMER_EVENT = 'life:focus:timer:change';

function persistTimer(state: GlobalFocusTimerState | null) {
  try {
    if (!state) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* session only */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TIMER_EVENT));
  }
}

export function emitStartFocusTimer(input: {
  title: string;
  minutes: number;
  today: string;
  taskId?: string | null;
}): void {
  if (typeof window === 'undefined') return;
  const totalSeconds = Math.max(60, Math.round(input.minutes * 60));
  const next: GlobalFocusTimerState = {
    title: input.title,
    taskId: input.taskId ?? null,
    today: input.today,
    totalSeconds,
    remainingSeconds: totalSeconds,
    endsAt: Date.now() + totalSeconds * 1000,
    status: 'running',
  };
  persistTimer(next);
}

export function emitStopFocusTimer(): void {
  if (typeof window === 'undefined') return;
  persistTimer(null);
}

function subscribeTimer(listener: () => void) {
  window.addEventListener(TIMER_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(TIMER_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

function readRawSnapshot(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function parseTimer(raw: string | null): GlobalFocusTimerState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as GlobalFocusTimerState;
    if (!parsed || typeof parsed.totalSeconds !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function GlobalFocusTimer() {
  const raw = useSyncExternalStore(subscribeTimer, readRawSnapshot, () => null);
  const timer = parseTimer(raw);
  const [nowMs, setNowMs] = useState<number>(0);
  const [crediting, startCredit] = useTransition();

  const timerStatus = timer?.status;
  const timerEndsAt = timer?.endsAt ?? null;

  useEffect(() => {
    if (timerStatus !== 'running' || !timerEndsAt) return;
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowMs(now);
      if (now >= timerEndsAt) {
        const latest = parseTimer(readRawSnapshot());
        if (latest && latest.status === 'running') {
          persistTimer({
            ...latest,
            remainingSeconds: 0,
            endsAt: null,
            status: 'done',
          });
        }
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [timerStatus, timerEndsAt]);

  if (!timer) return null;

  const liveRemaining =
    timer.status === 'running' && timer.endsAt
      ? nowMs > 0
        ? Math.max(0, Math.ceil((timer.endsAt - nowMs) / 1000))
        : timer.remainingSeconds
      : timer.remainingSeconds;
  const isDone = timer.status === 'done' || liveRemaining === 0;
  const elapsedMinutes = computeElapsedTimerMinutes(timer.totalSeconds, liveRemaining);

  function togglePause(now: number) {
    if (!timer) return;
    if (timer.status === 'running') {
      const left = timer.endsAt
        ? Math.max(0, Math.ceil((timer.endsAt - now) / 1000))
        : timer.remainingSeconds;
      persistTimer({
        ...timer,
        remainingSeconds: left,
        endsAt: null,
        status: left === 0 ? 'done' : 'paused',
      });
    } else if (timer.status === 'paused' && timer.remainingSeconds > 0) {
      persistTimer({
        ...timer,
        endsAt: now + timer.remainingSeconds * 1000,
        status: 'running',
      });
    }
  }

  function closeTimer() {
    persistTimer(null);
  }

  function creditTaskAndBlock(alsoBlock: boolean) {
    if (!timer) return;
    const targetDay = timer.today;
    const targetTaskId = timer.taskId ?? null;
    const minutesToLog = elapsedMinutes;
    startCredit(async () => {
      if (targetTaskId && minutesToLog > 0) {
        const taskRes = await logTaskMinutesAction(targetTaskId, minutesToLog);
        if (!taskRes.ok) {
          emitLifeToast({
            message: taskRes.error ?? 'Не вдалося записати хвилини в задачу',
            tone: 'error',
          });
          return;
        }
        const applied = taskRes.appliedDelta ?? minutesToLog;
        let blockCredited = false;
        let blockFailed = false;
        if (alsoBlock) {
          const blockRes = await logWeeklyRhythmBlockAction(targetDay);
          blockCredited = blockRes.ok;
          blockFailed = !blockRes.ok;
        }
        if (applied === 0) {
          emitLifeToast({
            message: blockCredited
              ? 'Досягнуто ліміт 168 год у задачі; блок ритму зараховано'
              : 'Досягнуто максимум обліку часу задачі (168 год)',
            tone: blockFailed ? 'error' : 'default',
          });
          closeTimer();
          return;
        }
        emitLifeToast({
          message: blockFailed
            ? `Додано +${formatDurationUk(applied)} у задачу, але блок ритму не збережено`
            : `Додано +${formatDurationUk(applied)} у задачу`,
          tone: blockFailed ? 'default' : 'ok',
          undoLabel: 'Скасувати',
          onUndo: async () => {
            await logTaskMinutesAction(targetTaskId, -applied);
            if (blockCredited) {
              await undoWeeklyRhythmBlockAction(targetDay);
            }
          },
        });
        closeTimer();
        return;
      }

      const res = await logWeeklyRhythmBlockAction(targetDay);
      if (res.ok) {
        emitLifeToast({
          message: 'Блок фокусу зараховано в ритм тижня',
          tone: 'ok',
          undoLabel: 'Скасувати',
          onUndo: async () => {
            await undoWeeklyRhythmBlockAction(targetDay);
          },
        });
        closeTimer();
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося зарахувати блок', tone: 'error' });
      }
    });
  }

  return (
    <aside
      aria-label="Активний таймер фокусу"
      className="fixed left-4 bottom-[86px] z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full bg-[#141518] py-2 pr-2.5 pl-3.5 text-[#FCFCFA] shadow-[0_14px_34px_-10px_rgba(20,21,24,0.5)] md:left-[262px] md:bottom-6"
    >
      <Timer
        className={`h-4 w-4 shrink-0 ${isDone ? 'text-[#86EFAC]' : 'text-[#FFDF91]'}`}
        aria-hidden="true"
      />
      <span className="font-mono text-[14px] font-bold tracking-tight tabular-nums">
        {isDone ? 'Готово!' : formatTimerClock(liveRemaining)}
      </span>
      <span className="max-w-[120px] truncate text-[12.5px] text-white/75 sm:max-w-[180px]">
        {timer.title}
      </span>

      {isDone ? (
        <button
          type="button"
          disabled={crediting}
          onClick={() => creditTaskAndBlock(true)}
          className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-[#C9F0C4] px-3 text-[12px] font-semibold text-[#141518] hover:brightness-95 disabled:opacity-50"
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {timer.taskId && elapsedMinutes > 0
            ? `+${formatDurationUk(elapsedMinutes)} у задачу`
            : '+1 блок'}
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={() => togglePause(Date.now())}
            aria-label={timer.status === 'running' ? 'Пауза таймера' : 'Продовжити таймер'}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/14 text-white hover:bg-white/22"
          >
            {timer.status === 'running' ? (
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          {timer.taskId && elapsedMinutes >= 1 ? (
            <button
              type="button"
              disabled={crediting}
              onClick={() => creditTaskAndBlock(false)}
              title="Завершити сесію і зарахувати фактичний час у задачу"
              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-[#C9F0C4] px-2.5 text-[11.5px] font-semibold text-[#141518] hover:brightness-95 disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              +{elapsedMinutes} хв
            </button>
          ) : null}
        </>
      )}

      <button
        type="button"
        onClick={closeTimer}
        aria-label="Скинути таймер"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-white/60 hover:bg-white/12 hover:text-white"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </aside>
  );
}
