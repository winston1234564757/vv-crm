'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BatteryCharging,
  BatteryLow,
  BookOpen,
  Check,
  Compass,
  Eye,
  Heart,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import {
  addObservationAction,
  addPrincipleAction,
  deletePrincipleAction,
  savePortraitAction,
  togglePriorityAreaAction,
  updateObservationStatusAction,
} from '@/app/life/(app)/me/actions';
import { EmptyState } from '@/components/life/ui/EmptyState';
import ui from '@/components/life/ui/ui.module.css';
import type { LifeAimRow } from '@/lib/life/domain/aims';
import { AREA_DEFINITIONS, type AreaKey } from '@/lib/life/domain/areas';
import type {
  LifeProfileData,
  PriorityMirrorRow,
  ProfilePortrait,
} from '@/lib/life/domain/profile';

type ChipFieldKey = 'values' | 'strengths' | 'growthEdges' | 'energySources' | 'energyDrains';

const HORIZONS: readonly { years: 1 | 3 | 5 | 10; label: string; surface: string; inkMuted: string }[] = [
  { years: 1, label: '1 рік', surface: '#C9F0C4', inkMuted: '#2B4A2D' },
  { years: 3, label: '3 роки', surface: '#C8DFFE', inkMuted: '#324259' },
  { years: 5, label: '5 років', surface: '#DFD4FF', inkMuted: '#392D5C' },
  { years: 10, label: '10 років', surface: '#FFDF91', inkMuted: '#53401A' },
];

