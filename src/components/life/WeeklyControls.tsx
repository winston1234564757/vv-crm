'use client';

import { useState } from 'react';
import { CalendarDays, Check, Undo2 } from 'lucide-react';
import { thisWeek, toggleShift, type Rhythm } from '@/lib/life/domain/week';
import styles from './rhythm.module.css';

type Props = {
  date: string;
  rhythm: Rhythm;
  receipts?: number;
  disabled: boolean;
  save: (value: Rhythm) => void;
};

export function WeeklyControls({date, rhythm, receipts, disabled, save}: Props) {
  const [open, setOpen] = useState(false);
  const busy = rhythm.shifts.includes(date);
  const total = thisWeek(rhythm.sessions, date);
  const undo = rhythm.sessions.indexOf(date);
  return <section className="mb-4 border-y border-[var(--life-separator)] py-2" aria-label="Мінімум дня">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" aria-pressed={busy} className={`${styles.action} max-sm:!px-2 max-sm:!text-sm`} data-variant={busy?'secondary':'quiet'}
        disabled={disabled} onClick={()=>save(toggleShift(rhythm,date))}>
        {busy?<Undo2 size={17}/>:<Check size={17}/>} {busy?'Скасувати позначку':'Важка зміна'}
      </button>
      <span className="mr-auto text-sm empty:hidden max-sm:order-last" aria-live="polite">{busy?'Мінімум дня виконано. Вечір вільний.':
        receipts ? 'Чеків у CRM сьогодні · '+receipts : ''}</span>
      <button type="button" className={`${styles.action} max-sm:!px-2 max-sm:!text-sm`} data-variant="quiet" aria-expanded={open}
        aria-label={`Тиждень · ${total}/${rhythm.blocks} по ${rhythm.minutes} хв`}
        onClick={()=>setOpen(!open)}><CalendarDays size={17}/> Тиждень · {total}/{rhythm.blocks}<span className="hidden sm:inline">по {rhythm.minutes} хв</span></button>
    </div>
    {open && <div className="space-y-3 py-4">
      <h2 className={styles.sectionTitle}>Стратегічні справи цього тижня</h2>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={styles.action} disabled={disabled}
          onClick={()=>save({...rhythm,sessions:[...rhythm.sessions,date].sort().slice(-1000)})}>Блок виконано</button>
        {undo>=0 && <button type="button" className={styles.action} data-variant="quiet" disabled={disabled}
          onClick={()=>save({...rhythm,sessions:rhythm.sessions.filter((_,i)=>i!==undo)})}>Скасувати один блок</button>}
      </div>
      <form className="flex flex-wrap items-end gap-3 text-sm" onSubmit={e=>{
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        save({...rhythm,blocks:Number(f.get('blocks')),minutes:Number(f.get('minutes'))});
      }}>
        <label>Блоків<input name="blocks" required type="number" min={1} max={14} defaultValue={rhythm.blocks} className={styles.field}/></label>
        <label>Хвилин на блок<input name="minutes" required type="number" min={5} max={180} step={5} defaultValue={rhythm.minutes} className={styles.field}/></label>
        <button type="submit" disabled={disabled} className={styles.action} data-variant="quiet">Зберегти план</button>
      </form>
    </div>}
  </section>;
}
