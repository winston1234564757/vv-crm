'use client';

import {useState,useTransition,useRef,useEffect,type ReactNode} from 'react';
import Link from 'next/link';
import {writePlan} from '@/app/life/(app)/plans/actions';
import {createProjectAction,updateProjectAction,deleteProjectAction,createQuickTaskAction} from '@/app/life/(app)/tasks/actions';
import {widgetNames,removeItem,type Plan,type Aim} from '@/lib/life/domain/plan';
import {formatMinor,parseMoneyToMinor} from '@/lib/life/domain/money';
import type {DayPlan} from '@/lib/life/services/plan';
import type {LifeProjectRow} from '@/lib/life/domain/tasks';

const field='mt-1 block w-full rounded-xl border border-slate-200 bg-white p-3 text-base';
const card='min-w-0 space-y-3 rounded-3xl border border-slate-100 bg-white p-5 shadow-sm [overflow-wrap:anywhere]';
const primary='rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';
const link='min-h-11 rounded-xl px-2 text-sm font-semibold text-blue-700 hover:bg-blue-50';

export function Sheet({children,close,title}:{children:ReactNode;close:()=>void;title:string}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current;el?.showModal();return ()=>el?.close();},[]);
  return <dialog ref={ref} onCancel={close} aria-label={title} className="m-auto max-h-[92dvh] w-[min(94vw,32rem)] rounded-3xl bg-white p-5 text-slate-900 shadow-2xl backdrop:bg-slate-950/45">
    <header className="mb-3 flex items-center justify-between"><h2 className="text-xl font-bold">{title}</h2><button className={link} onClick={close}>Закрити</button></header>{children}
  </dialog>;
}

export function useSave(day:DayPlan){
  const [pending,start]=useTransition();
  const [error,setError]=useState('');
  function save(body:Plan,done?:()=>void){
    start(async()=>{
      try{const err=await writePlan(day.revision,body);setError(err);if(!err)done?.();}
      catch{setError('З’єднання втрачено. Онови сторінку.');}
    });
  }
  return {save,pending,error};
}

export function Options({day,close}:{day:DayPlan;close:()=>void}){
  const [base]=useState(day);
  const [b,set]=useState(base.body);
  const {save,pending,error}=useSave(base);
  const [habit,setHabit]=useState('');
  const [limit,setLimit]=useState(b.limit?formatMinor(b.limit).replace(' ₴',''):'');
  const minutes=b.night===base.date?b.sleep:0;
  const [sleep,setSleep]=useState(minutes?[Math.floor(minutes/60),minutes%60].map(i=>String(i).padStart(2,'0')).join(':'):'');
  const cents=parseMoneyToMinor(limit||'0');
  const keys=Object.keys(widgetNames) as Plan['widgets'];
  return <Sheet title="Налаштувати день" close={close}>
    <form className="grid gap-4 text-sm" onSubmit={e=>{
      e.preventDefault();
      if(cents===null)return;
      const [h,m]=(sleep||'00:00').split(':').map(Number);
      save({...b,limit:cents,sleep:h*60+m,night:base.date,habits:habit.trim()?[...b.habits,{id:crypto.randomUUID(),title:habit.trim(),days:[]}]:b.habits},close);
    }}>
      <label>Звертання<input className={field} value={b.name} maxLength={45} placeholder="Вікторе" onChange={e=>set({...b,name:e.target.value})}/></label>
      <label>Місто в Україні<input className={field} value={b.city} maxLength={80} onChange={e=>set({...b,city:e.target.value})}/>
        <span className="text-xs text-slate-600">Назву передаємо Open-Meteo для прогнозу. Залиш порожнім, щоб вимкнути.</span></label>
      <div className="grid grid-cols-2 gap-2">
        <label>Тривалість сну<input type="time" className={field} value={sleep} onChange={e=>setSleep(e.target.value)}/></label>
        <label>Ліміт на день, ₴<input inputMode="decimal" className={field} value={limit} onChange={e=>setLimit(e.target.value)}/></label>
      </div>
      {cents===null&&<p role="alert">Вкажи суму з точністю до копійок</p>}
      <label><input type="checkbox" checked={b.auto} onChange={()=>set({...b,auto:!b.auto})}/> Брифінг при першому вході за день</label>
      <fieldset><legend className="font-semibold">Віджети на головній</legend>
        {[...b.widgets,...keys.filter(k=>!b.widgets.includes(k))].map((k,i)=><div key={k} className="flex min-h-11 items-center justify-between">
          <label><input type="checkbox" checked={b.widgets.includes(k)} onChange={e=>set({...b,widgets:e.target.checked?[...b.widgets,k]:b.widgets.filter(t=>t!==k)})}/> {widgetNames[k]}</label>
          {i>0&&b.widgets.includes(k)&&<button type="button" className={link} onClick={()=>{const widgets=[...b.widgets]; widgets.splice(i,1);widgets.splice(i-1,0,k);set({...b,widgets});}}>↑ Вище</button>}
        </div>)}
      </fieldset>
      {b.habits.map(h=><div key={h.id}>{h.title} <button type="button" className={link} onClick={()=>set({...b,habits:b.habits.filter(x=>x!==h)})}>Прибрати</button></div>)}
      <label>Щоденна звичка<input className={field} value={habit} maxLength={150} onChange={e=>setHabit(e.target.value)}/></label>
      <button disabled={pending||cents===null} className={primary}>Зберегти</button>{error&&<p role="alert">{error}</p>}
    </form>
  </Sheet>;
}

