'use client';

import { SectionBoard } from '@/components/life/SectionBoard';
import Link from 'next/link';
import {useState,useTransition} from 'react';
import {writePlan} from '@/app/life/(app)/plans/actions';
import {areaNames,type Plan,type Vision} from '@/lib/life/domain/plan';
import {thisWeek} from '@/lib/life/domain/week';
import style from './rhythm.module.css';

type Area=Vision['area'];
const areas=Object.keys(areaNames) as Area[];
type Props={date:string;body:Plan;revision:number;habits:boolean;start?:string};

export function PersonalWorkspace({date,body,revision,habits,start}:Props) {
  const [area,choose]=useState<Area|'all'>(areas.find(a=>a===start)??(habits?'all':'personal'));
  const [change,startChange]=useTransition();
  const [message,notify]=useState('');
  const [title,setTitle]=useState('');
  const [drafts,update]=useState<Partial<Record<Area,Vision>>>({});
  const scope=area==='all'?'personal':area;
  const visions=body.visions??[];
  const current=drafts[scope]??visions.find(v=>v.area===scope)??{
    area:scope,current:'',one:'',three:'',five:'',priority:false,reflection:'',goalId:'',
  };
  const list=body.habits.filter(h=>area==='all'||(h.area??'personal')===scope);
  const count=list.reduce((sum,h)=>sum+thisWeek(h.days,date),0);
  function set(values:Partial<Vision>) {
    update(prev=>({...prev,[scope]:{...current,...values}}));
    notify('');
  }
  function save(next:Plan,done?:()=>void) {
    startChange(async()=>{
      try {
        const error=await writePlan(revision,next);
        notify(error||'Збережено');
        if(!error)done?.();
      } catch {notify('З’єднання втрачено. Онови сторінку.');}
    });
  }
  const target=body.items.find(i=>i.id===current.goalId);
  const done=list.filter(h=>h.days.includes(date)).length;
  return <div data-life-area="health" className="mx-auto max-w-5xl space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className={style.screenTitle}>{habits?'Звички':'Я'}</h1>
      <Link className={style.action} data-variant="quiet" href={habits?'/life/me':'/life/habits?area='+scope}>{habits?'Мої пріоритети':'Звички цієї сфери'}</Link>
    </header>
    <SectionBoard
      lead={{icon:habits?'habits':'me',label:'Журнал · '+(area==='all'?'Усі сфери':areaNames[scope]),
        value:habits?'Сьогодні '+done+' із '+list.length:current.one||'Мій орієнтир на рік',
        href:area==='all'?'/life/areas':'/life/areas?area='+scope,
        progress:habits&&list.length?100*done/list.length:undefined}}
      first={habits?{icon:'done',label:'За тиждень',value:count,hint:'Відмітки звичок'}:
        {icon:'plans',label:'Пріоритетні сфери',value:visions.filter(v=>v.priority).length}}
      second={habits?{icon:'today',label:'Ще сьогодні',value:list.length-done}:
        {icon:'habits',label:'Звички',value:list.length,href:'/life/habits?area='+scope}}/>
    <div className="grid items-start gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav className="flex max-w-full gap-1 overflow-x-auto lg:grid" aria-label="Сфери">
        {habits&&<button type="button" className={style.action} data-variant={area==='all'?'secondary':'quiet'} onClick={()=>choose('all')}>Усі</button>}
        {areas.map(key=><button key={key} type="button" aria-pressed={key===area}
          className="min-h-12 shrink-0 rounded-lg px-4 text-left text-sm font-medium hover:bg-[var(--life-surface)] aria-pressed:bg-[var(--life-accent-tint)] aria-pressed:text-[var(--life-accent)]"
          onClick={()=>{choose(key);notify('');}}>
          {visions.some(v=>v.area===key&&v.priority)?'★ ':''}{areaNames[key]}{drafts[key]?' •':''}
        </button>)}
      </nav>
      <div className="min-w-0 space-y-4">
        {message&&<p role="status" className={style.notice}>{message}</p>}
        {habits?<section className={style.panel+' space-y-4'}>
          <h2 className={style.sectionTitle}>Звички на сьогодні</h2>
          {list.map(h=><div className="grid items-center gap-3 border-t border-[var(--life-separator)] py-3 sm:grid-cols-[1fr_10rem]" key={h.id}>
            <label className="flex min-h-12 items-center gap-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0" checked={h.days.includes(date)} disabled={change}
                onChange={()=>save({...body,habits:body.habits.map(i=>i!==h?i:{...h,days:h.days.includes(date)?h.days.filter(d=>d!==date):[...h.days,date].sort().slice(-366)})})}/>
              <span className="min-w-0 [overflow-wrap:anywhere]">{h.title}<small className="block">Днів за тиждень · {thisWeek(h.days,date)}</small></span>
            </label>
            <select aria-label={'Сфера звички '+h.title} className={style.field} value={h.area??'personal'} disabled={change}
              onChange={e=>save({...body,habits:body.habits.map(i=>i!==h?i:{...h,area:e.target.value as Area})})}>
              {areas.map(a=><option key={a} value={a}>{areaNames[a]}</option>)}
            </select>
          </div>)}
          <form className="flex flex-wrap gap-2" onSubmit={e=>{
            e.preventDefault();
            if(!title.trim())return;
            save({...body,habits:[...body.habits,{id:crypto.randomUUID(),title:title.trim(),area:scope,days:[]}]},()=>setTitle(''));
          }}>
            <input className={style.field+' min-w-0 flex-1'} placeholder="Нова звичка" aria-label="Нова звичка" value={title} disabled={change}
              maxLength={150} onChange={e=>setTitle(e.target.value)}/>
            <button className={style.action} disabled={change||!title.trim()||body.habits.length>=20}>Додати · {areaNames[scope]}</button>
          </form>
          {body.habits.length>=20&&<p>Усі 20 місць зайнято. Керування звичками є в налаштуваннях дня.</p>}
        </section>:<>
          <section className={style.panel+' space-y-4'}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className={style.sectionTitle}>Моє майбутнє · {areaNames[scope]}</h2>
              <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={current.priority} onChange={()=>set({priority:!current.priority})}/>Пріоритет зараз</label>
            </div>
            <fieldset disabled={change} className="grid min-w-0 gap-4 sm:grid-cols-2">
              {(['current','one','three','five'] as const).map((field,i)=>
                <label key={field} className="grid gap-2 text-sm font-medium">{['Зараз','Через рік','Через 3 роки','Через 5 років'][i]}
                  <textarea className={style.field+' min-h-24'} maxLength={500} value={current[field]} onChange={e=>set({[field]:e.target.value})}/>
                </label>)}
              <label className="grid gap-2 text-sm sm:col-span-2">Пов’язана ціль
                <select className={style.field} value={current.goalId} onChange={e=>set({goalId:e.target.value})}>
                  <option value="">Без цілі</option>
                  {body.items.filter(i=>i.kind==='goal'&&(!i.archived||i.id===current.goalId)).map(i=><option key={i.id} value={i.id}>{i.title}</option>)}
                </select>
              </label>
            </fieldset>
            <p className="text-sm">{current.priority&&!count?'У пріоритетній сфері немає відміток звичок цього тижня. Перевір, чи всі дії записані.':'Відміток звичок цього тижня · '+count}</p>
            <label className="grid gap-2 text-sm">Що вплинуло на результат
              <textarea className={style.field+' min-h-20'} maxLength={500} disabled={change} value={current.reflection} onChange={e=>set({reflection:e.target.value})}/>
            </label>
            <button className={style.action} disabled={change||!drafts[scope]} onClick={()=>save({...body,visions:[...visions.filter(v=>v.area!==scope),current]},
              ()=>update(prev=>({...prev,[scope]:undefined})))}>Зберегти бачення</button>
          </section>
          <section className={style.panel+' grid gap-2'}>
            <h2 className={style.sectionTitle}>Мрії й цілі</h2>
            {target&&<Link href={'/life/plans#aim-'+target.id} className={style.destination}>{target.title}</Link>}
            {body.items.filter(i=>i.kind==='dream'&&!i.archived).map(d=><Link key={d.id} className={style.destination} href={'/life/plans#aim-'+d.id}>{d.title}</Link>)}
            <Link href="/life/plans" className={style.destination}>Усі цілі й проєкти</Link>
          </section>
        </>}
      </div>
    </div>
  </div>;
}
