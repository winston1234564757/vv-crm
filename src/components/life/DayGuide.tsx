'use client';
import Link from 'next/link';
import type {DayPlan} from '@/lib/life/services/plan';
import type {Plan} from '@/lib/life/domain/plan';
import type {Choice} from '@/lib/life/domain/day-guide';
import r from './rhythm.module.css';
import {DayRules} from './DayRules';
import {formatMinor} from '@/lib/life/domain/money';
import {durationLabel} from '@/lib/life/domain/dashboard';
import {focusNames as priorities} from '@/lib/life/domain/routines';

const modes={auto:'Автоматично',light:'Легкий день',steady:'Звичайний день',deep:'Посилений день'};
export function DayGuide({day,pending,save}:{day:DayPlan;pending:boolean;save:(b:Plan)=>void}){
  const g=day.guide;
  if(!g)return null;
  const c=g.selection,history=day.body.dayChoices??[];
  const apply=(next:Choice)=>save({...day.body,dayChoices:[next,...history].slice(0,366)});
  return <section className={r.panel}>
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className={r.sectionTitle}>{modes[g.mode]}</h2>
      <span className="text-sm tabular-nums">{durationLabel(g.free)} вільно до {c.endTime}</span>
    </div>
    <p className={`${r.muted} mt-1 text-sm`}>{g.reason}</p>
    {g.payment&&(g.payment.overdue>0||g.payment.day||g.payment.free<0)&&<Link className="block py-2 text-sm underline" href="/life/finance">
      {g.payment.overdue>0?'Прострочено · '+g.payment.overdue:g.payment.day?'Платіж · '+g.payment.day.split('-').reverse().join('.'):'Бюджет'} · {g.payment.free<0?'бракує ':'вільно '}{formatMinor(Math.abs(g.payment.free))} ↗
    </Link>}
    <div className="my-3 space-y-2">
      {g.slots.map(s=><div key={s.start} className="flex gap-4 text-sm">
        <span className="shrink-0 tabular-nums">{s.start}–{s.end}</span>
        {s.taskId?<Link className="break-words font-semibold underline" href={'/life/tasks/'+s.taskId}>{s.label} ↗</Link>:<strong>{s.label}</strong>}
      </div>)}
      {!g.slots.length&&<p>{g.focusId==='rest'?'Відпочинок. Залишаємо тільки попередні домовленості.':'Додаткових блоків немає. Вечір залишаємо вільним.'}</p>}
    </div>
    <p className="text-sm">{g.left?'До мінімуму тижня · '+g.left+' × '+g.minutes+' хв':'Тижневий мінімум виконано'} · <Link href="/life/tasks">Задач із терміном до сьогодні · {g.upcoming}</Link></p>
    {g.conflict&&<p className={r.notice}>Мінімум не вміщується в запропоновані блоки. Вибери інший день цього тижня.</p>}
    <details key={c.appliedAt}>
      <summary className="cursor-pointer py-3 font-medium">Змінити навантаження</summary>
      <div className="flex flex-wrap gap-2 py-2">
        {g.alternatives.map(id=><button key={id} disabled={pending} className={r.action} data-variant="quiet" onClick={()=>
          apply({...c,focus:id as Choice['focus'],mode:'auto'})}>{priorities[id as Choice['focus']]}</button>)}
        {g.manual&&<button disabled={pending} className={r.action} data-variant="quiet" onClick={()=>
          save({...day.body,dayChoices:history.filter(e=>e.day!==day.date)})}>Автоматично</button>}
      </div>
      <form onSubmit={e=>{
        e.preventDefault();const data=new FormData(e.currentTarget);
        apply({...c,mode:data.get('mode') as Choice['mode'],focus:data.get('focus') as Choice['focus'],
          label:String(data.get('label')),minutes:Number(data.get('minutes')),
          appliedAt:Date.now(),endTime:String(data.get('end')),busyMinutes:Number(data.get('busy')),receiptLimit:Number(data.get('limit'))});
      }}>
        <fieldset disabled={pending} className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-1">
          <label>Режим<select className={r.field} name="mode" defaultValue={c.mode}>
            {Object.entries(modes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label>Пріоритет<select className={r.field} name="focus" defaultValue={c.focus}>
            {Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label>Назва власного блоку<input className={r.field} maxLength={70} name="label" defaultValue={c.label}/></label>
          <label>Ліміт на додаткові блоки, хв<input className={r.field} type="number" name="minutes" min={5} max={240} defaultValue={c.minutes} required/></label>
          <label>Кінець роботи<input className={r.field} type="time" name="end" defaultValue={c.endTime} required/></label>
          <label>Зайнятий відтепер, хв<input className={r.field} type="number" name="busy" min="0" max="1440" defaultValue="0" required/></label>
          <label>Легший режим від кількості чеків<input className={r.field} type="number" name="limit" min="0" max="999" defaultValue={c.receiptLimit} required/></label>
          <p className="text-sm">0 вимикає сигнал CRM. Час завершення та поріг чеків діятимуть і завтра. Режим і зайнятість діють сьогодні.</p>
          <p className="text-sm sm:col-span-2 xl:col-span-1">Зміниться рекомендація. Задачі, платежі та їхні терміни залишаться на місці.</p>
          <button className={r.action}>Застосувати</button>
          {g.manual&&<button className={r.action} type="button" data-variant="quiet" onClick={()=>save({...day.body,dayChoices:history.filter((_,i)=>i!==history.findIndex(x=>x.day===day.date))})}>Скасувати останню зміну</button>}
        </fieldset>
      </form>
    </details>
    <DayRules day={day} pending={pending} change={rules=>save({...day.body,rules})}/>
  </section>;
}
