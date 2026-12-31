'use client';
import {useState,useTransition} from 'react';
import {measurements,type Measurement} from '@/lib/life/domain/day-guide';
import type {Plan} from '@/lib/life/domain/plan';
import {writePlan} from '@/app/life/(app)/plans/actions';
import s from './journal.module.css';

const weight=(value:number)=>String(value/1000).replace('.',',');
export function Measurements({body,revision,today}:{body:Plan;revision:number;today:string}){
  const list=body.measurements??[];
  const [day,choose]=useState(today);
  const [pending,start]=useTransition();
  const [message,report]=useState('');
  const row=list.find(m=>m.day===day);
  const weights=list.filter(m=>m.grams!==null).sort((a,b)=>b.day.localeCompare(a.day));
  const change=weights.length>1?weights[0].grams!-weights[1].grams!:null;
  function save(m:Measurement|null){
    const rest=list.filter(r=>r.day!==day);
    const result=measurements.safeParse(m?[m,...rest].sort((a,b)=>b.day.localeCompare(a.day)):rest);
    if(!result.success||!day||day>today)return report('Вибери дату й заповни хоча б один показник. Перевір значення.');
    const latest=day>=body.night&&m?.sleep!=null?{night:day,sleep:m.sleep}:{};
    start(async()=>{
      try{report(await writePlan(revision,{...body,...latest,measurements:result.data})||'Збережено');}
      catch{report('Немає підтвердження. Онови дані.');}
    });
  }
  return <section className={s.paper}>
    <h2>Самопочуття й активність</h2>
    {weights[0]&&<p>Вага · {weight(weights[0].grams!)} кг {change!==null&&' · '+(change>0?'+':'')+weight(change)+' кг від попереднього запису'}</p>}
    <form key={day+'-'+revision} onSubmit={e=>{
      e.preventDefault();const data=new FormData(e.currentTarget);
      const number=(k:string)=>data.get(k)?Number(data.get(k)):null;
      const kg=number('kg');
      save({day,steps:number('steps'),energy:number('energy'),grams:kg===null?null:Math.round(kg*1000),
        sleep:number('sleep'),training:number('training'),note:String(data.get('note')??'').trim()});
    }}>
      <fieldset className={s.stack} disabled={pending}>
        <div className={s.pair}>
          <label>День<input type="date" required max={today} value={day} onChange={e=>{report('');choose(e.target.value);}}/></label>
          <label>Вага, кг<input type="number" min="0.001" max="1000" step="0.001" name="kg" defaultValue={row?.grams?row.grams/1000:''}/></label>
          <label>Кроки<input name="steps" type="number" min="0" max="500000" defaultValue={row?.steps??''}/></label>
          <label>Сон, хв<input name="sleep" type="number" min="1" max="1440" defaultValue={row?.sleep??(body.night===day&&body.sleep?body.sleep:'')}/></label>
          <label>Тренування, хв<input name="training" type="number" min="0" max="1440" defaultValue={row?.training??''}/></label>
          <label>Енергія<select name="energy" defaultValue={row?.energy??''}><option value="">Без оцінки</option>{[1,2,3,4,5].map(x=><option key={x}>{x}</option>)}</select></label>
        </div>
        <label>Що вплинуло на стан<textarea name="note" maxLength={240} defaultValue={row?.note??''}/></label>
        <button className={s.primary}>{row?'Оновити день':'Зберегти день'}</button>
        {row&&<button type="button" onClick={()=>{if(confirm('Видалити показники дня? Окремо записаний сон залишиться в історії сну.'))save(null);}}>Видалити показники</button>}
      </fieldset>
    </form>
    <span role="status">{message}</span>
    <details><summary>Історія · {list.length}</summary>
      {list.map(m=><button className={s.row} key={m.day} onClick={()=>{choose(m.day);report('');}}>
        <span><b>{m.day}</b><small>{[m.grams&&weight(m.grams)+' кг',m.steps!==null&&m.steps+' кроків',m.sleep&&m.sleep+' хв сну',m.training!==null&&m.training+' хв тренувань',m.energy&&m.energy+'/5',m.note].filter(Boolean).join(' · ')}</small></span>
      </button>)}
    </details>
  </section>;
}
