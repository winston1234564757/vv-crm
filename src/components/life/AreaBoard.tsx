'use client';
import {useState} from 'react';
import Link from 'next/link';
import {ArrowUpRight,Car,ChefHat,HeartPulse,House,Plus,Sprout,Star,Store,Sun,Users,Wallet} from 'lucide-react';
import {areaNames} from '@/lib/life/domain/plan';
import {areaKinds,entryNames,type Area,type Kind} from '@/lib/life/domain/journal';
import type {AreaOverview,AreaStep} from '@/lib/life/domain/area-overview';
import s from './area-board.module.css';

const icons={personal:Sun,money:Wallet,shop:Store,health:HeartPulse,kitchen:ChefHat,car:Car,home:House,people:Users,growth:Sprout};
const route=(area:Area)=>'/life/areas?area='+area;
const dayLabel=(day:string)=>day.split('-').reverse().join('.');
function deadline(step:AreaStep,today:string){
  if(!step.due)return 'Без дати';
  if(step.due===today)return 'Сьогодні';
  return (step.due<today?'Прострочено · ':'До ')+dayLabel(step.due);
}

type Props={rows:AreaOverview[];today:string;home?:boolean;scope?:Area;create?:(area:Area,kind:Kind)=>void};
export function AreaBoard({rows,today,home,scope,create}:Props){
  const [filter,choose]=useState<'all'|'due'|'priority'>('all');
  const [more,toggle]=useState(false);
  const data=scope?rows.filter(r=>r.area===scope):rows;
  const due=data.reduce((n,r)=>n+r.overdue+r.today,0);
  const featured=data.filter(r=>r.queue.length||r.priority||r.habitCount);
  const list=home&&!more?(featured.length?featured:data).slice(0,3):
    data.filter(r=>filter==='all'||(filter==='priority'?r.priority:r.overdue+r.today>0));
  return <section className={s.board} aria-label={scope?'Стан сфери':'Мої сфери'}>
    {!scope&&<div className={s.head}>
      <h2>{home?'Мої сфери':'Огляд сфер'}</h2>
      {home?<Link href="/life/areas">Усі сфери <ArrowUpRight size={16}/></Link>:
        <div className={s.filters}>{([['all','Усі'],['due','До сьогодні · '+due],['priority','Пріоритети']] as const).map(([k,label])=>
          <button key={k} aria-pressed={filter===k} onClick={()=>choose(k)}>{label}</button>)}</div>}
    </div>}
    {!list.length&&<p>{filter==='priority'?<>Познач пріоритети в <Link href="/life/me">профілі</Link>.</>:'Прострочених і сьогоднішніх справ немає.'}</p>}
    <div className={s.tiles} data-single={!!scope}>
      {list.map(r=>{
        const a=r.area,Icon=icons[a],step=r.queue[0],latest=r.latest;
        const href=step?.linked?'/life/tasks/'+step.id:route(a)+'&entry='+(step?.id??latest?.id);
        const first=areaKinds[a][0];
        return <article key={a} className={s.tile}>
          <div className={s.line}>
            {scope?<strong>{r.priority?'У пріоритеті':'Стан сфери'}</strong>:
              <Link href={route(a)} className={s.title}><Icon size={18}/>{areaNames[a]}{r.priority&&<Star aria-label="Пріоритет" size={14} fill="currentColor"/>}</Link>}
            <small data-late={r.overdue>0}>{r.overdue?'Прострочено · '+r.overdue:'Відкрито · '+r.queue.length}</small>
          </div>
          <p>{r.summary}</p>
          {step||latest?<Link className={s.next} href={href}>
            <span><small>{step?deadline(step,today):'Останній запис · '+dayLabel(latest!.day)}</small>
              <b>{step?.title??latest?.title}</b></span><ArrowUpRight size={16}/>
          </Link>:home&&<Link href={route(a)+'&add='+first}><Plus size={16}/>{entryNames[first]}</Link>}
          {!home&&<div className={s.footer}>
            <small>Записів за 7 днів · {r.week.reduce((n,v)=>n+v,0)}</small>
            {!!r.habitCount&&<Link href={'/life/habits?area='+a}>Звички · {r.habitsDone}/{r.habitCount}</Link>}
            {create&&!scope&&<button onClick={()=>create(a,first)}><Plus size={15}/>{entryNames[first]}</button>}
          </div>}
          {scope&&create&&<div className={s.create}>{areaKinds[a].map(k=>
            <button key={k} onClick={()=>create(a,k)}><Plus size={15}/>{entryNames[k]}</button>)}</div>}
        </article>;
      })}
    </div>
    {home&&<button className={s.more} aria-expanded={more} onClick={()=>toggle(!more)}>{more?'Згорнути':'Показати всі сфери · '+data.length}</button>}
  </section>;
}
