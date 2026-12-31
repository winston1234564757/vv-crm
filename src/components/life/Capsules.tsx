'use client';
import {useState} from 'react';
import type {Plan} from '@/lib/life/domain/plan';
import {addDaysIso} from '@/lib/life/domain/recurrence';
import s from './journal.module.css';

type List=NonNullable<Plan['capsules']>;
type Props={body:Plan;today:string;busy:boolean;apply:(rows:List)=>void};
export function Capsules({body,today,busy,apply}:Props){
  const list=body.capsules??[];
  const [goal,pick]=useState('');
  const [remove,confirm]=useState('');
  const ready=(c:List[number])=>!c.opened&&(c.on?today>=c.on:body.items.some(e=>e.id===c.goal&&e.done));
  return <details>
    <summary>Капсули часу · {list.filter(ready).length} можна відкрити</summary>
    <fieldset className={s.stack} disabled={busy}>
      {list.map(c=><article key={c.id}>
        <strong>{c.title}</strong>
        <small>{c.created} · {c.on?'До '+c.on:'Віха · '+c.milestone}</small>
        {c.opened?<details><summary>Відкрито {c.opened}</summary><p className={s.text}>{c.body}</p></details>:
          ready(c)?<button className={s.primary} onClick={()=>apply(list.map(x=>x.id===c.id?{...x,opened:today}:x))}>Відкрити капсулу</button>:
          c.goal&&!body.items.some(e=>e.id===c.goal)&&<button onClick={()=>apply(list.map(x=>x.id===c.id?{...x,opened:today}:x))}>Ціль видалено. Підтверджую досягнення віхи</button>}
        {remove===c.id?<div className={s.line}><button onClick={()=>apply(list.filter(x=>x.id!==c.id))}>Видалити назавжди</button>
          <button onClick={()=>confirm('')}>Скасувати</button></div>:<button onClick={()=>confirm(c.id)}>Видалити</button>}
      </article>)}
      {list.length<60&&<details key={list.length}>
        <summary>+ Лист собі</summary>
        <p>Текст зберігається в особистому плані. До відкриття він прихований в інтерфейсі.</p>
        <form className={s.stack} onSubmit={ev=>{
          ev.preventDefault();
          const d=new FormData(ev.currentTarget);
          const title=String(d.get('title')).trim(),text=String(d.get('body')).trim();
          if(!title||!text)return;
          apply([{id:crypto.randomUUID(),created:today,opened:'',title,body:text,goal,on:goal?'':String(d.get('on')),
            milestone:body.items.find(e=>e.id===goal)?.title??''},...list]);
        }}>
          <label>Назва<input name="title" required maxLength={150}/></label>
          <label>Лист<textarea rows={5} name="body" required maxLength={3000}/></label>
          <label>Коли відкрити<select value={goal} onChange={e=>pick(e.target.value)}>
            <option value="">У визначений день</option>
            {body.items.filter(e=>!e.done&&!e.archived).map(e=><option value={e.id} key={e.id}>Після завершення · {e.title}</option>)}
          </select></label>
          {!goal&&<label>Дата<input type="date" name="on" min={addDaysIso(today,1)} required/></label>}
          <button className={s.primary}>Запечатати</button>
        </form>
      </details>}
    </fieldset>
  </details>;
}
