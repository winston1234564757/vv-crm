'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Dumbbell,
  Flame,
  Footprints,
  Moon,
  RefreshCw,
  Scale,
  Smartphone,
  Trash2,
  Utensils,
  Zap,
} from 'lucide-react';
import {
  deleteMealAction,
  logMealFromKitchenAction,
  saveHealthMeasurementAction,
} from '@/app/life/(app)/areas/actions';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import ui from '@/components/life/ui/ui.module.css';
import {
  getAndroidBridge,
  useAndroidHealthSynced,
  useIsAndroidApp,
  type AndroidHealthSyncedDetail,
} from '@/lib/life/android-bridge';
import {
  computeHealthSummary,
  formatSleepUk,
  type LifeMealRow,
  type LifeMeasurementRow,
} from '@/lib/life/domain/areas';

function MiniWeekBars({
  points,
  maxFallback,
  color,
  ariaLabel,
}: {
  points: { day: string; value: number }[];
  maxFallback: number;
  color: string;
  ariaLabel: string;
}) {
  const peak = Math.max(maxFallback, ...points.map((p) => p.value));
  return (
    <div className="space-y-1.5">
      <svg
        viewBox="0 0 210 46"
        className="h-12 w-full"
        role="img"
        aria-label={ariaLabel}
      >
        {points.map((pt, idx) => {
          const h = pt.value > 0 ? Math.max(5, Math.round((pt.value / peak) * 40)) : 4;
          const x = idx * 30 + 6;
          return (
            <rect
              key={pt.day}
              x={x}
              y={44 - h}
              width="18"
              height={h}
              rx="6"
              fill={color}
              opacity={pt.value > 0 ? (idx === points.length - 1 ? 1 : 0.45) : 0.14}
            />
          );
        })}
      </svg>
      <div className="grid grid-cols-7 text-center text-[10.5px] text-[var(--life-text-subtle)] tabular-nums">
        {points.map((p) => (
          <span key={p.day}>{p.day.slice(8)}</span>
        ))}
      </div>
    </div>
  );
}

