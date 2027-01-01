import Link from 'next/link';
import {useState} from 'react';
import { Bell, CalendarDays, Car, ChevronRight, Circle, Home, Mail, MessageCircle, Phone, Plus, Search, UserRound } from 'lucide-react';
import forms from '../../../apps/life-os/app/src/main/assets/entry-forms.json';
import {areaKinds, type Area, type Entry, type Kind} from '@/lib/life/domain/journal';
import {areaNames} from '@/lib/life/domain/plan';
import type {AreaOverview} from '@/lib/life/domain/area-overview';
import s from './entry-actions.module.css';

export const entryForms:Record<Kind,{action:string;title:string;note:string;due:string;fields:Record<string,string>}>=forms;
const date=(value:string)=>value.split('-').reverse().join('.');
const inputType:Record<string,string>={birthday:'date',remind:'date',email:'email',phone:'tel',time:'time'};
export function FactFields({entry,kind,today}:{entry:Entry;kind:Kind;today:string}){
  return <div className={s.fields}>
    {Object.entries(entryForms[kind].fields).map(([key,spec])=>{
      const [label,...options]=spec.split('|');
      const value=kind===entry.kind?entry.facts?.[key]:'';
      return options.length?<fieldset className={s.options} key={key}>
        <legend>{label}</legend>
        {options.map(text=><label key={text}><input type="radio" name={'fact-'+key} value={text} defaultChecked={value===text}/><span>{text}</span></label>)}
        {value&&<label><input type="radio" name={'fact-'+key} value=""/><span>Прибрати</span></label>}
      </fieldset>:<label key={key}>{label}
        <input name={'fact-'+key} type={inputType[key]??'text'} max={key==='birthday'?today:undefined}
          inputMode={['year','nextKm','odometer'].includes(key)?'numeric':['size','quantity','volume'].includes(key)?'decimal':undefined}
          maxLength={180} defaultValue={value??''} placeholder={key==='messenger'?'@нік або https://…':undefined}/>
      </label>;
    })}
  </div>;
}

export function EntryFacts({row}:{row:Entry}){
  return <div className={s.fields}>
    {Object.entries(row.facts??{}).map(([key,value])=>{
      const label=entryForms[row.kind].fields[key]?.split('|')[0];
      if(!value||!label)return null;
      const href=key==='phone'&&/^[+()0-9 -]{5,32}$/.test(value)?'tel:'+value.replace(/[^+0-9]/g,''):
        key==='email'&&/^[a-z0-9._+-]+@[a-z0-9.-]+$/i.test(value)?'mailto:'+value:
        key==='messenger'&&/^https:\/\//i.test(value)?value:'';
      const Icon=key==='phone'?Phone:key==='email'?Mail:MessageCircle;
      return <div className={s.fact} key={key}><small>{label}</small>
        {href?<a href={href} rel="noreferrer"><Icon size={17}/>{value}</a>:<b>{inputType[key]==='date'?date(value):value}</b>}
      </div>;
    })}
  </div>;
}

export function DayCommitments({rows,entries,today,disabled,mark,scope,open}:{
  rows:AreaOverview[];entries:Entry[];today:string;disabled:boolean;mark:(entry:Entry)=>void;scope?:Area;open?:(id:string)=>void;
}){
  const steps=rows.filter(row=>!scope||row.area===scope).flatMap(row=>row.queue.filter(step=>step.due===today).map(step=>({...step,area:row.area})));
  const notices=entries.filter(e=>(!scope||e.area===scope)&&!e.archived&&e.kind==='person').flatMap(e=>
    [e.facts?.birthday?.slice(5)===today.slice(5)?'День народження':'',e.facts?.remind===today?'Зв’язатися':'']
      .filter(Boolean).map(label=>({id:e.id,title:label+' · '+e.title})));
  if(!steps.length&&!notices.length)return null;
  return <section className={s.agenda} aria-label="Домовленості на сьогодні">
    <h2><CalendarDays size={19}/> Домовленості на сьогодні</h2>
    {notices.map(n=><Link key={n.title+n.id} href={'/life/areas?area=people&entry='+n.id}><Bell size={17}/>{n.title}</Link>)}
    {steps.map(step=>{
      const entry=entries.find(row=>row.id===step.id);
      return <div key={step.id} className={s.step}>
        {!step.linked&&entry&&<button type="button" aria-label={'Виконати '+step.title} disabled={disabled} onClick={()=>mark({...entry,completed:today})}><Circle size={20}/></button>}
        {open&&!step.linked?<button onClick={()=>open(step.id)}>{step.title}<ChevronRight size={18}/></button>:
          <Link href={step.linked?'/life/tasks/'+step.id:'/life/areas?area='+step.area+'&entry='+step.id}>{step.title}<ChevronRight size={18}/></Link>}
      </div>;
    })}
  </section>;
}

