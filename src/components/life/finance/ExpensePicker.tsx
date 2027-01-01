'use client';

import { useState, useSyncExternalStore } from 'react';
import { Search, Settings2, Star } from 'lucide-react';
import { categoryKey, expenseCatalog, type ExpenseOption } from '@/lib/life/domain/expense-options';

type Props = {
  owner: string;
  items: ExpenseOption[];
  selected: string;
  onSelect: (key: string) => void;
};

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

export function ExpensePicker({ owner, items, selected, onSelect }: Props) {
  const key = 'life.expense.options.' + owner;
  const [query, setQuery] = useState('');
  const [manage, setManage] = useState(false);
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

  const matches = items.filter((item) => categoryKey(item.name).includes(categoryKey(query)));
  const visible = matches.filter(
    (item) => query.trim() || !hidden.has(preferenceId(item)) || selected === expenseId(item),
  );
  const pinned = visible.filter((item) => pins.has(preferenceId(item)));
  const rest = visible.filter((item) => !pins.has(preferenceId(item)));
  const choice = items.find((item) => expenseId(item) === selected);
  const customSelectedName =
    !choice && selected.startsWith('preset:') ? selected.slice('preset:'.length).trim() : '';
  const selectedLabel = choice?.name ?? customSelectedName;
  const trimmedQuery = query.trim();
  const hasExactMatch =
    trimmedQuery.length > 0 &&
    items.some((item) => categoryKey(item.name) === categoryKey(trimmedQuery));

  return (
    <section aria-label="Категорія витрати" className="min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12.5px] font-medium text-[var(--life-text-muted)]">
          Категорія{selectedLabel ? ` · ${selectedLabel}` : ''}
        </span>
        <button
          type="button"
          className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--life-surface-subtle)] px-2.5 text-[12px] font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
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
          aria-label="Пошук категорії"
          placeholder="Знайти категорію…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault();
          }}
          className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] pl-8 pr-3 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
        />
      </div>

      {manage ? (
        <div className="max-h-48 divide-y divide-[var(--life-separator)]/70 overflow-y-auto rounded-[14px] bg-[var(--life-surface-subtle)] px-3">
          {matches.map((item) => {
            const id = preferenceId(item);
            return (
              <div key={expenseId(item)} className="flex items-center justify-between gap-2 py-2">
                <label className="flex flex-1 items-center gap-2 text-[13px] text-[#141518]">
                  <input
                    type="checkbox"
                    checked={!hidden.has(id)}
                    onChange={() => toggle(hidden, id)}
                    className="accent-[#141518]"
                  />
                  {item.name}
                </label>
                <button
                  type="button"
                  aria-pressed={pins.has(id)}
                  aria-label={`Закріпити ${item.name}`}
                  className="grid h-8 w-8 place-items-center rounded-full text-[#141518] hover:bg-white"
                  onClick={() => toggle(pins, id)}
                >
                  <Star className="h-4 w-4" fill={pins.has(id) ? '#141518' : 'none'} />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex max-h-36 flex-wrap gap-1.5 overflow-y-auto pt-0.5">
          {[...pinned, ...rest].map((item) => {
            const isSelected = selected === expenseId(item);
            return (
              <button
                type="button"
                key={expenseId(item)}
                aria-pressed={isSelected}
                onClick={() => {
                  onSelect(expenseId(item));
                  setQuery('');
                }}
                className={`inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium transition-colors ${
                  isSelected
                    ? 'bg-[#141518] text-[#FCFCFA]'
                    : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[var(--life-surface-muted)]'
                }`}
              >
                {pins.has(preferenceId(item)) && (
                  <Star className="h-3 w-3" fill="currentColor" aria-hidden="true" />
                )}
                {item.name}
              </button>
            );
          })}
          {customSelectedName ? (
            <button
              type="button"
              aria-pressed="true"
              onClick={() => onSelect(`preset:${customSelectedName}`)}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#141518] px-3 text-[13px] font-medium text-[#FCFCFA]"
            >
              {customSelectedName}
            </button>
          ) : null}
          {trimmedQuery.length > 0 && !hasExactMatch ? (
            <button
              type="button"
              onClick={() => {
                onSelect(`preset:${trimmedQuery}`);
                setQuery('');
              }}
              className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[#C8DFFE] px-3 text-[13px] font-semibold text-[#141518] hover:brightness-95"
            >
              + Створити «{trimmedQuery}»
            </button>
          ) : null}
          {!visible.length && !trimmedQuery && (
            <p className="py-2 text-[13px] text-[var(--life-text-muted)]">
              Нічого не знайдено. Спробуй іншу назву.
            </p>
          )}
        </div>
      )}

      {((choice && !choice.id) || Boolean(customSelectedName)) && (
        <p className="text-[11.5px] text-[var(--life-text-subtle)]">
          Категорія автоматично додасться в облік під час збереження.
        </p>
      )}
    </section>
  );
}
