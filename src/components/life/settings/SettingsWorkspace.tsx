'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Check,
  Clock,
  Play,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  createDayRuleAction,
  deleteDayRuleAction,
  seedStarterDayRulesAction,
  toggleDayRuleAction,
  updateSettingsAndRhythmAction,
} from '@/app/life/(app)/settings/actions';
import { EmptyState } from '@/components/life/ui/EmptyState';
import ui from '@/components/life/ui/ui.module.css';
import {
  getAndroidBridge,
  useAndroidHealthSynced,
  useIsAndroidApp,
  type AndroidHealthSyncedDetail,
} from '@/lib/life/android-bridge';
import { formatSleepUk } from '@/lib/life/domain/areas';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import {
  DAY_RULE_TRIGGER_LABELS,
  evaluateDayRules,
  type DayRuleRow,
  type DayRuleSimContext,
  type DayRuleTrigger,
} from '@/lib/life/domain/day-rules';
import { OS_MODE_META, OS_MODE_ORDER } from '@/lib/life/domain/hierarchy';

const TIMEZONE_OPTIONS = [
  { value: 'Europe/Kyiv', label: 'Київ (Europe/Kyiv)' },
  { value: 'Europe/Warsaw', label: 'Варшава (Europe/Warsaw)' },
  { value: 'Europe/Prague', label: 'Прага (Europe/Prague)' },
  { value: 'Europe/Berlin', label: 'Берлін (Europe/Berlin)' },
  { value: 'Europe/London', label: 'Лондон (Europe/London)' },
  { value: 'UTC', label: 'UTC' },
] as const;

const TRIGGER_KEYS: readonly DayRuleTrigger[] = ['morning', 'workday', 'weekend', 'evening'];
const HABIT_TIER_LABELS: Record<1 | 2 | 3, string> = {
  1: 'Міні',
  2: 'Норма',
  3: 'Макс',
};

type RuleErrorField = 'title' | 'sleep' | 'overdue' | 'money' | 'priority' | 'general';
type SettingsErrorField = 'timezone' | 'blocks' | 'minutes' | 'general';

function formatRuleConditionSummary(rule: DayRuleRow): string[] {
  const chips: string[] = [];
  const c = rule.conditions;
  if (c.sleepUnderMinutes != null) {
    const hrs = +(c.sleepUnderMinutes / 60).toFixed(1);
    chips.push(`Сон < ${hrs} год`);
  }
  if (c.overdueTasksGte != null) {
    chips.push(`Прострочених ≥ ${c.overdueTasksGte}`);
  }
  if (c.freeMoneyUnderMinor != null) {
    const uah = Math.round(c.freeMoneyUnderMinor / 100);
    chips.push(`Вільних < ${uah} ₴`);
  }
  if (c.heavyShift === true) chips.push('Важка зміна');
  if (c.heavyShift === false) chips.push('Спокійна зміна');
  return chips;
}

