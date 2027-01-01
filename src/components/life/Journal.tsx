'use client';
import { SectionBoard } from '@/components/life/SectionBoard';
import {useState,useTransition} from 'react';
import Link from 'next/link';
import {ArrowUpRight, Archive, Check, ChevronDown, Circle, Plus, Search, ShoppingBasket, Undo2, X} from 'lucide-react';
import {writePlan} from '@/app/life/(app)/plans/actions';
import {taskFromEntry} from '@/app/life/(app)/areas/actions';
import {areaNames,type Plan} from '@/lib/life/domain/plan';
import {addDaysIso} from '@/lib/life/domain/recurrence';
import {formatMinor} from '@/lib/life/domain/money';
import {singleExpense,type JournalExpenses} from '@/lib/life/domain/journal';
import {Measurements} from './Measurements';
import {MealLog} from './MealLog';
import {KitchenPanel,CookingTimer} from './Kitchen';
import {Capsules} from './Capsules';
import {WorkTime,workLabel} from './WorkTime';
import type {WorkValue} from '@/lib/life/services/work-value';
import {blankDetails,cardKinds,phases} from '@/lib/life/domain/journal';
import {JournalMedia} from './JournalMedia';
import {areaKinds,entryNames,journalSchema,unit,costKinds,isAction,periodData,shoppingRows,type Area,type Entry,type Kind} from '@/lib/life/domain/journal';
import {JournalEditor,areas,kinds} from './JournalEditor';
import s from './journal.module.css';
import {DayCommitments,AreaDesk,EntryFacts,ActionTiles,entryForms} from './EntryActions';
import {AreaBoard} from './AreaBoard';
import {areaOverview} from '@/lib/life/domain/area-overview';

