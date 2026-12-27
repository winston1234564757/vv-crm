'use client';

import {useState,useEffect,type ReactNode} from 'react';
import Link from 'next/link';
import {Play,SlidersHorizontal,Sunrise,Settings,Plus} from 'lucide-react';
import type {DayPlan} from '@/lib/life/services/plan';
import type {Wallet} from '@/lib/life/domain/overview';
import {formatMinor} from '@/lib/life/domain/money';
import {widgetNames} from '@/lib/life/domain/plan';
import {Options,Sheet,useSave} from './Plans';
import {Entry} from './WalletBoard';

const money=(n:number)=>formatMinor(n).replace(',00 ₴',' ₴');
const pill='inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white/80 px-3 text-sm font-semibold text-[#112542] hover:bg-white';
const town={backgroundImage:"linear-gradient(110deg,#cbf1ff99,transparent 75%),url('/life-os/town.webp')"};
function Spark({values,color}:{values:number[];color:string}){
  const peak=Math.max(1,...values);
  const points=values.map((v,i)=>[4+i*25,46-v/peak*40]);
  const line=points.map(p=>p.join(',')).join(' ');
  return <svg className="mt-auto h-14 w-full" viewBox="0 0 158 52" preserveAspectRatio="none" aria-label={values.map(money).join(' · ')} role="img">
    <polygon points={'4,51 '+line+' 154,51'} fill={color} opacity=".14"/>
    <polyline points={line} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round"/>
    {points.map(([x,y])=><circle key={x} cx={x} cy={y} r="2.5" stroke={color} fill="white"/>)}
  </svg>;
}
type Props={day:DayPlan;wallet:Wallet|null;label:string;count:number;overdue:number;first:string;children:ReactNode;profile:string};
export function Day({day,profile,wallet:w,label,count,overdue,first,children}:Props){
  const b=day.body;
  const [scene,show]=useState(-1);
  const [config,tune]=useState(false);
  const [op,entry]=useState<'income'|'expense'|'account'>();
  const {pending,save,error}=useSave(day);
  const key='life:morning:'+profile;
  useEffect(()=>{
    if(!b.auto)return;
    const timer=setTimeout(()=>{
      try{if(localStorage.getItem(key)===day.date)return;localStorage.setItem(key,day.date);}catch{return;}
      show(0);
    },80);
    return ()=>clearTimeout(timer);
  },[key,b.auto,day.date]);
  const name=b.name?', '+b.name:'';
  const conditions=[day.weather&&day.weather.place+' '+day.weather.degrees+'° · '+day.weather.sky,
    b.sleep>0&&b.night===day.date&&'Сон '+Math.floor(b.sleep/60)+' год '+b.sleep%60+' хв'].filter(Boolean).join('   ·   ');
  const aims=b.items.filter(i=>!i.archived&&!i.done);
  const scenes=[
    [label,'Доброго ранку'+name,[conditions,'Справ на сьогодні  '+count,overdue>0&&'Прострочено  '+overdue].filter(Boolean).join('\n')],
    ['Твої орієнтири','Що наближає до мети',[w&&w.principal>0&&'Залишок боргів  '+money(w.owed),day.available!==null&&'З ліміту на день  '+money(day.available),
      ...aims.slice(0,3).map(i=>i.title+'  ·  '+day.progress[i.id]+'%'),!aims.length&&'Додай мрію або ціль у «Планах»'].filter(Boolean).join('\n')],
    ['Перший крок',first||'Обери справу на сьогодні',first?'Почни з однієї дії. Решта плану на головній.':'Додай задачу або обери один зі швидких варіантів.']
  ];
  return <div className="text-[#102543]">
    <style>{'@keyframes lifeIntro{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}@keyframes lifeSky{from{transform:scale(1.1)}to{transform:scale(1)}}'}</style>
    {scene>=0&&<Sheet title="Ранковий брифінг" close={()=>show(-1)}>
      <div className="overflow-hidden rounded-2xl"><div className="h-[26dvh] bg-cover bg-right motion-safe:animate-[lifeSky_3s_ease-out]" style={town}/></div>
      <div className="my-4 flex gap-1">{scenes.map((_,i)=><div key={i} className={'h-1.5 flex-1 rounded-full '+(i<=scene?'bg-blue-600':'bg-blue-100')}/>)}</div>
      <section key={scene} className="min-h-48 space-y-3 py-2 [overflow-wrap:anywhere] motion-safe:animate-[lifeIntro_.35s_ease-out]">
        <p className="text-sm font-semibold text-blue-700">{scenes[scene][0]}</p>
        <h2 className="text-3xl font-bold tracking-tight">{scenes[scene][1]}</h2>
        <p className="whitespace-pre-line leading-7">{scenes[scene][2]}</p>
      </section>
      <div className="flex gap-2"><button className={pill} onClick={()=>show(scene-1)}>{scene?'Назад':'Пропустити'}</button>
        <button className="min-h-12 flex-1 rounded-2xl bg-blue-600 font-semibold text-white" onClick={()=>show(scene===2?-1:scene+1)}>{scene===2?'Почати день':'Далі'}</button></div>
    </Sheet>}
    {config&&<Options day={day} close={()=>tune(false)}/>}
    <header style={town} className="relative -mx-4 -mt-6 min-h-64 bg-cover bg-right p-4 md:mx-0 md:mt-0 md:min-h-72 md:rounded-[30px] md:p-7">
      <div className="flex items-center gap-1.5">
        <strong className="mr-auto flex items-center gap-1 text-lg tracking-tight"><Sunrise className="text-blue-700"/> Life OS</strong>
        <button onClick={()=>show(0)} className={pill}><Play size={16}/> Ранок</button>
        <button onClick={()=>tune(true)} className={pill} aria-label="Налаштувати день"><SlidersHorizontal size={18}/></button>
        <Link href="/life/settings" className={pill+' md:hidden'} aria-label="Налаштування"><Settings size={18}/></Link>
      </div>
      <p className="mt-5 text-sm font-medium">{label}</p>
      <h1 className="my-2 text-[27px] leading-tight font-extrabold tracking-tight [overflow-wrap:anywhere] md:text-4xl">Твій день{name}</h1>
      <span className="inline-block rounded-2xl bg-white/85 px-3 py-2 text-xs font-semibold">{conditions&&conditions+'   ·   '}На сьогодні {count}</span>
      <div className="mb-9 flex justify-end"><a className={pill} href="#quick-add-heading" aria-label="Додати задачу"><Plus size={20}/></a></div>
    </header>
    <div className="relative z-[1] -mt-11 rounded-3xl shadow-sm md:mx-4">{children}</div>
    <div className="mt-3 grid grid-cols-2 gap-2.5 md:mx-4 md:gap-4 lg:grid-cols-3">
      {b.widgets.map(k=><article key={k} className={'flex min-w-0 flex-col gap-2 rounded-[22px] p-3.5 text-sm shadow-sm [overflow-wrap:anywhere] sm:p-5 '+(k==='money'?'bg-linear-to-br from-[#1534ad] to-[#0879ff] text-white':'bg-white')}>
        {k==='money'?<>
          <Link className="font-bold" href="/life/finance">{day.available===null?'На рахунках':'Ліміт на день'} ↗</Link>
          <b className="text-xl tracking-tight sm:text-2xl">{day.available!==null?money(day.available):w?money(w.balance):'—'}</b>
          {w&&<><span className="text-xs">Витрати · 7 днів</span><Spark values={w.week} color="#6bffed"/>
          <div className="flex flex-wrap gap-1">{w.accounts.length?<><button className="min-h-11 flex-1 rounded-xl bg-white px-1 text-xs font-semibold text-blue-900" onClick={()=>entry('expense')}>Витрата</button><button className="min-h-11 flex-1 rounded-xl bg-blue-900/40 px-1 text-xs font-semibold" onClick={()=>entry('income')}>Дохід</button></>:<button className={pill} onClick={()=>entry('account')}>+ Рахунок</button>}</div></>}
        </>:k==='shop'?<>
          <strong>MobiMarket</strong><span className="text-xs text-slate-600">Мої продажі · 7 днів</span>
          {day.shop?<><b className="text-xl tracking-tight sm:text-2xl">{money(day.shop.total)}</b><span>Чеків {day.shop.count}</span><Spark values={day.shop.week} color="#ff721c"/></>:'Дані недоступні'}
        </>:k==='goals'?<Link className="grid gap-3" href="/life/plans"><strong>Цілі й мрії ↗</strong>
          {aims.slice(0,2).map(a=><div key={a.id}>{a.title} · {day.progress[a.id]}%<div className="mt-2 h-2 rounded-full bg-sky-100"><div className="h-full rounded-full bg-cyan-500" style={{width:day.progress[a.id]+'%'}}/></div></div>)}{!aims.length&&'+ Додати ціль'}</Link>
        :k==='debts'?<Link className="grid gap-3" href="/life/debts"><strong>Борги ↗</strong><b className="text-xl">{w?money(w.owed):'—'}</b>
          {!!w?.principal&&<progress className="h-2 w-full accent-violet-600" max={w.principal} value={w.principal-w.owed}/>}Залишок тіла</Link>
        :k==='habits'?<><button className="text-left font-bold" onClick={()=>tune(true)}>Звички +</button>{b.habits.map(h=><label key={h.id} className="py-2">
          <input disabled={pending} type="checkbox" checked={h.days.includes(day.date)} onChange={()=>save({...b,habits:b.habits.map(x=>x!==h?x:{...h,days:h.days.includes(day.date)?h.days.filter(d=>d!==day.date):[...h.days,day.date].sort().slice(-366)})})}/> {h.title}</label>)}{!b.habits.length&&<button className="py-2 text-left text-blue-700" onClick={()=>tune(true)}>Налаштувати</button>}</>
        :<Link href="/life/tasks" className="grid gap-2"><strong>{widgetNames[k]} ↗</strong><span>Виконано {day.completed}</span><span>Прострочено {overdue}</span></Link>}
      </article>)}
    </div>
    {w&&op&&<Sheet title="Фінанси" close={()=>entry(undefined)}><Entry w={w} op={op} close={()=>entry(undefined)}/></Sheet>}
    {error&&<p role="alert">{error}</p>}
    {day.weather&&<a href="https://open-meteo.com/" className="mt-3 block text-xs text-slate-600">Погода від Open-Meteo</a>}
  </div>;
}
