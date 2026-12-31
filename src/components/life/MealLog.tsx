'use client';
import {useState,useTransition} from 'react';
import {writePlan} from '@/app/life/(app)/plans/actions';
import type {Plan} from '@/lib/life/domain/plan';
import type {Entry} from '@/lib/life/domain/journal';
import s from './journal.module.css';

type Meal=NonNullable<Plan['meals']>[number];
export function MealLog({body,revision,today,recipe}:{body:Plan;revision:number;today:string;recipe?:Entry}){
  const [day,select]=useState(today);
  const [pending,start]=useTransition();
  const [message,report]=useState('');
  const meals=body.meals??[];
  const list=meals.filter(m=>m.day===day);
  const previous=recipe&&meals.find(m=>m.recipe===recipe.id);
  function total(key:'kcal'|'protein'){
    const known=list.filter(m=>m[key]!==null);
    return known.length?String(known.reduce((sum,m)=>sum+m[key]!*m.tenths,0)/10).replace('.',',')+
      (known.length!==list.length?' (частково)':''):'—';
  }
  function save(rows:Meal[],form?:HTMLFormElement){
    if(rows.length>1000)return report('Журнал харчування заповнений.');
    start(async()=>{
      try{
        const error=await writePlan(revision,{...body,meals:rows});
        if(!error)form?.reset();
        report(error||'Збережено');
      }catch{report('Немає підтвердження. Онови дані.');}
    });
  }
  return <details className={s.paper}>
    <summary>{recipe?'Записати з’їдену порцію':'Харчування · '+list.length}</summary>
    <label>Дата<input type="date" max={today} value={day} onChange={e=>{select(e.target.value);report('');}}/></label>
    <p>Енергія · {total('kcal')} ккал · Білок · {total('protein')} г</p>
    <form onSubmit={e=>{
      e.preventDefault();const form=e.currentTarget,data=new FormData(form);
      const title=recipe?.title??String(data.get('name')??'').trim();
      const value=(name:string)=>data.get(name)?Number(data.get(name)):null;
      if(!title||!day||day>today)return report('Вкажи назву та дату.');
      save([{day,id:crypto.randomUUID(),title,recipe:recipe?.id??'',tenths:Math.round(Number(data.get('servings'))*10),
        kcal:value('kcal'),protein:value('protein')},...meals],form);
    }}>
      <fieldset className={s.stack} disabled={pending}>
        {!recipe&&<label>Страва<input name="name" required maxLength={140}/></label>}
        <label>З’їдено порцій<input name="servings" type="number" step="0.1" min="0.1" max="100" defaultValue="1" required/></label>
        <div className={s.pair}>
          <label>ккал на порцію<input name="kcal" type="number" min="0" max="50000" defaultValue={previous?.kcal??''}/></label>
          <label>Білок, г на порцію<input name="protein" type="number" min="0" max="5000" defaultValue={previous?.protein??''}/></label>
        </div>
        <button className={s.primary}>Додати прийом їжі</button>
      </fieldset>
    </form>
    <p role="status">{message}</p>
    {list.map(m=><div className={s.line} key={m.id}>
      <span>{m.title} · {m.tenths/10} порц.</span>
      <button type="button" disabled={pending} onClick={()=>{if(confirm('Прибрати цей прийом їжі?'))save(meals.filter(x=>x.id!==m.id));}}>Прибрати</button>
    </div>)}
  </details>;
}
