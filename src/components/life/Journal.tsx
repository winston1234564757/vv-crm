'use client';
import {useState,useTransition} from 'react';
import Link from 'next/link';
import {ArrowUpRight, ArrowRight, Archive, Check, ChevronDown, Circle, Plus, Search, ShoppingBasket, Undo2, X} from 'lucide-react';
import {writePlan} from '@/app/life/(app)/plans/actions';
import {taskFromEntry} from '@/app/life/(app)/areas/actions';
import {areaNames,type Plan} from '@/lib/life/domain/plan';
import {addDaysIso} from '@/lib/life/domain/recurrence';
import {formatMinor} from '@/lib/life/domain/money';
import {singleExpense,type JournalExpenses} from '@/lib/life/domain/journal';
import {areaKinds,entryNames,journalSchema,unit,costKinds,isAction,periodData,shoppingRows,type Area,type Entry,type Kind} from '@/lib/life/domain/journal';
import {JournalEditor,areas,kinds} from './JournalEditor';
import s from './journal.module.css';

const sections={areas:'Сфери',inbox:'Вхідні',notes:'Нотатки',search:'Пошук'};
const views={list:'Огляд',shopping:'Покупки',history:'Мій шлях',compare:'Аналітика'};
export type Section=keyof typeof sections;
type View=keyof typeof views;
type Props={
  expenses?:JournalExpenses|null;
  initial:{area?:string;view?:string;entry?:string;add?:string};section:Section;today:string;
  body:Plan;revision:number;tasks:{id:string;title:string;project_id:string|null;status:string;done:string}[];
  projects:{id:string;name:string}[];
};
const date=(day:string)=>day.split('-').reverse().join('.');
const byDay=(a:Entry,b:Entry)=>b.day.localeCompare(a.day);
const dueFirst=(a:Entry,b:Entry)=>(a.due||'9999').localeCompare(b.due||'9999');
function blank(area:Area,kind:Kind,day:string):Entry{
  return {area,kind,day,id:'',title:'',text:'',due:'',completed:'',archived:false};
}
export function Journal({section,body,revision,today,initial,tasks,projects,expenses={}}:Props){
  const scope=areas.find(a=>a===initial.area);
  const first=scope??'personal';
  const add=kinds(first).find(k=>k===initial.add);
  const [draft,edit]=useState<Entry|null>(()=>add?blank(first,add,today):null);
  const [selected,select]=useState(initial.entry??'');
  const [pending,start]=useTransition();
  const [error,fail]=useState('');
  const [message,notice]=useState('');
  const [filter,query]=useState('');
  const [archived,archive]=useState(false);
  const [type,chooseType]=useState('');
  const [days,period]=useState(7);
  const [project,assign]=useState('');
  const [portions,scale]=useState('');
  const [remove,confirm]=useState(false);
  const hub=section==='areas';
  const view:View=hub&&Object.hasOwn(views,initial.view??'')?initial.view as View:'list';
  const entries=body.journal??[];
  const links=new Map(tasks.map(t=>[t.id,t]));
  const active=entries.filter(e=>!e.archived);
  const inScope=(e:Entry)=>!scope||scope===e.area;
  const scoped=active.filter(inScope);
  const unanswered=(e:Entry)=>e.kind==='thought'&&!links.has(e.id)&&!e.completed;
  const shopping=active.filter(e=>e.kind==='buy'&&!e.completed&&(!links.has(e.id)||links.get(e.id)?.status==='todo'));
  const open=scoped.filter(e=>isAction(e)&&!e.completed&&(!links.has(e.id)||links.get(e.id)?.status==='todo')).sort(dueFirst);
  const habits=body.habits.filter(h=>!scope||(h.area??'personal')===scope);
  const word=filter.trim().toLocaleLowerCase('uk');
  const matches=(text:string)=>text.toLocaleLowerCase('uk').includes(word);
  const list=entries.filter(e=>{
    if(e.archived!==archived||type&&e.kind!==type||!matches([e.title,e.text,areaNames[e.area],entryNames[e.kind],e.ingredients?.map(i=>i.name).join(' ')].join(' ')))return false;
    if(section==='inbox')return unanswered(e);
    if(section==='notes')return ['note','thought','diary','win','experiment'].includes(e.kind);
    if(view==='shopping')return e.kind==='buy';
    return inScope(e);
  }).sort(byDay);
  if(view==='shopping')list.sort((a,b)=>Number(!!a.completed)-Number(!!b.completed));
  const other=section==='search'&&word&&!archived&&!type?[
    ...tasks.map(t=>({name:t.title,label:'Задача',href:'/life/tasks/'+t.id})),
    ...projects.map(p=>({name:p.name,label:'Проєкт',href:'/life/plans#project-'+p.id})),
    ...body.items.filter(i=>!i.archived).map(i=>({name:i.title,label:i.kind==='goal'?'Ціль':'Мрія',href:'/life/plans'})),
    ...body.habits.map(h=>({name:h.title,label:'Звичка',href:'/life/habits?area='+(h.area??'personal')})),
    ...areas.map(a=>({name:areaNames[a],label:'Сфера',href:'/life/areas?area='+a})),
  ].filter(item=>matches(item.name)):[];
  const item=entries.find(e=>e.id===selected);
  const linked=item&&links.get(item.id);
  const base=hub&&view==='shopping'?'home':first;
  const defaultKind=section==='inbox'?'thought':section==='notes'?'note':view==='shopping'?'buy':scope?areaKinds[base][0]:'diary';
  const compare=(end:string)=>periodData(scoped.map(e=>links.has(e.id)?{...e,completed:links.get(e.id)!.done}:e),end,days);
  const now=compare(today),prev=compare(addDaysIso(today,-days));
  const rows=list.filter(e=>view!=='compare'||(e.day>=now.start&&e.day<=today));
  function show(id:string){
    select(id);assign('');scale('');confirm(false);notice('');fail('');
  }
  function save(rows:Entry[],id='',success='Збережено'){
    const result=journalSchema.safeParse(rows);
    if(!result.success)return fail('Перевір поля. Журнал вміщує 300 записів разом з архівом.');
    fail('');notice('');
    start(async()=>{
      try{
        const problem=await writePlan(revision,{...body,journal:result.data});
        if(problem)return fail(problem);
        edit(null);show(id);notice(success);
      }catch{fail('Немає підтвердження. Онови сторінку перед повтором.');}
    });
  }
  function update(row:Entry,id=''){
    save(entries.some(e=>e.id===row.id)?entries.map(e=>e.id===row.id?row:e):[row,...entries],id);
  }
  function convert(row:Entry){
    start(async()=>{
      try{
        const issue=await taskFromEntry(revision,row.id,project);
        if(issue)return fail(issue);
        fail('');notice('Задачу додано. Оригінал зберігається в журналі.');
      }catch{fail('Зв’язок не підтверджено. Онови сторінку й повтори з цього запису.');}
    });
  }
  const scopeUrl=scope?'&area='+scope:'';
  const costs=item&&costKinds.includes(item.kind);
  const paid=item&&expenses?.[item.id];
  const unknown=item&&singleExpense(item.kind)&&expenses===null;
  const scaled=item&&item.kind==='recipe'?shoppingRows(item,Number(portions||item.value),today,()=> ''):[];
  const existing=item&&shopping.filter(e=>e.source===item.id);
  const current=scope&&body.visions?.find(v=>v.area===scope);
  const pendingInbox=active.filter(unanswered).length;
  return <div className={s.root}>
    <header className={s.line}>
      <h1>{scope&&hub?areaNames[scope]:sections[section]}</h1>
      {section==='inbox'&&<span>{pendingInbox} у черзі</span>}
      {!draft&&section!=='search'&&<button disabled={pending} className={s.primary} onClick={()=>{show('');edit(blank(base,defaultKind,today));}}><Plus size={18}/>{entryNames[defaultKind]}</button>}
    </header>
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {draft?<JournalEditor entry={draft} today={today} busy={pending} save={e=>update(e)} close={()=>{edit(null);fail('');}}/>:<>
      {hub&&<nav className={s.tabs} aria-label="Журнал">
        {(Object.keys(views) as View[]).map(v=><Link aria-current={v===view?'page':undefined} key={v} href={'/life/areas?view='+v+(v==='shopping'?'':scopeUrl)}>{views[v]}{v==='shopping'&&shopping.length?' · '+shopping.length:''}</Link>)}
      </nav>}
      {hub&&view!=='shopping'&&<div className={s.scopes}>
        <Link href={'/life/areas?view='+view} aria-current={!scope?'page':undefined}>Усі сфери</Link>
        {areas.map(a=><Link key={a} href={'/life/areas?view='+view+'&area='+a} aria-current={scope===a?'page':undefined}>{areaNames[a]}</Link>)}
      </div>}
      <div className={s.layout}>
        <div className={s.stack}>
          {item&&<fieldset disabled={pending} className={s.paper}>
            <div className={s.line}><span>{areaNames[item.area]} · {entryNames[item.kind]} · {date(item.day)}</span>
              <button aria-label="Закрити запис" onClick={()=>show('')}><X size={19}/></button></div>
            <h2>{item.title}</h2>
            {item.text&&<p className={s.text}>{item.text}</p>}
            {item.due&&<p>Термін {date(item.due)}</p>}
            {item.value&&<p>{item.value} {unit[item.kind]}</p>}
            {item.estimate&&<p>Орієнтовно {formatMinor(item.estimate)}</p>}
            {paid && <p>{paid.voided?'Операцію змінено або скасовано. Перевір історію фінансів.':
              'Записано витрату · '+formatMinor(paid.amount)+' · '+date(paid.day)}</p>}
            {unknown && <p>Не вдалося звірити оплату. Онови сторінку перед записом витрати.</p>}
            {linked&&<Link href={'/life/tasks/'+linked.id}>Задача · {linked.status==='done'?'Виконано':linked.status==='todo'?'В роботі':'Скасована'} <ArrowUpRight size={17}/></Link>}
            {!item.archived&&<>
              {item.kind==='recipe'&&!!item.ingredients?.length&&<div className={s.stack}>
                <label>Скільки порцій<input type="number" min="1" max="100" value={portions} placeholder={String(item.value)} onChange={e=>scale(e.target.value)}/></label>
                <ul>{scaled.map((r,i)=><li key={i}>{r.title} · {r.text.split(' · ')[0]}</li>)}</ul>
                {existing?.length?<Link href="/life/areas?view=shopping">Уже в покупках · {existing.length} <ArrowRight size={16}/></Link>:
                  <button className={s.primary} disabled={!scaled.length} onClick={()=>save([...scaled.map(e=>({...e,id:crypto.randomUUID()})),...entries],item.id,'Додано до спільних покупок')}><ShoppingBasket size={18}/>До списку покупок</button>}
              </div>}
              <div className={s.line}>
                {isAction(item)&&!linked&&<button className={s.primary} onClick={()=>update({...item,completed:item.completed?'':today})}>{item.completed?'Повернути в роботу':'Виконано'}</button>}
                {item.kind==='thought'&&<button onClick={()=>update({...item,kind:'note'})}>У нотатки</button>}
                {costs&&!paid&&!unknown&&<Link href={'/life/finance#entry-'+item.id}>Записати витрату <ArrowUpRight size={16}/></Link>}
                <button onClick={()=>edit(item)}>Редагувати</button>
              </div>
              {!linked&&!item.completed&&<details><summary>Створити задачу</summary>
                <label>Проєкт<select value={project} onChange={e=>assign(e.target.value)}><option value="">Без проєкту</option>
                  {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                <button className={s.primary} onClick={()=>convert(item)}>Додати в задачі</button>
              </details>}
            </>}
            <div className={s.line}>
              <button onClick={()=>update({...item,archived:!item.archived})}>{item.archived?<Undo2 size={16}/>:<Archive size={16}/>}{item.archived?'Відновити':'В архів'}</button>
              {item.archived&&<button onClick={()=>remove?save(entries.filter(e=>e!==item),'','Запис видалено'):confirm(true)}>{remove?'Підтверджую видалення запису':'Видалити'}</button>}
            </div>
            {remove&&<small>Цю дію не скасувати. Задачі та операції збережуться окремо.</small>}
          </fieldset>}
          {view==='compare'&&<section className={s.paper}>
            <div className={s.line}><h2>Два періоди</h2><button onClick={()=>period(days===7?30:7)}>За {days===7?30:7} днів</button></div>
            <div className={s.compare}><span>Показник</span><small>{date(prev.start)}<br/>{date(prev.end)}</small><small>{date(now.start)}<br/>{date(now.end)}</small></div>
            {([['days','Днів із записами'],['training','Тренування, хв'],['energy','Енергія з 5'],['practice','Практика, хв'],['shift','Зміни, год'],['actions','Виконано справ']] as const).map(([key,label])=>
              <div key={key} className={s.compare}><span>{label}</span><span>{prev[key]||'—'}</span><strong>{now[key]||'—'}</strong></div>)}
            <small>Риска означає, що записів немає. Порівнюємо лише журнал сфер.</small>
          </section>}
          {!item&&hub&&view==='list'&&open[0]&&<button className={s.next} onClick={()=>show(open[0].id)}>
            <span><small>Наступна дія · {areaNames[open[0].area]}{open[0].due?' · до '+date(open[0].due):''}</small><b>{open[0].title}</b></span><ArrowRight size={23}/></button>}
          <section className={s.paper}>
            {section!=='search'&&<h2>{view==='shopping'?'Спільний список':view==='history'?'Хронологія':section==='inbox'?'Розібрати':view==='compare'?'Події за період':'Записи'}</h2>}
            <div className={s.filters}>
              <label><Search size={17}/><input type="search" aria-label="Знайти" placeholder={section==='search'?'Задачі, проєкти, сфери, записи':'Знайти запис'} value={filter} onChange={e=>query(e.target.value)}/></label>
              {section!=='inbox'&&view!=='shopping'&&<select aria-label="Тип" value={type} onChange={e=>chooseType(e.target.value)}>
                <option value="">Усі типи</option>{Object.entries(entryNames).filter(([k])=>entries.some(e=>e.kind===k)).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select>}
              {section!=='inbox'&&view!=='compare'&&<button title="Архів" aria-label="Архів" aria-pressed={archived} onClick={()=>{archive(!archived);show('');}}><Archive size={18}/></button>}
            </div>
            {archived&&<strong>Архів</strong>}
            {other.map((o,i)=><Link className={s.row} key={i} href={o.href}><span><b>{o.name}</b><small>{o.label}</small></span><ArrowUpRight size={18}/></Link>)}
            {rows.map(e=>{
              const task=links.get(e.id);
              const done=task?task.status==='done':!!e.completed;
              return <div className={s.row} key={e.id}>
                {isAction(e)&&!task&&!archived&&<button disabled={pending} aria-label={(done?'Повернути ':'Виконати ')+e.title} onClick={()=>update({...e,completed:done?'':today})}>{done?<Check size={21}/>:<Circle size={19}/>}</button>}
                <button className={s.detail} aria-expanded={item===e} onClick={()=>{show(item===e?'':e.id);window.scrollTo(0,0);}}>
                  <span><b>{done?'✓ ':''}{e.title}</b><small>{areaNames[e.area]} · {entryNames[e.kind]}{task?' · Задача':''}{e.due?' · до '+date(e.due):''}</small>
                  {e.text&&<span className={s.preview}>{e.text}</span>}</span>
                  <small>{e.value?e.value+' '+unit[e.kind]:e.estimate?formatMinor(e.estimate):e.day===today?'Сьогодні':date(e.day).slice(0,5)}</small>
                  <ChevronDown size={16}/>
                </button>
              </div>;
            })}
            {!other.length&&!rows.length&&<p>{word||type?'Збігів немає.':archived?'Архів порожній.':section==='inbox'?'Усе розібрано. Нові думки потраплять сюди.':'Тут ще немає записів.'}</p>}
          </section>
        </div>
        <aside className={s.stack}>
          {hub&&scope&&<section className={s.paper}>
            <h2>Додати у сферу</h2>
            {areaKinds[scope].map(k=><button key={k} onClick={()=>edit(blank(scope,k,today))}><Plus size={17}/>{entryNames[k]}</button>)}
            {current?.current&&<p>{current.current}</p>}
            {current?.one&&<p>За рік · {current.one}</p>}
            <Link href={'/life/me?area='+scope}>Пріоритети <ArrowUpRight size={16}/></Link>
            <Link href={'/life/habits?area='+scope}>Звички · {habits.length} <ArrowUpRight size={16}/></Link>
          </section>}
          <section className={s.paper}>
            <h2>Останні 7 днів</h2>
            <div className={s.chart}>{Array.from({length:7},(_,i)=>{
              const day=addDaysIso(today,i-6);
              const count=scoped.filter(e=>e.day===day).length;
              return <div key={day}><small>{count||'·'}</small><i style={{height:count?8+Math.min(72,count*12):2}}/><small>{day.slice(-2)}</small></div>;
            })}</div>
            <small>Записи за днями{scope?' · '+areaNames[scope]:''}</small>
            <Link href={'/life/areas?view=compare'+scopeUrl}>Порівняти періоди <ArrowRight size={16}/></Link>
          </section>
          <section className={s.paper}>
            <h2>Під рукою</h2>
            <Link href="/life/inbox">Нерозібрані думки · {pendingInbox}</Link>
            <Link href="/life/areas?view=shopping">Купити · {shopping.length}</Link>
            <Link href="/life/areas?view=history">Мій шлях</Link>
            <Link href="/life/areas?area=personal&add=diary">Додати в щоденник</Link>
          </section>
        </aside>
      </div>
    </>}
  </div>;
}
