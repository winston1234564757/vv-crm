'use client';

import { SectionBoard } from '@/components/life/SectionBoard';
import {useState,useTransition,useRef,useEffect,type ReactNode} from 'react';
import Link from 'next/link';
import rhythm from '@/components/life/rhythm.module.css';
import { ProjectPassportForm, ProjectReadiness } from './ProjectPassportForm';
import { ProjectIncubator } from './ProjectIncubator';
import { ProjectHistory } from './ProjectHistory';
import { usePhoneLayout, useViewChoice } from './useViewChoice';
import {writePlan} from '@/app/life/(app)/plans/actions';
import {createProjectAction,updateProjectAction,deleteProjectAction,createQuickTaskAction} from '@/app/life/(app)/tasks/actions';
import {widgetNames,removeItem,type Plan,type Aim} from '@/lib/life/domain/plan';
import {formatMinor,parseMoneyToMinor} from '@/lib/life/domain/money';
import type {DayPlan} from '@/lib/life/services/plan';
import type {LifeProjectRow} from '@/lib/life/domain/tasks';

const field = `${rhythm.field} mt-1 block`;
const card = `${rhythm.panel} space-y-3 [overflow-wrap:anywhere]`;
const primary = rhythm.action;
const link = `${rhythm.action} !px-3 text-sm`;

export function Sheet({children,close,title}:{children:ReactNode;close:()=>void;title:string}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const el=ref.current;el?.showModal();return ()=>el?.close();},[]);
  return <dialog ref={ref} onCancel={close} aria-label={title} className={`${rhythm.panel} m-auto max-h-[92dvh] w-[min(94vw,32rem)] overflow-y-auto text-[var(--life-text)] shadow-xl backdrop:bg-slate-950/45`}>
    <header className="mb-3 flex items-center justify-between gap-2"><h2 className={rhythm.sectionTitle}>{title}</h2><button type="button" className={link} data-variant="quiet" onClick={close}>Закрити</button></header>{children}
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

