'use client';
import {useState} from 'react';
import {Plus, Trash2} from 'lucide-react';
import {areaKinds,entryNames,entrySchema,unit,costKinds,type Entry,type Area,type Kind} from '@/lib/life/domain/journal';
import {areaNames} from '@/lib/life/domain/plan';
import {parseMoneyToMinor} from '@/lib/life/domain/money';
import s from './journal.module.css';

export const areas=Object.keys(areaNames) as Area[];
export function kinds(area:Area):Kind[]{
  return [...new Set<Kind>([...areaKinds[area],'note','thought','diary','win','experiment'])];
}
type Props={entry:Entry;today:string;busy:boolean;save:(e:Entry)=>void;close:()=>void};
export function JournalEditor({entry,today,busy,save,close}:Props){
  const [area,choose]=useState(entry.area);
  const [kind,type]=useState(entry.kind);
  const [error,report]=useState('');
  const [ingredients,set]=useState(entry.ingredients??[]);
  const [id]=useState(()=>entry.id);
  const label=unit[kind];
  const limit=kind==='energy'?5:kind==='shift'?24:kind==='recipe'?100:kind==='service'?9999999:1440;
  return <form className={s.paper} onSubmit={ev=>{
    ev.preventDefault();
    const data=new FormData(ev.currentTarget);
    const estimate=String(data.get('estimate')??'').trim();
    const row=entrySchema.safeParse({...entry,id:id||crypto.randomUUID(),kind,area,
      title:data.get('title'),text:data.get('text'),day:data.get('day'),due:data.get('due')??'',
      estimate:estimate?parseMoneyToMinor(estimate):undefined,
      ingredients:kind==='recipe'?ingredients:undefined,value:label?Number(data.get('value')):undefined});
    if(!row.success)return report('Перевір поля. Для суми введи додатне число до двох знаків після коми.');
    report('');save(row.data);
  }}>
    <fieldset disabled={busy} className={s.stack}>
      <h2>{entry.id?'Редагування':'Новий запис'}</h2>
      <div className={s.pair}>
        <label>Сфера<select value={area} onChange={e=>{
          const a=e.target.value as Area;choose(a);if(!kinds(a).includes(kind))type(areaKinds[a][0]);
        }}>{areas.map(a=><option key={a} value={a}>{areaNames[a]}</option>)}</select></label>
        <label>Тип запису<select value={kind} onChange={e=>type(e.target.value as Kind)}>
          {kinds(area).map(k=><option value={k} key={k}>{entryNames[k]}</option>)}
        </select></label>
      </div>
      <label>{kind==='thought'?'Що хочеш запам’ятати?':'Назва'}<input required name="title" maxLength={140} defaultValue={entry.title} pattern=".*\S.*"/></label>
      <div className={s.pair}>
        <label>Дата запису<input type="date" required max={today} name="day" defaultValue={entry.day}/></label>
        <label>Термін за потреби<input type="date" name="due" defaultValue={entry.due}/></label>
        {label&&<label key={kind}>{kind==='service'?'Пробіг, км':kind==='recipe'?'Базові порції':kind==='energy'?'Енергія від 1 до 5':'Тривалість, '+label}
          <input name="value" type="number" min={1} max={limit} required defaultValue={entry.kind===kind?entry.value:undefined}/></label>}
        {costKinds.includes(kind)&&<label>Оцінка вартості, ₴<input name="estimate" inputMode="decimal" placeholder="Необов’язково" defaultValue={entry.estimate?(entry.estimate/100).toFixed(2).replace('.',','):''}/></label>}
      </div>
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
      <label>{kind==='recipe'?'Як готувати':kind==='experiment'?'Що перевірити та як оцінити результат':'Подробиці'}
        <textarea rows={3} name="text" maxLength={1000} defaultValue={entry.text}/></label>
      {error&&<p role="alert">{error}</p>}
      <div className={s.line}><button className={s.primary}>Зберегти</button><button type="button" onClick={close}>Скасувати</button></div>
    </fieldset>
  </form>;
}
