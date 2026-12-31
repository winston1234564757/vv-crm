'use client';
import Link from 'next/link';
import {useState,useTransition} from 'react';
import {writePlan} from '@/app/life/(app)/plans/actions';
import {type Plan,areaNames} from '@/lib/life/domain/plan';
import {type Track,type ActivityReport,type ReviewPrefs,defaultReview,methods,indicators,tracks} from '@/lib/life/domain/growth';
import {addDaysIso} from '@/lib/life/domain/recurrence';
import r from './rhythm.module.css';

type Props={body:Plan;revision:number;date:string;report:ActivityReport;analytics?:boolean;area?:string};
type Save=(change:Partial<Plan>,done?:()=>void)=>void;
const fmt=(n:number|null)=>n===null?'—':n.toLocaleString('uk-UA',{maximumFractionDigits:2});
const stamp=(date:string)=>date.split('-').reverse().join('.');
const periods={week:'7 днів',month:'30 днів',quarter:'90 днів',year:'365 днів'};

export function Growth({body,revision,date,report,analytics,area}:Props){
  const [error,warn]=useState('');
  const [busy,start]=useTransition();
  const save:Save=(change,done)=>start(async()=>{
    try{const issue=await writePlan(revision,{...body,...change});warn(issue);if(!issue)done?.();}
    catch{warn('Не вдалося отримати підтвердження. Онови сторінку.');}
  });
  const rows=body.tracks??[];
  const [editing,edit]=useState<Track|'new'>();
  const [archive,toggle]=useState(false);
  const visible=rows.filter(t=>t.archived===archive&&(!area||t.area===area));
  function replace(t:Track){
    save({tracks:rows.map(x=>x.id===t.id?t:x)});
  }
  return <section className={r.panel}>
    {error&&<p role="alert">{error}</p>}
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      {analytics?<Dashboard report={report} date={date} prefs={body.review??defaultReview} save={save}/>:<>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={r.sectionTitle}>{archive?'Архів випробувань':'Випробування й рівні'}</h2>
          <div className="flex flex-wrap gap-2">
            <button className={r.action} data-variant="quiet" onClick={()=>toggle(!archive)}>{archive?'Активні':'Архів'}</button>
            <button className={r.action} onClick={()=>edit('new')}>Нове випробування</button>
          </div>
        </div>
        {editing&&<TrackForm key={editing==='new'?'new':editing.id} original={editing==='new'?undefined:editing} area={area} body={body}
          date={date} close={()=>edit(undefined)} submit={t=>save({tracks:[t,...rows.filter(x=>x.id!==t.id)]},()=>edit(undefined))}/>}
        {!visible.length&&!editing&&<p>Обери показник і власні віхи. Наприклад, 3, 7 і 15 днів практики. Одна відмітка звички врахується автоматично.</p>}
        {visible.map(t=>{
          const result=report.results.find(x=>x.id===t.id);
          if(!result)return null;
          const units=result.daily?'дн.':t.unit;
          return <article key={t.id} className="min-w-0 space-y-2 border-t border-current/10 pt-4 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap justify-between gap-1">
              <strong>{t.title}</strong><span>{areaNames[t.area]} · {result.status}</span>
            </div>
            <p className="text-sm">{indicators[t.source]} · {methods[t.method]} · {stamp(t.start)} – {stamp(t.end)}</p>
            <div className="flex flex-wrap items-baseline gap-x-4 tabular-nums">
              <b className="text-xl">{fmt(result.actual)} {units}</b>
              <span>{result.level===null?'Рівень невідомий':'Рівень '+result.level+' з '+t.levels.length}</span>
              {result.next!==null&&<span>Наступна віха · {fmt(result.next)} {units}</span>}
            </div>
            <div className="flex gap-1" role="img" aria-label={'Віхи '+t.levels.join(', ')}>
              {t.levels.map((n,i)=><span key={n} className="h-2 flex-1 rounded-full" style={{background:i<(result.level??0)?'var(--life-accent)':'var(--life-separator)'}}/>)}
            </div>
            <p className="text-sm">На {stamp(report.previous)} · {fmt(result.was)} {units}. Днів з даними · {result.samples}
            {result.daily&&' · Поза умовою '+result.failed+' із '+t.misses+' дозволених · Немає даних '+result.unknown}</p>
            {t.source==='manual'&&!t.archived&&t.start<=date&&<TrackEntry track={t} date={date} change={replace}/>}
            <div className="flex flex-wrap gap-2">
              <button className={r.action} data-variant="quiet" onClick={()=>edit(t)}>Змінити</button>
              <button className={r.action} data-variant="quiet" onClick={()=>replace({...t,archived:!t.archived})}>{archive?'Відновити':'В архів'}</button>
            </div>
          </article>;
        })}
        <Link className="block text-sm underline" href="/life/analytics">Вибрати дату порівняння в аналітиці</Link>
      </>}
    </fieldset>
  </section>;
}

