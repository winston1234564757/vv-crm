'use client';
import {useState} from 'react';
import {examples,focusNames,meetsRule,ruleSchema,triggerLimits,triggerNames,type Routine} from '@/lib/life/domain/routines';
import type {DayPlan} from '@/lib/life/services/plan';
import r from './rhythm.module.css';

const loads={light:'Легкий',steady:'Звичайний',deep:'Посилений'};
export function DayRules({day,pending,change}:{day:DayPlan;pending:boolean;change:(rules:Routine[])=>void}){
  const [draft,set]=useState<Routine|null>(null);
  const [revision,mark]=useState(day.revision);
  const rules=day.body.rules??[];
  const {decisions,context}=day.guide;
  const edit=(row:Routine)=>{mark(day.revision);set(row)};
  const allowed=rules.length<24;
  const result=draft&&meetsRule(draft,context);
  return <details className="border-t border-current/10">
    <summary className="cursor-pointer py-3 font-medium">Мої правила · {rules.filter(r=>r.enabled).length} активних</summary>
    <p className={r.muted}>Перша відповідна умова визначає пропозицію на день. Ручний вибір діє до кінця дня. Жодне правило не змінює задачі чи гроші.</p>
    <fieldset disabled={pending} className="grid min-w-0 gap-3 py-3">
      {!draft&&rules.map((row,i)=><div key={row.id} className="border-b border-current/10 pb-2">
        <b>{row.title}</b>
        <p className={r.muted}>{triggerNames[row.trigger]} {row.threshold} · {focusNames[row.focus]} · до {row.minutes} хв</p>
        <p className="text-sm">{decisions.find(d=>d.id===row.id)?.text} · зараз {context[row.trigger]??'—'}</p>
        <div className="flex flex-wrap gap-x-4 text-sm">
          <button className="min-h-11" onClick={()=>change(rules.map(x=>x.id===row.id?{...x,enabled:!x.enabled}:x))}>{row.enabled?'Вимкнути':'Увімкнути'}</button>
          {i>0&&<button onClick={()=>change([row,...rules.filter(x=>x.id!==row.id)])}>На початок</button>}
          <button onClick={()=>edit(row)}>Змінити</button>
          {allowed&&<button onClick={()=>edit({...row,id:crypto.randomUUID(),title:(row.title+' · копія').slice(0,70)})}>Копія</button>}
        </div>
      </div>)}
      {!draft&&allowed&&<div className="flex flex-wrap gap-2">
        <button className={r.action} onClick={()=>edit({...examples[0],id:crypto.randomUUID(),title:'',focus:'custom',mode:'steady'})}>+ Власне правило</button>
        {examples.map(e=><button className={r.action} data-variant="quiet" key={e.title}
          onClick={()=>edit({...e,id:crypto.randomUUID()})}>{e.title}</button>)}
      </div>}
      {draft&&<form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1" onSubmit={e=>{
        e.preventDefault();if(!ruleSchema.safeParse(draft).success||revision!==day.revision)return;
        change(rules.some(x=>x.id===draft.id)?rules.map(x=>x.id===draft.id?draft:x):[...rules,draft]);set(null);
      }}>
        <label>Назва або дія<input className={r.field} maxLength={70} required value={draft.title} onChange={e=>set({...draft,title:e.target.value})}/></label>
        <label>Умова<select className={r.field} value={draft.trigger} onChange={e=>set({...draft,trigger:e.target.value as Routine['trigger'],threshold:1})}>
          {Object.entries(triggerNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Поріг<input className={r.field} type="number" min={1} max={triggerLimits[draft.trigger]} value={draft.threshold||''} required onChange={e=>set({...draft,threshold:Number(e.target.value)})}/></label>
        <label>Сценарій<select className={r.field} value={draft.focus} onChange={e=>set({...draft,focus:e.target.value as Routine['focus']})}>
          {Object.entries(focusNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Навантаження<select className={r.field} value={draft.mode} onChange={e=>set({...draft,mode:e.target.value as Routine['mode']})}>
          {Object.entries(loads).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>До хвилин<input className={r.field} type="number" min={5} max={240} required value={draft.minutes||''} onChange={e=>set({...draft,minutes:Number(e.target.value)})}/></label>
        <p className="sm:col-span-2 xl:col-span-1" aria-live="polite">{revision!==day.revision?'План змінився. Відкрий правило знову.':
          'Попередній перегляд · '+(result===null?'немає даних':result?'умова виконана':'умова не виконана')+' · зараз '+(context[draft.trigger]??'—')}</p>
        <button className={r.action} disabled={revision!==day.revision||!ruleSchema.safeParse(draft).success}>Зберегти</button>
        <button className={r.action} data-variant="quiet" type="button" onClick={()=>set(null)}>Скасувати</button>
        {rules.some(x=>x.id===draft.id)&&<button type="button" onClick={()=>{change(rules.filter(x=>x.id!==draft.id));set(null)}}>Видалити правило</button>}
      </form>}
    </fieldset>
  </details>;
}
