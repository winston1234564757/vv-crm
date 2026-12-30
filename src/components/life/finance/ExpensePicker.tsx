'use client';

import { useState, useSyncExternalStore } from 'react';
import { Settings2, Star } from 'lucide-react';
import { categoryKey, expenseCatalog, type ExpenseOption } from '@/lib/life/domain/expense-options';
import rhythm from '../rhythm.module.css';

type Props = {
  owner: string;
  items: ExpenseOption[];
  selected: string;
  onSelect: (key:string) => void;
};

export function expenseId(item: ExpenseOption) {
  return item.id ?? 'preset:' + item.name;
}

function preferenceId(item: ExpenseOption) {
  const index = expenseCatalog.findIndex(name => categoryKey(name) === categoryKey(item.name));
  return index < 0 ? item.id! : 'preset:' + expenseCatalog[index];
}

function subscribe(listener: () => void) {
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

export function ExpensePicker({ owner, items, selected, onSelect }: Props) {
  const key = 'life.expense.options.' + owner;
  const [query,setQuery] = useState('');
  const [manage,setManage] = useState(false);
  const [local,setLocal] = useState<string>();
  const saved = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key); } catch { return null; }
  }, () => null);
  const pins = new Set<string>();
  const hidden = new Set<string>();
  try {
    const prefs = JSON.parse(local ?? saved ?? '{}');
    for (const id of prefs.pins ?? []) pins.add(id);
    for (const id of prefs.hidden ?? []) hidden.add(id);
  } catch { /* Use all categories if stored preferences are unavailable. */ }

  function toggle(set:Set<string>, id:string) {
    if (set.has(id)) set.delete(id); else set.add(id);
    const next = JSON.stringify({ pins:[...pins],hidden:[...hidden] });
    setLocal(next);
    try { localStorage.setItem(key,next); } catch { /* Session only. */ }
  }

  const matches = items.filter(item => categoryKey(item.name).includes(categoryKey(query)));
  const visible = matches.filter(item => query.trim() || !hidden.has(preferenceId(item)) || selected === expenseId(item));
  const pinned = visible.filter(item => pins.has(preferenceId(item)));
  const rest = visible.filter(item => !pins.has(preferenceId(item)));
  const choice = items.find(item => expenseId(item) === selected);

  return (
    <section aria-label="Категорія витрати" className="min-w-0">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold">Категорія{choice ? ' · ' + choice.name : ''}</span>
        <button type="button" className="grid size-12 shrink-0 place-items-center" aria-expanded={manage}
          aria-label="Налаштувати категорії" onClick={() => setManage(!manage)}><Settings2 size={19}/></button>
      </div>
      <input type="search" className={rhythm.field} aria-label="Пошук категорії" placeholder="Знайти категорію"
        value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/>
      {manage ? <>
        <p className="my-2 text-sm">Вибери видимі категорії. Зірочка закріплює категорію вгорі.</p>
        {matches.map(item => {
          const id = preferenceId(item);
          return <div key={expenseId(item)} className="flex items-center gap-3 border-b border-[var(--life-separator)]">
            <label className="flex min-h-12 flex-1 items-center gap-2">
              <input type="checkbox" checked={!hidden.has(id)} onChange={() => toggle(hidden,id)}/>{item.name}
            </label>
            <button type="button" aria-pressed={pins.has(id)} aria-label={'Закріпити '+item.name}
              className="grid size-12 place-items-center" onClick={()=>toggle(pins,id)}>
              <Star size={19} fill={pins.has(id)?'currentColor':'none'}/>
            </button>
          </div>;
        })}
        <button type="button" className={rhythm.action} onClick={()=>{setQuery('');setManage(false);}}>Готово</button>
      </> : <div className="mt-2 flex max-h-[8.75rem] flex-wrap gap-1 overflow-y-auto">
        {[...pinned,...rest].map(item=><button type="button" key={expenseId(item)}
          className={`${rhythm.action} !min-h-11 !px-3 !text-sm`}
          data-variant={selected===expenseId(item)?'primary':'quiet'} aria-pressed={selected===expenseId(item)}
          onClick={()=>{onSelect(expenseId(item));setQuery('');}}>
          {pins.has(preferenceId(item)) && <Star size={13} fill="currentColor"/>}{item.name}
        </button>)}
        {!visible.length && <p className="py-2 text-sm">Спробуй іншу назву або зміни видимі категорії.</p>}
      </div>}
      {choice && !choice.id && <p className={`${rhythm.muted} mt-2 text-xs`}>Категорія з’явиться в обліку під час запису витрати.</p>}
    </section>
  );
}
