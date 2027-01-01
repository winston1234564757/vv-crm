'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import { BatteryLow, Check, ChevronDown, Coffee, Mountain, Sun, Zap } from 'lucide-react';
import { setTodayModeAction } from '@/app/life/(app)/actions';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import { OS_MODE_META, OS_MODE_ORDER } from '@/lib/life/domain/hierarchy';
import { DrawerSheet } from './ui/DrawerSheet';
import { emitLifeToast } from './ui/LifeToast';

type LifeModeContextValue = {
  mode: DayFocusMode;
  pending: boolean;
  setMode: (next: DayFocusMode) => void;
};

const LifeModeContext = createContext<LifeModeContextValue>({
  mode: 'steady',
  pending: false,
  setMode: () => {},
});

export function useLifeMode(): LifeModeContextValue {
  return useContext(LifeModeContext);
}

export function ModeIcon({
  mode,
  className = 'h-4 w-4',
}: {
  mode: DayFocusMode;
  className?: string;
}) {
  switch (mode) {
    case 'shop':
      return <Zap className={className} aria-hidden="true" />;
    case 'deep':
      return <Mountain className={className} aria-hidden="true" />;
    case 'heavy_shift':
      return <BatteryLow className={className} aria-hidden="true" />;
    case 'rest':
      return <Coffee className={className} aria-hidden="true" />;
    case 'steady':
    default:
      return <Sun className={className} aria-hidden="true" />;
  }
}

export function LifeModeProvider({
  initialMode,
  today,
  children,
}: {
  initialMode: DayFocusMode;
  today: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const seqRef = useRef(0);
  const [override, setOverride] = useState<{
    seq: number;
    base: DayFocusMode;
    value: DayFocusMode;
    settled: boolean;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const mode: DayFocusMode =
    override && (!override.settled || override.base === initialMode)
      ? override.value
      : initialMode;

  const setMode = useCallback(
    (next: DayFocusMode) => {
      if (next === mode) return;
      const seq = seqRef.current + 1;
      seqRef.current = seq;
      setOverride({ seq, base: initialMode, value: next, settled: false });

      startTransition(async () => {
        const res = await setTodayModeAction(next, today);
        if (seq !== seqRef.current) return;
        if (!res.ok) {
          setOverride((prev) => (prev?.seq === seq ? null : prev));
          emitLifeToast({
            message: res.error ?? 'Не вдалося перемкнути режим Life OS',
            tone: 'error',
          });
          return;
        }
        setOverride((prev) => (prev?.seq === seq ? { ...prev, settled: true } : prev));
        emitLifeToast({
          message: `Режим OS: ${OS_MODE_META[next].label}`,
          tone: 'default',
        });
        router.refresh();
      });
    },
    [initialMode, mode, today, router],
  );

  return (
    <LifeModeContext.Provider value={{ mode, pending, setMode }}>
      {children}
    </LifeModeContext.Provider>
  );
}

export function GlobalModeSwitcher({ variant }: { variant: 'sidebar' | 'mobile' }) {
  const { mode, pending, setMode } = useLifeMode();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = OS_MODE_META[mode];

  useEffect(() => {
    if (!open || variant !== 'sidebar') return;
    function onPointerDown(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, variant]);

  function pick(next: DayFocusMode) {
    setOpen(false);
    setMode(next);
  }

  if (variant === 'mobile') {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Режим Life OS: ${current.label}. Натисни, щоб змінити`}
          className="inline-flex min-h-9 max-w-[168px] items-center gap-1.5 rounded-full bg-white px-3 text-[12.5px] font-semibold text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06),0_1px_2px_rgba(20,21,24,0.04)] transition-colors hover:bg-[var(--life-surface-hover)]"
        >
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: current.accentDot }}
          />
          <span className="truncate">{current.shortLabel}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--life-text-muted)]" aria-hidden="true" />
        </button>

        <DrawerSheet
          open={open}
          onClose={() => setOpen(false)}
          title="Режим Life OS"
          subtitle="Перемикає фокус, задачі, шаблони та рівень звичок по всій системі"
        >
          <div className="space-y-2">
            {OS_MODE_ORDER.map((itemMode) => {
              const meta = OS_MODE_META[itemMode];
              const active = itemMode === mode;
              return (
                <button
                  key={itemMode}
                  type="button"
                  disabled={pending}
                  onClick={() => pick(itemMode)}
                  className={`flex min-h-14 w-full items-start justify-between gap-3 rounded-2xl px-4 py-3 text-left transition-colors ${
                    active
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-black/[0.06]'
                  }`}
                >
                  <span className="flex min-w-0 items-start gap-3">
                    <span
                      className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full"
                      style={{
                        backgroundColor: active ? 'rgba(255,255,255,0.14)' : meta.accentBg,
                        color: active ? '#FCFCFA' : meta.accentText,
                      }}
                    >
                      <ModeIcon mode={itemMode} className="h-4 w-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold leading-tight">
                        {meta.label}
                      </span>
                      <span
                        className={`mt-0.5 block text-[12px] leading-snug ${
                          active ? 'text-white/75' : 'text-[var(--life-text-muted)]'
                        }`}
                      >
                        {meta.description}
                      </span>
                    </span>
                  </span>
                  {active ? (
                    <Check className="mt-1 h-4 w-4 shrink-0 text-[#86EFAC]" aria-hidden="true" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </DrawerSheet>
      </>
    );
  }

  return (
    <div ref={menuRef} className="relative mt-2.5">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Режим Life OS: ${current.label}`}
        className="flex min-h-10 w-full items-center justify-between gap-2 rounded-full bg-white px-3.5 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06),0_1px_3px_rgba(20,21,24,0.03)] transition-colors hover:bg-[var(--life-surface-hover)]"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: current.accentDot }}
          />
          <span className="truncate font-semibold">{current.label}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--life-text-muted)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Вибір режиму Life OS"
          className="absolute top-full left-0 z-30 mt-2 w-[264px] space-y-1 rounded-[20px] bg-white p-2 shadow-[0_0_0_1px_rgba(20,21,24,0.06),0_16px_40px_-12px_rgba(20,21,24,0.22)]"
        >
          <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold text-[var(--life-text-subtle)]">
            Режим усієї Life OS
          </div>
          {OS_MODE_ORDER.map((itemMode) => {
            const meta = OS_MODE_META[itemMode];
            const active = itemMode === mode;
            return (
              <button
                key={itemMode}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                disabled={pending}
                onClick={() => pick(itemMode)}
                className={`flex w-full items-start justify-between gap-2.5 rounded-2xl px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'bg-[#141518] text-[#FCFCFA]'
                    : 'text-[#141518] hover:bg-black/[0.045]'
                }`}
              >
                <span className="flex min-w-0 items-start gap-2.5">
                  <span
                    className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full"
                    style={{
                      backgroundColor: active ? 'rgba(255,255,255,0.14)' : meta.accentBg,
                      color: active ? '#FCFCFA' : meta.accentText,
                    }}
                  >
                    <ModeIcon mode={itemMode} className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold leading-tight">
                      {meta.label}
                    </span>
                    <span
                      className={`mt-0.5 block text-[11px] leading-snug ${
                        active ? 'text-white/75' : 'text-[var(--life-text-muted)]'
                      }`}
                    >
                      {meta.description}
                    </span>
                  </span>
                </span>
                {active ? (
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#86EFAC]" aria-hidden="true" />
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
