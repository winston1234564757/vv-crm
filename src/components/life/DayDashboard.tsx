'use client';

import {useState,type ReactNode} from 'react';
import Link from 'next/link';
import {ArrowUpRight,CalendarDays,CheckCircle2,
  ChevronRight,Clock3,Flag,Lightbulb,ListPlus,Minus,Play,Plus,SlidersHorizontal,Store,
  ShoppingBasket,Target,Wallet,WalletCards} from 'lucide-react';
import type {DayPlan} from '@/lib/life/services/plan';
import type {Plan} from '@/lib/life/domain/plan';
import type {Wallet as Finances} from '@/lib/life/domain/overview';
import {formatMinor} from '@/lib/life/domain/money';
import {initialRhythm,thisWeek} from '@/lib/life/domain/week';
import {agendaPreview,durationLabel,type DayEvent} from '@/lib/life/domain/dashboard';
import {usePhoneLayout} from './useViewChoice';
import {WeeklyControls} from './WeeklyControls';
import {DayGuide} from './DayGuide';
import {Sheet} from './Plans';
import s from './day-dashboard.module.css';

type Widget=Plan['widgets'][number];
type Props={
  day:DayPlan;wallet:Finances|null;count:number;label:string;conditions:string;quiet:boolean;
  children:ReactNode;busy:boolean;error:string;save:(b:Plan,done?:()=>void)=>void;configure:()=>void;brief:()=>void;
  entry:(op:'expense'|'income'|'account')=>void;events:DayEvent[];
};
const money=(n:number)=>formatMinor(n).replace(',00 ₴',' ₴');
const stamp=(day:string)=>day.split('-').reverse().join('.');
const tileIcons={money:Wallet,shop:Store,debts:WalletCards,goals:Flag,habits:CheckCircle2,discipline:Target};

function Trend({values,caption,bars=false}:{values:number[];caption:string;bars?:boolean}){
  if(values.length!==7)return null;
  const peak=Math.max(1,...values);
  const points=values.map((v,i)=>[5+i*32,41-v/peak*36]);
  const path=points.map(([x,y])=>x+','+y).join(' ');
  return <svg viewBox="0 0 202 46" className={s.trend} preserveAspectRatio="none" role="img"
    aria-label={caption+' · '+values.map(money).join(' · ')}>
    {bars?points.map(([x,y],i)=><rect key={x} x={x-5} y={y} width="13" height={44-y} rx="3"
      opacity={i===6?1:0.52} fill="currentColor"/>):<>
      <polygon points={'5,45 '+path+' 197,45'} fill="currentColor" opacity=".12"/>
      <polyline points={path} strokeWidth="2.3" fill="none" stroke="currentColor" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
      <circle cx={197} cy={points[6][1]} r="3.4" fill="currentColor"/>
    </>}
  </svg>;
}