const primary:Partial<Record<Area,Kind>>={people:'person',car:'vehicle',home:'household'};
const extras:Record<Area,Kind[]>={
  personal:['thought','note'],health:['note'],shop:['note'],money:['note'],kitchen:['note'],
  people:[],home:[],car:[],growth:['win','note'],
};
export function ActionTiles({kinds,create}:{kinds:Kind[];create:(kind:Kind)=>void}){
  return <div className={s.actions}>{kinds.map(k=><button key={k} type="button" onClick={()=>create(k)}>
    <Plus size={17}/>{entryForms[k].action}</button>)}</div>;
}

export function AreaDesk({area,entries,create,open,overview}:{
  area:Area;entries:Entry[];create:(kind:Kind)=>void;open:(id:string)=>void;overview:AreaOverview;
}){
  const [query,search]=useState('');
  const card=primary[area];
  const profiles=entries.filter(e=>e.kind===card);
  const matching=profiles.filter(e=>[e.title,e.text,...Object.values(e.facts??{})].join(' ').toLocaleLowerCase('uk').includes(query.trim().toLocaleLowerCase('uk')));
  const Icon=area==='people'?UserRound:area==='car'?Car:Home;
  if(card)return <section className={s.directory}>
    <div className={s.toolbar}>
      <label><Search size={18}/><input type="search" aria-label={'Пошук · '+areaNames[area]} placeholder={area==='people'?'Ім’я, телефон або місто':area==='car'?'Модель або номер':'Назва зони'} value={query} onChange={e=>search(e.target.value)}/></label>
      <button type="button" onClick={()=>create(card)}><Plus size={18}/>{entryForms[card].action}</button>
    </div>
    <div className={s.profiles}>
      {matching.map(e=>{
        const history=entries.filter(r=>r.detail?.card===e.id);
        const next=overview.queue.find(step=>history.some(r=>r.id===step.id));
        const facts=e.facts??{};
        const caption=[facts.relation,facts.phone,facts.plate,facts.year,facts.location].filter(Boolean).join(' · ');
        return <button key={e.id} type="button" onClick={()=>open(e.id)}>
          <Icon size={23}/><span><b>{e.title}</b>{caption&&<small>{caption}</small>}
          <small>{next?next.title.replace(e.title+' · ','')+(next.due?' · '+date(next.due):''):'Історія · '+history.length}</small></span><ChevronRight size={18}/></button>;
      })}
    </div>
    {!matching.length&&<p>{profiles.length?'Збігів немає.':area==='people'?'Додай людину, щоб бачити її події, розмови й обіцянки разом.':area==='car'?'Додай авто, щоб записувати заправки, несправності й ТО.':'Додай дім або кімнату для покупок і обслуговування.'}</p>}
  </section>;
  return <section className={s.directory}>
    <p>{overview.summary}</p>
    <ActionTiles kinds={[...areaKinds[area],...extras[area]]} create={create}/>
    {area==='money'&&<Link href="/life/finance">Рахунки та бюджет</Link>}
    {area==='shop'&&<Link href="/life/finance">Виплати з магазину</Link>}
    {area==='kitchen'&&<Link href="/life/areas?view=shopping">Список покупок</Link>}
  </section>;
}
