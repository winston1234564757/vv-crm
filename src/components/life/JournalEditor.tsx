'use client';
import {useState} from 'react';
import {entryForms,FactFields,ActionTiles} from './EntryActions';
import {Dictation} from './Dictation';
import {blankDetails,cardKinds,phases} from '@/lib/life/domain/journal';
import {Plus, Trash2} from 'lucide-react';
import {areaKinds,entryNames,entrySchema,unit,costKinds,singleExpense,type Entry,type Area,type Kind} from '@/lib/life/domain/journal';
import {areaNames} from '@/lib/life/domain/plan';
import {parseMoneyToMinor} from '@/lib/life/domain/money';
import s from './journal.module.css';

export const areas=Object.keys(areaNames) as Area[];
export function kinds(area:Area):Kind[]{
  return [...new Set<Kind>([...areaKinds[area],'note','thought','diary','win','experiment'])];
}
type Props={entry:Entry;today:string;busy:boolean;projects:{id:string;name:string}[];entries?:Entry[];goals?:{id:string;title:string}[];save:(e:Entry)=>void;close:()=>void};
export function JournalEditor({entry,today,busy,projects,save,close,entries=[],goals=[]}:Props){
  const prior=entry.detail??blankDetails;
  const [area,choose]=useState(entry.area);
  const [note,write]=useState(entry.text);
  const [kind,type]=useState(entry.kind);
  const [error,report]=useState('');
  const [ingredients,set]=useState(entry.ingredients??[]);
  const [id]=useState(()=>entry.id);
  const label=unit[kind];
  const form=entryForms[kind];
  const [changing,switchKind]=useState(false);
  const [quantity,number]=useState(entry.value?.toString()??'');
  const presets=kind==='energy'?[1,2,3,4,5]:kind==='shift'?[4,6,8,10,12]:kind==='training'||kind==='practice'?[10,15,30,45,60]:[];
  const advanced=!!entry.detail&&Object.entries(entry.detail).some(([k,v])=>!['card','reserve'].includes(k)&&v!==blankDetails[k as keyof typeof blankDetails]);
  const limit=kind==='energy'?5:kind==='shift'?24:kind==='recipe'?100:kind==='service'?9999999:1440;
  return <form className={s.paper} onSubmit={ev=>{
    ev.preventDefault();
    const data=new FormData(ev.currentTarget);
    const estimate=String(data.get('estimate')??'').trim();
    const project=String(data.get('expenseProject')??'');
    const field=(k:string)=>String(data.get(k)??'').trim();
    const facts=Object.fromEntries(Object.keys(form.fields).map(k=>[k,field('fact-'+k)]).filter(([,v])=>v));
    const extra={...prior,card:field('card'),goal:data.has('goal')?field('goal'):prior.goal,project:data.has('project')?field('project'):prior.project,phase:field('phase')||prior.phase,
      link:data.has('link')?field('link'):prior.link,reserve:data.has('reserve'),details:data.has('details')?field('details'):prior.details,outcome:data.has('outcome')?field('outcome'):prior.outcome,result:data.has('result')?field('result'):prior.result};
    if(extra.reserve&&(!estimate||!field('due')))return report('Для прогнозу потрібні сума й дата запланованої оплати.');
    const row=entrySchema.safeParse({...entry,id:id||crypto.randomUUID(),kind,area,
      cook:kind==='recipe'?{equipment:field('equipment'),minutes:Number(field('minutes')),
        priced:estimate?field('priced'):''}:undefined,
      detail:entry.detail||Object.entries(extra).some(([k,v])=>v!==blankDetails[k as keyof typeof blankDetails])?extra:undefined,
      facts:Object.keys(facts).length||entry.facts?facts:undefined,
      title:field('title')||(kind==='energy'?'Енергія':''),text:data.get('text'),day:data.get('day')??entry.day,due:data.get('due')??'',
      estimate:estimate?parseMoneyToMinor(estimate):undefined,
      expenseProject:singleExpense(kind)&&(project||entry.expenseProject)?project:undefined,
      ingredients:kind==='recipe'?ingredients:undefined,value:label?Number(data.get('value')):undefined});
    if(kind==='energy'&&!quantity)return report('Вибери рівень енергії від 1 до 5.');
    if(!row.success)return report('Перевір поля. Для суми введи додатне число до двох знаків після коми.');
    report('');save(row.data);
  }}>
    <fieldset disabled={busy} className={s.stack}>
      <div className={s.line}>
        <h2>{entry.id?entryNames[kind]:form.action}</h2>
        {!entry.id&&!prior.card&&<button type="button" onClick={()=>switchKind(!changing)}>{changing?'Закрити':'Інша дія'}</button>}
      </div>
      {changing&&<>
        <div className={s.line}>{areas.map(a=><button key={a} type="button" aria-pressed={a===area} onClick={()=>{
          choose(a);if(!kinds(a).includes(kind)){type(areaKinds[a][0]);number('');}
        }}>{areaNames[a]}</button>)}</div>
        <ActionTiles kinds={kinds(area)} create={k=>{type(k);number('');switchKind(false);}}/>
      </>}
      {kind!=='energy'||entry.title?<label>{form.title}<input required name="title" maxLength={140} defaultValue={entry.title}/></label>:null}
      <FactFields entry={entry} key={kind} kind={kind} today={today}/>
      <div className={s.pair}>
        {(!cardKinds.includes(kind)||entry.day!==today)&&<label>Дата запису<input type="date" required max={today} name="day" defaultValue={entry.day}/></label>}
        {(form.due||entry.due)&&<label>{form.due||'Термін'}<input type="date" name="due" defaultValue={entry.due}/></label>}
        {label&&<label key={kind}>{kind==='service'?'Пробіг, км':kind==='recipe'?'Базові порції':kind==='energy'?'Енергія від 1 до 5':'Тривалість, '+label}
          <input name="value" type={kind==='energy'?'hidden':'number'} min={1} max={limit} required value={quantity} onChange={e=>number(e.target.value)}/></label>}
        {costKinds.includes(kind)&&<label>Оцінка вартості, ₴<input name="estimate" inputMode="decimal" placeholder="Необов’язково" defaultValue={entry.estimate?(entry.estimate/100).toFixed(2).replace('.',','):''}/></label>}
      </div>
      {presets.length>0&&<div className={s.line}>{presets.map(n=>
        <button key={n} type="button" aria-pressed={quantity===String(n)} onClick={()=>number(String(n))}>{n}{kind==='energy'?'':' '+label}</button>)}</div>}
      {singleExpense(kind)&&(projects.length>0||entry.expenseProject)&&<label>Проєкт витрати
        <select name="expenseProject" defaultValue={entry.expenseProject??''}>
          <option value="">Без проєкту</option>
          {entry.expenseProject&&!projects.some(p=>p.id===entry.expenseProject)&&<option value={entry.expenseProject}>Попередній проєкт</option>}
          {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>}
      {!singleExpense(kind)&&entry.expenseProject&&<p>Зміна типу прибере витрату з підсумку проєкту. Операція у фінансах залишиться.</p>}
      {kind==='recipe'&&<div className={s.line}>
        <label>Обладнання<input name="equipment" maxLength={120} defaultValue={entry.cook?.equipment}/></label>
        <label>Час, хв<input name="minutes" type="number" min={1} max={1440} defaultValue={entry.cook?.minutes||''}/></label>
        <label>Дата оцінки ціни<input name="priced" type="date" max={today} defaultValue={entry.cook?.priced||(!entry.estimate?today:'')}/></label>
      </div>}
      {singleExpense(kind)&&(form.due||prior.reserve)&&<label className={s.line}><input type="checkbox" name="reserve" defaultChecked={prior.reserve}/>Врахувати оцінку в бюджеті до оплати</label>}
      {!cardKinds.includes(kind)&&entries.some(e=>e.area===area&&cardKinds.includes(e.kind)&&(!e.archived||e.id===prior.card))&&<label>{area==='car'?'Автомобіль':area==='people'?'Для кого':'Дім або зона'}
        <select name="card" key={area} defaultValue={area===entry.area?prior.card:''}><option value="">Без прив’язки</option>
          {entries.filter(row=>row.area===area&&cardKinds.includes(row.kind)&&(!row.archived||row.id===prior.card)).map(row=>
            <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>}
      {(!cardKinds.includes(kind)||advanced)&&<details>
        <summary>Додаткові зв’язки та результат</summary>
        <div className={s.stack}>
          <label>{kind==='vehicle'?'Рік, версія, пробіг':kind==='person'?'Що важливо пам’ятати':kind==='idea'?'Аудиторія й ресурси':kind==='decision'?'Умови й оцінка вартості':kind==='recipe'?'Обладнання та заміни':'Контекст'}
            <input name="details" maxLength={180} defaultValue={prior.details}/></label>
          <label>Етап<select name="phase" defaultValue={prior.phase}>{Object.entries(phases).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
          <label>Ціль<select name="goal" defaultValue={prior.goal}><option value="">Без цілі</option>
            {prior.goal&&!goals.some(g=>g.id===prior.goal)&&<option value={prior.goal}>Попередня ціль</option>}
            {goals.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}</select></label>
          <label>Пов’язаний проєкт<select name="project" defaultValue={prior.project}><option value="">Без проєкту</option>
            {prior.project&&!projects.some(p=>p.id===prior.project)&&<option value={prior.project}>Попередній проєкт</option>}
            {projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Посилання<input type="url" name="link" maxLength={800} placeholder="https://" defaultValue={prior.link}/></label>
          <label>Очікуваний результат або наступний крок<textarea rows={2} name="outcome" maxLength={400} defaultValue={prior.outcome}/></label>
          <label>Результат і висновки<textarea rows={2} name="result" maxLength={400} defaultValue={prior.result}/></label>
        </div>
      </details>}
      {kind==='recipe'&&<>
        <h3>Інгредієнти</h3>
        {ingredients.map((item,i)=><div className={s.ingredient} key={i}>
          <label>Продукт<input required maxLength={80} value={item.name} onChange={e=>set(ingredients.map(x=>x===item?{...x,name:e.target.value}:x))}/></label>
          <label>Кількість<input required type="number" min="0.001" max="100000" step="0.001" value={item.qty||''} onChange={e=>set(ingredients.map(x=>x===item?{...x,qty:Number(e.target.value)}:x))}/></label>
          <label>Од.<input value={item.unit} maxLength={12} onChange={e=>set(ingredients.map(x=>x===item?{...x,unit:e.target.value}:x))}/></label>
          <button type="button" aria-label="Прибрати інгредієнт" onClick={()=>set(ingredients.filter(x=>x!==item))}><Trash2 size={17}/></button>
        </div>)}
        {ingredients.length<24&&<button type="button" onClick={()=>set([...ingredients,{name:'',qty:1,unit:'г'}])}><Plus size={18}/>Інгредієнт</button>}
      </>}
      <label>{form.note}
        <textarea rows={3} name="text" maxLength={1000} value={note} onChange={e=>write(e.target.value)}/></label>
      <Dictation fill={value=>write(previous=>(previous+' '+value).trim().slice(0,1000))}/>
      {error&&<p role="alert">{error}</p>}
      <div className={s.line}><button className={s.primary}>Зберегти</button><button type="button" onClick={close}>Скасувати</button></div>
    </fieldset>
  </form>;
}
