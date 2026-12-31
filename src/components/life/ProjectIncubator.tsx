'use client';

import { useEffect, useState } from 'react';
import { pendingIdeas, reviewIn72Hours, type Incubator } from '@/lib/life/domain/plan';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import rhythm from './rhythm.module.css';

type Idea = Incubator['ideas'][number];
type Props = {
  data: Incubator;
  histories?:Record<string,{state:string}>;
  projects: LifeProjectRow[];
  tasks: { project_id: string | null; status: string }[];
  busy: boolean;
  save: (value: Incubator, done?: () => void) => void;
  launch: (idea: Idea) => void;
};

export function ProjectIncubator({data, projects, tasks, busy, save, launch, histories}: Props) {
  const [name, setName] = useState('');
  const [limit, setLimit] = useState('');
  const [now, setNow] = useState(0);
  const [confirm, setConfirm] = useState('');
  useEffect(()=>{
    const update = ()=>setNow(Date.now());
    const first = window.setTimeout(update,0);
    const timer = window.setInterval(update,60000);
    return ()=>{clearTimeout(first); clearInterval(timer);};
  },[]);
  const ideas = pendingIdeas(data, projects);
  const active = projects.filter(p=>!p.archived_at&&(histories?.[p.id]?.state??'active')==='active');
  const activeIds = new Set(active.map(p=>p.id));
  const open = tasks.filter(t=>t.status==='todo' && t.project_id && activeIds.has(t.project_id)).length;
  const deadlines = active.map(p=>p.passport?.deadline).filter(Boolean).sort();
  const ready = ideas.filter(i=>i.reviewAt<=now).length;
  const action = rhythm.action+' text-sm';
  function replace(idea: Idea, reviewAt: number) {
    save({limit:data.limit,ideas:ideas.map(i=>i.id===idea.id?{...i,reviewAt}:i)});
  }
  return <details className="border-y border-[var(--life-separator)] text-sm">
    <summary className="cursor-pointer py-3 font-medium">
      Інкубатор · {ideas.length} {ready>0 && <strong className="text-[var(--life-accent)]"> · До перегляду {ready}</strong>}
      <span className={rhythm.muted}> · У роботі {active.length} з {data.limit}</span>
    </summary>
    <fieldset disabled={busy} className="min-w-0 space-y-3 pb-4">
      <p>Відкритих задач · {open}{deadlines[0] && ' · Найближчий строк проєкту '+deadlines[0]}</p>
      {active.length>=data.limit && <p>Орієнтир досягнуто. Перед стартом перевір, коли матимеш час на першу дію.</p>}
      <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{
        e.preventDefault();
        if (!limit) return;
        save({ideas,limit:Number(limit)},()=>setLimit(''));
      }}>
        <label>Орієнтир активних проєктів
          <input className={rhythm.field} type="number" min={1} max={99} step={1} required placeholder={String(data.limit)}
            value={limit} onChange={e=>setLimit(e.target.value)}/>
        </label>
        <button className={action} data-variant="secondary" disabled={!limit}>Змінити</button>
      </form>
      <form className="flex flex-wrap gap-2" onSubmit={e=>{
        e.preventDefault();
        if (!name.trim() || ideas.length>=100) return;
        save({limit:data.limit,ideas:[...ideas,{id:crypto.randomUUID(),name:name.trim(),reviewAt:0}]},()=>setName(''));
      }}>
        <label className="min-w-0 flex-1 basis-52"><span className="sr-only">Ідея проєкту</span>
          <input className={rhythm.field} required maxLength={150} placeholder="Ідея проєкту" value={name} onChange={e=>setName(e.target.value)}/>
        </label>
        <button className={action} disabled={!name.trim() || ideas.length>=100}>Зберегти ідею</button>
      </form>
      {ideas.length>=100 && <p>В інкубаторі 100 ідей. Переглянь їх перед додаванням нової.</p>}
      {ideas.map(idea=><div className="flex flex-wrap items-center gap-2 border-t border-[var(--life-separator)] pt-2" key={idea.id}>
        <div className="min-w-0 flex-1 basis-44 [overflow-wrap:anywhere]">
          <strong>{idea.name}</strong>
          <p className={rhythm.muted}>{idea.reviewAt>now
            ? now>0 && 'Переглянути '+new Date(idea.reviewAt).toLocaleString('uk-UA',{dateStyle:'short',timeStyle:'short'})
            : 'Можна переглянути'}</p>
        </div>
        {confirm===idea.id ? <>
          <button type="button" className={action} data-variant="secondary"
            onClick={()=>save({limit:data.limit,ideas:ideas.filter(i=>i.id!==idea.id)},()=>setConfirm(''))}>Видалити ідею</button>
          <button type="button" className={action} data-variant="quiet" onClick={()=>setConfirm('')}>Скасувати</button>
        </> : <>
          <button type="button" className={action} data-variant="secondary" onClick={()=>launch(idea)}>Почати проєкт</button>
          <button type="button" className={action} data-variant="quiet" onClick={()=>replace(idea,idea.reviewAt>now?0:reviewIn72Hours(Date.now()))}>
            {idea.reviewAt>now?'Повернути зараз':'Відкласти на 72 год'}
          </button>
          <button type="button" className={action} data-variant="quiet" onClick={()=>setConfirm(idea.id)}>Прибрати</button>
        </>}
      </div>)}
    </fieldset>
  </details>;
}