const sections={areas:'Сфери',inbox:'Вхідні',notes:'Нотатки',search:'Пошук'};
const views={list:'Огляд',shopping:'Покупки',history:'Мій шлях',compare:'Аналітика'};
export type Section=keyof typeof sections;
type View=keyof typeof views;
type Props={
  work?:WorkValue|null;
  expenses?:JournalExpenses|null;
  initial:{area?:string;view?:string;entry?:string;add?:string};section:Section;today:string;
  body:Plan;revision:number;tasks:{id:string;title:string;project_id:string|null;status:string;done:string;due_date?:string|null}[];
  projects:{id:string;name:string}[];
};
const date=(day:string)=>day.split('-').reverse().join('.');
const byDay=(a:Entry,b:Entry)=>b.day.localeCompare(a.day);
function blank(area:Area,kind:Kind,day:string):Entry{
  return {area,kind,day,id:'',title:'',text:'',due:'',completed:'',archived:false};
}
export function Journal({section,body,revision,today,initial,tasks,projects,work,expenses={}}:Props){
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
  const [onlyOpen,filterOpen]=useState(false);
  const [type,chooseType]=useState('');
  const [days,period]=useState(7);
  const [interval,range]=useState<'day'|'month'|'year'|'all'>('all');
  const [anchor,move]=useState(today);
  const [skipped,skip]=useState(false);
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
  const overview=hub&&view==='list'?areaOverview(body,today,tasks):[];
  const queue=overview.filter(row=>!scope||row.area===scope).flatMap(row=>row.queue)
    .sort((a,b)=>(a.due||'9999-99-99').localeCompare(b.due||'9999-99-99'));
  const order=new Map(queue.map((step,i)=>[step.id,i]));
  const deadline=(e:Entry)=>links.get(e.id)?.due_date===undefined?e.due:links.get(e.id)?.due_date;
  const habits=body.habits.filter(h=>!scope||(h.area??'personal')===scope);
  const word=filter.trim().toLocaleLowerCase('uk');
  const matches=(text:string)=>text.toLocaleLowerCase('uk').includes(word);
  const list=entries.filter(e=>{
    if(onlyOpen&&!order.has(e.id))return false;
    if(view==='history'&&interval!=='all'&&!e.day.startsWith(anchor.slice(0,interval==='year'?4:interval==='month'?7:10)))return false;
    if(e.archived!==archived||type&&e.kind!==type||!matches([e.title,e.text,...Object.values(e.facts??{}),areaNames[e.area],entryNames[e.kind],e.ingredients?.map(i=>i.name).join(' '),
      e.detail?.link,e.detail?.details,e.detail?.result,e.detail?.outcome,entries.find(x=>x.id===e.detail?.card)?.title].join(' ')))return false;
    if(section==='inbox')return unanswered(e);
    if(section==='notes')return ['note','thought','diary','win','experiment'].includes(e.kind);
    if(view==='shopping')return e.kind==='buy';
    return inScope(e);
  }).sort(byDay);
  if(onlyOpen)list.sort((a,b)=>order.get(a.id)!-order.get(b.id)!);
  if(view==='shopping')list.sort((a,b)=>Number(shopping.includes(b))-Number(shopping.includes(a)));
  const other=section==='search'&&word&&!archived&&!type?[
    ...tasks.map(t=>({name:t.title,label:'Задача',href:'/life/tasks/'+t.id})),
    ...projects.map(p=>({name:p.name,label:'Проєкт',href:'/life/plans#project-'+p.id})),
    ...(body.projectLog??[]).filter(e=>projects.some(p=>p.id===e.project)).map(e=>({name:e.text,label:'Історія проєкту',href:'/life/plans#project-'+e.project})),
    ...body.items.filter(i=>!i.archived).map(i=>({name:i.title,label:i.kind==='goal'?'Ціль':'Мрія',href:'/life/plans'})),
    ...body.habits.map(h=>({name:h.title,label:'Звичка',href:'/life/habits?area='+(h.area??'personal')})),
    ...areas.map(a=>({name:areaNames[a],label:'Сфера',href:'/life/areas?area='+a})),
  ].filter(item=>matches(item.name)):[];
  const item=entries.find(e=>e.id===selected);
  const parent=entries.find(e=>e.id===item?.detail?.card);
  const related=item?entries.filter(e=>e.detail?.card===item.id).sort(byDay):[];
  const linked=item&&links.get(item.id);
  const base=hub&&view==='shopping'?'home':first;
  const defaultKind=section==='inbox'?'thought':section==='notes'?'note':view==='shopping'?'buy':scope?areaKinds[base][0]:'diary';
  const compare=(end:string)=>periodData(scoped.map(e=>links.has(e.id)?{...e,completed:links.get(e.id)!.done}:e),end,days);
  const now=compare(today),prev=compare(addDaysIso(today,-days));
  const rows=list.filter(e=>view!=='compare'||(e.day>=now.start&&e.day<=today));
  function show(id:string){
    select(id);assign('');scale('');confirm(false);notice('');fail('');
  }
  function save(rows:Entry[],id='',success='Збережено',changes:Partial<Plan>={}){
    const result=journalSchema.safeParse(rows);
    if(!result.success)return fail('Перевір поля. Журнал вміщує 300 записів разом з архівом.');
    fail('');notice('');
    start(async()=>{
      try{
        const problem=await writePlan(revision,{...body,...changes,journal:result.data});
        if(problem)return fail(problem);
        edit(null);show(id);notice(success);
      }catch{fail('Немає підтвердження. Онови сторінку перед повтором.');}
    });
  }
  function update(row:Entry,id=''){
    save(entries.some(e=>e.id===row.id)?entries.map(e=>e.id===row.id?row:e):[row,...entries],id);
  }
  function promote(row:Entry,goal:boolean){
    const incubator=body.incubator??{limit:3,ideas:[]};
    const journal=entries.map(e=>e.id!==row.id?e:{...e,kind:'note' as const,
      detail:goal?{...(e.detail??blankDetails),goal:e.id}:e.detail});
    if(goal)save(journal,row.id,'Створено ціль. Текст збережено в нотатках.',{items:[...body.items,
      {id:row.id,kind:'goal',title:row.title,description:row.text,date:row.due,parent:'',projects:[],
       target:0,current:0,unit:'',done:false,archived:false}]});
    else save(journal,row.id,'Додано в інкубатор. Текст збережено в нотатках.',{
      incubator:{...incubator,ideas:[...incubator.ideas,{id:row.id,name:row.title,reviewAt:0}]}});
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
  const overviewVisible=hub&&view==='list'&&!item&&!archived&&!onlyOpen&&!word&&!type;
  const pendingInbox=active.filter(unanswered).length;
  const urgent=overviewVisible&&queue.length?rows.find(row=>row.id===queue[0].id):undefined;
  const next=urgent??rows[0];
  const desk=overviewVisible&&scope?overview.find(o=>o.area===scope):undefined;
  function openRecord(id:string){show(id);window.scrollTo(0,0);}
  function createRecord(area:Area,kind:Kind,parent?:Entry){
    const row=blank(area,kind,today);
    if(parent)row.detail={...blankDetails,card:parent.id};
    edit(row);window.scrollTo(0,0);
  }
  const boardLabel=urgent?'Наступна дія':archived?'Архів':view!=='list'?views[view]:section==='inbox'?'У черзі':'Останній запис';
  const memory=scoped.find(e=>e.day===today&&e.kind!=='thought'&&e.kind!=='diary');
  const question=memory?'Що варто запам’ятати про «'+memory.title+'»?':'Що хочеш запам’ятати з цього дня?';
  return <div className={s.root}>
    <header className={s.line}>
      <h1>{scope&&hub?areaNames[scope]:sections[section]}</h1>

      {!draft&&!desk&&!item&&section!=='search'&&<button disabled={pending} className={s.primary} onClick={()=>{show('');edit(blank(base,defaultKind,today));}}><Plus size={18}/>{entryForms[defaultKind].action}</button>}
    </header>
    {desk&&!draft&&<>
      <DayCommitments rows={overview} entries={entries} today={today} disabled={pending} scope={scope} mark={row=>update(row)} open={openRecord}/>
      <AreaDesk key={desk.area} area={desk.area} entries={scoped} overview={desk}
        create={k=>createRecord(desk.area,k)} open={openRecord}/>
    </>}
    {!desk&&!draft&&!item&&<SectionBoard
      lead={{icon:section,label:boardLabel,value:next?.title??(word?'Збігів у журналі немає':'Ще немає записів'),
        hint:next?areaNames[next.area]+' · '+(urgent&&queue[0].due?'До '+date(queue[0].due):date(next.day)):undefined,onClick:next?()=>show(next.id):undefined}}
      first={{icon:'notes',label:section==='inbox'?'У черзі':'Записи',value:rows.length}}
      second={section==='search'?{icon:'search',label:'Інші збіги',value:other.length}:
        view==='shopping'?{icon:'tasks',label:'Купити',value:rows.filter(row=>shopping.includes(row)).length}:
        {icon:'today',label:'За сьогодні',value:rows.filter(row=>row.day===today).length}}/>}
    {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {draft?<JournalEditor entry={draft} today={today} busy={pending} projects={projects} entries={entries}
      goals={body.items.filter(a=>a.kind==='goal')} save={e=>update(e,e.detail?.card||e.id)} close={()=>{edit(null);fail('');}}/>:<>
      {hub&&!item&&<nav className={s.tabs} aria-label="Журнал">
        {(Object.keys(views) as View[]).map(v=><Link aria-current={v===view?'page':undefined} key={v} href={'/life/areas?view='+v+(v==='shopping'?'':scopeUrl)}>{views[v]}{v==='shopping'&&shopping.length?' · '+shopping.length:''}</Link>)}
      </nav>}
      {hub&&scope&&view==='list'&&!item&&<Link className={s.back} href="/life/areas">Усі сфери</Link>}
      {hub&&!item&&view!=='shopping'&&view!=='list'&&<div className={s.scopes}>
        <Link href={'/life/areas?view='+view} aria-current={!scope?'page':undefined}>Усі сфери</Link>
        {areas.map(a=><Link key={a} href={'/life/areas?view='+view+'&area='+a} aria-current={scope===a?'page':undefined}>{areaNames[a]}</Link>)}
      </div>}
      {hub&&view==='list'&&!item&&!archived&&<div className={s.scopes}>
        <button className={s.primary} aria-pressed={onlyOpen} onClick={()=>filterOpen(!onlyOpen)}>
          {onlyOpen?'Усі записи':'Відкриті справи · '+queue.length}
        </button>
        <a href="#journal-list"><Search size={17}/>Знайти запис</a>
        {scope&&<Link href={'/life/me?area='+scope}>Пріоритети</Link>}
      </div>}
      {overviewVisible&&!scope&&<AreaBoard rows={overview} scope={scope} today={today} create={(area,kind)=>{
        edit(blank(area,kind,today));window.scrollTo(0,0);
      }}/>}
      <div className={s.layout}>
        <div className={s.stack}>
          {overviewVisible&&scope==='health'&&<Measurements body={body} revision={revision} today={today}/>}
          {overviewVisible&&scope==='money'&&<WorkTime key={revision} today={today} body={body} work={work} busy={pending}
            apply={workTime=>save(entries,'','Робочий час оновлено',{workTime})}/>}
          {overviewVisible&&(scope==='kitchen'||scope==='home')&&
            <KitchenPanel body={body} today={today} busy={pending} home={scope==='home'} edit={edit} show={show}
              apply={(kitchen,rows,msg)=>save([...rows,...entries],'',msg,{kitchen})}/>}
          {overviewVisible&&(scope==='health'||scope==='kitchen')&&<MealLog body={body} revision={revision} today={today}/>}
          {item&&<fieldset disabled={pending} className={s.paper}>
            <div className={s.line}><span>{areaNames[item.area]} · {entryNames[item.kind]} · {date(item.day)}</span>
              <button aria-label="Закрити запис" onClick={()=>show('')}><X size={19}/></button></div>
            <h2>{item.title}</h2>
            <EntryFacts row={item}/>
            {work?.cost[item.id]!=null&&<Link href="/life/areas?area=money">≈ {workLabel(work.cost[item.id])} роботи за ставкою цього місяця</Link>}
            {item.kind==='wish'&&work?.cost[item.id]==null&&<Link href="/life/areas?area=money">Ціна в годинах · налаштувати</Link>}
            {item.text&&<p className={s.text}>{item.text}</p>}
            {item.kind==='diary'&&entries.filter(e=>e.id===item.source||e.kind==='diary'&&e.source===item.id).map(e=>
              <button key={e.id} onClick={()=>show(e.id)}>{date(e.day)} · {e.title}</button>)}
            {parent&&<button onClick={()=>show(parent.id)}>← {parent.title}</button>}
            {item.detail&&<>
              {item.detail.details&&<p>{item.detail.details}</p>}
              {item.detail.phase!=='plan'&&<p>Етап · {phases[item.detail.phase]}</p>}
              {item.detail.outcome&&<p>Очікування · {item.detail.outcome}</p>}
              {item.detail.result&&<p>Результат · {item.detail.result}</p>}
              {item.detail.link&&<a href={item.detail.link} rel="noreferrer" target="_blank">Відкрити посилання</a>}
              {item.detail.project&&<Link href={'/life/plans#project-'+item.detail.project}>Пов’язаний проєкт</Link>}
              {item.detail.goal&&<Link href={'/life/plans#aim-'+item.detail.goal}>Перейти до цілі</Link>}
              {item.detail.reserve&&!item.archived&&(!paid||paid.voided)&&<Link href="/life/finance">Заплановано в бюджеті</Link>}
            </>}
            {cardKinds.includes(item.kind)&&<>
              {!item.archived&&<ActionTiles kinds={[...areaKinds[item.area].filter(k=>!cardKinds.includes(k)),'note']}
                create={kind=>createRecord(item.area,kind,item)}/>}
              {related.filter(e=>!e.archived&&(links.has(e.id)?links.get(e.id)?.status==='todo':isAction(e)&&!e.completed)).map(e=>
                <div className={s.line} key={e.id}>
                  {links.has(e.id)?<Link href={'/life/tasks/'+e.id}>{links.get(e.id)?.title}</Link>:<>
                    <button type="button" aria-label={'Виконати '+e.title} onClick={()=>update({...e,completed:today},item.id)}><Circle size={20}/></button>
                    <button type="button" onClick={()=>openRecord(e.id)}>{e.title}{e.due?' · '+date(e.due):''}</button>
                  </>}
                </div>)}
              <h3>Історія · {related.length}</h3>
              {related.map(e=><button className={s.row} key={e.id} onClick={()=>show(e.id)}>
                <span><b>{e.title}</b><small>{entryNames[e.kind]} · {date(e.due||e.day)}{e.archived?' · архів':''}{(links.has(e.id)?links.get(e.id)?.status==='done':e.completed)?' · виконано':''}</small></span>
                {expenses?.[e.id]&&!expenses[e.id].voided?<span>Сплачено · {formatMinor(expenses[e.id].amount)}</span>:
                  e.estimate?<span>Оцінка · {formatMinor(e.estimate)}</span>:null}
              </button>)}
            </>}
            <JournalMedia key={item.id} entry={item.id}/>
            {item.kind==='recipe'&&!item.archived&&<CookingTimer key={item.id} recipe={item}/>}
            {item.kind==='recipe'&&!item.archived&&<MealLog key={item.id+'-meal'} body={body} revision={revision} today={today} recipe={item}/>}
            {deadline(item)&&<p>Термін {date(deadline(item)!)}</p>}
            {item.value&&<p>{item.value} {unit[item.kind]}</p>}
            {item.estimate&&<p>Орієнтовно {formatMinor(item.estimate)}</p>}
            {item.expenseProject&&<Link href={'/life/plans#project-'+item.expenseProject}>
              Проєкт витрати · {projects.find(p=>p.id===item.expenseProject)?.name??'Попередній проєкт'} <ArrowUpRight size={17}/>
            </Link>}
            {paid && <p>{paid.voided?'Операцію змінено або скасовано. Перевір історію фінансів.':
              'Записано витрату · '+formatMinor(paid.amount)+' · '+date(paid.day)}</p>}
            {unknown && <p>Не вдалося звірити оплату. Онови сторінку перед записом витрати.</p>}
            {linked&&<Link href={'/life/tasks/'+linked.id}>Задача · {linked.status==='done'?'Виконано':linked.status==='todo'?'В роботі':'Скасована'} <ArrowUpRight size={17}/></Link>}
            {!item.archived&&<>
              {item.kind==='recipe'&&!!item.ingredients?.length&&<div className={s.stack}>
                <label>Скільки порцій<input type="number" min="1" max="100" value={portions} placeholder={String(item.value)} onChange={e=>scale(e.target.value)}/></label>
                <ul>{scaled.map((r,i)=><li key={i}>{r.title} · {r.text.split(' · ')[0]}</li>)}</ul>
                {existing?.length?<Link href="/life/areas?view=shopping">Уже в покупках · {existing.length}</Link>:
                  <button className={s.primary} disabled={!scaled.length} onClick={()=>save([...scaled.map(e=>({...e,id:crypto.randomUUID()})),...entries],item.id,'Додано до спільних покупок')}><ShoppingBasket size={18}/>До списку покупок</button>}
              </div>}
              <div className={s.line}>
                {isAction(item)&&!linked&&<button className={s.primary} onClick={()=>update({...item,completed:item.completed?'':today})}>{item.completed?'Повернути в роботу':'Виконано'}</button>}
                {item.kind==='thought'&&<button onClick={()=>update({...item,kind:'note'})}>У нотатки</button>}
                {['thought','later','idea'].includes(item.kind)&&<>
                  {!body.items.some(i=>i.id===item.id)&&<button disabled={body.items.length>=300} onClick={()=>promote(item,true)}>Створити ціль і зберегти нотатку</button>}
                  {!body.incubator?.ideas.some(i=>i.id===item.id)&&!projects.some(p=>p.id===item.id)&&
                    <button disabled={(body.incubator?.ideas.length??0)>=100} onClick={()=>promote(item,false)}>В інкубатор проєктів</button>}
                </>}
                {body.incubator?.ideas.some(i=>i.id===item.id)&&<Link href="/life/plans">До інкубатора</Link>}
                {costs&&!paid&&!unknown&&<Link href={'/life/finance#entry-'+item.id}>Записати витрату</Link>}
                <button onClick={()=>edit(item)}>Редагувати</button>
              </div>
              {!linked&&!item.completed&&!cardKinds.includes(item.kind)&&<details><summary>Створити задачу</summary>
                <label>Проєкт<select value={project} onChange={e=>assign(e.target.value)}><option value="">Без проєкту</option>
                  {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
                <button className={s.primary} onClick={()=>convert(item)}>Додати в задачі</button>
              </details>}
            </>}
            <div className={s.line}>
              <button onClick={()=>update({...item,archived:!item.archived})}>{item.archived?<Undo2 size={16}/>:<Archive size={16}/>}{item.archived?'Відновити':'В архів'}</button>
              {item.archived&&<button disabled={!!related.length} onClick={()=>remove?save(entries.filter(e=>e!==item),'','Запис видалено'):confirm(true)}>{remove?'Підтверджую видалення запису':'Видалити'}</button>}
              {item.archived&&related.length>0&&<small>Перед видаленням від’єднай пов’язані записи.</small>}
            </div>
            {remove&&<small>Запис, вкладення і зв’язок із проєктом буде видалено. Задачі та операції збережуться окремо.</small>}
          </fieldset>}
          {!item&&view==='history'&&<section className={s.paper}>
            <h2>Спогади</h2>
            <div className={s.line}>
              <label>Період<select value={interval} onChange={e=>range(e.target.value as typeof interval)}>
                <option value="all">Весь час</option><option value="year">Рік</option><option value="month">Місяць</option><option value="day">День</option>
              </select></label>
              {interval!=='all'&&<label>Дата в періоді<input type="date" max={today} value={anchor} onChange={e=>{if(e.target.value)move(e.target.value);}}/></label>}
            </div>
            <p>Днів із записами · {new Set(rows.map(e=>e.day)).size} · Досягнень · {rows.filter(e=>e.kind==='win').length} · Подій · {rows.length}</p>
            {!archived&&<Capsules body={body} today={today} busy={pending} apply={capsules=>save(entries,'','Капсули оновлено',{capsules})}/>}
            {!archived&&scoped.filter(e=>e.day.slice(5)===today.slice(5)&&e.day<today).map(e=>
              <div key={e.id} className={s.line}><button onClick={()=>show(e.id)}>Цього дня у {e.day.slice(0,4)} · {e.title}</button>
                <button onClick={()=>edit({...blank(e.area,'diary',today),title:('Тоді й зараз · '+e.title).slice(0,140),source:e.id})}>Що змінилося?</button></div>)}
            {!skipped&&!archived&&<><p>{question}</p>
              <div className={s.line}><button onClick={()=>edit({...blank(memory?.area??first,'diary',today),source:memory?.id,title:memory?question.slice(0,140):''})}>Додати спогад</button>
              <button onClick={()=>skip(true)}>Пропустити</button></div></>}
          </section>}
          {view==='compare'&&<section className={s.paper}>
            <div className={s.line}><h2>Два періоди</h2><button onClick={()=>period(days===7?30:7)}>За {days===7?30:7} днів</button></div>
            <div className={s.compare}><span>Показник</span><small>{date(prev.start)}<br/>{date(prev.end)}</small><small>{date(now.start)}<br/>{date(now.end)}</small></div>
            {([['days','Днів із записами'],['training','Тренування, хв'],['energy','Енергія з 5'],['practice','Практика, хв'],['shift','Зміни, год'],['actions','Виконано справ']] as const).map(([key,label])=>
              <div key={key} className={s.compare}><span>{label}</span><span>{prev[key]||'—'}</span><strong>{now[key]||'—'}</strong></div>)}
            <small>Риска означає, що записів немає. Порівнюємо лише журнал сфер.</small>
          </section>}
          <section id="journal-list" className={s.paper}>
            {section!=='search'&&<h2>{view==='shopping'?'Спільний список':view==='history'?'Хронологія':section==='inbox'?'Розібрати':view==='compare'?'Події за період':'Записи'}</h2>}
            <div className={s.filters}>
              <label><Search size={17}/><input type="search" aria-label="Знайти" placeholder={section==='search'?'Задачі, проєкти, сфери, записи':'Знайти запис'} value={filter} onChange={e=>query(e.target.value)}/></label>
              {section!=='inbox'&&view!=='shopping'&&<select aria-label="Тип" value={type} onChange={e=>chooseType(e.target.value)}>
                <option value="">Усі типи</option>{Object.entries(entryNames).filter(([k])=>entries.some(e=>e.kind===k)).map(([k,n])=><option key={k} value={k}>{n}</option>)}</select>}
              {section!=='inbox'&&view!=='compare'&&<button title="Архів" aria-label="Архів" aria-pressed={archived} onClick={()=>{filterOpen(false);archive(!archived);show('');}}><Archive size={18}/></button>}
            </div>
            {archived&&<strong>Архів</strong>}
            {other.map((o,i)=><Link className={s.row} key={i} href={o.href}><span><b>{o.name}</b><small>{o.label}</small></span><ArrowUpRight size={18}/></Link>)}
            {rows.filter(e=>!desk||!cardKinds.includes(e.kind)).map(e=>{
              const task=links.get(e.id);
              const done=task?task.status==='done':!!e.completed;
              return <div className={s.row} key={e.id}>
                {isAction(e)&&!task&&!archived&&<button disabled={pending} aria-label={(done?'Повернути ':'Виконати ')+e.title} onClick={()=>update({...e,completed:done?'':today})}>{done?<Check size={21}/>:<Circle size={19}/>}</button>}
                <button className={s.detail} aria-expanded={item===e} onClick={()=>{show(item===e?'':e.id);window.scrollTo(0,0);}}>
                  <span><b>{done?'✓ ':''}{onlyOpen&&task?task.title:e.title}</b><small>{areaNames[e.area]} · {entryNames[e.kind]}{task?' · Задача':''}{deadline(e)?' · до '+date(deadline(e)!):''}</small>
                  {e.text&&<span className={s.preview}>{e.text}</span>}</span>
                  <small>{e.value?e.value+' '+unit[e.kind]:e.estimate?formatMinor(e.estimate):e.day===today?'Сьогодні':date(e.day).slice(0,5)}</small>
                  <ChevronDown size={16}/>
                </button>
              </div>;
            })}
            {!desk&&!other.length&&!rows.length&&<p>{word||type?'Збігів немає.':archived?'Архів порожній.':section==='inbox'?'Усе розібрано. Нові думки потраплять сюди.':'Тут ще немає записів.'}</p>}
          </section>
        </div>
        <aside className={s.stack}>
          {hub&&scope&&<section className={s.paper}>
            <h2>{areaNames[scope]}</h2>
            {scope==='money'&&<Link href="/life/finance">Рахунки й бюджет</Link>}
            {scope==='shop'&&<Link href="/life/finance">Виплати з CRM</Link>}
            {(scope==='home'||scope==='kitchen')&&<Link href="/life/areas?view=shopping">Спільні покупки</Link>}
            {current?.goalId&&<Link href="/life/plans">{body.items.find(a=>a.id===current.goalId)?.title??'Мої цілі'}</Link>}
            {current?.current&&<p>{current.current}</p>}
            {current?.one&&<p>За рік · {current.one}</p>}
            <Link href={'/life/me?area='+scope}>Пріоритети</Link>
            <Link href={'/life/habits?area='+scope}>Звички · {habits.length}</Link>
          </section>}
          <section className={s.paper}>
            <h2>Останні 7 днів</h2>
            <div className={s.chart}>{Array.from({length:7},(_,i)=>{
              const day=addDaysIso(today,i-6);
              const count=scoped.filter(e=>e.day===day).length;
              return <div key={day}><small>{count||'·'}</small><i style={{height:count?8+Math.min(72,count*12):2}}/><small>{day.slice(-2)}</small></div>;
            })}</div>
            <small>Записи за днями{scope?' · '+areaNames[scope]:''}</small>
            <Link href={'/life/areas?view=compare'+scopeUrl}>Порівняти періоди</Link>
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