export function HealthAreaModule({
  measurements,
  meals,
  today,
}: {
  measurements: readonly LifeMeasurementRow[];
  meals: readonly LifeMealRow[];
  today: string;
}) {
  const router = useRouter();
  const isAndroidApp = useIsAndroidApp();
  const [syncingAndroid, setSyncingAndroid] = useState(false);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const handleAndroidHealthSynced = useCallback(
    (detail: AndroidHealthSyncedDetail) => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      setSyncingAndroid(false);
      if (detail.message) {
        emitLifeToast({ message: detail.message, tone: detail.ok ? 'ok' : 'error' });
      }
      if (detail.ok) router.refresh();
    },
    [router],
  );
  useAndroidHealthSynced(handleAndroidHealthSynced);

  function triggerAndroidHealthSync() {
    const bridge = getAndroidBridge();
    if (!bridge?.syncHealthNow) return;
    setSyncingAndroid(true);
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      setSyncingAndroid(false);
      syncTimerRef.current = null;
    }, 25000);
    bridge.syncHealthNow();
  }

  const summary = useMemo(() => computeHealthSummary(measurements, today), [measurements, today]);
  const todayMeals = useMemo(
    () => meals.filter((m) => !m.deleted_at && m.day === today),
    [meals, today],
  );
  const todayKcal = todayMeals.reduce((s, m) => s + (m.kcal ?? 0), 0);
  const todayProtein = todayMeals.reduce((s, m) => s + (m.protein_g ?? 0), 0);

  const [weightDraft, setWeightDraft] = useState(
    summary.latestWeightKg !== null ? String(summary.latestWeightKg) : '',
  );
  const [weightError, setWeightError] = useState<string | null>(null);
  const weightErrorId = useId();
  const [trainingDraft, setTrainingDraft] = useState('');
  const [mealTitle, setMealTitle] = useState('');
  const [mealKcal, setMealKcal] = useState('');
  const [mealProtein, setMealProtein] = useState('');
  const [mealError, setMealError] = useState<string | null>(null);
  const mealErrorId = useId();
  const [pending, startTransition] = useTransition();

  function saveEnergy(level: number) {
    startTransition(async () => {
      const res = await saveHealthMeasurementAction({ day: today, energy: level });
      if (res.ok) {
        emitLifeToast({ message: `Енергія сьогодні: ${level}/5`, tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося зберегти енергію', tone: 'error' });
      }
    });
  }

  function addTrainingMinutes(minutes: number) {
    const nextTotal = Math.min(1440, summary.todayManualTrainingMinutes + minutes);
    startTransition(async () => {
      const res = await saveHealthMeasurementAction({ day: today, training_minutes: nextTotal });
      if (res.ok) {
        setTrainingDraft('');
        emitLifeToast({ message: `Тренування сьогодні: ${nextTotal} хв`, tone: 'ok' });
      } else {
        emitLifeToast({ message: res.error ?? 'Не вдалося зберегти тренування', tone: 'error' });
      }
    });
  }

  function saveWeight(e: React.FormEvent) {
    e.preventDefault();
    const val = Number(weightDraft.trim().replace(',', '.'));
    if (!Number.isFinite(val) || val < 20 || val > 350) {
      setWeightError('Вкажи вагу числом від 20 до 350 кг');
      return;
    }
    setWeightError(null);
    startTransition(async () => {
      const res = await saveHealthMeasurementAction({ day: today, weight_kg: val });
      if (res.ok) {
        emitLifeToast({ message: `Вага оновлена: ${val} кг`, tone: 'ok' });
      } else {
        setWeightError(res.error ?? 'Не вдалося зберегти вагу');
      }
    });
  }

  function handleQuickMeal(e: React.FormEvent) {
    e.preventDefault();
    const clean = mealTitle.trim();
    if (!clean || pending) return;
    let parsedKcal: number | null = null;
    if (mealKcal.trim() !== '') {
      const n = Number(mealKcal.replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 10000) {
        setMealError('Калорії мають бути числом від 0 до 10000');
        return;
      }
      parsedKcal = Math.round(n);
    }
    let parsedProtein: number | null = null;
    if (mealProtein.trim() !== '') {
      const n = Number(mealProtein.replace(',', '.'));
      if (!Number.isFinite(n) || n < 0 || n > 500) {
        setMealError('Білок має бути числом від 0 до 500 г');
        return;
      }
      parsedProtein = Math.round(n);
    }
    setMealError(null);
    startTransition(async () => {
      const res = await logMealFromKitchenAction({
        day: today,
        title: clean,
        portions: 1,
        kcal: parsedKcal,
        protein_g: parsedProtein,
      });
      if (res.ok) {
        setMealTitle('');
        setMealKcal('');
        setMealProtein('');
        emitLifeToast({ message: `Додано прийом їжі: ${clean}`, tone: 'ok' });
      } else {
        setMealError(res.error ?? 'Не вдалося додати прийом їжі');
      }
    });
  }

  return (
    <div className="space-y-5">
      {/* Obsidian Telemetry Hero */}
      <section
        className="relative overflow-hidden rounded-[26px] p-6 text-[#FCFCFA] shadow-[0_14px_34px_-16px_rgba(18,28,24,0.6)]"
        style={{
          background: 'linear-gradient(148deg, #121C18 0%, #163A2E 58%, #175C46 100%)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-[22px] font-bold tracking-[-0.028em]">Здоров’я та енергія</h2>
            <p className="text-[13px] text-white/75">
              Сон і кроки підтягуються автоматично через Mi Fitness → Health Connect — без ручної рутини.
            </p>
          </div>
          {isAndroidApp ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncingAndroid}
                onClick={triggerAndroidHealthSync}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#C9F0C4] px-3.5 text-[12.5px] font-semibold text-[#141518] hover:brightness-95 disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncingAndroid ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                {syncingAndroid ? 'Синхронізація…' : 'Синхронізувати Mi Fitness зараз'}
              </button>
              <button
                type="button"
                onClick={() => getAndroidBridge()?.openNativeControls?.()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/14 px-3 text-[12px] font-medium text-[#FCFCFA] hover:bg-white/22"
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Пристрій
              </button>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/14 px-3 py-1.5 text-[12px] font-medium text-[#C9F0C4]">
              <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
              {summary.healthConnectConnected
                ? 'Mi Fitness синхронізовано'
                : 'Mi Fitness → Health Connect (Android 2.0)'}
            </span>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="flex items-center gap-1.5 text-[12px] text-white/70">
              <Footprints className="h-3.5 w-3.5 text-[#C9F0C4]" aria-hidden="true" />
              Кроки сьогодні
            </span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">
              {summary.todaySteps !== null ? summary.todaySteps.toLocaleString('uk-UA') : '—'}
            </strong>
            <span className="text-[11.5px] text-white/65 tabular-nums">
              Середнє 7 дн.: {summary.avgSteps7d !== null ? summary.avgSteps7d.toLocaleString('uk-UA') : '—'}
            </span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="flex items-center gap-1.5 text-[12px] text-white/70">
              <Moon className="h-3.5 w-3.5 text-[#C9F0C4]" aria-hidden="true" />
              Сон
            </span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">
              {formatSleepUk(summary.todaySleepMinutes)}
            </strong>
            <span className="text-[11.5px] text-white/65 tabular-nums">
              Середнє: {formatSleepUk(summary.avgSleep7dMinutes)}
            </span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="flex items-center gap-1.5 text-[12px] text-white/70">
              <Dumbbell className="h-3.5 w-3.5 text-[#C9F0C4]" aria-hidden="true" />
              Тренування (7 дн.)
            </span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">
              {summary.weekTrainingMinutes} хв
            </strong>
            <span className="text-[11.5px] text-white/65 tabular-nums">
              Сьогодні: {summary.todayTrainingMinutes ?? 0} хв
            </span>
          </div>

          <div className="rounded-[18px] bg-white/10 p-3.5">
            <span className="flex items-center gap-1.5 text-[12px] text-white/70">
              <Scale className="h-3.5 w-3.5 text-[#C9F0C4]" aria-hidden="true" />
              Вага
            </span>
            <strong className="mt-1 block text-[22px] font-bold tabular-nums">
              {summary.latestWeightKg !== null ? `${summary.latestWeightKg} кг` : '—'}
            </strong>
            <span className="text-[11.5px] text-white/65">
              Енергія: {summary.todayEnergy ? `${summary.todayEnergy}/5` : 'не оцінено'}
            </span>
          </div>
        </div>
      </section>

      {/* Borderless Vibrant Health Plaques (7-day trends) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-[24px] bg-[#C9F0C4] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#141518]">
              <Footprints className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
              Кроки за 7 днів
            </span>
            <span className="text-[12px] font-medium text-[#2B4A2D] tabular-nums">
              Ціль: 8 000/день
            </span>
          </div>
          <MiniWeekBars
            points={summary.series7d.map((d) => ({ day: d.day, value: d.steps ?? 0 }))}
            maxFallback={8000}
            color="#0A7A53"
            ariaLabel="Кроки за останні 7 днів"
          />
        </div>

        <div className="rounded-[24px] bg-[#BEEBF5] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#141518]">
              <Moon className="h-4 w-4 text-[#0E6B80]" aria-hidden="true" />
              Сон за 7 днів
            </span>
            <span className="text-[12px] font-medium text-[#224752] tabular-nums">
              Орієнтир: 7–8 год
            </span>
          </div>
          <MiniWeekBars
            points={summary.series7d.map((d) => ({ day: d.day, value: d.sleepMinutes ?? 0 }))}
            maxFallback={480}
            color="#0E6B80"
            ariaLabel="Сон за останні 7 днів"
          />
        </div>
      </div>

      {/* 2-second Manual Check-ins (Energy, Weight, Training) + Today's Nutrition */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className={`${ui.studioTile} space-y-4 lg:col-span-6`}>
          <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
            Швидкий чек-ін сьогодні
          </h3>

          {/* Energy 1..5 */}
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Рівень енергії (1–5)
            </span>
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  disabled={pending}
                  onClick={() => saveEnergy(lvl)}
                  className={`min-h-9 min-w-11 rounded-full text-[13.5px] font-semibold tabular-nums transition-colors ${
                    summary.todayEnergy === lvl
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-black/8'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Training quick pills */}
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              Тренування (вдома / баскетбол)
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {[15, 30, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  disabled={pending}
                  onClick={() => addTrainingMinutes(mins)}
                  className="min-h-9 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-medium text-[#141518] hover:bg-[#C9F0C4]"
                >
                  +{mins} хв
                </button>
              ))}
              <div className="inline-flex items-center gap-1">
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={trainingDraft}
                  onChange={(e) => setTrainingDraft(e.target.value)}
                  placeholder="хв"
                  aria-label="Своя тривалість тренування"
                  className="min-h-9 w-16 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[12.5px] text-[#141518] tabular-nums"
                />
                {trainingDraft.trim() ? (
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      const n = Number(trainingDraft);
                      if (Number.isFinite(n) && n > 0 && n <= 360) {
                        addTrainingMinutes(Math.round(n));
                      } else {
                        emitLifeToast({ message: 'Вкажи тривалість від 1 до 360 хв', tone: 'error' });
                      }
                    }}
                    className="min-h-9 rounded-full bg-[#141518] px-3 text-[12px] font-medium text-[#FCFCFA]"
                  >
                    +
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Weight */}
          <div className="space-y-1.5">
            <form onSubmit={saveWeight} className="flex flex-wrap items-end gap-2">
              <label className="space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
                <span>Вага (кг)</span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={weightDraft}
                  aria-invalid={weightError ? true : undefined}
                  aria-describedby={weightError ? weightErrorId : undefined}
                  onChange={(e) => {
                    setWeightDraft(e.target.value);
                    if (weightError) setWeightError(null);
                  }}
                  placeholder="напр. 78.5"
                  className={`block min-h-9 w-28 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] font-medium text-[#141518] tabular-nums ${
                    weightError ? 'ring-2 ring-[var(--life-error)]' : ''
                  }`}
                />
              </label>
              <button
                type="submit"
                disabled={pending}
                className="min-h-9 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] disabled:opacity-40"
              >
                Записати
              </button>
            </form>
            {weightError ? (
              <p id={weightErrorId} role="alert" className="text-[12px] font-medium text-[#B62539]">
                {weightError}
              </p>
            ) : null}
          </div>
        </div>

        {/* Today's Nutrition (connected to Kitchen!) */}
        <div className={`${ui.studioTile} space-y-4 lg:col-span-6`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                Харчування сьогодні
              </h3>
              <p className="text-[12.5px] text-[var(--life-text-muted)] tabular-nums">
                {todayKcal > 0 || todayProtein > 0
                  ? `${todayKcal} ккал · ${todayProtein} г білка`
                  : 'Додай вручну або натисни «Зʼїв» у будь-якому рецепті Кухні'}
              </p>
            </div>
            <Link
              href="/life/areas?area=kitchen"
              className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[#DCF0BE] px-3 text-[12px] font-semibold text-[#141518]"
            >
              <Utensils className="h-3.5 w-3.5" aria-hidden="true" />
              До рецептів
            </Link>
          </div>

          <form onSubmit={handleQuickMeal} className="grid grid-cols-12 gap-2">
            <input
              type="text"
              required
              maxLength={120}
              value={mealTitle}
              onChange={(e) => setMealTitle(e.target.value)}
              placeholder="Страва або перекус"
              className="col-span-12 min-h-9 rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13px] text-[#141518] sm:col-span-5"
            />
            <input
              type="number"
              min={0}
              max={10000}
              value={mealKcal}
              aria-invalid={mealError ? true : undefined}
              aria-describedby={mealError ? mealErrorId : undefined}
              onChange={(e) => {
                setMealKcal(e.target.value);
                if (mealError) setMealError(null);
              }}
              placeholder="ккал"
              aria-label="Калорії"
              className="col-span-4 min-h-9 rounded-[12px] bg-[var(--life-surface-subtle)] px-2.5 text-[13px] text-[#141518] tabular-nums sm:col-span-2"
            />
            <input
              type="number"
              min={0}
              max={500}
              value={mealProtein}
              aria-invalid={mealError ? true : undefined}
              aria-describedby={mealError ? mealErrorId : undefined}
              onChange={(e) => {
                setMealProtein(e.target.value);
                if (mealError) setMealError(null);
              }}
              placeholder="білок, г"
              aria-label="Білок у грамах"
              className="col-span-4 min-h-9 rounded-[12px] bg-[var(--life-surface-subtle)] px-2.5 text-[13px] text-[#141518] tabular-nums sm:col-span-2"
            />
            <button
              type="submit"
              disabled={pending || !mealTitle.trim()}
              className="col-span-4 min-h-9 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] font-semibold text-[#141518] hover:bg-black/8 disabled:opacity-40 sm:col-span-3"
            >
              + Прийом
            </button>
          </form>
          {mealError ? (
            <p id={mealErrorId} role="alert" className="text-[12px] font-medium text-[#B62539]">
              {mealError}
            </p>
          ) : null}

          {todayMeals.length === 0 ? (
            <EmptyState
              icon={<Flame className="h-5 w-5" />}
              title="Поки без записів за сьогодні"
              description="Зафіксуй перекус або обери готову страву в розділі Кухня."
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {todayMeals.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-2 py-2 text-[13.5px]">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[#141518]">{m.title}</p>
                    <p className="text-[11.5px] text-[var(--life-text-muted)] tabular-nums">
                      {[m.kcal ? `${m.kcal} ккал` : null, m.protein_g ? `${m.protein_g} г білка` : null]
                        .filter(Boolean)
                        .join(' · ') || 'Без КБЖВ'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      startTransition(async () => {
                        const res = await deleteMealAction(m.id);
                        if (!res.ok) emitLifeToast({ message: res.error ?? 'Не вдалося видалити прийом їжі', tone: 'error' });
                      })
                    }
                    aria-label={`Видалити ${m.title}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--life-text-subtle)] hover:bg-black/5 hover:text-[#B62539]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