export function Options({day,close,beforeForm}:{day:DayPlan;close:()=>void;beforeForm?:ReactNode}){
  const [base]=useState(day);
  const phoneLayout=usePhoneLayout();
  const [phone]=useState(phoneLayout);
  const [b,set]=useState({...base.body,widgets:phone?base.body.phoneWidgets??base.body.widgets:base.body.widgets});
  const {save,pending,error}=useSave(base);
  const [habit,setHabit]=useState('');
  const [limit,setLimit]=useState(b.limit?formatMinor(b.limit).replace(' ₴',''):'');
  const minutes=b.night===base.date?b.sleep:0;
  const [sleep,setSleep]=useState(minutes?[Math.floor(minutes/60),minutes%60].map(i=>String(i).padStart(2,'0')).join(':'):'');
  const cents=parseMoneyToMinor(limit||'0');
  const keys=Object.keys(widgetNames) as Plan['widgets'];
  return <Sheet title="Налаштувати день" close={close}>
    {beforeForm}
    <form className="grid gap-4 text-sm" onSubmit={e=>{
      e.preventDefault();
      if(cents===null)return;
      const [h,m]=(sleep||'00:00').split(':').map(Number);
      save({...b,widgets:phone?base.body.widgets:b.widgets,phoneWidgets:phone?b.widgets:base.body.phoneWidgets??base.body.widgets,
        limit:cents,sleep:h*60+m,night:base.date,habits:habit.trim()?[...b.habits,{id:crypto.randomUUID(),title:habit.trim(),days:[]}]:b.habits},close);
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
      <fieldset><legend className="font-semibold">Віджети {phone?'телефона':'ПК'}</legend>
        <p className="mb-2 text-sm">На телефоні й ПК можна вибрати різні віджети та порядок.</p>
        {[...b.widgets,...keys.filter(k=>!b.widgets.includes(k))].map((k,i)=><div key={k} className="flex min-h-11 items-center justify-between">
          <label><input type="checkbox" checked={b.widgets.includes(k)} onChange={e=>set({...b,widgets:e.target.checked?[...b.widgets,k]:b.widgets.filter(t=>t!==k)})}/> {widgetNames[k]}</label>
          {i>0&&b.widgets.includes(k)&&<button type="button" className={link} data-variant="quiet" onClick={()=>{const widgets=[...b.widgets]; widgets.splice(i,1);widgets.splice(i-1,0,k);set({...b,widgets});}}>↑ Вище</button>}
        </div>)}
      </fieldset>
      {b.habits.map(h=><div key={h.id}>{h.title} <button type="button" className={link} data-variant="quiet" onClick={()=>set({...b,habits:b.habits.filter(x=>x!==h)})}>Прибрати</button></div>)}
      <label>Щоденна звичка<input className={field} value={habit} maxLength={150} onChange={e=>setHabit(e.target.value)}/></label>
      <button disabled={pending||cents===null} className={primary}>Зберегти</button>{error&&<p role="alert">{error}</p>}
    </form>
  </Sheet>;
}

type Props={day:DayPlan;projects:LifeProjectRow[];tasks:{id:string;title:string;project_id:string|null;status:string}[]};
function fresh(kind:Aim['kind'],parent=''):Aim{return {kind,parent,id:crypto.randomUUID(),title:'',date:'',description:'',projects:[],target:0,current:0,unit:'',done:false,archived:false};}

function ProjectExpenses({day,project}:{day:DayPlan;project:LifeProjectRow}){
  if(project.passport?.hidden?.includes('budget'))return null;
  const costs=day.projectCosts?.[project.id];
  const rows=day.body.journal??[];
  if(!costs)return rows.some(e=>e.expenseProject===project.id)
    ? <p role="status">Не вдалося звірити витрати. Онови плани.</p> : null;
  if(!costs.entries.length&&costs.remaining===null)return null;
  return <div className="space-y-2 text-sm tabular-nums">
    <div className="flex flex-wrap gap-x-4 gap-y-1 font-medium">
      <span>Витрати з журналу · {formatMinor(costs.spent)}</span>
      {costs.remaining!==null && <span>{costs.remaining<0?'Понад бюджет':'Залишок'} · {formatMinor(Math.abs(costs.remaining))}</span>}
    </div>
    {costs.entries.length>0&&<details>
      <summary className="cursor-pointer py-2">Показати витрати · {costs.entries.length}</summary>
      {costs.entries.map(id=>{
        const entry=rows.find(e=>e.id===id),paid=day.expenses?.[id];
        if(!entry||!paid)return null;
        return <Link className="flex flex-wrap justify-between gap-x-3 py-2 hover:underline" key={id} href={'/life/areas?entry='+id}>
          <span>{entry.title}</span><span>{paid.day} · {formatMinor(paid.amount)}</span>
        </Link>;
      })}
    </details>}
  </div>;
}

export function Plans({day,projects,tasks}:Props){
  const b=day.body;
  const [edit,set]=useState<Aim>();
  const [config,tune]=useState(false);
  const [archive,toggle]=useState(false);
  const [view,chooseView]=useViewChoice('plans.tab',['project','goal','dream','tree'] as const);
  const [selection,select]=useState('');
  const [expanded,expand]=useState(false);
  const visible=projects.filter(p=>!!p.archived_at===archive);
  const selected=visible.find(p=>p.id===selection)??visible[0];
  function chooseProject(id:string) {
    select(id);
    chooseView('project');
    expand(false);
  }
  useEffect(()=>{
    const aim=b.items.find(i=>location.hash==='#aim-'+i.id);
    if(aim){
      const frame=requestAnimationFrame(()=>{
        chooseView(aim.kind);
        toggle(aim.archived);
        set(aim);
        history.replaceState(history.state,'',location.pathname+location.search);
      });
      return ()=>cancelAnimationFrame(frame);
    }
    const id=location.hash.replace(/^#project-/,'');
    const target=projects.find(p=>p.id===id);
    if(!target)return;
    const frame=requestAnimationFrame(()=>{
      toggle(!!target.archived_at);
      select(id);
      chooseView('project');
      history.replaceState(history.state,'',location.pathname+location.search);
    });
    return ()=>cancelAnimationFrame(frame);
  },[projects,chooseView,b.items]);
  const [message,notify]=useState('');
  const [busy,start]=useTransition();
  const {save,pending,error}=useSave(day);
  function replace(a:Aim){
    save({...b,items:b.items.some(i=>i.id===a.id)?b.items.map(i=>i.id===a.id?a:i):[...b.items,a]},()=>set(undefined));
  }
  function submit(fd:FormData,method:typeof createProjectAction){
    if(!fd.get('id'))fd.set('id',crypto.randomUUID());
    start(async()=>{const r=await method({},fd);if(r.ok&&method===createProjectAction)select(String(fd.get("id")));notify(r.ok?'Збережено':r.error||Object.values(r.fieldErrors??{})[0]||'Перевір поля');});
  }
  const aims=b.items.filter(i=>i.archived===archive&&!i.done);
  return <div data-life-area="plans" className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center gap-2">
      <h1 className={`${rhythm.screenTitle} mr-auto max-sm:w-full`}>Цілі й проєкти</h1>
      <button type="button" className={link} data-variant="quiet" onClick={()=>tune(true)}>Налаштувати день</button>
      <button type="button" className={link} data-variant={archive?'secondary':'quiet'} onClick={()=>toggle(!archive)}>{archive?'Показати активні':'Архів'}</button>
    </header>
    <SectionBoard
      lead={{icon:'plans',label:archive?'Архів':'Цілі й проєкти',value:'Проєкти · '+visible.length,
        onClick:()=>chooseView('project')}}
      first={{icon:'me',label:'Незавершені цілі',value:aims.filter(i=>i.kind==='goal').length,onClick:()=>chooseView('goal')}}
      second={{icon:'progress',label:'Незавершені мрії',value:aims.filter(i=>i.kind==='dream').length,onClick:()=>chooseView('dream')}}/>
    <nav className="flex flex-wrap gap-x-5 border-b border-[var(--life-separator)]" aria-label="Подання планів">
      {(['project','goal','dream','tree'] as const).map((mode,i)=>
        <button key={mode} type="button" aria-pressed={view===mode} onClick={()=>chooseView(mode)}
          className="min-h-12 cursor-pointer border-b-2 border-transparent px-1 text-sm font-semibold aria-pressed:border-[var(--life-accent)] aria-pressed:text-[var(--life-accent)]">
          {['Проєкти','Цілі','Мрії','Дерево'][i]}
        </button>)}
    </nav>
    {config&&<Options day={day} close={()=>tune(false)}/>}
    {(message||error)&&<p role={error ? 'alert' : 'status'} className={`${rhythm.notice} sticky top-2 z-10`} data-tone={error ? 'error' : 'positive'}>{error||message}</p>}
    {view==='tree' && <div className={card}>
      {[...b.items.filter(i=>i.kind==='dream' && i.archived===archive),null].map(dream=>{
        const goals=b.items.filter(g=>g.kind==='goal' && g.archived===archive &&
          (dream?g.parent===dream.id:!b.items.some(d=>d.id===g.parent && d.archived===archive)));
        if(!dream&&!goals.length)return null;
        return <section key={dream?.id??'independent'}>
          {dream?<button className="min-h-12 text-left text-lg font-bold" onClick={()=>set(dream)}>{dream.title}</button>:
            <h2 className={rhythm.sectionTitle}>Самостійні цілі</h2>}
          {goals.map(goal=><div key={goal.id} className="ml-2 border-l-2 border-[var(--life-separator)] pl-4">
            <button className="min-h-12 text-left font-medium" onClick={()=>set(goal)}>{goal.title} · {day.progress[goal.id]}%</button>
            {visible.filter(p=>goal.projects.includes(p.id)).map(p=>
              <button key={p.id} className={rhythm.destination}
                onClick={()=>chooseProject(p.id)}>{p.name}</button>)}
          </div>)}
        </section>;
      })}
      {visible.filter(p=>!b.items.some(i=>i.archived===archive&&i.projects.includes(p.id))).map(p=>
        <button key={p.id} className={rhythm.destination} onClick={()=>chooseProject(p.id)}>{p.name}</button>)}
      {!visible.length&&!b.items.some(i=>i.archived===archive)&&<p>Тут з’являться мрії, цілі та проєкти.</p>}
    </div>}
    {(['dream','goal'] as const).filter(kind=>view===kind).map(kind=><section key={kind}>
      <header className="mb-3 flex items-center justify-between"><h2 className={rhythm.sectionTitle}>{kind==='dream'?'Мрії':'Цілі'}</h2>
        {!archive&&<button className={primary} onClick={()=>set(fresh(kind))}>{kind==='dream'?'+ Мрія':'+ Ціль'}</button>}</header>
      <div className="grid gap-3 lg:grid-cols-2">{b.items.filter(i=>i.archived===archive&&i.kind===kind).map(a=>
        <article key={a.id} className={card}>
          <h3 className="flex items-start justify-between gap-3 text-lg font-semibold"><button className="cursor-pointer text-left hover:underline" onClick={()=>set(a)}>{a.title}</button><span className="text-sm tabular-nums">{day.progress[a.id]}%</span></h3>
          <div role="progressbar" aria-label={a.title} aria-valuenow={day.progress[a.id]} className="h-1.5 overflow-hidden rounded-full bg-[var(--life-separator)]">
            <div className="h-full bg-[var(--life-accent)]" style={{width:day.progress[a.id]+'%'}}/>
          </div>
          <p className="text-sm">{[a.description,a.date&&'До '+a.date,a.target>0&&a.current+' / '+a.target+' '+a.unit,
            ...b.items.filter(i=>i.id===a.parent||i.parent===a.id).map(i=>i.title),...projects.filter(p=>a.projects.includes(p.id)).map(p=>p.name)].filter(Boolean).join(' · ')}</p>
          <details><summary className="cursor-pointer py-2 text-sm font-medium">Дії</summary>
          <div className="flex flex-wrap gap-2"><button className={link} data-variant="secondary" onClick={()=>set(a)}>Змінити</button>
            {kind==='dream'&&!archive&&<button className={link} data-variant="quiet" onClick={()=>set(fresh('goal',a.id))}>+ Ціль</button>}
            <button disabled={pending} className={link} data-variant="quiet" onClick={()=>replace({...a,done:!a.done})}>{a.done?'Відновити':'Завершити'}</button>
            <button disabled={pending} className={link} data-variant="quiet" onClick={()=>replace({...a,archived:!archive})}>{archive?'Повернути':'В архів'}</button>
          </div></details>
        </article>)}</div>
    </section>)}
    {view==='project'&&<>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className={rhythm.sectionTitle}>{archive?'Архів проєктів':'Активні проєкти'} · {projects.filter(p=>!!p.archived_at===archive).length}</h2>
      {!archive&&<details><summary className="cursor-pointer py-3 text-sm font-semibold text-[var(--life-accent)]">Новий проєкт</summary>
        <form action={fd=>submit(fd,createProjectAction)} className="grid max-w-sm gap-2">
          {projects.some(p=>p.passport)&&<label className="text-sm">Шаблон
            <select className={field} name="template">
              <option value="">З чистого аркуша</option>
              {projects.filter(p=>p.passport).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <span className={rhythm.muted}>Копіюємо тільки структуру, етапи та критерії.</span>
          </label>}
          <input name="name" aria-label="Назва нового проєкту" placeholder="Назва проєкту" required maxLength={200} className={field}/><button disabled={busy} className={primary}>Створити</button></form>
      </details>}
    </div>
    {!archive && <ProjectIncubator data={b.incubator??{limit:3,ideas:[]}} projects={projects} tasks={tasks} histories={day.histories}
      busy={busy||pending} save={(incubator,done)=>save({...b,incubator},done)}
      launch={(idea)=>{
        const fd=new FormData();
        fd.set('name',idea.name);
        fd.set('id',idea.id);
        submit(fd,createProjectAction);
      }}/>}
    <div className={expanded?'block':'grid items-start gap-4 lg:grid-cols-[minmax(14rem,1fr)_minmax(0,2fr)]'}>
      {!expanded&&<nav aria-label="Вибір проєкту" className="grid gap-1">
        {visible.map(p=><button type="button" key={p.id} aria-pressed={selected?.id===p.id} onClick={()=>select(p.id)}
          className="min-h-12 rounded-xl px-4 py-3 text-left text-sm font-semibold [overflow-wrap:anywhere] hover:bg-[var(--life-surface)] aria-pressed:bg-[var(--life-accent-tint)] aria-pressed:text-[var(--life-accent)]">
          {p.name}<span className="mt-1 block text-xs font-normal">{p.passport?.next_action || tasks.find(t=>t.status==='todo'&&t.project_id===p.id)?.title || 'Визначити наступний крок'}</span>
        </button>)}
      </nav>}
      {!visible.length&&<p>Тут поки немає проєктів.</p>}
      {visible.filter(p=>p.id===selected?.id).map(p=><section className={card} key={p.id} id={'project-'+p.id}>
        <button className="float-right min-h-11 px-2 text-sm" type="button" onClick={()=>expand(!expanded)}>{expanded?'Показати список':'Розгорнути'}</button>
        <h3 className="text-lg font-semibold"><Link href={'/life/tasks?project_id='+p.id}>{p.name}</Link></h3>
        <ProjectReadiness current={p.passport} tasks={tasks.filter(t=>t.project_id===p.id)} />
        <ProjectExpenses day={day} project={p}/>
        <ProjectHistory day={day} id={p.id} projects={projects} tasks={tasks} busy={busy||pending} save={save}/>
        {b.items.filter(i=>i.projects.includes(p.id)).map(i=><button key={i.id} className="block text-left text-sm hover:underline" onClick={()=>set(i)}>Ціль · {i.title}</button>)}
        {tasks.filter(t=>t.project_id===p.id&&t.status==='todo').slice(0,3).map(t=><Link key={t.id} href={'/life/tasks/'+t.id} className="block border-t border-[var(--life-separator)] py-3 text-sm hover:underline">○ {t.title}</Link>)}
        <Link className={rhythm.destination} href={'/life/tasks?project_id='+p.id+'&status=all'}>Усі задачі · {tasks.filter(t=>t.project_id===p.id).length}</Link>
        <details><summary className="cursor-pointer py-2 text-sm font-semibold">Редагувати проєкт</summary>
        <form action={fd=>submit(fd,updateProjectAction)} className="flex gap-2"><input name="id" type="hidden" value={p.id}/><input className={field} required maxLength={200} name="name" defaultValue={p.name} aria-label="Назва проєкту"/><button disabled={busy} className={link} data-variant="quiet">Зберегти</button></form>
        {!archive&&<form action={fd=>submit(fd,createQuickTaskAction)} className="flex gap-2"><input name="project_id" type="hidden" value={p.id}/><input name="title" placeholder="Задача на сьогодні" maxLength={500} required className={field}/><button disabled={busy} className={link} data-variant="quiet">Додати</button></form>}
        <form action={fd=>submit(fd,updateProjectAction)}><input name="id" type="hidden" value={p.id}/><input name="archived" type="hidden" value={String(!archive)}/><button disabled={busy} className={link} data-variant="quiet">{archive?'Повернути':'В архів'}</button></form>
        {archive&&<button disabled={busy} className={link} data-variant="quiet" onClick={()=>{if(confirm('Видалити проєкт?')){const fd=new FormData();fd.set('id',p.id);submit(fd,deleteProjectAction);}}}>Видалити</button>}
        </details>
        <ProjectPassportForm id={p.id} current={p.passport} layouts={b.layouts??[]} busy={busy||pending}
          saveLayouts={(layouts,done)=>save({...b,layouts},done)} />
      </section>)}
    </div></>}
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
        {b.items.some(i=>i.id===edit.id)&&<button type="button" className={link} data-variant="quiet" disabled={pending} onClick={()=>{if(confirm('Видалити запис? Пов’язані цілі й проєкти залишаться.'))save(removeItem(b,edit.id),()=>set(undefined));}}>Видалити</button>}
      </form>
    </Sheet>}
  </div>;
}