export function SettingsWorkspace({
  email,
  todayLabel,
  initialTimezone,
  initialWeekStartsOn,
  initialRhythmBlocks,
  initialRhythmMinutes,
  initialRules,
  healthSyncInfo,
}: {
  email: string;
  todayLabel: string;
  initialTimezone: string;
  initialWeekStartsOn: 1 | 7;
  initialRhythmBlocks: number;
  initialRhythmMinutes: number;
  initialRules: readonly DayRuleRow[];
  healthSyncInfo: {
    synced: boolean;
    lastDay: string | null;
    lastSteps: number | null;
    lastSleepMinutes: number | null;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // General settings & weekly rhythm (derived from server props without effect sync)
  const settingsServerKey = `${initialTimezone}|${initialWeekStartsOn}|${initialRhythmBlocks}|${initialRhythmMinutes}`;
  const [settingsDraft, setSettingsDraft] = useState<{
    key: string;
    timezone: string;
    weekStartsOn: 1 | 7;
    rhythmBlocks: string;
    rhythmMinutes: string;
  } | null>(null);
  const currentSettings =
    settingsDraft && settingsDraft.key === settingsServerKey
      ? settingsDraft
      : {
          key: settingsServerKey,
          timezone: initialTimezone,
          weekStartsOn: initialWeekStartsOn,
          rhythmBlocks: String(initialRhythmBlocks),
          rhythmMinutes: String(initialRhythmMinutes),
        };
  const { timezone, weekStartsOn, rhythmBlocks, rhythmMinutes } = currentSettings;
  const patchSettingsDraft = (
    patch: Partial<Pick<typeof currentSettings, 'timezone' | 'weekStartsOn' | 'rhythmBlocks' | 'rhythmMinutes'>>,
  ) => {
    setSettingsDraft({ ...currentSettings, key: settingsServerKey, ...patch });
  };
  const [settingsError, setSettingsError] = useState<{
    field: SettingsErrorField;
    message: string;
  } | null>(null);

  // Day rules visual builder state
  const [builderOpen, setBuilderOpen] = useState(initialRules.length === 0);
  const [ruleTitle, setRuleTitle] = useState('');
  const [rulePriority, setRulePriority] = useState(String(initialRules.length + 1));
  const [ruleTrigger, setRuleTrigger] = useState<DayRuleTrigger>('morning');
  const [useSleepCond, setUseSleepCond] = useState(true);
  const [sleepUnderHours, setSleepUnderHours] = useState('6');
  const [useOverdueCond, setUseOverdueCond] = useState(false);
  const [overdueGte, setOverdueGte] = useState('5');
  const [useFreeMoneyCond, setUseFreeMoneyCond] = useState(false);
  const [freeMoneyUnderUah, setFreeMoneyUnderUah] = useState('2000');
  const [heavyShiftFilter, setHeavyShiftFilter] = useState<'any' | 'yes' | 'no'>('any');
  const [recommendMode, setRecommendMode] = useState<DayFocusMode>('heavy_shift');
  const [habitTier, setHabitTier] = useState<1 | 2 | 3>(1);
  const [ruleMessage, setRuleMessage] = useState('');
  const [ruleError, setRuleError] = useState<{
    field: RuleErrorField;
    message: string;
  } | null>(null);
  const [confirmDeleteRuleId, setConfirmDeleteRuleId] = useState<string | null>(null);

  // Live Rule Simulator state
  const [simCtx, setSimCtx] = useState<DayRuleSimContext>({
    trigger: 'morning',
    sleepMinutes: 330,
    overdueTasks: 2,
    freeMoneyMinor: 500_000,
    heavyShift: false,
  });

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const isAndroidApp = useIsAndroidApp();
  const [syncingAndroid, setSyncingAndroid] = useState(false);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const handleAndroidSynced = useCallback(
    (detail: AndroidHealthSyncedDetail) => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      setSyncingAndroid(false);
      if (detail.ok) {
        setBannerError(null);
        setSavedToast(detail.message || 'Mi Fitness синхронізовано');
        router.refresh();
      } else if (detail.message) {
        setSavedToast(null);
        setBannerError(detail.message);
      }
    },
    [router],
  );
  useAndroidHealthSynced(handleAndroidSynced);

  const triggerAndroidSync = () => {
    const bridge = getAndroidBridge();
    if (!bridge?.syncHealthNow) return;
    setSyncingAndroid(true);
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      setSyncingAndroid(false);
      syncTimerRef.current = null;
    }, 25000);
    bridge.syncHealthNow();
  };

  const timezoneChoices = useMemo(() => {
    const base = [...TIMEZONE_OPTIONS] as { value: string; label: string }[];
    const seen = new Set(base.map((o) => o.value));
    for (const tz of [initialTimezone, timezone]) {
      if (tz && !seen.has(tz)) {
        base.unshift({ value: tz, label: tz });
        seen.add(tz);
      }
    }
    return base;
  }, [initialTimezone, timezone]);

  const weeklyHoursPreview = useMemo(() => {
    const b = Number(rhythmBlocks);
    const m = Number(rhythmMinutes);
    if (!Number.isFinite(b) || !Number.isFinite(m) || b <= 0 || m <= 0) return '—';
    return `${((b * m) / 60).toFixed(1)} год/тиж`;
  }, [rhythmBlocks, rhythmMinutes]);

  const simResult = useMemo(
    () => evaluateDayRules(initialRules, simCtx),
    [initialRules, simCtx],
  );

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedToast(null);
    if (!timezone.trim()) {
      setSettingsError({ field: 'timezone', message: 'Обери часовий пояс.' });
      return;
    }
    const blocksTrim = rhythmBlocks.trim();
    const blocks = blocksTrim === '' ? Number.NaN : Number(blocksTrim);
    if (!Number.isInteger(blocks) || blocks < 1 || blocks > 14) {
      setSettingsError({
        field: 'blocks',
        message: 'Кількість стратегічних блоків має бути цілим числом від 1 до 14.',
      });
      return;
    }
    const minutesTrim = rhythmMinutes.trim();
    const minutes = minutesTrim === '' ? Number.NaN : Number(minutesTrim);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 180 || minutes % 5 !== 0) {
      setSettingsError({
        field: 'minutes',
        message: 'Тривалість блоку має бути від 5 до 180 хвилин із кроком 5 хв.',
      });
      return;
    }
    setSettingsError(null);
    setBannerError(null);
    startTransition(async () => {
      const res = await updateSettingsAndRhythmAction({
        timezone,
        week_starts_on: weekStartsOn,
        rhythmBlocks: blocks,
        rhythmMinutes: minutes,
      });
      if (!res.ok) {
        setSettingsError({
          field: 'general',
          message: res.error ?? 'Не вдалося зберегти налаштування',
        });
        return;
      }
      setSavedToast('Налаштування та тижневий ритм збережено');
      router.refresh();
    });
  };

  const handleSeedStarters = () => {
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await seedStarterDayRulesAction();
      if (!res.ok) {
        setBannerError(res.error ?? 'Не вдалося завантажити стартові правила');
        return;
      }
      setSavedToast(
        res.addedCount && res.addedCount > 0
          ? `Додано стартових правил: ${res.addedCount}`
          : 'Усі стартові правила вже активні',
      );
      setBuilderOpen(false);
      router.refresh();
    });
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedToast(null);
    const cleanTitle = ruleTitle.trim();
    if (!cleanTitle) {
      setRuleError({ field: 'title', message: 'Вкажи зрозумілу назву правила' });
      return;
    }

    const sleepTrim = sleepUnderHours.trim().replace(',', '.');
    const sleepHrs = sleepTrim === '' ? Number.NaN : Number(sleepTrim);
    if (useSleepCond && (!Number.isFinite(sleepHrs) || sleepHrs < 1 || sleepHrs > 15)) {
      setRuleError({ field: 'sleep', message: 'Поріг сну має бути від 1 до 15 годин' });
      return;
    }

    const overdueTrim = overdueGte.trim();
    const overdueVal = overdueTrim === '' ? Number.NaN : Number(overdueTrim);
    if (useOverdueCond && (!Number.isInteger(overdueVal) || overdueVal < 1 || overdueVal > 200)) {
      setRuleError({
        field: 'overdue',
        message: 'Поріг прострочених задач має бути цілим числом від 1 до 200',
      });
      return;
    }

    const moneyTrim = freeMoneyUnderUah.trim().replace(',', '.');
    const moneyUah = moneyTrim === '' ? Number.NaN : Number(moneyTrim);
    if (useFreeMoneyCond && (!Number.isFinite(moneyUah) || moneyUah < 0 || moneyUah > 10_000_000)) {
      setRuleError({
        field: 'money',
        message: 'Вкажи невід’ємний поріг вільних грошей у гривнях',
      });
      return;
    }

    const prioTrim = rulePriority.trim();
    const parsedPrio = prioTrim === '' ? 10 : Number(prioTrim);
    if (!Number.isInteger(parsedPrio) || parsedPrio < 0 || parsedPrio > 999) {
      setRuleError({
        field: 'priority',
        message: 'Пріоритет має бути цілим числом від 0 до 999',
      });
      return;
    }

    setRuleError(null);
    setBannerError(null);
    startTransition(async () => {
      const res = await createDayRuleAction({
        title: cleanTitle,
        priority: parsedPrio,
        conditions: {
          trigger: ruleTrigger,
          sleepUnderMinutes: useSleepCond ? Math.round(sleepHrs * 60) : null,
          overdueTasksGte: useOverdueCond ? overdueVal : null,
          freeMoneyUnderMinor: useFreeMoneyCond ? Math.round(moneyUah * 100) : null,
          heavyShift:
            heavyShiftFilter === 'any' ? undefined : heavyShiftFilter === 'yes',
        },
        action: {
          recommendMode,
          habitTier,
          message: ruleMessage.trim(),
        },
      });
      if (!res.ok) {
        setRuleError({
          field: 'general',
          message: res.error ?? 'Не вдалося створити правило',
        });
        return;
      }
      setRuleTitle('');
      setRuleMessage('');
      setRulePriority(String(initialRules.length + 2));
      setBuilderOpen(false);
      setSavedToast('Правило дня створено');
      router.refresh();
    });
  };

  const handleToggleRule = (id: string, nextEnabled: boolean) => {
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await toggleDayRuleAction(id, nextEnabled);
      if (!res.ok) {
        setBannerError(res.error ?? 'Не вдалося змінити стан правила');
        return;
      }
      setSavedToast(nextEnabled ? 'Правило увімкнено' : 'Правило призупинено');
      router.refresh();
    });
  };

  const handleDeleteRule = (id: string) => {
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await deleteDayRuleAction(id);
      if (!res.ok) {
        setBannerError(res.error ?? 'Не вдалося видалити правило');
        return;
      }
      setConfirmDeleteRuleId(null);
      setSavedToast('Правило видалено');
      router.refresh();
    });
  };

  return (
    <div data-life-area="settings" className="mx-auto max-w-6xl space-y-6 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
            Налаштування
          </h1>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Часовий пояс, ритм тижня, адаптивні правила дня та підключені сервіси.
          </p>
        </div>
        <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-medium text-[#5A5F68] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] tabular-nums">
          <Clock className="h-3.5 w-3.5 text-[#141518]" aria-hidden="true" />
          Сьогодні: {todayLabel}
        </span>
      </header>

      {bannerError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-[16px] bg-[#FEE2E2] px-4 py-2 text-[13px] font-medium text-[#B62539]"
        >
          <span>{bannerError}</span>
          <button
            type="button"
            onClick={() => setBannerError(null)}
            aria-label="Закрити помилку"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {savedToast && !bannerError && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center justify-between gap-3 rounded-[16px] bg-[#C9F0C4] px-4 py-1.5 text-[13px] font-medium text-[#141518]"
        >
          <span>{savedToast}</span>
          <button
            type="button"
            onClick={() => setSavedToast(null)}
            aria-label="Приховати сповіщення"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Top Bento: Core Settings & Rhythm + Integrations & Account */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <form
          onSubmit={handleSaveSettings}
          noValidate
          className={`${ui.studioTile} space-y-5 lg:col-span-7`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
                <SlidersHorizontal className="h-4.5 w-4.5 text-[#1646CB]" aria-hidden="true" />
                Основне й тижневий ритм
              </h2>
              <p className="text-[12.5px] text-[var(--life-text-muted)]">
                Визначає, як рахуються дні, теплова карта прогресу та твій цільовий тижневий фокус.
              </p>
            </div>
            <span className="rounded-full bg-[#F5F5F3] px-3 py-1 text-[12px] font-semibold text-[#141518] tabular-nums">
              {weeklyHoursPreview}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="life-set-tz" className="text-[12.5px] font-medium text-[#5A5F68]">
                Часовий пояс
              </label>
              <select
                id="life-set-tz"
                value={timezone}
                onChange={(e) => {
                  patchSettingsDraft({ timezone: e.target.value });
                  if (settingsError?.field === 'timezone') setSettingsError(null);
                }}
                aria-invalid={settingsError?.field === 'timezone' ? 'true' : undefined}
                aria-describedby={settingsError ? 'life-settings-error' : undefined}
                className="min-h-10 w-full rounded-[12px] bg-[#F5F5F3] px-3 text-[13.5px] font-medium text-[#141518] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              >
                {timezoneChoices.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[12.5px] font-medium text-[#5A5F68]">
                Тиждень починається з
              </span>
              <div
                role="group"
                aria-label="Початок тижня"
                className="grid grid-cols-2 gap-1.5 rounded-[12px] bg-[#F5F5F3] p-1"
              >
                {([
                  [1, 'Понеділка'],
                  [7, 'Неділі'],
                ] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    aria-pressed={weekStartsOn === val}
                    onClick={() => patchSettingsDraft({ weekStartsOn: val })}
                    className={`min-h-9 rounded-[9px] text-[13px] font-medium transition-colors ${
                      weekStartsOn === val
                        ? 'bg-white text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.08)]'
                        : 'text-[#5A5F68] hover:text-[#141518]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="life-set-blocks" className="text-[12.5px] font-medium text-[#5A5F68]">
                Стратегічних блоків на тиждень (1–14)
              </label>
              <input
                id="life-set-blocks"
                type="number"
                inputMode="numeric"
                min={1}
                max={14}
                value={rhythmBlocks}
                onChange={(e) => {
                  patchSettingsDraft({ rhythmBlocks: e.target.value });
                  if (settingsError) setSettingsError(null);
                }}
                aria-invalid={settingsError?.field === 'blocks' ? 'true' : undefined}
                aria-describedby={settingsError ? 'life-settings-error' : undefined}
                className="min-h-10 w-full rounded-[12px] bg-[#F5F5F3] px-3.5 text-[14px] font-semibold text-[#141518] tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="life-set-mins" className="text-[12.5px] font-medium text-[#5A5F68]">
                Тривалість блоку, хв (5–180, крок 5)
              </label>
              <input
                id="life-set-mins"
                type="number"
                inputMode="numeric"
                min={5}
                max={180}
                step={5}
                value={rhythmMinutes}
                onChange={(e) => {
                  patchSettingsDraft({ rhythmMinutes: e.target.value });
                  if (settingsError) setSettingsError(null);
                }}
                aria-invalid={settingsError?.field === 'minutes' ? 'true' : undefined}
                aria-describedby={settingsError ? 'life-settings-error' : undefined}
                className="min-h-10 w-full rounded-[12px] bg-[#F5F5F3] px-3.5 text-[14px] font-semibold text-[#141518] tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
            </div>
          </div>

          {settingsError && (
            <p id="life-settings-error" role="alert" className="text-[12.5px] font-medium text-[#B62539]">
              {settingsError.message}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-[12px] text-[var(--life-text-subtle)]">
              Зберігається одразу в профілі та плані тижня.
            </p>
            <button
              type="submit"
              disabled={isPending}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#141518] px-5 text-[13.5px] font-semibold text-[#FCFCFA] hover:opacity-90 disabled:opacity-50"
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              Зберегти налаштування
            </button>
          </div>
        </form>

        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* Mi Fitness / Health Connect Sync Status */}
          <section
            className={
              healthSyncInfo.synced
                ? 'rounded-[22px] p-5 space-y-3'
                : `${ui.studioTile} space-y-3`
            }
            style={healthSyncInfo.synced ? { backgroundColor: '#C9F0C4' } : undefined}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-0.5">
                <h2 className="flex items-center gap-2 text-[15.5px] font-semibold text-[#141518]">
                  <Activity className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
                  Mi Fitness · Health Connect
                </h2>
                <p
                  className="text-[12.5px]"
                  style={{ color: healthSyncInfo.synced ? '#2B4A2D' : 'var(--life-text-muted)' }}
                >
                  {healthSyncInfo.synced && healthSyncInfo.lastDay
                    ? `Остання синхронізація: ${healthSyncInfo.lastDay.split('-').reverse().join('.')}`
                    : 'Автоімпорт сну й кроків через Android APK → Health Connect.'}
                </p>
              </div>
              <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11.5px] font-semibold text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)]">
                {healthSyncInfo.synced ? 'Підключено' : 'Готово до синку'}
              </span>
            </div>

            {healthSyncInfo.synced && (healthSyncInfo.lastSteps != null || healthSyncInfo.lastSleepMinutes != null) && (
              <p className="text-[12.5px] font-medium text-[#141518] tabular-nums">
                {healthSyncInfo.lastSteps != null ? `${healthSyncInfo.lastSteps.toLocaleString('uk-UA')} кроків` : ''}
                {healthSyncInfo.lastSteps != null && healthSyncInfo.lastSleepMinutes != null ? ' · ' : ''}
                {healthSyncInfo.lastSleepMinutes != null
                  ? `Сон ${formatSleepUk(healthSyncInfo.lastSleepMinutes)}`
                  : ''}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {isAndroidApp && (
                <button
                  type="button"
                  disabled={syncingAndroid}
                  onClick={triggerAndroidSync}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.08)] hover:bg-white/90 disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncingAndroid ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {syncingAndroid ? 'Синхронізація…' : 'Синхронізувати Mi Fitness'}
                </button>
              )}
              <Link
                href="/life/areas?area=health"
                className="inline-flex min-h-9 items-center rounded-full bg-white/90 px-3.5 text-[12.5px] font-semibold text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-white"
              >
                Сфера «Здоров’я» →
              </Link>
              {isAndroidApp ? (
                <button
                  type="button"
                  onClick={() => getAndroidBridge()?.openNativeControls?.()}
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white/75 px-3.5 text-[12.5px] font-medium text-[#141518] hover:bg-white"
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  Біометрія й віджети
                </button>
              ) : (
                <Link
                  href="/life-app"
                  className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white/70 px-3.5 text-[12.5px] font-medium text-[#141518] hover:bg-white"
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  Android APK
                </Link>
              )}
            </div>
          </section>

          {/* Account & Quick Tools */}
          <section className={`${ui.studioTile} space-y-3`}>
            <h2 className="text-[15.5px] font-semibold text-[#141518]">Акаунт і швидкі переходи</h2>
            <dl className="divide-y divide-[var(--life-separator)] text-[13px]">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[var(--life-text-muted)]">Email</dt>
                <dd className="min-w-0 truncate font-medium text-[#141518]">{email}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-[var(--life-text-muted)]">Синхронізація здоров’я</dt>
                <dd className="font-medium text-[#141518]">
                  {healthSyncInfo.synced
                    ? 'Mi Fitness підключено'
                    : isAndroidApp
                      ? 'Health Connect готовий'
                      : 'Через Android APK 2.0'}
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href="/life/finance"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#F5F5F3] px-3.5 text-[12.5px] font-medium text-[#141518] hover:bg-black/10"
              >
                <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                Рахунки й категорії
              </Link>
              {isAndroidApp ? (
                <button
                  type="button"
                  onClick={() => getAndroidBridge()?.openNativeControls?.()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#F5F5F3] px-3.5 text-[12.5px] font-medium text-[#141518] hover:bg-black/10"
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  Налаштування пристрою
                </button>
              ) : (
                <Link
                  href="/life-app"
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#F5F5F3] px-3.5 text-[12.5px] font-medium text-[#141518] hover:bg-black/10"
                >
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                  Встановити APK
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Visual Day Rules Builder (Коли -> Якщо -> Тоді) + Live Simulator */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-semibold tracking-[-0.025em] text-[#141518]">
              Адаптивні правила дня: Коли → Якщо → Тоді
            </h2>
            <p className="text-[13px] text-[var(--life-text-muted)]">
              Опиши власні сценарії та перевіряй їх у симуляторі — правила зберігаються у профілі для підказок режиму OS і рівня звичок.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={handleSeedStarters}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.08)] hover:bg-black/5 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#5B3CC4]" aria-hidden="true" />
              Завантажити 5 стартових
            </button>
            <button
              type="button"
              onClick={() => setBuilderOpen((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#F5F5F3] px-4 text-[13px] font-semibold text-[#141518] hover:bg-black/10"
            >
              {builderOpen ? (
                <>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Згорнути конструктор
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Нове правило
                </>
              )}
            </button>
          </div>
        </div>

        {/* Visual 3-Step Rule Builder */}
        {builderOpen && (
          <form onSubmit={handleCreateRule} noValidate className={`${ui.studioTile} space-y-5`}>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Step 1: Коли */}
              <div className="space-y-2.5 rounded-[18px] bg-[#F5F5F3] p-4">
                <h3 className="text-[14px] font-semibold text-[#141518]">1. Коли</h3>
                <div role="group" aria-label="Контекст часу для правила" className="flex flex-wrap gap-1.5">
                  {TRIGGER_KEYS.map((key) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={ruleTrigger === key}
                      onClick={() => setRuleTrigger(key)}
                      className={`min-h-9 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                        ruleTrigger === key
                          ? 'bg-[#141518] text-[#FCFCFA]'
                          : 'bg-white text-[#5A5F68] hover:text-[#141518]'
                      }`}
                    >
                      {DAY_RULE_TRIGGER_LABELS[key]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Якщо */}
              <div className="space-y-2.5 rounded-[18px] bg-[#F5F5F3] p-4">
                <h3 className="text-[14px] font-semibold text-[#141518]">2. Якщо (умови)</h3>
                <div className="space-y-2.5 text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="life-cond-sleep-chk" className="flex min-h-9 cursor-pointer items-center gap-2 font-medium text-[#141518]">
                      <input
                        id="life-cond-sleep-chk"
                        type="checkbox"
                        checked={useSleepCond}
                        onChange={(e) => {
                          setUseSleepCond(e.target.checked);
                          if (ruleError?.field === 'sleep') setRuleError(null);
                        }}
                        className="h-4 w-4 accent-[#141518]"
                      />
                      Сон менше (год)
                    </label>
                    <input
                      id="life-cond-sleep-val"
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min={1}
                      max={15}
                      disabled={!useSleepCond}
                      value={sleepUnderHours}
                      onChange={(e) => {
                        setSleepUnderHours(e.target.value);
                        if (ruleError?.field === 'sleep') setRuleError(null);
                      }}
                      aria-label="Сон менше годин"
                      aria-invalid={ruleError?.field === 'sleep' ? 'true' : undefined}
                      aria-describedby={ruleError?.field === 'sleep' ? 'life-rule-error' : undefined}
                      className="h-9 w-20 rounded-[10px] bg-white px-2 text-right font-semibold text-[#141518] tabular-nums disabled:opacity-40"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="life-cond-overdue-chk" className="flex min-h-9 cursor-pointer items-center gap-2 font-medium text-[#141518]">
                      <input
                        id="life-cond-overdue-chk"
                        type="checkbox"
                        checked={useOverdueCond}
                        onChange={(e) => {
                          setUseOverdueCond(e.target.checked);
                          if (ruleError?.field === 'overdue') setRuleError(null);
                        }}
                        className="h-4 w-4 accent-[#141518]"
                      />
                      Прострочених ≥
                    </label>
                    <input
                      id="life-cond-overdue-val"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={200}
                      disabled={!useOverdueCond}
                      value={overdueGte}
                      onChange={(e) => {
                        setOverdueGte(e.target.value);
                        if (ruleError?.field === 'overdue') setRuleError(null);
                      }}
                      aria-label="Прострочених задач не менше"
                      aria-invalid={ruleError?.field === 'overdue' ? 'true' : undefined}
                      aria-describedby={ruleError?.field === 'overdue' ? 'life-rule-error' : undefined}
                      className="h-9 w-20 rounded-[10px] bg-white px-2 text-right font-semibold text-[#141518] tabular-nums disabled:opacity-40"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="life-cond-money-chk" className="flex min-h-9 cursor-pointer items-center gap-2 font-medium text-[#141518]">
                      <input
                        id="life-cond-money-chk"
                        type="checkbox"
                        checked={useFreeMoneyCond}
                        onChange={(e) => {
                          setUseFreeMoneyCond(e.target.checked);
                          if (ruleError?.field === 'money') setRuleError(null);
                        }}
                        className="h-4 w-4 accent-[#141518]"
                      />
                      Вільних &lt; (₴)
                    </label>
                    <input
                      id="life-cond-money-val"
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step="any"
                      disabled={!useFreeMoneyCond}
                      value={freeMoneyUnderUah}
                      onChange={(e) => {
                        setFreeMoneyUnderUah(e.target.value);
                        if (ruleError?.field === 'money') setRuleError(null);
                      }}
                      aria-label="Вільних грошей менше гривень"
                      aria-invalid={ruleError?.field === 'money' ? 'true' : undefined}
                      aria-describedby={ruleError?.field === 'money' ? 'life-rule-error' : undefined}
                      className="h-9 w-24 rounded-[10px] bg-white px-2 text-right font-semibold text-[#141518] tabular-nums disabled:opacity-40"
                    />
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <span className="block font-medium text-[#141518]">Зміна</span>
                    <div role="group" aria-label="Тип зміни" className="flex flex-wrap gap-1.5">
                      {([
                        ['any', 'Будь-яка'],
                        ['yes', 'Важка'],
                        ['no', 'Спокійна'],
                      ] as const).map(([val, label]) => (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={heavyShiftFilter === val}
                          onClick={() => setHeavyShiftFilter(val)}
                          className={`min-h-9 rounded-full px-3 text-[12px] font-medium ${
                            heavyShiftFilter === val
                              ? 'bg-[#141518] text-white'
                              : 'bg-white text-[#5A5F68]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Step 3: Тоді */}
              <div className="space-y-2.5 rounded-[18px] bg-[#F5F5F3] p-4">
                <h3 className="text-[14px] font-semibold text-[#141518]">3. Тоді</h3>
                <div className="space-y-2">
                  <span className="block text-[12px] text-[#5A5F68]">Режим OS</span>
                  <div role="group" aria-label="Рекомендований режим OS" className="flex flex-wrap gap-1.5">
                    {OS_MODE_ORDER.map((mode) => {
                      const meta = OS_MODE_META[mode];
                      const active = recommendMode === mode;
                      return (
                        <button
                          key={mode}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setRecommendMode(mode)}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium ${
                            active
                              ? 'bg-[#141518] text-white'
                              : 'bg-white text-[#141518]'
                          }`}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: meta.accentDot }}
                            aria-hidden="true"
                          />
                          {meta.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <span className="block pt-1 text-[12px] text-[#5A5F68]">Рівень звичок</span>
                  <div role="group" aria-label="Рекомендований рівень звичок" className="flex gap-1.5">
                    {([1, 2, 3] as const).map((tier) => (
                      <button
                        key={tier}
                        type="button"
                        aria-pressed={habitTier === tier}
                        onClick={() => setHabitTier(tier)}
                        className={`min-h-9 flex-1 rounded-full text-[12.5px] font-semibold ${
                          habitTier === tier
                            ? 'bg-[#141518] text-white'
                            : 'bg-white text-[#5A5F68]'
                        }`}
                      >
                        {HABIT_TIER_LABELS[tier]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-5">
                <label htmlFor="life-rule-title" className="mb-1 block text-[12px] font-medium text-[#5A5F68]">
                  Назва правила
                </label>
                <input
                  id="life-rule-title"
                  type="text"
                  maxLength={120}
                  value={ruleTitle}
                  onChange={(e) => {
                    setRuleTitle(e.target.value);
                    if (ruleError?.field === 'title') setRuleError(null);
                  }}
                  placeholder="Напр. Недосип — бережний день"
                  aria-invalid={ruleError?.field === 'title' ? 'true' : undefined}
                  aria-describedby={ruleError?.field === 'title' ? 'life-rule-error' : undefined}
                  className="min-h-10 w-full rounded-[12px] bg-[#F5F5F3] px-3.5 text-[13.5px] text-[#141518] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
                />
              </div>
              <div className="sm:col-span-5">
                <label htmlFor="life-rule-msg" className="mb-1 block text-[12px] font-medium text-[#5A5F68]">
                  Підтримуюча підказка
                </label>
                <input
                  id="life-rule-msg"
                  type="text"
                  maxLength={240}
                  value={ruleMessage}
                  onChange={(e) => setRuleMessage(e.target.value)}
                  placeholder="Коротка фраза, що з’явиться при спрацюванні"
                  className="min-h-10 w-full rounded-[12px] bg-[#F5F5F3] px-3.5 text-[13.5px] text-[#141518] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="life-rule-prio" className="mb-1 block text-[12px] font-medium text-[#5A5F68]">
                  Пріоритет (0–999)
                </label>
                <input
                  id="life-rule-prio"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={999}
                  value={rulePriority}
                  onChange={(e) => {
                    setRulePriority(e.target.value);
                    if (ruleError?.field === 'priority') setRuleError(null);
                  }}
                  aria-invalid={ruleError?.field === 'priority' ? 'true' : undefined}
                  aria-describedby={ruleError?.field === 'priority' ? 'life-rule-error' : undefined}
                  className="min-h-10 w-full rounded-[12px] bg-[#F5F5F3] px-3 text-[13.5px] font-semibold text-[#141518] tabular-nums focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
                />
              </div>
            </div>

            {ruleError && (
              <p id="life-rule-error" role="alert" className="text-[12.5px] font-medium text-[#B62539]">
                {ruleError.message}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="min-h-10 rounded-full bg-[#F5F5F3] px-4 text-[13px] font-medium text-[#5A5F68] hover:text-[#141518]"
              >
                Скасувати
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#C8DFFE] px-5 text-[13px] font-semibold text-[#141518] hover:brightness-95 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Додати правило
              </button>
            </div>
          </form>
        )}

        {/* Active Rules List + Live Interactive Simulator */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className={`${ui.studioTile} space-y-3 lg:col-span-7`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[16px] font-semibold text-[#141518]">
                Твої правила ({initialRules.length})
              </h3>
              <span className="text-[12px] text-[var(--life-text-muted)]">
                Менший пріоритет перемагає (#0 вище #1)
              </span>
            </div>

            {initialRules.length === 0 ? (
              <EmptyState
                icon={<Sparkles className="h-5 w-5" />}
                title="Правил дня ще немає"
                description="Завантаж 5 готових стартових правил в 1 клік або збери власне у конструкторі вище."
                action={
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={handleSeedStarters}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#F5F5F3] px-4 text-[13px] font-semibold text-[#141518] hover:bg-black/10"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#5B3CC4]" aria-hidden="true" />
                    Завантажити 5 стартових правил
                  </button>
                }
              />
            ) : (
              <ul className="space-y-2.5">
                {initialRules.map((rule) => {
                  const modeMeta = OS_MODE_META[rule.action.recommendMode];
                  const condChips = formatRuleConditionSummary(rule);
                  const isWinner = simResult.winner?.id === rule.id;
                  return (
                    <li
                      key={rule.id}
                      className={`rounded-[18px] p-3.5 transition-colors ${
                        isWinner
                          ? 'bg-[#C8DFFE]/45 ring-2 ring-[#1646CB]'
                          : rule.enabled
                            ? 'bg-[#F5F5F3]'
                            : 'bg-[#F5F5F3]/50 opacity-65'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-[#141518] tabular-nums">
                              #{rule.priority}
                            </span>
                            <span className="text-[14px] font-semibold text-[#141518]">
                              {rule.title}
                            </span>
                            {isWinner && (
                              <span className="rounded-full bg-[#1646CB] px-2 py-0.5 text-[11px] font-semibold text-white">
                                Переможець у симуляторі
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                            <span className="rounded-full bg-white px-2.5 py-0.5 font-medium text-[#5A5F68]">
                              Коли: {DAY_RULE_TRIGGER_LABELS[rule.conditions.trigger]}
                            </span>
                            {condChips.map((chip) => (
                              <span
                                key={chip}
                                className="rounded-full bg-white px-2.5 py-0.5 font-medium text-[#141518]"
                              >
                                Якщо: {chip}
                              </span>
                            ))}
                            <span
                              className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold"
                              style={{
                                backgroundColor: modeMeta.accentBg,
                                color: modeMeta.accentText,
                              }}
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: modeMeta.accentDot }}
                                aria-hidden="true"
                              />
                              Тоді: {modeMeta.shortLabel} · {HABIT_TIER_LABELS[rule.action.habitTier]}
                            </span>
                          </div>

                          {rule.action.message && (
                            <p className="text-[12.5px] text-[var(--life-text-muted)]">
                              {rule.action.message}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rule.enabled}
                            aria-label={`Перемкнути правило «${rule.title}»`}
                            disabled={isPending}
                            onClick={() => handleToggleRule(rule.id, !rule.enabled)}
                            className="inline-flex min-h-9 items-center px-0.5"
                          >
                            <span
                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                                rule.enabled ? 'bg-[#007650]' : 'bg-black/20'
                              }`}
                            >
                              <span
                                className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white transition-transform ${
                                  rule.enabled ? 'translate-x-5.5' : 'translate-x-1'
                                }`}
                              />
                            </span>
                          </button>

                          {confirmDeleteRuleId === rule.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isPending}
                                onClick={() => handleDeleteRule(rule.id)}
                                className="min-h-9 rounded-full bg-[#B62539] px-3 text-[12px] font-semibold text-white"
                              >
                                Так
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRuleId(null)}
                                className="min-h-9 rounded-full bg-white px-3 text-[12px] font-medium text-[#141518]"
                              >
                                Ні
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isPending}
                              onClick={() => setConfirmDeleteRuleId(rule.id)}
                              aria-label={`Видалити правило «${rule.title}»`}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--life-text-subtle)] hover:bg-white hover:text-[#B62539]"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Live Simulator (Obsidian card) */}
          <aside
            className="flex flex-col justify-between gap-5 rounded-[26px] p-5 text-[#FCFCFA] shadow-[0_14px_34px_-16px_rgba(20,21,24,0.55)] lg:col-span-5"
            style={{
              background: 'linear-gradient(148deg, #141518 0%, #1C2438 56%, #243866 100%)',
            }}
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[16px] font-semibold">
                  <Play className="h-4 w-4 text-[#C9F0C4]" aria-hidden="true" />
                  Живий симулятор дня
                </h3>
                <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[11.5px] text-white/80 tabular-nums">
                  Збігів: {simResult.matched.length}
                </span>
              </div>

              <div className="space-y-3 text-[12.5px]">
                <div className="space-y-1.5">
                  <span className="text-white/70">Контекст часу</span>
                  <div role="group" aria-label="Контекст часу симулятора" className="grid grid-cols-2 gap-1.5">
                    {TRIGGER_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={simCtx.trigger === key}
                        onClick={() => setSimCtx((s) => ({ ...s, trigger: key }))}
                        className={`min-h-9 rounded-full px-2.5 text-[12px] font-medium transition-colors ${
                          simCtx.trigger === key
                            ? 'bg-[#FCFCFA] text-[#141518]'
                            : 'bg-white/10 text-white/80 hover:bg-white/18'
                        }`}
                      >
                        {DAY_RULE_TRIGGER_LABELS[key]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-white/70">
                    <span>Сон минулої ночі</span>
                    <strong className="text-white tabular-nums">
                      {(simCtx.sleepMinutes / 60).toFixed(1)} год
                    </strong>
                  </div>
                  <div role="group" aria-label="Тривалість сну в симуляторі" className="flex flex-wrap gap-1.5">
                    {[270, 330, 390, 450, 510].map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        aria-pressed={simCtx.sleepMinutes === mins}
                        onClick={() => setSimCtx((s) => ({ ...s, sleepMinutes: mins }))}
                        className={`min-h-9 rounded-full px-3 text-[12px] font-semibold tabular-nums ${
                          simCtx.sleepMinutes === mins
                            ? 'bg-[#C9F0C4] text-[#141518]'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {(mins / 60).toFixed(1)} г
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-white/70">Прострочених задач</span>
                  <div role="group" aria-label="Кількість прострочених у симуляторі" className="flex flex-wrap gap-1.5">
                    {[0, 2, 5, 8].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={simCtx.overdueTasks === n}
                        onClick={() => setSimCtx((s) => ({ ...s, overdueTasks: n }))}
                        className={`min-h-9 min-w-10 rounded-full px-3 text-[12px] font-semibold tabular-nums ${
                          simCtx.overdueTasks === n
                            ? 'bg-[#FFDF91] text-[#141518]'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-white/70">Вільні гроші</span>
                  <div role="group" aria-label="Вільні гроші в симуляторі" className="flex flex-wrap gap-1.5">
                    {[
                      [-50_000, '−500 ₴'],
                      [0, '0 ₴'],
                      [50_000, '500 ₴'],
                      [250_000, '2.5k ₴'],
                      [800_000, '8k ₴'],
                    ].map(([minor, lbl]) => (
                      <button
                        key={minor}
                        type="button"
                        aria-pressed={simCtx.freeMoneyMinor === minor}
                        onClick={() =>
                          setSimCtx((s) => ({ ...s, freeMoneyMinor: Number(minor) }))
                        }
                        className={`min-h-9 rounded-full px-2.5 text-[12px] font-semibold tabular-nums ${
                          simCtx.freeMoneyMinor === minor
                            ? 'bg-[#C8DFFE] text-[#141518]'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex min-h-11 cursor-pointer items-center justify-between rounded-[14px] bg-white/10 px-3.5 py-2.5">
                  <span className="font-medium text-white">Сьогодні важка зміна</span>
                  <input
                    type="checkbox"
                    checked={simCtx.heavyShift}
                    onChange={(e) => setSimCtx((s) => ({ ...s, heavyShift: e.target.checked }))}
                    className="h-4.5 w-4.5 accent-[#C9F0C4]"
                  />
                </label>
              </div>
            </div>

            {/* Simulator Result Card */}
            <div aria-live="polite" className="rounded-[18px] bg-white/12 p-4 space-y-2">
              {simResult.winner ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] text-white/70">Спрацює правило #{simResult.winner.priority}</span>
                    <span className="rounded-full bg-[#C9F0C4] px-2.5 py-0.5 text-[11.5px] font-bold text-[#141518]">
                      {OS_MODE_META[simResult.winner.action.recommendMode].label} ·{' '}
                      {HABIT_TIER_LABELS[simResult.winner.action.habitTier]}
                    </span>
                  </div>
                  <p className="text-[14.5px] font-semibold text-white">
                    {simResult.winner.title}
                  </p>
                  {simResult.winner.action.message && (
                    <p className="text-[12.5px] leading-relaxed text-white/80">
                      {simResult.winner.action.message}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="text-[14px] font-semibold text-white">
                    Жодне правило не спрацювало
                  </p>
                  <p className="text-[12.5px] text-white/70">
                    Залишається твій поточний режим OS без автоматичних підказок.
                  </p>
                </>
              )}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
