'use client';

import { useId, useMemo, useState, useTransition, type KeyboardEvent } from 'react';
import {
  Check,
  Flame,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import {
  createElasticHabitAction,
  deleteElasticHabitAction,
  logHabitTierAction,
  updateElasticHabitAction,
} from '@/app/life/(app)/habits/actions';
import { useLifeMode } from '@/components/life/LifeModeContext';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { EmptyState } from '@/components/life/ui/EmptyState';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import ui from '@/components/life/ui/ui.module.css';
import type { LifeAimRow } from '@/lib/life/domain/aims';
import {
  computeHabitStreak,
  computeLimitSavingsMinor,
  HABIT_TIER_LABELS,
  isHabitLogCompleted,
  resolveDefaultHabitTier,
  selectBestHabitStreak,
  type HabitTierLevel,
} from '@/lib/life/domain/habits-elastic';
import {
  OS_MODE_META,
  TIER_HINTS,
  TIER_LABELS,
  type ComplexityTier,
} from '@/lib/life/domain/hierarchy';
import { formatMinor, parseOptionalMoneyInput } from '@/lib/life/domain/money';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import type {
  HabitKind,
  LifeHabitLogRow,
  LifeHabitRow,
} from '@/lib/life/services/habits';

const AREA_OPTIONS = [
  { key: 'health', label: 'Здоров’я' },
  { key: 'personal', label: 'Особисте' },
  { key: 'growth', label: 'Розвиток' },
  { key: 'finance', label: 'Фінанси' },
  { key: 'shop', label: 'Магазин' },
  { key: 'home', label: 'Дім' },
  { key: 'kitchen', label: 'Кухня' },
  { key: 'people', label: 'Люди' },
  { key: 'car', label: 'Авто' },
] as const;

const KIND_OPTIONS: { value: HabitKind; label: string; hint: string }[] = [
  { value: 'boolean', label: 'Так / Ні', hint: 'Проста відмітка + 3 еластичні рівні' },
  { value: 'count', label: 'Кількість', hint: 'Повторення, сторінки, склянки' },
  { value: 'duration', label: 'Хвилини', hint: 'Тренування, читання, медитація' },
  { value: 'limit', label: 'Ліміт', hint: 'Зменшення витрат або шкідливої звички' },
];

const SHORT_WEEKDAYS = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'] as const;

function dayShortLabel(isoDate: string): { weekday: string; dayNum: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return {
    weekday: SHORT_WEEKDAYS[dt.getUTCDay()] ?? '',
    dayNum: String(d),
  };
}

function tierCellTone(tier: HabitTierLevel | null): string {
  if (tier === 3) return 'bg-[#0A7A53] text-white';
  if (tier === 2) return 'bg-[#6EE089] text-[#141518]';
  if (tier === 1) return 'bg-[#D6F5D3] text-[#14532D]';
  if (tier === 0) return 'bg-[#FEE2E2] text-[#991B1B]';
  return 'bg-[var(--life-surface-subtle)] text-[var(--life-text-subtle)] hover:bg-black/[0.07]';
}

type Props = {
  habits: LifeHabitRow[];
  logs: LifeHabitLogRow[];
  goals: LifeAimRow[];
  today: string;
  initialArea?: string;
};

type HabitFormState = {
  id: string | null;
  title: string;
  area: (typeof AREA_OPTIONS)[number]['key'];
  kind: HabitKind;
  complexity_tier: ComplexityTier;
  weekly_target: number;
  mini_label: string;
  plus_label: string;
  elite_label: string;
  mini_value: string;
  plus_value: string;
  elite_value: string;
  unit: string;
  cost_uah: string;
  steps_text: string;
  linked_aim_id: string;
};

function emptyFormState(): HabitFormState {
  return {
    id: null,
    title: '',
    area: 'health',
    kind: 'boolean',
    complexity_tier: 1,
    weekly_target: 7,
    mini_label: '',
    plus_label: '',
    elite_label: '',
    mini_value: '',
    plus_value: '',
    elite_value: '',
    unit: '',
    cost_uah: '',
    steps_text: '',
    linked_aim_id: '',
  };
}

function formFromHabit(h: LifeHabitRow): HabitFormState {
  const validArea = AREA_OPTIONS.find((a) => a.key === h.area)?.key ?? 'health';
  return {
    id: h.id,
    title: h.title,
    area: validArea,
    kind: h.kind,
    complexity_tier: h.complexity_tier,
    weekly_target: h.weekly_target,
    mini_label: h.mini_label,
    plus_label: h.plus_label,
    elite_label: h.elite_label,
    mini_value: h.mini_value !== null ? String(h.mini_value) : '',
    plus_value: h.plus_value !== null ? String(h.plus_value) : '',
    elite_value: h.elite_value !== null ? String(h.elite_value) : '',
    unit: h.unit,
    cost_uah: h.cost_per_unit_minor ? String(h.cost_per_unit_minor / 100) : '',
    steps_text: h.steps.join('\n'),
    linked_aim_id: h.linked_aim_id ?? '',
  };
}

export function HabitsWorkspace({ habits, logs, goals, today, initialArea }: Props) {
  const { mode } = useLifeMode();
  const defaultTier = resolveDefaultHabitTier(mode);
  const modeMeta = OS_MODE_META[mode];

  const [tierFilter, setTierFilter] = useState<'all' | ComplexityTier>('all');
  const [areaFilter, setAreaFilter] = useState<string>(initialArea ?? '');
  const [quickTitle, setQuickTitle] = useState('');
  const [numericDrafts, setNumericDrafts] = useState<Record<string, string>>({});
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<HabitFormState>(emptyFormState);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();

  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysIso(today, i - 6)),
    [today],
  );

  const logsByHabit = useMemo(() => {
    const map = new Map<string, LifeHabitLogRow[]>();
    for (const log of logs) {
      const list = map.get(log.habit_id) ?? [];
      list.push(log);
      map.set(log.habit_id, list);
    }
    return map;
  }, [logs]);

  const logByHabitDay = useMemo(() => {
    const map = new Map<string, LifeHabitLogRow>();
    for (const log of logs) {
      map.set(`${log.habit_id}:${log.logged_on}`, log);
    }
    return map;
  }, [logs]);

  const goalById = useMemo(() => new Map(goals.map((g) => [g.id, g])), [goals]);

  const enriched = useMemo(() => {
    return habits.map((habit) => {
      const habitLogs = logsByHabit.get(habit.id) ?? [];
      const todayLog = logByHabitDay.get(`${habit.id}:${today}`) ?? null;
      const doneToday = todayLog ? isHabitLogCompleted(todayLog) : false;
      const streak = computeHabitStreak(habit, habitLogs, today);
      const savingsMinor = computeLimitSavingsMinor(habit, habitLogs, 30, today);
      return { habit, todayLog, doneToday, streak, savingsMinor };
    });
  }, [habits, logsByHabit, logByHabitDay, today]);

  const visibleHabits = useMemo(() => {
    return enriched.filter(({ habit }) => {
      if (tierFilter !== 'all' && habit.complexity_tier !== tierFilter) return false;
      if (areaFilter && habit.area !== areaFilter) return false;
      return true;
    });
  }, [enriched, tierFilter, areaFilter]);

  const costErrorId = useId();
  const [costError, setCostError] = useState<string | null>(null);
  const doneTodayCount = enriched.filter((e) => e.doneToday).length;
  const bestStreak = useMemo(
    () => selectBestHabitStreak(enriched.map((item) => item.streak)),
    [enriched],
  );
  const totalSavingsMinor = enriched.reduce((sum, item) => sum + item.savingsMinor, 0);

  function openCreateDrawer() {
    setForm(emptyFormState());
    setFormError(null);
    setCostError(null);
    setConfirmDelete(false);
    setDrawerOpen(true);
  }

  function openEditDrawer(habit: LifeHabitRow) {
    setForm(formFromHabit(habit));
    setFormError(null);
    setCostError(null);
    setConfirmDelete(false);
    setDrawerOpen(true);
  }

  function handleQuickAdd() {
    const clean = quickTitle.trim();
    if (!clean || pending) return;
    startTransition(async () => {
      const res = await createElasticHabitAction({
        title: clean,
        area: 'health',
        kind: 'boolean',
        complexity_tier: 1,
        weekly_target: 7,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося додати звичку', tone: 'error' });
        return;
      }
      setQuickTitle('');
      emitLifeToast({ message: `Звичку «${clean}» додано`, tone: 'ok' });
    });
  }

  function handleQuickKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleQuickAdd();
    }
  }

  function handleToggleTier(habitId: string, day: string, tierLevel: HabitTierLevel, clear = false) {
    startTransition(async () => {
      const res = await logHabitTierAction({
        habitId,
        day,
        tierLevel: clear ? undefined : tierLevel,
        clear,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося оновити відмітку', tone: 'error' });
      }
    });
  }

  function handleSubmitNumeric(habit: LifeHabitRow) {
    const raw = (numericDrafts[habit.id] ?? '').trim().replace(',', '.');
    if (raw === '') return;
    const val = Number(raw);
    if (!Number.isFinite(val) || val < 0) {
      emitLifeToast({ message: 'Введи коректне число >= 0', tone: 'error' });
      return;
    }
    startTransition(async () => {
      const res = await logHabitTierAction({
        habitId: habit.id,
        day: today,
        value: val,
      });
      if (!res.ok) {
        emitLifeToast({ message: res.error ?? 'Не вдалося записати значення', tone: 'error' });
        return;
      }
      setNumericDrafts((prev) => ({ ...prev, [habit.id]: '' }));
      emitLifeToast({
        message: `Записано ${val}${habit.unit ? ` ${habit.unit}` : ''} для «${habit.title}»`,
        tone: 'ok',
      });
    });
  }

  function parseOptionalNum(raw: string): number | null {
    const cleaned = raw.trim().replace(',', '.');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function handleSaveForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || pending) return;
    setFormError(null);

    const steps = form.steps_text
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    const parsedCost = parseOptionalMoneyInput(form.cost_uah);
    if (!parsedCost.ok) {
      setCostError(parsedCost.error);
      setFormError(parsedCost.error);
      return;
    }
    setCostError(null);
    const costMinor = parsedCost.minor;

    const payload = {
      title: form.title.trim(),
      area: form.area,
      kind: form.kind,
      complexity_tier: form.complexity_tier,
      weekly_target: form.weekly_target,
      mini_label: form.mini_label.trim(),
      plus_label: form.plus_label.trim(),
      elite_label: form.elite_label.trim(),
      mini_value: parseOptionalNum(form.mini_value),
      plus_value: parseOptionalNum(form.plus_value),
      elite_value: parseOptionalNum(form.elite_value),
      unit: form.unit.trim(),
      cost_per_unit_minor: costMinor,
      steps,
      linked_aim_id: form.linked_aim_id || null,
    };

    startTransition(async () => {
      const res = form.id
        ? await updateElasticHabitAction(form.id, payload)
        : await createElasticHabitAction(payload);
      if (!res.ok) {
        setFormError(res.error ?? 'Не вдалося зберегти звичку');
        return;
      }
      setDrawerOpen(false);
      emitLifeToast({
        message: form.id ? 'Звичку оновлено' : `Звичку «${payload.title}» створено`,
        tone: 'ok',
      });
    });
  }

  function handleDeleteCurrent() {
    if (!form.id || pending) return;
    const idToDelete = form.id;
    startTransition(async () => {
      const res = await deleteElasticHabitAction(idToDelete);
      if (!res.ok) {
        setFormError(res.error ?? 'Не вдалося видалити звичку');
        return;
      }
      setDrawerOpen(false);
      emitLifeToast({ message: 'Звичку видалено', tone: 'ok' });
    });
  }

  return (
    <div data-life-area="habits" className="mx-auto min-w-0 max-w-[1160px] space-y-5 pb-8">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-[1.625rem] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
            Звички
          </h1>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Еластична система: Міні, Норма або Макс. Будь-який рівень зберігає стрік.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateDrawer}
          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#141518] px-5 text-sm font-medium text-[#FCFCFA] shadow-[0_6px_16px_-8px_rgba(20,21,24,0.45)] transition-colors hover:bg-[#23252a]"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Нова звичка
        </button>
      </header>

      {/* Asymmetric Top Bento Row (7 / 5) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12" aria-label="Стан звичок сьогодні">
        <div className={`${ui.studioTile} flex flex-col justify-between gap-4 lg:col-span-7`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[12px] font-medium text-[var(--life-text-muted)]">
                Виконано сьогодні
              </span>
              <div className="mt-0.5 flex items-baseline gap-2.5">
                <span className="text-[1.85rem] font-bold tracking-[-0.035em] text-[#141518] tabular-nums leading-none">
                  {doneTodayCount} / {habits.length}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[#141518]">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: modeMeta.accentDot }}
                  />
                  {modeMeta.shortLabel}: 1 клік = {HABIT_TIER_LABELS[defaultTier].label}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11.5px] text-[var(--life-text-muted)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#D6F5D3]" />
                Міні
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#6EE089]" />
                Норма
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0A7A53]" />
                Макс
              </span>
            </div>
          </div>

          {/* 2-second 1-line quick habit creator */}
          <div className="flex items-center gap-2 rounded-[14px] bg-[var(--life-surface-subtle)] px-3 py-1.5">
            <Plus className="h-4 w-4 shrink-0 text-[var(--life-text-subtle)]" aria-hidden="true" />
            <input
              type="text"
              value={quickTitle}
              disabled={pending}
              onChange={(e) => setQuickTitle(e.target.value)}
              onKeyDown={handleQuickKeyDown}
              placeholder="Додати нову звичку за 2 секунди… Enter"
              className="min-h-9 min-w-0 flex-1 bg-transparent text-[14px] font-medium text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
            />
            {quickTitle.trim().length > 0 && (
              <button
                type="button"
                disabled={pending}
                onClick={handleQuickAdd}
                className="min-h-8 shrink-0 rounded-full bg-[#141518] px-3.5 text-[12.5px] font-medium text-[#FCFCFA]"
              >
                Додати
              </button>
            )}
          </div>
        </div>

        <article
          className={`${ui.entityTile} flex flex-col justify-between gap-3 lg:col-span-5`}
          style={{ ['--tile-bg' as string]: '#C9F0C4' }}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#141518]">
              <Flame className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
              Серія та економія
            </span>
            <span className="text-[11.5px] font-medium text-[#141518]/70">
              Без зламу у важкі дні
            </span>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-[2rem] font-bold tracking-[-0.035em] text-[#141518] tabular-nums leading-none">
                {bestStreak.count}{' '}
                <span className="text-[15px] font-semibold">
                  {bestStreak.unit === 'weeks' ? 'тижн.' : 'дн.'}
                </span>
              </div>
              <p className="mt-1 text-[12px] font-medium text-[#141518]/70">
                Найкраща активна серія
              </p>
            </div>

            {totalSavingsMinor > 0 ? (
              <div className="text-right">
                <div className="text-[1.35rem] font-bold tracking-[-0.03em] text-[#0A7A53] tabular-nums leading-none">
                  +{formatMinor(totalSavingsMinor)}
                </div>
                <p className="mt-1 text-[11.5px] font-medium text-[#141518]/70">
                  Заощаджено на лімітах (30 дн.)
                </p>
              </div>
            ) : null}
          </div>
        </article>
      </section>

      {/* Tier + Area Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: 'all', label: `Усі (${habits.length})` },
              { value: 1, label: 'Проста' },
              { value: 2, label: 'Вимірювана' },
              { value: 3, label: 'Ритуал / Ліміт' },
            ] as const
          ).map((chip) => (
            <button
              key={String(chip.value)}
              type="button"
              onClick={() => setTierFilter(chip.value)}
              className={`min-h-9 rounded-full px-3.5 text-[12.5px] font-medium transition-colors ${
                tierFilter === chip.value
                  ? 'bg-[#141518] text-[#FCFCFA]'
                  : 'bg-white text-[var(--life-text-muted)] shadow-[0_1px_2px_rgba(20,21,24,0.04)] hover:text-[#141518]'
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {areaFilter ? (
          <button
            type="button"
            onClick={() => setAreaFilter('')}
            className="min-h-8 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[#141518]"
          >
            Скинути сферу ×
          </button>
        ) : null}
      </div>

      {/* Elastic Habits List */}
      {visibleHabits.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5" aria-hidden="true" />}
          title="Звичок у цій вибірці ще немає"
          description="Додай звичку вище за 2 секунди або налаштуй 3 еластичні рівні (Міні, Норма, Макс) кнопкою «Нова звичка»."
        />
      ) : (
        <div className="space-y-3">
          {visibleHabits.map(({ habit, todayLog, doneToday, streak, savingsMinor }) => {
            const currentTier = todayLog?.tier_level ?? null;
            const linkedGoal = habit.linked_aim_id ? goalById.get(habit.linked_aim_id) : null;
            const showNumericInput =
              habit.kind === 'count' || habit.kind === 'duration' || habit.kind === 'limit';

            return (
              <article key={habit.id} className={`${ui.studioTile} space-y-3`}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        handleToggleTier(habit.id, today, defaultTier, doneToday)
                      }
                      aria-label={
                        doneToday
                          ? `Зняти відмітку «${habit.title}» за сьогодні`
                          : `Виконати «${habit.title}» на рівні ${HABIT_TIER_LABELS[defaultTier].label}`
                      }
                      className={`mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-full transition-colors ${
                        doneToday
                          ? currentTier === 3
                            ? 'bg-[#0A7A53] text-white'
                            : currentTier === 1
                              ? 'bg-[#D6F5D3] text-[#14532D]'
                              : 'bg-[#141518] text-white'
                          : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-black/[0.08]'
                      }`}
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-[#141518]">
                          {habit.title}
                        </h2>
                        <span className="text-[11.5px] font-medium text-[var(--life-text-subtle)]">
                          {TIER_LABELS.habit[habit.complexity_tier]}
                        </span>
                        {streak.count > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[11.5px] font-semibold text-[#14532D] tabular-nums">
                            <Flame className="h-3 w-3" aria-hidden="true" />
                            {streak.count} {streak.unit === 'weeks' ? 'тиж.' : 'дн.'}
                          </span>
                        ) : null}
                        <span className="text-[11.5px] text-[var(--life-text-muted)] tabular-nums">
                          {streak.currentWeekDone}/{streak.weeklyTarget} цього тижня
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[var(--life-text-muted)]">
                        {linkedGoal ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-2.5 py-0.5 text-[11.5px] font-medium text-[#141518]">
                            <Target className="h-3 w-3 text-[#4F46E5]" aria-hidden="true" />
                            {linkedGoal.title}
                          </span>
                        ) : null}
                        {savingsMinor > 0 ? (
                          <span className="font-semibold text-[#0A7A53] tabular-nums">
                            +{formatMinor(savingsMinor)} за 30 дн.
                          </span>
                        ) : null}
                        {todayLog && showNumericInput ? (
                          <span className="tabular-nums">
                            Сьогодні: {todayLog.value}
                            {habit.unit ? ` ${habit.unit}` : ''}
                            {todayLog.tier_level === 0 ? ' (поза лімітом)' : ''}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditDrawer(habit)}
                    aria-label={`Налаштувати звичку ${habit.title}`}
                    className="inline-flex min-h-8 shrink-0 items-center gap-1 self-start rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Налаштувати
                  </button>
                </div>

                {/* Inline 1-tap Elastic Tiers (Міні / Норма / Макс) + optional numeric log */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {([1, 2, 3] as const).map((level) => {
                    const customLabel =
                      level === 1
                        ? habit.mini_label
                        : level === 2
                          ? habit.plus_label
                          : habit.elite_label;
                    const active = currentTier === level;
                    const isRecommended = defaultTier === level && !doneToday;
                    return (
                      <button
                        key={level}
                        type="button"
                        disabled={pending}
                        onClick={() => handleToggleTier(habit.id, today, level, active)}
                        className={`inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors ${
                          active
                            ? level === 3
                              ? 'bg-[#0A7A53] text-white'
                              : level === 1
                                ? 'bg-[#D6F5D3] text-[#14532D]'
                                : 'bg-[#141518] text-[#FCFCFA]'
                            : isRecommended
                              ? 'bg-white text-[#141518] shadow-[0_0_0_1.5px_#141518]'
                              : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                        }`}
                      >
                        <span>{HABIT_TIER_LABELS[level].label}</span>
                        {customLabel ? (
                          <span className="max-w-[140px] truncate font-normal opacity-80">
                            · {customLabel}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}

                  {showNumericInput ? (
                    <div className="inline-flex items-center gap-1 pl-1">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        value={numericDrafts[habit.id] ?? ''}
                        onChange={(e) =>
                          setNumericDrafts((prev) => ({ ...prev, [habit.id]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSubmitNumeric(habit);
                          }
                        }}
                        placeholder={habit.unit ? `0 ${habit.unit}` : 'Число'}
                        aria-label={`Ввести значення для ${habit.title}`}
                        className="min-h-8 w-[88px] rounded-full bg-white px-2.5 text-[12px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.08)] tabular-nums focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={pending || !(numericDrafts[habit.id] ?? '').trim()}
                        onClick={() => handleSubmitNumeric(habit)}
                        className="min-h-8 rounded-full bg-[#141518] px-2.5 text-[11.5px] font-semibold text-white disabled:opacity-35"
                      >
                        OK
                      </button>
                    </div>
                  ) : null}
                </div>

                {/* Tier 3 Ritual steps preview */}
                {habit.steps.length > 0 ? (
                  <div className="rounded-[12px] bg-[var(--life-surface-subtle)] px-3 py-2 text-[12px] text-[var(--life-text-muted)]">
                    <span className="font-semibold text-[#141518]">Ритуал: </span>
                    {habit.steps.join(' · ')}
                  </div>
                ) : null}

                {/* 7-day elastic intensity strip */}
                <div className="grid grid-cols-7 gap-1.5 pt-1">
                  {last7Days.map((day) => {
                    const log = logByHabitDay.get(`${habit.id}:${day}`) ?? null;
                    const tier = log ? log.tier_level : null;
                    const { weekday, dayNum } = dayShortLabel(day);
                    const isTodayCell = day === today;
                    return (
                      <button
                        key={day}
                        type="button"
                        disabled={pending}
                        onClick={() =>
                          handleToggleTier(
                            habit.id,
                            day,
                            defaultTier,
                            Boolean(log && isHabitLogCompleted(log)),
                          )
                        }
                        aria-label={`${habit.title} · ${day}`}
                        className={`flex flex-col items-center justify-center rounded-[12px] py-1.5 text-[11px] font-semibold tabular-nums transition-colors ${tierCellTone(tier)} ${
                          isTodayCell ? 'ring-1 ring-[#141518]/30' : ''
                        }`}
                      >
                        <span className="text-[10px] opacity-75">{weekday}</span>
                        <span>{dayNum}</span>
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Elastic Habit Drawer */}
      <DrawerSheet
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={form.id ? 'Налаштування звички' : 'Нова еластична звичка'}
        subtitle="Налаштуй три рівні складності на день: Міні, Норма і Макс"
      >
        <form onSubmit={handleSaveForm} className="space-y-4">
          <label className="block space-y-1 text-[12.5px] font-medium text-[var(--life-text-muted)]">
            <span>Назва звички</span>
            <input
              type="text"
              required
              maxLength={150}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="Напр. Тренування або Без зайвої кави"
              className="min-h-11 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3.5 text-[14.5px] font-medium text-[#141518] focus:outline-none focus:ring-2 focus:ring-[#141518]/20"
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
              Рівень складності звички
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {([1, 2, 3] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() =>
                    setForm((f) => ({
                      ...f,
                      complexity_tier: t,
                      kind:
                        t === 1
                          ? 'boolean'
                          : t === 2 && f.kind === 'boolean'
                            ? 'duration'
                            : f.kind,
                    }))
                  }
                  className={`rounded-[14px] px-2.5 py-2 text-left transition-colors ${
                    form.complexity_tier === t
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'bg-[var(--life-surface-subtle)] text-[#141518]'
                  }`}
                >
                  <span className="block text-[12.5px] font-semibold">
                    {TIER_LABELS.habit[t]}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11.5px] text-[var(--life-text-subtle)]">
              {TIER_HINTS.habit[form.complexity_tier]}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Тип вимірювання</span>
              <select
                value={form.kind}
                onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value as HabitKind }))}
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13px] text-[#141518]"
              >
                {KIND_OPTIONS.map((k) => (
                  <option key={k.value} value={k.value}>
                    {k.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Сфера життя</span>
              <select
                value={form.area}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    area: e.target.value as HabitFormState['area'],
                  }))
                }
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13px] text-[#141518]"
              >
                {AREA_OPTIONS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Weekly target */}
          <div className="space-y-1.5">
            <span className="block text-[12px] font-medium text-[var(--life-text-muted)]">
              Ціль на тиждень (днів)
            </span>
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, weekly_target: n }))}
                  className={`min-h-9 rounded-full text-[13px] font-semibold tabular-nums ${
                    form.weekly_target === n
                      ? 'bg-[#141518] text-white'
                      : 'bg-[var(--life-surface-subtle)] text-[#141518]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-[var(--life-text-subtle)]">
              Якщо менше 7 днів, стрік рахується по тижнях і не ламається у дні відпочинку.
            </p>
          </div>

          {/* Elastic labels: Mini / Norma / Max */}
          <div className="space-y-2 rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5">
            <span className="block text-[12px] font-semibold text-[#141518]">
              Три рівні виконання на день (Elastic)
            </span>
            <input
              type="text"
              maxLength={120}
              value={form.mini_label}
              onChange={(e) => setForm((f) => ({ ...f, mini_label: e.target.value }))}
              placeholder="Міні (важка зміна): напр. 10 відтискань"
              className="min-h-9 w-full rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
            />
            <input
              type="text"
              maxLength={120}
              value={form.plus_label}
              onChange={(e) => setForm((f) => ({ ...f, plus_label: e.target.value }))}
              placeholder="Норма (звичайний день): напр. 20 хв дома"
              className="min-h-9 w-full rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
            />
            <input
              type="text"
              maxLength={120}
              value={form.elite_label}
              onChange={(e) => setForm((f) => ({ ...f, elite_label: e.target.value }))}
              placeholder="Макс (повна енергія): напр. 45 хв зал / баскетбол"
              className="min-h-9 w-full rounded-[10px] bg-white px-3 text-[13px] text-[#141518]"
            />
          </div>

          {/* Optional numeric thresholds for Tier 2/3 */}
          {form.kind !== 'boolean' && (
            <div className="space-y-2.5 rounded-[16px] bg-[var(--life-surface-subtle)] p-3.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">
                  <span>Одиниця виміру</span>
                  <input
                    type="text"
                    maxLength={24}
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder="хв / разів / чашок"
                    className="min-h-9 w-full rounded-[10px] bg-white px-2.5 text-[13px] text-[#141518]"
                  />
                </label>

                {form.kind === 'limit' ? (
                  <label className="block space-y-1 text-[11.5px] font-medium text-[var(--life-text-muted)]">
                    <span>Ціна одиниці (₴)</span>
                    <input
                      type="text"
                      value={form.cost_uah}
                      aria-invalid={costError ? true : undefined}
                      aria-describedby={costError ? costErrorId : undefined}
                      onChange={(e) => {
                        setForm((f) => ({ ...f, cost_uah: e.target.value }));
                        if (costError) setCostError(null);
                      }}
                      placeholder="напр. 75"
                      className={`min-h-9 w-full rounded-[10px] bg-white px-2.5 text-[13px] text-[#141518] tabular-nums ${
                        costError ? 'ring-2 ring-[var(--life-error)]' : ''
                      }`}
                    />
                    {costError ? (
                      <span id={costErrorId} role="alert" className="block text-[11px] text-[var(--life-error)]">
                        {costError}
                      </span>
                    ) : null}
                  </label>
                ) : null}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="block space-y-1 text-[11px] font-medium text-[var(--life-text-muted)]">
                  <span>Поріг Міні</span>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.mini_value}
                    onChange={(e) => setForm((f) => ({ ...f, mini_value: e.target.value }))}
                    placeholder={form.kind === 'limit' ? '2' : '10'}
                    className="min-h-9 w-full rounded-[10px] bg-white px-2.5 text-[13px] text-[#141518] tabular-nums"
                  />
                </label>
                <label className="block space-y-1 text-[11px] font-medium text-[var(--life-text-muted)]">
                  <span>Поріг Норма</span>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.plus_value}
                    onChange={(e) => setForm((f) => ({ ...f, plus_value: e.target.value }))}
                    placeholder={form.kind === 'limit' ? '1' : '20'}
                    className="min-h-9 w-full rounded-[10px] bg-white px-2.5 text-[13px] text-[#141518] tabular-nums"
                  />
                </label>
                <label className="block space-y-1 text-[11px] font-medium text-[var(--life-text-muted)]">
                  <span>Поріг Макс</span>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={form.elite_value}
                    onChange={(e) => setForm((f) => ({ ...f, elite_value: e.target.value }))}
                    placeholder={form.kind === 'limit' ? '0' : '45'}
                    className="min-h-9 w-full rounded-[10px] bg-white px-2.5 text-[13px] text-[#141518] tabular-nums"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Tier 3 ritual steps */}
          {form.complexity_tier === 3 && (
            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Кроки ритуалу (по одному в рядок, опційно)</span>
              <textarea
                rows={3}
                value={form.steps_text}
                onChange={(e) => setForm((f) => ({ ...f, steps_text: e.target.value }))}
                placeholder={'Склянка води\nРозминка 5 хв\nПлан дня'}
                className="w-full rounded-[12px] bg-[var(--life-surface-subtle)] p-3 text-[13px] text-[#141518]"
              />
            </label>
          )}

          {/* Linked Goal */}
          {goals.length > 0 && (
            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Прив’язати до Цілі року (опційно)</span>
              <select
                value={form.linked_aim_id}
                onChange={(e) => setForm((f) => ({ ...f, linked_aim_id: e.target.value }))}
                className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13px] text-[#141518]"
              >
                <option value="">Без прив’язки до цілі</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
          )}

          {formError ? (
            <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[12.5px] text-[var(--life-error)]">
              {formError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {form.id ? (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={handleDeleteCurrent}
                    className="min-h-10 rounded-full bg-[var(--life-error)] px-3.5 text-[12.5px] font-semibold text-white"
                  >
                    Так, видалити
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-10 rounded-full bg-[var(--life-surface-subtle)] px-3 text-[12.5px] text-[#141518]"
                  >
                    Ні
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--life-error-tint)] px-3.5 text-[12.5px] font-medium text-[var(--life-error)]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Видалити
                </button>
              )
            ) : (
              <span />
            )}

            <button
              type="submit"
              disabled={pending || !form.title.trim()}
              className="min-h-11 rounded-full bg-[#141518] px-6 text-[14px] font-semibold text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
            >
              {pending ? 'Зберігаю…' : form.id ? 'Зберегти зміни' : 'Створити звичку'}
            </button>
          </div>
        </form>
      </DrawerSheet>
    </div>
  );
}
