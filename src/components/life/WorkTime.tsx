'use client';
import type {WorkValue} from '@/lib/life/services/work-value';
import type {Plan} from '@/lib/life/domain/plan';
import {formatMinor} from '@/lib/life/domain/money';
import s from './journal.module.css';

export function workLabel(n:number){
  return n===0?'менше хвилини':[(n>=60?Math.floor(n/60)+' год':''),(n%60?n%60+' хв':'')].filter(Boolean).join(' ');
}
type Props={today:string;body:Plan;work?:WorkValue|null;busy:boolean;apply:(rows:NonNullable<Plan['workTime']>)=>void};
export function WorkTime({today,work,body,busy,apply}:Props){
  if(!work)return <p>Не вдалося отримати дохід для порівняння. Спробуй оновити сторінку.</p>;
  const existing=body.workTime??[],prev=existing.find(w=>w.month===work.month);
  return <section className={s.paper}>
    <h2>Ціна в годинах роботи</h2>
    <p>З початку місяця до {work.through} · {formatMinor(work.income)} · {work.minutes?workLabel(work.minutes):'Час не вказано'}</p>
    <small>Для порівняння беремо фактичні виплати CRM та вибрані доходи один раз. У картці покупки показуємо час за фактичною оплатою або за оцінкою до оплати.</small>
    {(!work.income||!work.minutes)&&<p>Потрібні дохід і час за один період.</p>}
    <details><summary>Робочий час і джерела</summary>
      <form onSubmit={e=>{
        e.preventDefault();
        const d=new FormData(e.currentTarget);
        const minutes=Number(d.get('hours'))*60+Number(d.get('minutes'));
        const row={month:work.month,through:today,minutes,included:d.getAll('source').map(String)};
        apply([row,...existing.filter(w=>w.month!==work.month)].slice(0,120));
      }}>
        <fieldset disabled={busy} className={s.stack}>
          <p>Уся фактична робота від 1 числа до {today}, без перерв. Оновлюй підсумок вручну.</p>
          <div className={s.line}>
            <label>Годин<input type="number" name="hours" min={0} max={Number(today.slice(-2))*24-1} defaultValue={Math.floor(work.minutes/60)} required/></label>
            <label>Хвилин<input type="number" name="minutes" min={0} max={59} defaultValue={work.minutes%60} required/></label>
          </div>
          {work.choices.map(c=><label key={c.id} className={s.line}>
            <input type="checkbox" className="!w-auto" name="source" value={c.id} defaultChecked={prev?.included.includes(c.id)}/>{c.name}
          </label>)}
          <small>Додай лише заробіток. Не включай позики та повернення коштів.</small>
          <button className={s.primary}>Оновити за поточний місяць</button>
        </fieldset>
      </form>
    </details>
  </section>;
}
