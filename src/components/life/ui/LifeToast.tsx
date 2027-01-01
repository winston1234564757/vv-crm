'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, RotateCcw, X, AlertCircle } from 'lucide-react';

export type LifeToastPayload = {
  id?: string;
  message: string;
  tone?: 'default' | 'ok' | 'error';
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
  durationMs?: number;
};

type ToastItem = Required<Pick<LifeToastPayload, 'id' | 'message' | 'tone'>> & {
  undoLabel?: string;
  onUndo?: () => void | Promise<void>;
};

const TOAST_EVENT = 'life:toast:emit';

export function emitLifeToast(payload: LifeToastPayload): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<LifeToastPayload>(TOAST_EVENT, { detail: payload }));
}

export function LifeToastHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [undoBusyId, setUndoBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timers = new Map<string, number>();

    function dismiss(id: string) {
      const existing = timers.get(id);
      if (existing) {
        window.clearTimeout(existing);
        timers.delete(id);
      }
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }

    function onEmit(event: Event) {
      const detail = (event as CustomEvent<LifeToastPayload>).detail;
      if (!detail?.message) return;
      const id = detail.id ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = {
        id,
        message: detail.message,
        tone: detail.tone ?? 'default',
        undoLabel: detail.undoLabel,
        onUndo: detail.onUndo,
      };
      setToasts((prev) => [...prev.slice(-2), item]);
      const duration = detail.durationMs ?? (detail.onUndo ? 6000 : 4000);
      const timer = window.setTimeout(() => dismiss(id), duration);
      timers.set(id, timer);
    }

    window.addEventListener(TOAST_EVENT, onEmit);
    return () => {
      window.removeEventListener(TOAST_EVENT, onEmit);
      for (const timer of timers.values()) window.clearTimeout(timer);
      timers.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-[86px] z-50 flex flex-col items-center gap-2 md:inset-x-auto md:right-6 md:bottom-6 md:items-end"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'error' ? 'alert' : 'status'}
          className={`pointer-events-auto flex max-w-[420px] items-center gap-2.5 rounded-full px-4 py-2.5 text-[13.5px] font-medium shadow-[0_14px_34px_-10px_rgba(20,21,24,0.45)] ${
            toast.tone === 'error'
              ? 'bg-[#B62539] text-white'
              : 'bg-[#141518] text-[#FCFCFA]'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 shrink-0 text-white/90" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#86EFAC]" aria-hidden="true" />
          )}
          <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
          {toast.onUndo ? (
            <button
              type="button"
              disabled={undoBusyId === toast.id}
              onClick={async () => {
                setUndoBusyId(toast.id);
                try {
                  await toast.onUndo?.();
                } finally {
                  setUndoBusyId(null);
                  setToasts((prev) => prev.filter((item) => item.id !== toast.id));
                }
              }}
              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-white/16 px-3 text-[12px] font-semibold text-white transition-colors hover:bg-white/25 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              {toast.undoLabel ?? 'Скасувати'}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Закрити сповіщення"
            onClick={() => setToasts((prev) => prev.filter((item) => item.id !== toast.id))}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/65 hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
