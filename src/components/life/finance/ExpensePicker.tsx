'use client';

import { useState, useSyncExternalStore } from 'react';
import {
  Bus,
  Car,
  ChevronDown,
  Coffee,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gift,
  GraduationCap,
  HeartHandshake,
  HeartPulse,
  Home,
  KeyRound,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Settings2,
  Shirt,
  ShoppingCart,
  Sparkles,
  Star,
  Tag,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { categoryKey, expenseCatalog, type ExpenseOption } from '@/lib/life/domain/expense-options';

type ArchivedCategoryChip = {
  id: string;
  name: string;
};

type Props = {
  owner: string;
  items: ExpenseOption[];
  selected: string;
  onSelect: (key: string) => void;
  archivedCategories?: ArchivedCategoryChip[];
  onRestoreCategory?: (id: string) => Promise<boolean>;
};

const COLLAPSED_LIMIT = 9;

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  продукти: ShoppingCart,
  кава: Coffee,
  'кафе й доставка': Utensils,
  дім: Home,
  'оренда житла': KeyRound,
  'комунальні послуги': Zap,
  "зв'язок та інтернет": Wifi,
  транспорт: Bus,
  авто: Car,
  пальне: Fuel,
  "здоров'я": HeartPulse,
  'догляд за собою': Sparkles,
  'одяг і взуття': Shirt,
  спорт: Dumbbell,
  освіта: GraduationCap,
  підписки: Repeat,
  дозвілля: Gamepad2,
  подарунки: Gift,
  благодійність: HeartHandshake,
  інше: Tag,
};

function iconForCategory(name: string): LucideIcon {
  return CATEGORY_ICON_MAP[categoryKey(name)] ?? Tag;
}

export function expenseId(item: ExpenseOption) {
  return item.id ?? 'preset:' + item.name;
}

function preferenceId(item: ExpenseOption) {
  const index = expenseCatalog.findIndex((name) => categoryKey(name) === categoryKey(item.name));
  return index < 0 ? item.id! : 'preset:' + expenseCatalog[index];
}

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