export function DayDashboard({day,wallet:w,label,count,conditions,quiet,busy,error,configure,brief,entry,save,children,events}:Props){
  const b=day.body,g=day.guide;
  const [guide,open]=useState(false);
  const widgets=usePhoneLayout()?b.phoneWidgets??b.widgets:b.widgets;
  const week=b.rhythm??initialRhythm;
  const sessions=thisWeek(week.sessions,day.date);
  const payment=g?.payment;
  const aims=b.items.filter(i=>!i.archived&&!i.done);
  const checked=b.habits.filter(h=>h.days.includes(day.date)).length;
  const moneyAction=(op:'expense'|'income')=>w&&w.accounts.length?
    <button type="button" onClick={()=>entry(op)}>{op==='expense'?<><Minus/>Витрата</>:<><Plus/>Дохід</>}</button>:
    w&&op==='expense'?<button type="button" onClick={()=>entry('account')}><Plus/>Рахунок</button>:
    op==='income'&&w?<Link href="/life/finance"><Wallet/>Фінанси</Link>:
      <Link href={'/life/finance#'+op}>{op==='expense'?<><Minus/>Витрата</>:<><Plus/>Дохід</>}</Link>;

  function tile(k:Widget){
    const Icon=tileIcons[k];
    const title={money:payment?(payment.free<0?'Дефіцит':'Вільні гроші'):day.available!=null?'Ліміт на день':'На рахунках',
      shop:'МобіМаркет',goals:'Цілі й мрії',debts:'Борги',habits:'Звички',discipline:'Мінімум тижня'}[k];
    const href={money:'/life/finance',shop:'/life/areas?area=shop',goals:'/life/plans',debts:'/life/debts',
      habits:'/life/habits',discipline:'#week-plan'}[k];
    const amount=payment?.free??day.available??w?.balance;
    return <article key={k} data-widget={k} className={s.tile}>
      <Link href={href} className={s.tileTitle}><Icon size={17}/>{title}<ArrowUpRight size={15}/></Link>
      {k==='money'?<>
        <strong className={s.amount}>{amount!=null?money(amount):'—'}</strong>
        <small>{payment?.day?'Платіж · '+stamp(payment.day):payment?'З урахуванням резервів':day.available!=null?'З ліміту '+money(b.limit):w?'Вільні гроші не розраховано':'Дані недоступні'}</small>
        {w&&<><Trend values={w.week} caption="Витрати за тиждень"/><small>Витрати · 7 днів</small></>}
      </>:k==='shop'?<>
        <strong className={s.amount}>{day.shop?money(day.shop.total):'—'}</strong>
        <small>{day.shop?'Продажі · 7 днів':'CRM недоступна'}</small>
        {day.shop&&<><Trend values={day.shop.week} bars caption="Продажі за тиждень"/>
          <small>{day.shop.todayCount!=null?'Чеків сьогодні · '+day.shop.todayCount:'Чеків за тиждень · '+day.shop.count}</small></>}
      </>:k==='debts'?<>
        <strong className={s.amount}>{w?money(w.owed):'—'}</strong>
        <small>Залишок тіла</small>
        {!!w?.principal&&<progress max={w.principal} value={Math.max(0,w.principal-w.owed)} aria-label="Погашено"/>}
        <Link href="/life/debts" className={s.more}>До платежів <ChevronRight size={15}/></Link>
      </>:k==='goals'?<>
        {aims.slice(0,2).map(a=><Link className={s.aim} href="/life/plans" key={a.id}><span>{a.title}</span>
          <b>{day.progress[a.id]??0}%</b><progress max={100} value={day.progress[a.id]??0} aria-label={a.title}/></Link>)}
        {!aims.length&&<Link className={s.more} href="/life/plans"><Plus size={17}/>Додати ціль</Link>}
      </>:k==='habits'?<>
        {b.habits.length?<><small>Сьогодні · {checked}/{b.habits.length}</small>
          {b.habits.slice(0,2).map(h=><label className={s.habit} key={h.id}>
            <input type="checkbox" disabled={busy} checked={h.days.includes(day.date)}
              onChange={()=>save({...b,habits:b.habits.map(x=>x!==h?x:{...h,days:h.days.includes(day.date)?
                h.days.filter(d=>d!==day.date):[...h.days,day.date].sort().slice(-366)})})}/>
            <span>{h.title}</span></label>)}
          {b.habits.length>2&&<Link className={s.more} href="/life/habits">Ще {b.habits.length-2} <ChevronRight size={15}/></Link>}
        </>:<button className={s.more} onClick={configure}><Plus size={17}/>Налаштувати</button>}
      </>:<div className={s.ringGroup}>
        <div className={s.ring} style={{background:'conic-gradient(#178361 '+Math.min(100,100*sessions/week.blocks)+'%, #d2e9de 0)'}}>
          <b>{sessions}/{week.blocks}</b>
        </div>
        <small>Блоки по {week.minutes} хв</small>
      </div>}
    </article>;
  }
  const agenda=agendaPreview(events,g?.slots??[],quiet);
  return <section className={s.dashboard} aria-label="Огляд сьогодні">
    <div className={s.grid}>
      <header className={s.landscape} data-size={Math.min(2,widgets.length)}>
        <p>{label}</p><h1>Твій день{b.name?', '+b.name:''}</h1>
        {conditions&&<p>{conditions}</p>}
        <div>
          <button type="button" onClick={brief}><Play size={16}/>Ранок</button>
          <button type="button" onClick={configure} aria-label="Налаштувати день"><SlidersHorizontal size={17}/></button>
        </div>
      </header>
      <nav aria-label="Швидкі дії" className={s.quick}>
        {moneyAction('expense')}{moneyAction('income')}
        <Link href="/life/tasks#task-composer-title"><ListPlus/>Задача</Link>
        <Link href="/life/inbox?add=thought"><Lightbulb/>Думка</Link>
        <Link href="/life/areas?view=shopping"><ShoppingBasket/>Покупки</Link>
        <Link href="/life/areas?view=history"><Clock3/>Мій шлях</Link>
      </nav>
      {widgets.slice(0,2).map(tile)}
      <div className={s.focus}>
        {quiet?<details className={s.pause}><summary>Переглянути справи за бажанням</summary>{children}</details>:children}
        <div id="week-plan" className={s.week}>
          <WeeklyControls date={day.date} rhythm={week} disabled={busy} save={rhythm=>save({...b,rhythm})}/>
        </div>
      </div>
      <section className={s.agenda} aria-label="План на сьогодні">
        <div className={s.top}><h2><CalendarDays size={18}/>План дня</h2><a href="#day-plan">До списку <ChevronRight size={15}/></a></div>
        <div className={s.numbers}>
          <a href="#day-plan"><b>{count}</b>На сьогодні</a>
          <Link href="/life/tasks"><b>{day.completed}</b>Виконано</Link>
          {g&&<button onClick={()=>open(true)}><b>{durationLabel(g.free)}</b>Вільно до {g.selection.endTime}</button>}
        </div>
        {agenda.map((e,i)=>{
          const line=<><time>{e.range}</time><span title={e.label}>{e.label}</span>{e.fixed&&<CalendarDays size={15} aria-label="За розкладом"/>}</>;
          return e.id?<Link key={i} className={s.slot} data-fixed={e.fixed} href={'/life/tasks/'+e.id}>{line}</Link>:
            <div key={i} className={s.slot}>{line}</div>;
        })}
        {!agenda.length&&<p>{quiet?'Час на відпочинок. Фіксованих справ попереду немає.':'Запланованих блоків попереду немає.'}</p>}
        {!!payment?.overdue&&<Link className={s.late} href="/life/finance">Прострочені платежі · {payment.overdue}</Link>}
        {g&&<button onClick={()=>open(true)} className={s.more}><SlidersHorizontal size={16}/>Сценарій і правила дня</button>}
      </section>
      {widgets.slice(2).map(tile)}
    </div>
    {guide&&<Sheet title="План і навантаження" close={()=>open(false)}>
      {error&&<p role="alert">{error}</p>}
      <DayGuide day={day} pending={busy} save={plan=>save(plan,()=>open(false))}/>
    </Sheet>}
  </section>;
}