function ChipListCard({
  title,
  placeholder,
  items,
  disabled,
  surface,
  inkMuted,
  icon,
  onAdd,
  onRemove,
}: {
  title: string;
  placeholder: string;
  items: readonly string[];
  disabled: boolean;
  surface?: string;
  inkMuted?: string;
  icon: React.ReactNode;
  onAdd: (value: string) => Promise<boolean>;
  onRemove: (index: number) => void;
}) {
  const [draft, setDraft] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    const ok = await onAdd(clean);
    if (ok) setDraft('');
  };

  return (
    <div
      className={surface ? 'flex flex-col justify-between gap-3 rounded-[22px] p-4' : `${ui.studioTile} flex flex-col justify-between gap-3`}
      style={surface ? { backgroundColor: surface } : undefined}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-[#141518]">
            {icon}
            {title}
          </h3>
          <span
            className="text-[12px] font-medium tabular-nums"
            style={{ color: inkMuted ?? 'var(--life-text-muted)' }}
          >
            {items.length}/12
          </span>
        </div>

        {items.length === 0 ? (
          <p
            className="text-[13px]"
            style={{ color: inkMuted ?? 'var(--life-text-muted)' }}
          >
            Поки порожньо — додай 2–4 короткі пункти нижче.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {items.map((item, idx) => (
              <span
                key={`${item}-${idx}`}
                className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white/85 pl-3 pr-1 text-[12.5px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)]"
              >
                <span>{item}</span>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onRemove(idx)}
                  aria-label={`Прибрати «${item}»`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--life-text-muted)] hover:bg-black/10 hover:text-[#141518] disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5 pt-1">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          disabled={disabled || items.length >= 12}
          maxLength={60}
          placeholder={items.length >= 12 ? 'Ліміт 12 пунктів' : placeholder}
          aria-label={title}
          className="min-h-10 min-w-0 flex-1 rounded-[12px] bg-white/90 px-3 text-[13px] text-[#141518] placeholder:text-[var(--life-text-subtle)] shadow-[0_0_0_1px_rgba(20,21,24,0.08)] focus:outline-none focus:ring-2 focus:ring-[#1646CB] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim() || items.length >= 12}
          aria-label={`Додати в «${title}»`}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-white/90 text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.08)] hover:bg-white disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

export function MeProfileWorkspace({
  initialProfile,
  mirrorByArea,
  dreams,
}: {
  initialProfile: LifeProfileData;
  mirrorByArea: Record<AreaKey, PriorityMirrorRow>;
  dreams: readonly LifeAimRow[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [override, setOverride] = useState<{
    base: LifeProfileData;
    portrait: ProfilePortrait;
    priorityAreas: AreaKey[];
  } | null>(null);
  const portrait =
    override && override.base === initialProfile ? override.portrait : initialProfile.portrait;
  const priorityAreas =
    override && override.base === initialProfile
      ? override.priorityAreas
      : initialProfile.priorityAreas;
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [nameDraft, setNameDraft] = useState(initialProfile.portrait.displayName);
  const [taglineDraft, setTaglineDraft] = useState(initialProfile.portrait.tagline);

  const [principleTitle, setPrincipleTitle] = useState('');
  const [principleDetail, setPrincipleDetail] = useState('');
  const [principleError, setPrincipleError] = useState<string | null>(null);
  const [confirmDeletePrincipleId, setConfirmDeletePrincipleId] = useState<string | null>(null);

  const [observationText, setObservationText] = useState('');
  const [observationError, setObservationError] = useState<string | null>(null);
  const [showDismissedObs, setShowDismissedObs] = useState(false);

  const [bannerError, setBannerError] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const notifySaved = (msg: string) => {
    setBannerError(null);
    setSavedToast(msg);
  };

  const persistPortraitAsync = async (
    next: ProfilePortrait,
    successMsg: string,
  ): Promise<boolean> => {
    setBannerError(null);
    setSavedToast(null);
    const res = await savePortraitAction(next);
    if (!res.ok) {
      setBannerError(res.error ?? 'Не вдалося зберегти портрет');
      return false;
    }
    setOverride({ base: initialProfile, portrait: next, priorityAreas });
    notifySaved(successMsg);
    startTransition(() => {
      router.refresh();
    });
    return true;
  };

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const next: ProfilePortrait = {
      ...portrait,
      displayName: nameDraft.trim().slice(0, 80),
      tagline: taglineDraft.trim().slice(0, 180),
    };
    startTransition(async () => {
      const ok = await persistPortraitAsync(next, 'Портрет оновлено');
      if (ok) setEditingIdentity(false);
    });
  };

  const handleAddChip = async (field: ChipFieldKey, raw: string): Promise<boolean> => {
    const clean = raw.trim().slice(0, 60);
    if (!clean) return false;
    const list = portrait[field];
    if (list.length >= 12) return false;
    if (list.some((item) => item.toLocaleLowerCase('uk') === clean.toLocaleLowerCase('uk'))) {
      setSavedToast(null);
      setBannerError('Такий пункт уже є в списку');
      return false;
    }
    return persistPortraitAsync({ ...portrait, [field]: [...list, clean] }, 'Збережено');
  };

  const handleRemoveChip = (field: ChipFieldKey, index: number) => {
    const nextList = portrait[field].filter((_, i) => i !== index);
    startTransition(async () => {
      await persistPortraitAsync({ ...portrait, [field]: nextList }, 'Пункт прибрано');
    });
  };

  const handleTogglePriority = (area: AreaKey) => {
    const exists = priorityAreas.includes(area);
    if (!exists && priorityAreas.length >= 3) {
      setSavedToast(null);
      setBannerError('Обирай до 3 головних пріоритетів одночасно — спочатку зніми один із вибраних.');
      return;
    }
    const next = exists ? priorityAreas.filter((k) => k !== area) : [...priorityAreas, area];
    setOverride({ base: initialProfile, portrait, priorityAreas: next });
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await togglePriorityAreaAction(area);
      if (!res.ok) {
        setOverride(null);
        setBannerError(res.error ?? 'Не вдалося оновити пріоритети');
        return;
      }
      notifySaved('Пріоритети оновлено');
      router.refresh();
    });
  };

  const handleAddPrinciple = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = principleTitle.trim();
    if (!cleanTitle) {
      setSavedToast(null);
      setPrincipleError('Вкажи коротке формулювання принципу');
      return;
    }
    setPrincipleError(null);
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await addPrincipleAction({
        title: cleanTitle,
        detail: principleDetail.trim(),
      });
      if (!res.ok) {
        setPrincipleError(res.error ?? 'Не вдалося додати принцип');
        return;
      }
      setPrincipleTitle('');
      setPrincipleDetail('');
      notifySaved('Принцип додано');
      router.refresh();
    });
  };

  const handleDeletePrinciple = (id: string) => {
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await deletePrincipleAction(id);
      if (!res.ok) {
        setBannerError(res.error ?? 'Не вдалося видалити принцип');
        return;
      }
      setConfirmDeletePrincipleId(null);
      notifySaved('Принцип видалено');
      router.refresh();
    });
  };

  const handleAddObservation = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = observationText.trim();
    if (clean.length < 2) {
      setSavedToast(null);
      setObservationError('Запиши хоча б 2 символи для спостереження');
      return;
    }
    setObservationError(null);
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await addObservationAction({ text: clean });
      if (!res.ok) {
        setObservationError(res.error ?? 'Не вдалося зберегти спостереження');
        return;
      }
      setObservationText('');
      notifySaved('Спостереження додано');
      router.refresh();
    });
  };

  const handleObservationStatus = (id: string, status: 'confirmed' | 'dismissed') => {
    setBannerError(null);
    setSavedToast(null);
    startTransition(async () => {
      const res = await updateObservationStatusAction(id, status);
      if (!res.ok) {
        setBannerError(res.error ?? 'Не вдалося оновити спостереження');
        return;
      }
      notifySaved(status === 'confirmed' ? 'Спостереження підтверджено' : 'Спостереження приховано');
      router.refresh();
    });
  };

  const activeMirrorRows = useMemo(
    () => priorityAreas.map((k) => mirrorByArea[k]).filter((r): r is PriorityMirrorRow => Boolean(r)),
    [priorityAreas, mirrorByArea],
  );

  const dreamsByHorizon = useMemo(() => {
    const map = new Map<1 | 3 | 5 | 10, LifeAimRow[]>([
      [1, []],
      [3, []],
      [5, []],
      [10, []],
    ]);
    for (const d of dreams) {
      const h = d.horizon_years;
      const bucket: 1 | 3 | 5 | 10 = h === 3 || h === 5 || h === 10 ? h : 1;
      map.get(bucket)?.push(d);
    }
    return map;
  }, [dreams]);

  const visibleObservations = useMemo(
    () =>
      initialProfile.observations.filter((o) =>
        showDismissedObs ? o.status === 'dismissed' : o.status !== 'dismissed',
      ),
    [initialProfile.observations, showDismissedObs],
  );

  const dismissedObsCount = useMemo(
    () => initialProfile.observations.filter((o) => o.status === 'dismissed').length,
    [initialProfile.observations],
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-bold tracking-[-0.03em] leading-tight text-[#141518]">
            Профіль «Я»
          </h1>
          <p className="text-[13.5px] text-[var(--life-text-muted)]">
            Твої цінності, джерела енергії, життєві принципи та чесне дзеркало пріоритетів.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/life/progress"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-black/5"
          >
            <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
            Мій прогрес
          </Link>
          <Link
            href="/life/plans"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-4 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] hover:bg-black/5"
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            Цілі й мрії
          </Link>
        </div>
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
            aria-label="Закрити повідомлення"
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

      {/* Top Bento: Obsidian Identity + Honest 14-day Priority Mirror */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section
          className="flex flex-col justify-between gap-5 rounded-[26px] p-6 text-[#FCFCFA] shadow-[0_14px_34px_-16px_rgba(20,21,24,0.55)] lg:col-span-5"
          style={{
            background: 'linear-gradient(148deg, #141518 0%, #242138 56%, #3A2C58 100%)',
          }}
        >
          {editingIdentity ? (
            <form onSubmit={handleSaveIdentity} className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-semibold">Особистий орієнтир</h2>
                <button
                  type="button"
                  onClick={() => {
                    setEditingIdentity(false);
                    setNameDraft(portrait.displayName);
                    setTaglineDraft(portrait.tagline);
                  }}
                  className="min-h-9 rounded-full bg-white/10 px-3.5 text-[12.5px] text-white/85 hover:bg-white/20"
                >
                  Скасувати
                </button>
              </div>
              <div className="space-y-1">
                <label htmlFor="life-me-name" className="text-[12px] text-white/70">
                  Як звертатися
                </label>
                <input
                  id="life-me-name"
                  type="text"
                  maxLength={80}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Напр. Ім’я або роль"
                  className="min-h-10 w-full rounded-[12px] bg-white/12 px-3 text-[14px] text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-white/60"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="life-me-tagline" className="text-[12px] text-white/70">
                  Головний орієнтир на зараз
                </label>
                <textarea
                  id="life-me-tagline"
                  rows={2}
                  maxLength={180}
                  value={taglineDraft}
                  onChange={(e) => setTaglineDraft(e.target.value)}
                  placeholder="Коротка фраза, що тримає курс у складні дні"
                  className="w-full rounded-[12px] bg-white/12 px-3 py-2 text-[13.5px] text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-white/60"
                />
              </div>
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-10 items-center justify-center rounded-full bg-white/18 px-5 text-[13.5px] font-semibold text-white ring-1 ring-white/30 hover:bg-white/25 disabled:opacity-50"
              >
                Зберегти портрет
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="text-[22px] font-semibold tracking-[-0.025em] leading-snug">
                    {portrait.displayName || 'Твій особистий портрет'}
                  </h2>
                  <p className="text-[13.5px] leading-relaxed text-white/75">
                    {portrait.tagline ||
                      'Додай короткий орієнтир на цей етап життя, щоб повертатися до нього в будь-який день.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(portrait.displayName);
                    setTaglineDraft(portrait.tagline);
                    setEditingIdentity(true);
                  }}
                  aria-label="Редагувати портрет"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/12 text-white hover:bg-white/20"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5 pt-2">
            <div className="rounded-[16px] bg-white/10 p-3">
              <span className="text-[11.5px] text-white/65">Пріоритети</span>
              <strong className="mt-0.5 block text-[19px] font-bold tabular-nums">
                {priorityAreas.length}/3
              </strong>
            </div>
            <div className="rounded-[16px] bg-white/10 p-3">
              <span className="text-[11.5px] text-white/65">Принципи</span>
              <strong className="mt-0.5 block text-[19px] font-bold tabular-nums">
                {initialProfile.principles.length}
              </strong>
            </div>
            <div className="rounded-[16px] bg-white/10 p-3">
              <span className="text-[11.5px] text-white/65">Мрії</span>
              <strong className="mt-0.5 block text-[19px] font-bold tabular-nums">
                {dreams.length}
              </strong>
            </div>
          </div>
        </section>

        <section className={`${ui.studioTile} space-y-4 lg:col-span-7`}>
          <div>
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              Чесне дзеркало: пріоритети vs дії (14 днів)
            </h2>
            <p className="text-[12.5px] text-[var(--life-text-muted)]">
              Обери до 3 головних сфер на найближчий час. Нижче — фактичні завершені дії без тиску й провини.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Вибір пріоритетних сфер">
            {AREA_DEFINITIONS.map((area) => {
              const selected = priorityAreas.includes(area.key);
              return (
                <button
                  key={area.key}
                  type="button"
                  disabled={isPending}
                  aria-pressed={selected}
                  onClick={() => handleTogglePriority(area.key)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-transform active:scale-[0.98] disabled:opacity-50"
                  style={
                    selected
                      ? {
                          backgroundColor: area.surface,
                          color: '#141518',
                          boxShadow: 'inset 0 0 0 1.5px #141518',
                        }
                      : {
                          backgroundColor: '#F5F5F3',
                          color: '#5A5F68',
                        }
                  }
                >
                  {selected && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                  {area.label}
                </button>
              );
            })}
          </div>

          {activeMirrorRows.length === 0 ? (
            <EmptyState
              icon={<Compass className="h-5 w-5" />}
              title="Обери 1–3 пріоритетні сфери"
              description="Натисни на сфери вище, і дзеркало одразу покаже, де слова збігаються з реальними кроками за 14 днів."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {activeMirrorRows.map((row) => (
                <Link
                  key={row.area}
                  href={row.area === 'finance' ? '/life/finance' : `/life/areas?area=${row.area}`}
                  className="flex flex-col justify-between gap-3 rounded-[20px] p-4 transition-transform duration-150 hover:-translate-y-0.5"
                  style={{ backgroundColor: row.surface }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-[#141518]">{row.label}</span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                      style={{
                        backgroundColor: row.aligned
                          ? 'rgba(255,255,255,0.78)'
                          : 'rgba(20,21,24,0.08)',
                        color: row.aligned ? '#007650' : row.inkMuted,
                      }}
                    >
                      {row.aligned ? 'Є рух' : 'Пауза'}
                    </span>
                  </div>
                  <div>
                    <strong className="block text-[26px] font-bold leading-none text-[#141518] tabular-nums">
                      {row.totalActions}
                    </strong>
                    <p className="mt-1.5 text-[11.5px] tabular-nums" style={{ color: row.inkMuted }}>
                      {row.tasksDone} задач · {row.habitsDone} звичок · {row.eventsDone} подій
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Portrait & Energy Map (5 interactive chip groups) */}
      <section className="space-y-3">
        <div>
          <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
            Цінності та карта енергії
          </h2>
          <p className="text-[12.5px] text-[var(--life-text-muted)]">
            Короткі теги, що допомагають не згортати з курсу і швидко відновлювати ресурс.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ChipListCard
            title="Цінності"
            placeholder="Напр. Свобода, ясність…"
            items={portrait.values}
            disabled={isPending}
            icon={<Heart className="h-4 w-4 text-[#B32458]" aria-hidden="true" />}
            onAdd={(v) => handleAddChip('values', v)}
            onRemove={(i) => handleRemoveChip('values', i)}
          />
          <ChipListCard
            title="Сильні сторони"
            placeholder="Напр. Системність…"
            items={portrait.strengths}
            disabled={isPending}
            icon={<Sparkles className="h-4 w-4 text-[#5B3CC4]" aria-hidden="true" />}
            onAdd={(v) => handleAddChip('strengths', v)}
            onRemove={(i) => handleRemoveChip('strengths', i)}
          />
          <ChipListCard
            title="Точки росту"
            placeholder="Напр. Спокійний темп…"
            items={portrait.growthEdges}
            disabled={isPending}
            icon={<Compass className="h-4 w-4 text-[#1646CB]" aria-hidden="true" />}
            onAdd={(v) => handleAddChip('growthEdges', v)}
            onRemove={(i) => handleRemoveChip('growthEdges', i)}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <ChipListCard
            title="Що заряджає енергією"
            placeholder="Напр. Прогулянка, хороший сон…"
            items={portrait.energySources}
            disabled={isPending}
            surface="#C9F0C4"
            inkMuted="#2B4A2D"
            icon={<BatteryCharging className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />}
            onAdd={(v) => handleAddChip('energySources', v)}
            onRemove={(i) => handleRemoveChip('energySources', i)}
          />
          <ChipListCard
            title="Що забирає сили"
            placeholder="Напр. Недосип, хаос у задачах…"
            items={portrait.energyDrains}
            disabled={isPending}
            surface="#FFD6C4"
            inkMuted="#583425"
            icon={<BatteryLow className="h-4 w-4 text-[#B5451B]" aria-hidden="true" />}
            onAdd={(v) => handleAddChip('energyDrains', v)}
            onRemove={(i) => handleRemoveChip('energyDrains', i)}
          />
        </div>
      </section>

      {/* Future Map 1 / 3 / 5 / 10 years synced with life_aims dreams */}
      <section className={`${ui.studioTile} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              Карта майбутнього: 1 / 3 / 5 / 10 років
            </h2>
            <p className="text-[12.5px] text-[var(--life-text-muted)]">
              Живий зріз твоїх мрій із розділу «Цілі й проєкти» — єдина база без дублювання.
            </p>
          </div>
          <Link
            href="/life/plans"
            className="text-[13px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
          >
            Керувати мріями →
          </Link>
        </div>

        {dreams.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="Карта майбутнього поки чиста"
            description="Додай перші мрії з горизонтом 1, 3, 5 або 10 років у «Цілях і проєктах» — вони автоматично з’являться тут."
            action={
              <Link
                href="/life/plans"
                className="inline-flex min-h-9 items-center rounded-full bg-[#F5F5F3] px-4 text-[13px] font-semibold text-[#141518] hover:bg-black/10"
              >
                Перейти до мрій →
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {HORIZONS.map((h) => {
              const list = dreamsByHorizon.get(h.years) ?? [];
              return (
                <div
                  key={h.years}
                  className="flex flex-col gap-2.5 rounded-[20px] p-4"
                  style={{ backgroundColor: h.surface }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-semibold text-[#141518]">{h.label}</span>
                    <span className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-bold text-[#141518] tabular-nums">
                      {list.length}
                    </span>
                  </div>
                  {list.length === 0 ? (
                    <p className="text-[12.5px]" style={{ color: h.inkMuted }}>
                      Без мрій на цей горизонт
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {list.map((dream) => (
                        <li key={dream.id}>
                          <Link
                            href="/life/plans"
                            className="block rounded-[12px] bg-white/80 px-2.5 py-2 text-[13px] font-medium text-[#141518] transition-colors hover:bg-white"
                          >
                            <span className="line-clamp-2">{dream.title}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Personal Principles + Self Observations */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className={`${ui.studioTile} space-y-4 lg:col-span-6`}>
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              <BookOpen className="h-4.5 w-4.5 text-[#5B3CC4]" aria-hidden="true" />
              Особисті принципи
            </h2>
            <span className="text-[12px] text-[var(--life-text-muted)] tabular-nums">
              {initialProfile.principles.length}/30
            </span>
          </div>

          <form onSubmit={handleAddPrinciple} className="space-y-2">
            <input
              type="text"
              value={principleTitle}
              onChange={(e) => {
                setPrincipleTitle(e.target.value);
                if (principleError) setPrincipleError(null);
              }}
              maxLength={140}
              placeholder="Новий принцип, напр. «Спочатку сон, потім подвиги»"
              aria-label="Назва принципу"
              aria-invalid={principleError ? 'true' : undefined}
              aria-describedby={principleError ? 'life-principle-error' : undefined}
              className="min-h-10 w-full rounded-[12px] bg-[#F5F5F3] px-3.5 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
            />
            {principleError && (
              <p
                id="life-principle-error"
                role="alert"
                className="text-[12px] font-medium text-[#B62539]"
              >
                {principleError}
              </p>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={principleDetail}
                onChange={(e) => setPrincipleDetail(e.target.value)}
                maxLength={400}
                placeholder="Коротке пояснення (необов’язково)"
                aria-label="Пояснення принципу"
                className="min-h-10 min-w-0 flex-1 rounded-[12px] bg-[#F5F5F3] px-3.5 text-[13px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA] disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Додати
              </button>
            </div>
          </form>

          {initialProfile.principles.length === 0 ? (
            <EmptyState
              icon={<BookOpen className="h-5 w-5" />}
              title="Додай перший принцип"
              description="Прості правила, які економлять сили на щоденних рішеннях."
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {initialProfile.principles.map((p) => (
                <li key={p.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold text-[#141518]">{p.title}</p>
                    {p.detail && (
                      <p className="mt-0.5 text-[12.5px] text-[var(--life-text-muted)]">{p.detail}</p>
                    )}
                  </div>
                  {confirmDeletePrincipleId === p.id ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleDeletePrinciple(p.id)}
                        className="min-h-9 rounded-full bg-[#B62539] px-3 text-[12px] font-semibold text-white"
                      >
                        Видалити
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePrincipleId(null)}
                        className="min-h-9 rounded-full bg-[#F5F5F3] px-3 text-[12px] font-medium text-[#141518]"
                      >
                        Ні
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setConfirmDeletePrincipleId(p.id)}
                      aria-label={`Видалити принцип «${p.title}»`}
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--life-text-subtle)] hover:bg-black/5 hover:text-[#B62539]"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${ui.studioTile} space-y-4 lg:col-span-6`}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em] text-[#141518]">
              <Eye className="h-4.5 w-4.5 text-[#0E6B80]" aria-hidden="true" />
              Спостереження про себе
            </h2>
            {dismissedObsCount > 0 && (
              <button
                type="button"
                onClick={() => setShowDismissedObs((v) => !v)}
                className="min-h-9 rounded-full bg-[#F5F5F3] px-3.5 text-[12px] font-medium text-[#5A5F68] hover:text-[#141518]"
              >
                {showDismissedObs ? 'Активні' : `Архів (${dismissedObsCount})`}
              </button>
            )}
          </div>

          <form onSubmit={handleAddObservation} className="space-y-1.5">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={observationText}
                onChange={(e) => {
                  setObservationText(e.target.value);
                  if (observationError) setObservationError(null);
                }}
                maxLength={300}
                placeholder="Що помітив про свій ритм, фокус або втому?"
                aria-label="Нове спостереження"
                aria-invalid={observationError ? 'true' : undefined}
                aria-describedby={observationError ? 'life-obs-error' : undefined}
                className="min-h-10 min-w-0 flex-1 rounded-[12px] bg-[#F5F5F3] px-3.5 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
              <button
                type="submit"
                disabled={isPending}
                className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-full bg-[#F5F5F3] px-4 text-[13px] font-semibold text-[#141518] hover:bg-black/10 disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Записати
              </button>
            </div>
            {observationError && (
              <p
                id="life-obs-error"
                role="alert"
                className="text-[12px] font-medium text-[#B62539]"
              >
                {observationError}
              </p>
            )}
          </form>

          {visibleObservations.length === 0 ? (
            <EmptyState
              icon={<Eye className="h-5 w-5" />}
              title={showDismissedObs ? 'Архів спостережень порожній' : 'Поки без спостережень'}
              description={
                showDismissedObs
                  ? 'Приховані нотатки з’являться тут.'
                  : 'Фіксуй, що реально працює саме для тебе — це найкращий матеріал для правил дня.'
              }
            />
          ) : (
            <ul className="divide-y divide-[var(--life-separator)]">
              {visibleObservations.map((obs) => (
                <li key={obs.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-[13.5px] leading-relaxed text-[#141518]">{obs.text}</p>
                    <p className="mt-1 text-[11.5px] text-[var(--life-text-subtle)]">
                      {obs.createdAt ? obs.createdAt.split('-').reverse().join('.') : 'Запис'} ·{' '}
                      {obs.status === 'confirmed'
                        ? 'Підтверджено'
                        : obs.status === 'dismissed'
                          ? 'В архіві'
                          : 'Нове'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {obs.status !== 'confirmed' && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleObservationStatus(obs.id, 'confirmed')}
                        aria-label="Підтвердити спостереження"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#C9F0C4] text-[#0A7A53] hover:brightness-95"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                    {obs.status !== 'dismissed' && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleObservationStatus(obs.id, 'dismissed')}
                        aria-label="Приховати спостереження"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--life-text-subtle)] hover:bg-black/5 hover:text-[#141518]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