export function ExpensePicker({
  owner,
  items,
  selected,
  onSelect,
  archivedCategories = [],
  onRestoreCategory,
}: Props) {
  const key = 'life.expense.options.' + owner;
  const [query, setQuery] = useState('');
  const [manage, setManage] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [local, setLocal] = useState<string>();
  const saved = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    () => null,
  );
  const pins = new Set<string>();
  const hidden = new Set<string>();
  try {
    const prefs = JSON.parse(local ?? saved ?? '{}');
    for (const id of prefs.pins ?? []) pins.add(id);
    for (const id of prefs.hidden ?? []) hidden.add(id);
  } catch {
    /* Use all categories if stored preferences are unavailable. */
  }

  function toggle(set: Set<string>, id: string) {
    if (set.has(id)) set.delete(id);
    else set.add(id);
    const next = JSON.stringify({ pins: [...pins], hidden: [...hidden] });
    setLocal(next);
    try {
      localStorage.setItem(key, next);
    } catch {
      /* Session only. */
    }
  }

  const trimmedQuery = query.trim();
  const matches = items.filter((item) => categoryKey(item.name).includes(categoryKey(trimmedQuery)));
  const visible = matches.filter(
    (item) => trimmedQuery || !hidden.has(preferenceId(item)) || selected === expenseId(item),
  );
  const pinned = visible.filter((item) => pins.has(preferenceId(item)));
  const rest = visible.filter((item) => !pins.has(preferenceId(item)));
  const ordered = [...pinned, ...rest];

  const choice = items.find((item) => expenseId(item) === selected);
  const customSelectedName =
    !choice && selected.startsWith('preset:') ? selected.slice('preset:'.length).trim() : '';
  const selectedLabel = choice?.name ?? customSelectedName;
  const hasExactMatch =
    trimmedQuery.length > 0 &&
    items.some((item) => categoryKey(item.name) === categoryKey(trimmedQuery));
  const archivedMatches = trimmedQuery.length > 0
    ? archivedCategories.filter((cat) => categoryKey(cat.name).includes(categoryKey(trimmedQuery)))
    : [];
  const exactArchivedMatch = trimmedQuery.length > 0
    ? archivedCategories.find((cat) => categoryKey(cat.name) === categoryKey(trimmedQuery))
    : undefined;

  async function handleRestore(cat: ArchivedCategoryChip) {
    if (!onRestoreCategory || restoringId) return;
    setRestoreError(null);
    setRestoringId(cat.id);
    try {
      const ok = await onRestoreCategory(cat.id);
      if (ok) {
        onSelect(cat.id);
        setQuery('');
      } else {
        setRestoreError('Не вдалося відновити категорію. Спробуй ще раз.');
      }
    } finally {
      setRestoringId(null);
    }
  }

  // Keep the selected category visible even when collapsed to Top 9
  const showAllNow = expanded || trimmedQuery.length > 0;
  let displayed = showAllNow ? ordered : ordered.slice(0, COLLAPSED_LIMIT);
  if (!showAllNow && choice && !displayed.some((item) => expenseId(item) === selected)) {
    displayed = [choice, ...ordered.slice(0, COLLAPSED_LIMIT - 1)];
  }
  const hiddenCount = Math.max(0, ordered.length - displayed.length);

  return (
    <section aria-label="Категорія витрати" className="min-w-0 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[var(--life-text-muted)]">
          Категорія{selectedLabel ? ` · ${selectedLabel}` : ''}
        </span>
        <button
          type="button"
          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[12px] font-medium text-[var(--life-text-muted)] transition-colors hover:text-[#141518]"
          aria-expanded={manage}
          aria-label="Налаштувати категорії"
          onClick={() => setManage(!manage)}
        >
          <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
          {manage ? 'Готово' : 'Обрані'}
        </button>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--life-text-subtle)]"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Пошук або нова категорія"
          placeholder="Знайти або створити нову категорію…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] pl-8 pr-3 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[#141518]/15"
        />
      </div>

      {manage ? (
        <div className="grid grid-cols-1 gap-1.5 rounded-[16px] bg-[var(--life-surface-subtle)] p-2.5 sm:grid-cols-2">
          {matches.map((item) => {
            const id = preferenceId(item);
            const Icon = iconForCategory(item.name);
            return (
              <div
                key={expenseId(item)}
                className="flex items-center justify-between gap-2 rounded-[11px] bg-white/85 px-2.5 py-1.5"
              >
                <label className="flex min-w-0 flex-1 items-center gap-2 text-[12.5px] font-medium text-[#141518]">
                  <input
                    type="checkbox"
                    checked={!hidden.has(id)}
                    onChange={() => toggle(hidden, id)}
                    className="accent-[#141518]"
                  />
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--life-text-muted)]" aria-hidden="true" />
                  <span className="truncate">{item.name}</span>
                </label>
                <button
                  type="button"
                  aria-pressed={pins.has(id)}
                  aria-label={`Закріпити ${item.name}`}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[#141518] hover:bg-[var(--life-surface-subtle)]"
                  onClick={() => toggle(pins, id)}
                >
                  <Star className="h-3.5 w-3.5" fill={pins.has(id) ? '#141518' : 'none'} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {customSelectedName ? (
              <button
                type="button"
                aria-pressed="true"
                onClick={() => onSelect(`preset:${customSelectedName}`)}
                className="flex min-h-9 min-w-0 items-center gap-2 rounded-[12px] bg-[#141518] px-2.5 text-left text-[12.5px] font-medium text-[#FCFCFA]"
              >
                <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">{customSelectedName}</span>
              </button>
            ) : null}

            {displayed.map((item) => {
              const idKey = expenseId(item);
              const isSelected = selected === idKey;
              const isPinned = pins.has(preferenceId(item));
              const Icon = iconForCategory(item.name);
              return (
                <button
                  type="button"
                  key={idKey}
                  aria-pressed={isSelected}
                  onClick={() => {
                    onSelect(idKey);
                    setQuery('');
                  }}
                  className={`flex min-h-9 min-w-0 items-center gap-2 rounded-[12px] px-2.5 text-left text-[12.5px] font-medium transition-colors ${
                    isSelected
                      ? 'bg-[#141518] text-[#FCFCFA] shadow-[0_4px_12px_-6px_rgba(20,21,24,0.45)]'
                      : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[var(--life-surface-muted)]'
                  }`}
                >
                  {isPinned ? (
                    <Star
                      className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-[#FFDF91]' : 'text-[#B45309]'}`}
                      fill="currentColor"
                      aria-hidden="true"
                    />
                  ) : (
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${isSelected ? 'text-white/85' : 'text-[var(--life-text-muted)]'}`}
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">{item.name}</span>
                </button>
              );
            })}

            {archivedMatches.length > 0 && onRestoreCategory
              ? archivedMatches.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    disabled={restoringId === cat.id}
                    onClick={() => handleRestore(cat)}
                    className="col-span-2 flex min-h-10 items-center justify-center gap-1.5 rounded-[12px] bg-[#C9F0C4] px-3 text-[12.5px] font-semibold text-[#141518] transition-all hover:brightness-95 disabled:opacity-60 sm:col-span-3"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {restoringId === cat.id
                      ? `Відновлюю «${cat.name}»…`
                      : `Відновити з архіву «${cat.name}»`}
                  </button>
                ))
              : null}

            {trimmedQuery.length > 0 && !hasExactMatch && !exactArchivedMatch ? (
              <button
                type="button"
                onClick={() => {
                  onSelect(`preset:${trimmedQuery}`);
                  setQuery('');
                }}
                className="col-span-2 flex min-h-9 items-center justify-center gap-1.5 rounded-[12px] bg-[#C8DFFE] px-3 text-[12.5px] font-semibold text-[#141518] transition-all hover:brightness-95 sm:col-span-3"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Створити «{trimmedQuery}»
              </button>
            ) : null}
          </div>

          {restoreError ? (
            <p role="alert" className="text-[12px] text-[var(--life-error)]">
              {restoreError}
            </p>
          ) : null}

          {!trimmedQuery && (hiddenCount > 0 || expanded) ? (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex min-h-8 w-full items-center justify-center gap-1.5 rounded-[11px] bg-[var(--life-surface-subtle)]/75 text-[12px] font-medium text-[var(--life-text-muted)] transition-colors hover:bg-[var(--life-surface-subtle)] hover:text-[#141518]"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${expanded ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
              {expanded ? 'Згорнути список' : `Показати ще ${hiddenCount} категорій`}
            </button>
          ) : null}

          {!ordered.length && !trimmedQuery ? (
            <p className="py-1 text-[12.5px] text-[var(--life-text-muted)]">
              Усі категорії приховані. Натисни «Обрані», щоб повернути потрібні.
            </p>
          ) : null}
        </div>
      )}

      {((choice && !choice.id) || Boolean(customSelectedName)) ? (
        <p className="text-[11.5px] text-[var(--life-text-subtle)]">
          Категорія автоматично додасться в облік під час збереження.
        </p>
      ) : null}
    </section>
  );
}
