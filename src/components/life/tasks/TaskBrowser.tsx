'use client';

import { SectionBoard } from '@/components/life/SectionBoard';
import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { nextActions } from '@/lib/life/domain/next-action';
import { writePlan } from '@/app/life/(app)/plans/actions';
import type { Plan, Collection } from '@/lib/life/domain/plan';
import { useViewChoice } from '../useViewChoice';
import { Plus, Search, Settings2, X } from 'lucide-react';
import type { LifeProjectRow, LifeTaskRow, LifeTaskStatus } from '@/lib/life/domain/tasks';
import { TaskComposer } from './TaskComposer';
import { TaskItem } from './TaskItem';
import { ProjectManager } from './ProjectManager';
import rhythm from '../rhythm.module.css';

type Props = {
  snapshot: {body:Plan;revision:number}|null;
  initialTime: number;
  projects: LifeProjectRow[];
  tasks: LifeTaskRow[];
  timezone: string;
  today: string;
  projectId?: string;
  status?: LifeTaskStatus | '';
};

export function TaskBrowser({tasks,projects,timezone,today,projectId,status,snapshot,initialTime}:Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query,setQuery] = useState('');
  const [filter,setFilter] = useState<string>(status ?? 'todo');
  const [project,setProject] = useState(projectId ?? '');
  const [group,setGroup] = useViewChoice('tasks.group',['date','project','ready','all'] as const);
  const [pending,start] = useTransition();
  const [error,setError] = useState('');
  const [title,setTitle] = useState('');
  const [readyOnly,setReady] = useState(false);
  const [important,setImportant] = useState(false);
  const [time,setTime] = useState(initialTime);
  useEffect(()=>{
    const interval = window.setInterval(()=>setTime(Date.now()),60000);
    return ()=>window.clearInterval(interval);
  },[]);
  const suggestions=nextActions(tasks,new Set(projects.filter(p=>p.archived_at).map(p=>p.id)),new Date(time),timezone).ready;
  const available=new Set(suggestions.flatMap(s=>s.parent?[s.parent.id,s.task.id]:[s.task.id]));
  const collections=snapshot?.body.collections ?? [];
  function changeCollections(rows: Collection[]) {
    if(!snapshot) return;
    start(async()=>{
      try {
        const message=await writePlan(snapshot.revision,{...snapshot.body,collections:rows});
        setError(message);
        if(!message)setTitle('');
      } catch { setError('Немає зв’язку. Онови список і повтори.'); }
    });
  }
  const [details,setDetails] = useState(false);
  const [filters,setFilters] = useState(false);
  const [fields,setFields] = useState({project:true, date:true, time:true, notes:false});
  const names = new Map(projects.map(p=>[p.id,p]));
  const visible = tasks.filter(t=>
    (!readyOnly || available.has(t.id)) && (!important || t.priority===3) &&
    (!filter || t.status===filter) && (!project || t.project_id===project) &&
    (!query.trim() || [t.title,t.notes,names.get(t.project_id ?? '')?.name].join(' ').toLocaleLowerCase('uk').includes(query.trim().toLocaleLowerCase('uk'))));
  const ids = new Set(visible.map(t=>t.id));
  const children = new Map<string,LifeTaskRow[]>();
  const headings=['Прострочені','Сьогодні','Далі','Без дати'];
  const groups=new Map<string,LifeTaskRow[]>();
  for(const task of visible) {
    if(task.parent_task_id && ids.has(task.parent_task_id)) {
      const rows=children.get(task.parent_task_id) ?? [];
      rows.push(task);
      children.set(task.parent_task_id,rows);
      continue;
    }
    const due=task.due_date;
    const key=group==='project'?task.project_id ?? '':group==='all'?'Усі задачі':
      group==='ready'?(task.status!=='todo'?'Закрито':available.has(task.id)?'Можна зараз':'Пізніше'):
      task.status!=='todo'?(task.status==='done'?'Виконані':'Скасовані'):
      !due?headings[3]:due<today?headings[0]:due===today?headings[1]:headings[2];
    const rows=groups.get(key) ?? [];
    rows.push(task);
    groups.set(key,rows);
  }
  const order=[...headings,'Виконані','Скасовані'];
  if(group==='ready')order.push('Можна зараз','Пізніше','Закрито');
  const entries=[...groups].sort(([a],[b])=>group==='date'||group==='ready'?order.indexOf(a)-order.indexOf(b):0);
  useEffect(()=>{
    const open=()=>{
      if(location.hash!=='#task-composer-title')return;
      history.replaceState(history.state,'',location.pathname+location.search);
      dialog.current?.showModal();
    };
    open();
    window.addEventListener('hashchange',open);
    return ()=>window.removeEventListener('hashchange',open);
  },[]);
  function row(task:LifeTaskRow): React.ReactNode {
    const sub=children.get(task.id);
    const step=suggestions.find(item=>item.parent?.id===task.id)?.task;
    return <li key={task.id} className={rhythm.item}>
      <TaskItem task={task} listRow compact={!fields.notes}
        timezone={timezone} today={today} showTimeBlock={fields.time} showDueDate={fields.date && !!task.due_date && (group!=='date'||task.due_date!==today)}
        project={fields.project && group!=='project' && task.project_id ? names.get(task.project_id) : null}/>
      {step && ids.has(step.id) && <Link href={'/life/tasks/'+step.id} className={rhythm.destination+" ml-8"}>Далі · {step.title}</Link>}
      {sub && <details className="ml-8 border-l border-[var(--life-separator)] pl-3">
        <summary className="cursor-pointer py-3 text-sm font-medium">Підзадачі · {sub.length}</summary>
        <ul>{sub.map(row)}</ul>
      </details>}
    </li>;
  }
  const next=suggestions.find(({task})=>ids.has(task.id))?.task;
  const active=visible.filter(t=>t.status==='todo');
  return <div data-life-area="tasks" className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={rhythm.screenTitle}>Задачі <span className={rhythm.muted}>{visible.length}</span></h1>
      <button className={rhythm.action} onClick={()=>dialog.current?.showModal()}><Plus size={18}/> Нова задача</button>
    </header>
    <SectionBoard
      lead={{icon:'tasks',label:next?'Можна зараз':'У вибірці · '+visible.length,
        value:next?.title??(visible.length?'Немає готової дії':'Немає збігів'),
        href:next?'/life/tasks/'+next.id:undefined,
        hint:next?.project_id?names.get(next.project_id)?.name:undefined}}
      first={{icon:'today',label:'На сьогодні',value:active.filter(t=>t.due_date===today).length,hint:active.some(t=>t.parent_task_id&&t.due_date===today)?'Разом із підзадачами':undefined}}
      second={{icon:'time',label:'Строк минув',value:active.filter(t=>t.due_date&&t.due_date<today).length}}/>
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-2 lg:grid-cols-[minmax(12rem,2fr)_1fr_1fr_1fr_auto]">
      <label className="relative">
        <Search className="absolute left-3 top-4" size={17} aria-hidden/>
        <input type="search" maxLength={120} className={rhythm.field+' !pl-10'} placeholder="Знайти задачу" aria-label="Пошук задач" value={query} onChange={e=>setQuery(e.target.value)}/>
      </label>
      <div className="lg:hidden"><button className={rhythm.action} data-variant="quiet" aria-expanded={filters}
        onClick={()=>setFilters(!filters)}><Settings2 size={17}/> Фільтри{(project||filter!=='todo'||important||readyOnly)?' •':''}</button></div>
      <div className={filters?'col-span-2 grid grid-cols-2 gap-2 lg:contents':'hidden lg:contents'}>
      <select className={rhythm.field} aria-label="Статус" value={filter} onChange={e=>setFilter(e.target.value)}>
        <option value="todo">Активні</option><option value="">Усі статуси</option><option value="done">Виконані</option><option value="cancelled">Скасовані</option>
      </select>
      <select className={rhythm.field} aria-label="Проєкт" value={project} onChange={e=>setProject(e.target.value)}>
        <option value="">Усі проєкти</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}{p.archived_at?' · архів':''}</option>)}
      </select>
      <select className={rhythm.field} aria-label="Групувати" value={group} onChange={e=>setGroup(e.target.value as typeof group)}>
        <option value="date">За датою</option><option value="project">За проєктом</option><option value="ready">За готовністю</option><option value="all">Без груп</option>
      </select>
      <button className={rhythm.action} data-variant="quiet" aria-expanded={details} onClick={()=>setDetails(!details)}><Settings2 size={17}/> Поля</button>
      </div>
    </div>
    {details && <div className={(filters?'flex':'hidden lg:flex')+' flex-wrap gap-4'}>{(['project','date','time','notes'] as const).map((key,i)=>
      <label key={key} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={fields[key]} onChange={()=>setFields({...fields,[key]:!fields[key]})}/>
        {['Проєкт','Дата','Час','Нотатки й нагадування'][i]}</label>)}</div>}
    <div className={(filters?'flex':'hidden lg:flex')+' flex-wrap items-center gap-x-5 text-sm'}>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={readyOnly} onChange={()=>setReady(!readyOnly)}/>Можна зараз</label>
      <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={important} onChange={()=>setImportant(!important)}/>Високий пріоритет</label>
      {collections.map(c=><button type="button" className="min-h-11 text-[var(--life-accent)] hover:underline" key={c.id}
        onClick={()=>{setFilter(c.status==='all'?'':c.status);setProject(c.projectId);setReady(c.readyOnly);setImportant(c.important);setQuery(c.query);}}>{c.name}</button>)}
      {snapshot && <details className="ml-auto">
        <summary className="cursor-pointer py-3 font-medium">Мої добірки</summary>
        <form className="flex max-w-sm gap-2" onSubmit={e=>{
          e.preventDefault();
          if(!title.trim()) return;
          changeCollections([...collections,{id:crypto.randomUUID(),name:title.trim(),query,projectId:project,
            status:(filter||'all') as Collection['status'],readyOnly,important}]);
        }}>
          <input aria-label="Назва добірки" className={rhythm.field} value={title} maxLength={60} placeholder="Назва добірки" onChange={e=>setTitle(e.target.value)}/>
          <button className={rhythm.action} disabled={pending||!title.trim()||collections.length>=30}>Зберегти умови</button>
        </form>
        {collections.map(c=><div key={c.id} className="flex items-center justify-between gap-3 py-2">{c.name}
          <button type="button" disabled={pending} className="min-h-11 underline" onClick={()=>changeCollections(collections.filter(i=>i.id!==c.id))}>Прибрати добірку</button></div>)}
      </details>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {entries.map(([key,rows])=><section key={key} className={rhythm.panel}>
      <h2 className={rhythm.sectionTitle}>{group==='project'?(names.get(key)?.name??'Без проєкту'):key} · {rows.length}</h2>
      <ul>{rows.map(row)}</ul>
    </section>)}
    {!visible.length && <p className={rhythm.notice}>Задач за цими умовами немає.</p>}
    <details><summary className="cursor-pointer py-3 font-medium">Керувати проєктами</summary><ProjectManager projects={projects}/></details>
    <dialog ref={dialog} aria-label="Нова задача" className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-lg overflow-y-auto bg-[var(--life-surface)] p-4 text-[var(--life-text)] backdrop:bg-slate-950/35">
      <button className="ml-auto grid size-12 place-items-center" aria-label="Закрити" onClick={()=>dialog.current?.close()}><X size={20}/></button>
      <TaskComposer projects={projects.filter(p=>!p.archived_at)} timezone={timezone}/>
    </dialog>
  </div>;
}
