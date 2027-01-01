'use client';
import {useState,useTransition} from 'react';
import Link from 'next/link';
import {taskFromStep} from '@/app/life/(app)/areas/actions';
import {JournalMedia} from './JournalMedia';
import type {DayPlan} from '@/lib/life/services/plan';
import type {Plan} from '@/lib/life/domain/plan';
import {eventNames,type ProjectEvent} from '@/lib/life/domain/project-history';
import r from './rhythm.module.css';

type Props={day:DayPlan;id:string;projects:{id:string;name:string}[];tasks:{id:string;status:string}[];busy:boolean;save:(body:Plan,done?:()=>void)=>void};
const states={pause:'На паузі',finish:'Завершено',active:'У роботі'};
export function ProjectHistory({day,id,projects,busy,save,tasks}:Props){
  const [pending,start]=useTransition();
  const [step,write]=useState('');
  const [reason,pick]=useState('size');
  const [kind,select]=useState<ProjectEvent['kind']>('work');
  const [message,report]=useState('');
  const h=day.histories?.[id];
  if(!h)return null;
  const all=day.body.projectLog??[];
  const rows=all.filter(e=>e.project===id);
  return <section className="grid min-w-0 gap-2 border-y border-current/10 py-3 text-sm">
    <div className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
      <strong>{states[h.state as keyof typeof states]}</strong>
      <span>Днів · {h.elapsed}</span>
      <span>{h.minutes?'Записано · '+Math.floor(h.minutes/60)+' год '+h.minutes%60+' хв':'Час не записано'}</span>
      <span>Останній рух · {h.moved}</span>
    </div>
    {h.state==='active'&&h.next&&<p>Далі · {h.next}</p>}
    {h.state!=='active'&&<><p>{h.reason}</p><p>Залишилося задач · {h.missing.length} · Критеріїв · {h.criteria.length}</p></>}
    {h.stuck&&<p role="status">Були повторні перенесення або тиждень без руху. Який крок займе 10 хвилин?</p>}
    {h.state==='active'&&<details>
      <summary className="cursor-pointer py-2 font-medium">Я застряг</summary>
      <label>Що заважає?<select className={r.field} value={reason} onChange={e=>pick(e.target.value)}>
        <option value="size">Надто велика справа</option><option value="wait">Чекаю відповіді</option>
        <option value="energy">Мало сил</option><option value="unclear">Неясно, з чого почати</option>
      </select></label>
      <p className="my-2">{reason==='size'?'Обери один результат, який побачиш за 10 хвилин.':reason==='wait'?'Кому й про що можна нагадати одним повідомленням?':reason==='energy'?'Підготуй один матеріал і зроби паузу.':'Запиши одне питання, відповідь на яке дозволить рухатись далі.'}</p>
      <label>Найменший крок<input className={r.field} value={step} maxLength={140} onChange={e=>write(e.target.value)}/></label>
      <button disabled={!step.trim()||busy} className={r.action} onClick={()=>{
        const event:ProjectEvent={id:crypto.randomUUID(),kind:'step',day:day.date,project:id,text:step.trim(),minutes:0,link:'',dependency:''};
        save({...day.body,projectLog:[event,...all]},()=>write(''));
      }}>Записати крок</button>
    </details>}
    {h.state==='active'&&rows.filter(e=>e.kind==='step').slice(0,1).map(e=>tasks.some(t=>t.id===e.id)?
      <Link key={e.id} href={'/life/tasks/'+e.id} className={r.destination}>Відкрити задачу цього кроку</Link>:
      <button key={e.id} className={r.action} data-variant="secondary" disabled={busy||pending}
        onClick={()=>start(async()=>{try{report(await taskFromStep(day.revision,e.id)||'Задачу створено');}
          catch{report('Не вдалося підтвердити задачу. Повтори з цього кроку.');}})}>Створити задачу · {e.text}</button>)}
    {message&&<span role="status">{message}</span>}
    <details>
      <summary className="cursor-pointer py-2 font-semibold">Час, рішення й історія · {rows.length}</summary>
      <form onSubmit={ev=>{
        ev.preventDefault();
        const form=ev.currentTarget,data=new FormData(form);
        const field=(k:string)=>String(data.get(k)??'').trim();
        if(!field('text'))return report('Опиши результат або причину.');
        const entry={id:crypto.randomUUID(),day:day.date,kind,project:id,text:field('text'),minutes:Number(field('minutes')),link:field('link'),dependency:field('dependency')};
        save({...day.body,projectLog:[entry,...all]},()=>{form.reset();select('work');report('Збережено');});
      }}>
        <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
          <label>Подія<select className={r.field} value={kind} onChange={e=>{select(e.target.value as ProjectEvent['kind']);report('');}}>
            {Object.entries(eventNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}
          </select></label>
          <label>Витрачено хвилин<input className={r.field} name="minutes" type="number" min="1" max="1440" required={kind==='work'}/></label>
          <label className="sm:col-span-2">{kind==='pause'?'Чому зупиняєшся?':kind==='finish'?'Результат і висновки':kind==='step'?'Що зробиш за 10 хвилин?':'Що змінилося?'}
            <textarea className={r.field} required name="text" maxLength={600}/></label>
          <label>Посилання<input type="url" className={r.field} name="link" pattern="https://.+" placeholder="https://" maxLength={800}/></label>
          <label>Залежить від<select className={r.field} name="dependency"><option value="">Без залежності</option>
          {projects.filter(p=>p.id!==id).map(p=><option value={p.id} key={p.id}>{p.name}</option>)}</select></label>
          {(kind==='pause'||kind==='finish')&&<p className="sm:col-span-2">Відкриті задачі ({h.missing.length}) й критерії ({h.criteria.length}) збережуться. Статус зміниться тільки в паспорті.</p>}
          <button className={r.action}>{['finish','pause','resume'].includes(kind)?eventNames[kind]:'Додати запис'}</button>
        </fieldset>
      </form>
      {rows.map(e=><article key={e.id} className="mt-3 border-t border-current/10 pt-2">
        <strong>{e.day} · {eventNames[e.kind]}{e.minutes?' · '+e.minutes+' хв':''}</strong>
        <p className="whitespace-pre-wrap">{e.text}</p>
        <JournalMedia entry={e.id}/>
        {e.link&&<a className={r.destination} rel="noreferrer" target="_blank" href={e.link}>Відкрити матеріал</a>}
        {e.dependency&&<p>Залежність · {projects.find(p=>p.id===e.dependency)?.name??'Недоступний проєкт'}</p>}
        <button className={r.action} data-variant="quiet" disabled={busy} onClick={()=>{if(window.confirm('Видалити запис разом із вкладенням? Підсумок оновиться, створена задача залишиться.'))save({...day.body,projectLog:all.filter(x=>x.id!==e.id)});}}>Видалити запис</button>
      </article>)}
    </details>
  </section>;
}