function TrackEntry({track:t,date,change}:{track:Track;date:string;change:(t:Track)=>void}){
  const max=t.end<date?t.end:date;
  const [day,pick]=useState(max);
  return <form className="flex flex-wrap items-end gap-2" onSubmit={e=>{
    e.preventDefault();const amount=Number(new FormData(e.currentTarget).get('value'));
    if(day&&Number.isFinite(amount))change({...t,values:{...t.values,[day]:amount}});
  }}>
    <label>Дата<input className={r.field} type="date" value={day} min={t.start} max={max} required onChange={e=>pick(e.target.value)}/></label>
    <label>Значення {t.unit}<input className={r.field} type="number" name="value" min={0} max={1e12} step="any" required key={day+'-'+t.values[day]} defaultValue={t.values[day]??''}/></label>
    <button className={r.action}>Записати</button>
    {t.values[day]!=null&&<button className={r.action} data-variant="quiet" type="button" onClick={()=>{
      const values={...t.values};delete values[day];change({...t,values});
    }}>Прибрати відмітку</button>}
  </form>;
}

function TrackForm({original:o,date,area,body,close,submit}:{original?:Track;area?:string;body:Plan;date:string;close:()=>void;submit:(t:Track)=>void}){
  const [source,set]=useState<Track['source']>(o?.source??'manual');
  const [method,mode]=useState<Track['method']>(o?.method??'sum');
  const [error,warn]=useState('');
  const refs=source==='goal'?body.items.filter(i=>i.kind==='goal'):source==='habit'?body.habits:[];
  return <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);
    const str=(name:string)=>String(data.get(name)??'').trim();
    const draft={...o,id:o?.id??crypto.randomUUID(),title:str('title'),source,method,ref:str('ref'),area:str('area'),
      levels:str('levels').split(/[;\s]+/).map(s=>Number(s.replace(',','.'))),threshold:Number(str('threshold')),
      unit:str('unit'),misses:Number(str('misses')),start:str('start'),end:str('end'),values:o?.values??{},archived:o?.archived??false};
    const parsed=tracks.safeParse([draft,...(body.tracks??[]).filter(t=>t.id!==draft.id)]);
    if(!parsed.success)return warn('Перевір дати, джерело та віхи. Для зниження став числа за спаданням, для решти за зростанням.');
    submit(parsed.data[0]);
  }}>
    <label>Назва<input name="title" required maxLength={100} defaultValue={o?.title} className={r.field}/></label>
    <label>Сфера<select name="area" className={r.field} defaultValue={o?.area??area??'growth'}>
      {Object.entries(areaNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>Джерело<select className={r.field} value={source} onChange={e=>{set(e.target.value as Track['source']);if(e.target.value==='goal')mode('latest');}}>
      {Object.entries(indicators).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    {['goal','habit'].includes(source)&&<label>Зв’язок<select key={source} required name="ref" className={r.field} defaultValue={o?.ref??''}>
      <option value="">Обрати зі списку</option>{refs.map(v=><option key={v.id} value={v.id}>{v.title}</option>)}</select></label>}
    <label>Умова<select className={r.field} value={method} onChange={e=>mode(e.target.value as Track['method'])}>
      {Object.entries(methods).filter(([k])=>source!=='goal'||k==='latest'||k==='lower').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>Одиниця<input name="unit" className={r.field} maxLength={20} defaultValue={o?.unit}/></label>
    <label>Початок<input type="date" name="start" className={r.field} required defaultValue={o?.start??date}/></label>
    <label>Фініш<input type="date" name="end" className={r.field} required defaultValue={o?.end??addDaysIso(date,29)}/></label>
    {['minimum','maximum'].includes(method)&&<label>Поріг за день<input type="number" step="any" min={0} required name="threshold" className={r.field} defaultValue={o?.threshold??1}/></label>}
    {['minimum','maximum','count','avoid'].includes(method)&&<label>Дозволено днів поза умовою<input type="number" min={0} max={3650} name="misses" className={r.field} defaultValue={o?.misses??0}/></label>}
    <label>Віхи через пробіл<input className={r.field} name="levels" required defaultValue={o?.levels.join(' ')??'3 7 15'}/></label>
    <p className="self-center text-sm">Утримання зараховує лише записаний нуль. Для денної умови віхи вимірюються в днях.</p>
    {error&&<p role="alert" className="sm:col-span-2">{error}</p>}
    <button className={r.action}>Зберегти</button><button className={r.action} data-variant="quiet" type="button" onClick={close}>Скасувати</button>
  </form>;
}


function Dashboard({prefs,report,date,save}:{prefs:ReviewPrefs;report:ActivityReport;date:string;save:Save}){
  const [draft,set]=useState(prefs);
  const [error,warn]=useState('');
  const order=draft.order;
  const move=(index:number,delta:number)=>{
    const next=order.slice();next.splice(index+delta,0,...next.splice(index,1));set({...draft,order:next});
  };
  const gaps=report.areas.filter(v=>v.priority&&!v.now);
  return <>
    <h2 className={r.sectionTitle}>Мої показники · {periods[prefs.period]}</h2>
    <p className="text-sm">{stamp(report.from)} – {stamp(report.until)} порівняно з {stamp(report.before)} – {stamp(report.previous)}</p>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
      {prefs.order.map(k=>{
        const m=report.metrics.find(x=>x.key===k);
        if(!m)return null;
        return <div className="border-l-2 border-current/15 pl-3 tabular-nums" key={k}>
          <p className="text-sm">{m.label}</p><strong className="text-xl">{fmt(m.now)}</strong>
          <p className="text-xs">Було {fmt(m.was)} · днів з даними {m.samples}</p>
        </div>;
      })}
    </div>
    <details>
      <summary className="cursor-pointer py-3 font-medium">Період і каталог показників</summary>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>Період<select className={r.field} value={draft.period} onChange={e=>set({...draft,period:e.target.value as ReviewPrefs['period']})}>
          {Object.entries(periods).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>До дати<input type="date" className={r.field} max={date} value={draft.until} onChange={e=>set({...draft,until:e.target.value})}/></label>
        <label>Порівняти зі станом на<input type="date" className={r.field} max={date} value={draft.compare} onChange={e=>set({...draft,compare:e.target.value})}/></label>
      </div>
      <p className="text-sm">Порожні дати означають сьогодні й попередній період.</p>
      {report.metrics.slice().sort((a,b)=>(order.includes(a.key)?order.indexOf(a.key):99)-(order.includes(b.key)?order.indexOf(b.key):99)).map(m=>{
        const index=order.indexOf(m.key);
        return <div key={m.key} className="flex items-center gap-1">
          <label className="flex min-h-12 flex-1 items-center gap-2"><input type="checkbox" checked={index>=0} disabled={index>=0&&order.length===1}
            onChange={()=>set({...draft,order:index>=0?order.filter(k=>k!==m.key):[...order,m.key]})}/>{m.label}</label>
          {index>=0&&[-1,1].map(d=><button className={r.action} data-variant="quiet" key={d} disabled={index+d<0||index+d>=order.length} onClick={()=>move(index,d)}
            aria-label={m.label+(d<0?' вгору':' вниз')}>{d<0?'↑':'↓'}</button>)}
        </div>;
      })}
      {error&&<p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button className={r.action} onClick={()=>{
          if((draft.until&&draft.until>date)||(draft.compare&&draft.compare>=(draft.until||date)))return warn('Дата порівняння має бути ранішою за кінець періоду.');
          warn('');save({review:draft});
        }}>Застосувати</button>
        <button className={r.action} data-variant="quiet" onClick={()=>{set(defaultReview);warn('');save({review:defaultReview});}}>Початковий вигляд</button>
      </div>
    </details>
    <h3 className="font-semibold">Сфери · дні з подіями</h3>
    <div className="grid gap-2 sm:grid-cols-2">
      {report.areas.map(a=><Link href={'/life/areas?area='+a.area+'&view=compare'} key={a.area} className="flex justify-between gap-2 py-2 text-sm underline">
        <span>{a.priority?'★ ':''}{areaNames[a.area]}</span><span>{a.was||'—'} → {a.now||'—'}</span></Link>)}
    </div>
    {!!gaps.length&&<p>Серед твоїх пріоритетів без зафіксованих дій за період · {gaps.map(a=>areaNames[a.area]).join(', ')}.</p>}
    <p className="text-sm">{report.shortSleep===null||report.longSleep===null?
      'Сон та енергія · '+report.pairs+' спільних днів. Для порівняння потрібно хоча б три записи в кожній групі.':
      'Середня енергія у дні зі сном до 7 год · '+fmt(report.shortSleep)+', від 7 год · '+fmt(report.longSleep)+'. Це спостереження, причина невідома.'}</p>
    <small>Риска означає відсутність записів. Періоди охоплюють вибрану кількість днів. Дані тренувань за день замінюють суму записів тренувань за цю дату.</small>
  </>;
}
