'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import { CheckCircle2, Mountain, Play, Target, Zap } from 'lucide-react';
import {
  computeMonolithProgress,
  formatDurationUk,
  inferTaskTier,
  parseDurationInput,
  TASK_TIER_PRESETS,
  type ComplexityTier,
} from '@/lib/life/domain/hierarchy';

export function TierDots({ tier }: { tier: ComplexityTier }) {
  return (
    <span
      className="inline-flex items-center gap-[2.5px]"
      aria-label={`Рівень складності ${tier} з 3`}
      title={`Рівень ${tier} з 3`}
    >
      {[1, 2, 3].map((dot) => (
        <span
          key={dot}
          className={`h-[5px] w-[5px] rounded-full ${
            dot <= tier ? 'bg-[#141518]' : 'bg-black/15'
          }`}
        />
      ))}
    </span>
  );
}

export function TierBadge({ tier }: { tier: ComplexityTier }) {
  if (tier === 1) {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#92400E]">
        <Zap className="h-3 w-3 text-[#D97706]" aria-hidden="true" />
        Швидка
      </span>
    );
  }
  if (tier === 3) {
    return (
      <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[#312E81]">
        <Mountain className="h-3 w-3 text-[#4F46E5]" aria-hidden="true" />
        Моноліт
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">
      <Target className="h-3 w-3" aria-hidden="true" />
      Фокус
    </span>
  );
}

export function TierDurationPicker({
  tier,
  minutes,
  disabled = false,
  compact = false,
  onSelectTier,
  onSelectMinutes,
}: {
  tier: ComplexityTier;
  minutes: number | null;
  disabled?: boolean;
  compact?: boolean;
  onSelectTier: (nextTier: ComplexityTier, recommendedMinutes: number, interruptible: boolean) => void;
  onSelectMinutes: (nextMinutes: number | null, inferredTier?: ComplexityTier) => void;
}) {
  const [customText, setCustomText] = useState('');
  const [customError, setCustomError] = useState(false);
  const customErrorId = useId();
  const presets = TASK_TIER_PRESETS[tier];

  function applyCustom() {
    const trimmed = customText.trim();
    if (!trimmed) {
      setCustomError(false);
      return;
    }
    const parsed = parseDurationInput(trimmed);
    if (parsed === null) {
      setCustomError(true);
      return;
    }
    setCustomError(false);
    setCustomText('');
    const nextTier = inferTaskTier({ estimated_minutes: parsed });
    onSelectMinutes(parsed, nextTier);
  }

  function handleCustomKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      applyCustom();
    }
  }

  const tierButtons: {
    value: ComplexityTier;
    label: string;
    defaultMinutes: number;
    interruptible: boolean;
    icon: React.ReactNode;
  }[] = [
    {
      value: 1,
      label: 'Швидка',
      defaultMinutes: 10,
      interruptible: true,
      icon: <Zap className="h-3 w-3" aria-hidden="true" />,
    },
    {
      value: 2,
      label: 'Фокус',
      defaultMinutes: 45,
      interruptible: false,
      icon: <Target className="h-3 w-3" aria-hidden="true" />,
    },
    {
      value: 3,
      label: 'Моноліт',
      defaultMinutes: 240,
      interruptible: false,
      icon: <Mountain className="h-3 w-3" aria-hidden="true" />,
    },
  ];

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div className="flex flex-wrap items-center gap-1.5">
        {tierButtons.map((btn) => {
          const active = tier === btn.value;
          return (
            <button
              key={btn.value}
              type="button"
              disabled={disabled}
              onClick={() => onSelectTier(btn.value, btn.defaultMinutes, btn.interruptible)}
              className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[12px] font-semibold transition-colors ${
                active
                  ? btn.value === 1
                    ? 'bg-[#FFDF91] text-[#141518]'
                    : btn.value === 3
                      ? 'bg-[#1E1B4B] text-[#FCFCFA]'
                      : 'bg-[#141518] text-[#FCFCFA]'
                  : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
              }`}
            >
              {btn.icon}
              {btn.label}
            </button>
          );
        })}

        <span className="mx-0.5 hidden h-4 w-px shrink-0 bg-[var(--life-separator)] sm:inline-block" aria-hidden="true" />

        {presets.map((mins) => {
          const active = minutes === mins;
          return (
            <button
              key={mins}
              type="button"
              disabled={disabled}
              onClick={() => onSelectMinutes(active ? null : mins)}
              className={`min-h-8 shrink-0 rounded-full px-2.5 text-[12px] font-medium tabular-nums transition-colors ${
                active
                  ? 'bg-[#141518] text-[#FCFCFA]'
                  : 'bg-white text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-black/[0.04]'
              }`}
            >
              {formatDurationUk(mins)}
            </button>
          );
        })}

        <div className="inline-flex shrink-0 items-center gap-1">
          <input
            type="text"
            value={customText}
            disabled={disabled}
            onChange={(e) => {
              setCustomText(e.target.value);
              if (customError) setCustomError(false);
            }}
            onBlur={applyCustom}
            onKeyDown={handleCustomKeyDown}
            aria-label="Своя тривалість (наприклад 4г або 90хв)"
            aria-invalid={customError || undefined}
            aria-describedby={customError ? customErrorId : undefined}
            placeholder={
              minutes && !presets.includes(minutes)
                ? formatDurationUk(minutes)
                : tier === 3
                  ? '4г / 2.5г'
                  : 'Свій час'
            }
            className={`min-h-8 w-[84px] rounded-full bg-white px-2.5 text-[12px] font-medium text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none ${
              customError
                ? 'ring-2 ring-[var(--life-error)]'
                : 'shadow-[0_0_0_1px_rgba(20,21,24,0.08)] focus:ring-2 focus:ring-[#141518]/20'
            }`}
          />
        </div>
      </div>
      {customError ? (
        <p id={customErrorId} role="alert" className="text-[11.5px] font-medium text-[var(--life-error)]">
          Формат: 4г, 1.5 год, 1г 30хв, 90хв або число 1..1440 хв
        </p>
      ) : null}
    </div>
  );
}

export function MonolithProgressStrip({
  loggedMinutes,
  estimatedMinutes,
  status,
  disabled = false,
  compact = false,
  onLogDelta,
  onStartTimer,
  onComplete,
}: {
  loggedMinutes: number;
  estimatedMinutes: number | null | undefined;
  status: string;
  disabled?: boolean;
  compact?: boolean;
  onLogDelta: (deltaMinutes: number) => void;
  onStartTimer?: (minutes: number) => void;
  onComplete?: () => void;
}) {
  const progress = computeMonolithProgress(loggedMinutes, estimatedMinutes);
  const remaining = Math.max(15, progress.estimated - progress.logged);
  const suggestedSlot = Math.min(60, remaining);

  return (
    <div
      className={
        compact
          ? 'mt-2 space-y-1.5 rounded-[12px] bg-[var(--life-surface-subtle)] px-2.5 py-2'
          : 'space-y-2.5 rounded-[18px] bg-[#EEF0FF] p-3.5'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[#1E1B4B] tabular-nums">
          <Mountain className="h-3.5 w-3.5 text-[#4F46E5]" aria-hidden="true" />
          {progress.estimated > 0
            ? `${formatDurationUk(progress.logged)} / ${formatDurationUk(progress.estimated)} · ${progress.pct}%`
            : `Відпрацьовано ${formatDurationUk(progress.logged)}`}
        </span>

        {status === 'todo' && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              disabled={disabled}
              onClick={() => onLogDelta(30)}
              className="min-h-7 rounded-full bg-white px-2.5 text-[11.5px] font-semibold text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-[#141518] hover:text-white disabled:opacity-45"
            >
              +30 хв
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onLogDelta(60)}
              className="min-h-7 rounded-full bg-white px-2.5 text-[11.5px] font-semibold text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-[#141518] hover:text-white disabled:opacity-45"
            >
              +1 год
            </button>
            {onStartTimer ? (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onStartTimer(suggestedSlot)}
                className="inline-flex min-h-7 items-center gap-1 rounded-full bg-[#1E1B4B] px-2.5 text-[11.5px] font-semibold text-[#FCFCFA] hover:opacity-90 disabled:opacity-45"
              >
                <Play className="h-3 w-3" aria-hidden="true" />
                {suggestedSlot} хв
              </button>
            ) : null}
          </div>
        )}
      </div>

      {progress.estimated > 0 && (
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
          <div
            className="h-full rounded-full bg-[#4F46E5] transition-all duration-300"
            style={{ width: `${progress.pct}%` }}
          />
        </div>
      )}

      {status === 'todo' && progress.readyToComplete && onComplete ? (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11.5px] font-medium text-[#14532D]">
            Оцінку часу досягнуто — можна закривати
          </span>
          <button
            type="button"
            disabled={disabled}
            onClick={onComplete}
            className="inline-flex min-h-7 items-center gap-1 rounded-full bg-[#C9F0C4] px-3 text-[11.5px] font-semibold text-[#141518] hover:brightness-95"
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-[#0A7A53]" aria-hidden="true" />
            Завершити задачу?
          </button>
        </div>
      ) : null}
    </div>
  );
}
