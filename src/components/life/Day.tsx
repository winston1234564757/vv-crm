'use client';
import {DayGuide} from './DayGuide';
import {AreaBoard} from './AreaBoard';
import {areaOverview} from '@/lib/life/domain/area-overview';
import {SetupSteps} from './SetupSteps';

import {useState,useEffect,type ReactNode} from 'react';
import Link from 'next/link';
import {Play,SlidersHorizontal,Plus} from 'lucide-react';
import type {DayPlan} from '@/lib/life/services/plan';
import type {Wallet} from '@/lib/life/domain/overview';
import {formatMinor} from '@/lib/life/domain/money';
import {widgetNames} from '@/lib/life/domain/plan';
import {Options,Sheet,useSave} from './Plans';
import { WeeklyControls } from './WeeklyControls';
import { initialRhythm } from '@/lib/life/domain/week';
import { usePhoneLayout } from './useViewChoice';
import {Entry} from './WalletBoard';
import {SleepWeek} from './SleepWeek';
import {AdaptiveDay} from './AdaptiveDay';
import {EveningReview, EveningReviewOptions, useEveningReview} from './EveningReview';
import rhythm from './rhythm.module.css';

const money=(n:number)=>formatMinor(n).replace(',00 ₴',' ₴');
const pill = `${rhythm.action} !px-3 text-sm`;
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
type Props={day:DayPlan;wallet:Wallet|null;label:string;count:number;first:string;firstId?:string;children:ReactNode;profile:string;timezone?:string};
export function Day({day,profile,wallet:w,label,count,first,firstId,children,timezone = 'Europe/Kyiv'}:Props){
  const b=day.body;
  const widgets=usePhoneLayout()?b.phoneWidgets??b.widgets:b.widgets;
  const week=b.rhythm ?? initialRhythm;
  const heavy=week.shifts.includes(day.date);
  const quiet=heavy||day.guide?.focusId==='rest';
  const areas=day.areaOverview??areaOverview(b,day.date,[]);
  const board=<AreaBoard home rows={areas} today={day.date}/>;
  const evening=useEveningReview(profile);
  const [briefing, showBriefing] = useState(false);
  const [returning,showReturn]=useState(false);
  const [config,tune]=useState(false);
  const [op,entry]=useState<'income'|'expense'|'account'>();
  const {pending,save,error}=useSave(day);
  const key='life:morning:'+profile;
  useEffect(()=>{
    const timer=setTimeout(()=>{
      try{
        const previous=localStorage.getItem(key+':visit');
        localStorage.setItem(key+':visit',day.date);
        if(previous&&Date.parse(day.date)-Date.parse(previous)>=7*86400000){
          localStorage.setItem(key,day.date);
          showReturn(true);return;
        }
      }catch{return;}
      if(!b.auto)return;
      try{if(localStorage.getItem(key)===day.date)return;localStorage.setItem(key,day.date);}catch{return;}
      showBriefing(true);
    },80);
    return ()=>clearTimeout(timer);
  },[key,b.auto,day.date]);
  const name=b.name?', '+b.name:'';
  const conditions=[day.weather&&day.weather.place+' '+day.weather.degrees+'° · '+day.weather.sky,
    b.sleep>0&&b.night===day.date&&'Сон '+Math.floor(b.sleep/60)+' год '+b.sleep%60+' хв'].filter(Boolean).join('   ·   ');
  const aims=b.items.filter(i=>!i.archived&&!i.done);
  return <div>
    {returning&&<Sheet title="Повернутися до справ" close={()=>showReturn(false)}>
      <div className="grid gap-3">
        <p>На цьому пристрої минув тиждень або більше з останнього огляду. Почни з однієї дії.</p>
        {!quiet&&firstId&&<Link className={rhythm.action} href={'/life/tasks/'+firstId}>{first||'Відкрити наступну задачу'}</Link>}
        <Link href="/life/finance" className="underline">Переглянути найближчі платежі</Link>
        <p>Терміни й історія збережені. Легший режим змінює лише рекомендації на сьогодні.</p>
        {day.guide&&<button disabled={pending} className={rhythm.action} onClick={()=>save({...b,dayChoices:[
          {...day.guide.selection,mode:'light',busyMinutes:0,appliedAt:Date.now()} as const,...(b.dayChoices??[])
        ].slice(0,366)},()=>showReturn(false))}>Легший план на сьогодні</button>}
        <button className={rhythm.action} data-variant="quiet" onClick={()=>showReturn(false)}>Залишити як є</button>
      </div>
    </Sheet>}
    {briefing && (
      <Sheet title="Ранковий брифінг" close={() => showBriefing(false)}>
        <div aria-hidden="true" className="h-24 rounded-[var(--life-radius-control)] bg-cover bg-right" style={town} />
        <div className="my-4 space-y-2 [overflow-wrap:anywhere]">
          <p className={`${rhythm.muted} text-sm`}>{label}{conditions && ` · ${conditions}`}</p>
          <h3 className={rhythm.sectionTitle}>Доброго ранку{name}</h3>
          <p className="font-semibold">{heavy?'Мінімум дня виконано. Вечір вільний.':quiet?'Відпочинок. Залишаємо попередні домовленості.':first || 'На зараз немає доступної справи'}</p>
          <p className={`${rhythm.muted} text-sm`}>На сьогодні: {count}</p>
          {day.available !== null && <p>З ліміту на день: <strong>{money(day.available)}</strong></p>}
          {w && w.principal > 0 && <p>Залишок боргів: <strong>{money(w.owed)}</strong></p>}
        </div>
        <div className="flex flex-wrap gap-2" data-life-area="tasks">
          <button type="button" className={pill} data-variant="quiet" onClick={() => showBriefing(false)}>Пропустити</button>
          {quiet?<button type="button" className={rhythm.action} onClick={()=>showBriefing(false)}>Готово</button>:firstId
            ? <Link href={`/life/tasks/${firstId}`} className={`${rhythm.action} flex-1`} onClick={() => showBriefing(false)}>До справи</Link>
            : <a href="#quick-add-title" className={`${rhythm.action} flex-1`} onClick={() => showBriefing(false)}>Додати задачу</a>}
        </div>
      </Sheet>
    )}
    {config && <Options day={day} close={() => tune(false)} beforeForm={
      <EveningReviewOptions window={evening.settings.window} save={(window) => evening.save({window})} />
    } />}
    <header className="mb-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(96px,24%)]">
      <div className="min-w-0 self-center">
        <div className="flex items-center gap-2">
          <h1 className={`${rhythm.screenTitle} mr-auto min-w-0 [overflow-wrap:anywhere]`}>Твій день{name}</h1>
          <button type="button" onClick={()=>showBriefing(true)} aria-label="Ранок" className={pill} data-variant="secondary"><Play size={16} aria-hidden="true"/><span className="hidden sm:inline">Ранок</span></button>
          <button type="button" onClick={()=>tune(true)} className={pill} data-variant="quiet" aria-label="Налаштувати день"><SlidersHorizontal size={18} aria-hidden="true"/></button>
        </div>
        <p className={`${rhythm.muted} mt-1 break-words text-sm`}>{label}{conditions && ` · ${conditions}`} · Виконано {day.completed}</p>
      </div>
      <div aria-hidden="true" className="hidden rounded-[var(--life-radius-control)] bg-cover bg-right sm:block sm:min-h-20" style={town}/>
    </header>
    <WeeklyControls date={day.date} rhythm={week} receipts={day.shop?.todayCount} disabled={pending}
      save={value=>save({...b,rhythm:value})}/>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,1fr)]">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        {quiet?<details><summary className="cursor-pointer py-3 font-medium">Переглянути справи за бажанням</summary>{children}</details>:children}
        <nav aria-label="Швидкий запис" className="mt-2 flex flex-wrap gap-x-4 text-sm font-medium text-[var(--life-accent)]">
          <a className="inline-flex min-h-12 items-center gap-1" href="#day-plan">План дня · {count}</a>
          <Link className="inline-flex min-h-12 items-center gap-1" href="/life/inbox?add=thought"><Plus size={16}/>Думка</Link>
          <Link className="inline-flex min-h-12 items-center" href="/life/areas?view=shopping">Покупки</Link>
          <Link className="inline-flex min-h-12 items-center" href="/life/areas?view=history">Мій шлях</Link>
        </nav>
      </div>
      <DayGuide day={day} pending={pending} save={save}/>
    </div>
    {!quiet && <div className="empty:hidden mb-4">
      <EveningReview timezone={timezone} date={day.date} completed={day.completed} remaining={count}
        settings={evening.settings} hide={(hiddenDate) => evening.save({hiddenDate})} />
    </div>}
    <div className="mt-5">
      {quiet?<details><summary className="cursor-pointer py-3 font-medium">Мої сфери</summary>{board}</details>:board}
    </div>
    <SetupSteps plan={b} busy={pending} save={save} configure={()=>tune(true)}/>
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {widgets.map(k=><article key={k} data-life-area={k==='money'?'finance':k==='habits'?'health':k==='goals'?'plans':k==='discipline'?'tasks':k} className={`${k==='money'?rhythm.summary:rhythm.panel} flex min-w-0 flex-col gap-2 text-sm [overflow-wrap:anywhere]`}>
        {k==='money'?<>
          <Link className="font-bold" href="/life/finance">{day.available===null?'На рахунках':'Ліміт на день'} ↗</Link>
          <b className="text-xl tracking-tight sm:text-2xl">{day.available!==null?money(day.available):w?money(w.balance):'—'}</b>
          {w&&<><span className="text-xs">Витрати · 7 днів</span><Spark values={w.week} color="#6bffed"/>
          <div className="flex flex-wrap gap-2">{w.accounts.length?<><button type="button" className={`${pill} flex-1`} data-variant="quiet" onClick={()=>entry('expense')}>Витрата</button><button type="button" className={`${pill} flex-1`} data-variant="secondary" onClick={()=>entry('income')}>Дохід</button></>:<button type="button" className={pill} data-variant="quiet" onClick={()=>entry('account')}><Plus size={17} aria-hidden="true"/> Рахунок</button>}</div></>}
        </>:k==='shop'?<>
          <Link href="/life/areas?area=shop" className="font-bold">MobiMarket ↗</Link><span className="text-xs text-slate-600">Мої продажі · 7 днів</span>
          {day.shop?<><b className="text-xl tracking-tight sm:text-2xl">{money(day.shop.total)}</b><span>Чеків {day.shop.count}</span><Spark values={day.shop.week} color="#ff721c"/></>:'Дані недоступні'}
        </>:k==='goals'?<Link className="grid gap-3" href="/life/plans"><strong>Цілі й мрії ↗</strong>
          {aims.slice(0,2).map(a=><div key={a.id}>{a.title} · {day.progress[a.id]}%<div className="mt-2 h-2 rounded-full bg-sky-100"><div className="h-full rounded-full bg-cyan-500" style={{width:day.progress[a.id]+'%'}}/></div></div>)}{!aims.length&&'+ Додати ціль'}</Link>
        :k==='debts'?<Link className="grid gap-3" href="/life/debts"><strong>Борги ↗</strong><b className="text-xl">{w?money(w.owed):'—'}</b>
          {!!w?.principal&&<progress className="h-2 w-full accent-violet-600" max={w.principal} value={w.principal-w.owed}/>}Залишок тіла</Link>
        :k==='habits'?<><Link className="text-left font-bold" href="/life/habits">Звички ↗</Link>{b.habits.map(h=><label key={h.id} className="py-2">
          <input disabled={pending} type="checkbox" checked={h.days.includes(day.date)} onChange={()=>save({...b,habits:b.habits.map(x=>x!==h?x:{...h,days:h.days.includes(day.date)?h.days.filter(d=>d!==day.date):[...h.days,day.date].sort().slice(-366)})})}/> {h.title}</label>)}{!b.habits.length&&<button className="py-2 text-left text-blue-700" onClick={()=>tune(true)}>Налаштувати</button>}</>
        :<Link href="/life/tasks" className="grid gap-2"><strong>{widgetNames[k]} ↗</strong><span>Виконано {day.completed}</span></Link>}
      </article>)}
    </div>
    <div className="mt-4"><SleepWeek nights={day.sleepWeek ?? []} edit={()=>tune(true)}/></div>
    <div className="mt-4"><AdaptiveDay /></div>
    {w&&op&&<Sheet title="Фінанси" close={()=>entry(undefined)}><Entry w={w} op={op} close={()=>entry(undefined)}/></Sheet>}
    {error&&<p role="alert">{error}</p>}
    {day.weather&&<a href="https://open-meteo.com/" className="mt-3 block text-xs text-slate-600">Погода від Open-Meteo</a>}
  </div>;
}