type Props={day:DayPlan;projects:LifeProjectRow[];tasks:{id:string;title:string;project_id:string|null;status:string}[]};
function fresh(kind:Aim['kind'],parent=''):Aim{return {kind,parent,id:crypto.randomUUID(),title:'',date:'',description:'',projects:[],target:0,current:0,unit:'',done:false,archived:false};}

export function Plans({day,projects,tasks}:Props){
  const [edit,set]=useState<Aim>();
  const [config,tune]=useState(false);
  const [archive,toggle]=useState(false);
  const [message,notify]=useState('');
  const [busy,start]=useTransition();
  const {save,pending,error}=useSave(day);
  const b=day.body;
  function replace(a:Aim){
    save({...b,items:b.items.some(i=>i.id===a.id)?b.items.map(i=>i.id===a.id?a:i):[...b.items,a]},()=>set(undefined));
  }
  function submit(fd:FormData,method:typeof createProjectAction){
    if(!fd.get('id'))fd.set('id',crypto.randomUUID());
    start(async()=>{const r=await method({},fd);notify(r.ok?'Збережено':r.error||Object.values(r.fieldErrors??{})[0]||'Перевір поля');});
  }
  return <div className="mx-auto max-w-5xl space-y-5 text-[#112542]">
    <header className="flex flex-wrap items-center gap-2"><h1 className="mr-auto text-3xl font-bold">Мої плани</h1>
      <button className={link} onClick={()=>tune(true)}>Налаштувати день</button>
      <button className={link} onClick={()=>toggle(!archive)}>{archive?'Активні':'Архів'}</button>
    </header>
    {config&&<Options day={day} close={()=>tune(false)}/>}
    {(message||error)&&<p role="status" className="sticky top-2 z-10 rounded-xl bg-blue-50 p-3">{error||message}</p>}
    {(['dream','goal'] as const).map(kind=><section key={kind}>
      <header className="mb-3 flex items-center justify-between"><h2 className="text-xl font-semibold">{kind==='dream'?'Мрії':'Цілі'}</h2>
        {!archive&&<button className={primary} onClick={()=>set(fresh(kind))}>{kind==='dream'?'+ Мрія':'+ Ціль'}</button>}</header>
      <div className="grid gap-3 lg:grid-cols-2">{b.items.filter(i=>i.archived===archive&&i.kind===kind).map(a=>
        <article key={a.id} className={card}>
          <h3 className="text-lg font-bold">{a.title} · {day.progress[a.id]}%</h3>
          <div className="h-2 overflow-hidden rounded-full bg-sky-100"><div style={{width:day.progress[a.id]+'%'}} className="h-full rounded-full bg-blue-600"/></div>
          <p className="text-sm">{[a.description,a.date&&'До '+a.date,a.target>0&&a.current+' / '+a.target+' '+a.unit,
            ...b.items.filter(i=>i.id===a.parent||i.parent===a.id).map(i=>i.title),...projects.filter(p=>a.projects.includes(p.id)).map(p=>p.name)].filter(Boolean).join(' · ')}</p>
          <div className="flex flex-wrap"><button className={link} onClick={()=>set(a)}>Змінити</button>
            {kind==='dream'&&!archive&&<button className={link} onClick={()=>set(fresh('goal',a.id))}>+ Ціль</button>}
            <button disabled={pending} className={link} onClick={()=>replace({...a,done:!a.done})}>{a.done?'Відновити':'Завершити'}</button>
            <button disabled={pending} className={link} onClick={()=>replace({...a,archived:!archive})}>{archive?'Повернути':'В архів'}</button>
          </div>
        </article>)}</div>
    </section>)}
    <h2 className="text-xl font-semibold">Проєкти й задачі</h2>
    {!archive&&<form action={fd=>submit(fd,createProjectAction)} className="flex gap-2"><input name="name" placeholder="Назва проєкту" required maxLength={200} className={field}/><button disabled={busy} className={primary}>Створити</button></form>}
    <div className="grid gap-3 lg:grid-cols-2">
      {projects.filter(p=>!!p.archived_at===archive).map(p=><section className={card} key={p.id}>
        <form action={fd=>submit(fd,updateProjectAction)} className="flex gap-2"><input name="id" type="hidden" value={p.id}/><input className={field} required maxLength={200} name="name" defaultValue={p.name} aria-label="Назва проєкту"/><button disabled={busy} className={link}>Зберегти</button></form>
        {tasks.filter(t=>t.project_id===p.id).map(t=><Link key={t.id} href={'/life/tasks/'+t.id} className="block py-2">{t.status==='done'?'✓':'○'} {t.title}</Link>)}
        {!archive&&<form action={fd=>submit(fd,createQuickTaskAction)} className="flex gap-2"><input name="project_id" type="hidden" value={p.id}/><input name="title" placeholder="Задача на сьогодні" maxLength={500} required className={field}/><button disabled={busy} className={link}>Додати</button></form>}
        <form action={fd=>submit(fd,updateProjectAction)}><input name="id" type="hidden" value={p.id}/><input name="archived" type="hidden" value={String(!archive)}/><button disabled={busy} className={link}>{archive?'Повернути':'В архів'}</button></form>
        {archive&&<button disabled={busy} className={link} onClick={()=>{if(confirm('Видалити проєкт?')){const fd=new FormData();fd.set('id',p.id);submit(fd,deleteProjectAction);}}}>Видалити</button>}
      </section>)}
    </div>
    {edit&&<Sheet title={edit.kind==='goal'?'Ціль':'Мрія'} close={()=>set(undefined)}>
      <form className="grid gap-3 text-sm" onSubmit={e=>{e.preventDefault();replace(edit);}}>
        <label>Назва<input className={field} required maxLength={150} value={edit.title} onChange={e=>set({...edit,title:e.target.value})}/></label>
        <label>Навіщо й що зміниться<textarea className={field} maxLength={1500} value={edit.description} onChange={e=>set({...edit,description:e.target.value})}/></label>
        <label>До якої дати<input className={field} type="date" value={edit.date} onChange={e=>set({...edit,date:e.target.value})}/></label>
        {edit.kind==='goal'&&<>
          <label>Мрія<select className={field} value={edit.parent} onChange={e=>set({...edit,parent:e.target.value})}><option value="">Без прив’язки</option>
            {b.items.filter(i=>i.kind==='dream'&&(!i.archived||i.id===edit.parent)).map(i=><option key={i.id} value={i.id}>{i.title}</option>)}</select></label>
          <b>Проєкти</b>{projects.filter(p=>!p.archived_at||edit.projects.includes(p.id)).map(p=><label key={p.id}><input type="checkbox" checked={edit.projects.includes(p.id)} onChange={e=>set({...edit,projects:e.target.checked?[...edit.projects,p.id]:edit.projects.filter(id=>id!==p.id)})}/> {p.name}</label>)}
        </>}
        <p>Залиш мету порожньою для автоматичного прогресу за {edit.kind==='dream'?'цілями':'задачами проєктів'}.</p>
        <div className="grid grid-cols-3 gap-2">{(['target','current'] as const).map(k=><label key={k}>{k==='target'?'Мета':'Уже є'}<input type="number" step="any" min="0" max="1000000000000" className={field} defaultValue={edit[k]||''} onChange={e=>set({...edit,[k]:Number(e.target.value)})}/></label>)}
          <label>Одиниця<input className={field} maxLength={20} value={edit.unit} onChange={e=>set({...edit,unit:e.target.value})}/></label></div>
        {error&&<p role="alert">{error}</p>}
        <button disabled={pending||!edit.title.trim()} className={primary}>Зберегти</button>
        {b.items.some(i=>i.id===edit.id)&&<button type="button" className={link} disabled={pending} onClick={()=>{if(confirm('Видалити запис? Пов’язані цілі й проєкти залишаться.'))save(removeItem(b,edit.id),()=>set(undefined));}}>Видалити</button>}
      </form>
    </Sheet>}
  </div>;
}
