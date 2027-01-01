'use client';
import {DayCommitments} from './EntryActions';
import {DayDashboard} from './DayDashboard';
import type {DayEvent} from '@/lib/life/domain/dashboard';
import {AreaBoard} from './AreaBoard';
import {areaOverview} from '@/lib/life/domain/area-overview';
import {SetupSteps} from './SetupSteps';

import {useState,useEffect,type ReactNode} from 'react';
import Link from 'next/link';
import type {DayPlan} from '@/lib/life/services/plan';
import type {Wallet} from '@/lib/life/domain/overview';
import {formatMinor} from '@/lib/life/domain/money';
import {Options,Sheet,useSave} from './Plans';
import { initialRhythm } from '@/lib/life/domain/week';
import {Entry} from './WalletBoard';
import {SleepWeek} from './SleepWeek';
import {AdaptiveDay} from './AdaptiveDay';
import {EveningReview, EveningReviewOptions, useEveningReview} from './EveningReview';
import rhythm from './rhythm.module.css';

const money=(n:number)=>formatMinor(n).replace(',00 ₴',' ₴');
const pill = `${rhythm.action} !px-3 text-sm`;
const town={backgroundImage:"linear-gradient(110deg,#cbf1ff99,transparent 75%),url('/life-os/town.webp')"};
type Props={events?:DayEvent[];day:DayPlan;wallet:Wallet|null;label:string;count:number;first:string;firstId?:string;children:ReactNode;profile:string;timezone?:string};
export function Day({events=[],day,profile,wallet:w,label,count,first,firstId,children,timezone = 'Europe/Kyiv'}:Props){
  const b=day.body;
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
    <DayDashboard day={day} wallet={w} label={label} count={count} conditions={conditions}
      quiet={quiet} events={events} busy={pending} error={error} save={save} configure={()=>tune(true)}
      brief={()=>showBriefing(true)} entry={entry}>{children}</DayDashboard>
    <DayCommitments rows={areas} entries={b.journal??[]} today={day.date} disabled={pending}
      mark={row=>save({...b,journal:b.journal?.map(e=>e.id===row.id?row:e)})}/>
    {error&&<p role="alert">{error}</p>}
    {!quiet && <div className="empty:hidden mb-4">
      <EveningReview timezone={timezone} date={day.date} completed={day.completed} remaining={count}
        settings={evening.settings} hide={(hiddenDate) => evening.save({hiddenDate})} />
    </div>}
    <div className="mt-5">
      {quiet?<details><summary className="cursor-pointer py-3 font-medium">Мої сфери</summary>{board}</details>:board}
      <nav aria-label="Журнал" className="flex gap-4 text-sm font-medium text-[var(--life-accent)] md:hidden">
        <Link className="inline-flex min-h-11 items-center" href="/life/areas?view=shopping">Список покупок</Link>
        <Link className="inline-flex min-h-11 items-center" href="/life/areas?view=history">Мій шлях</Link>
      </nav>
    </div>
    <SetupSteps plan={b} busy={pending} save={save} configure={()=>tune(true)}/>
    <div className="mt-4"><SleepWeek nights={day.sleepWeek ?? []} edit={()=>tune(true)}/></div>
    <div className="mt-4"><AdaptiveDay /></div>
    {w&&op&&<Sheet title="Фінанси" close={()=>entry(undefined)}><Entry w={w} op={op} close={()=>entry(undefined)}/></Sheet>}
    {day.weather&&<a href="https://open-meteo.com/" className="mt-3 block text-xs text-slate-600">Погода від Open-Meteo</a>}
  </div>;
}
