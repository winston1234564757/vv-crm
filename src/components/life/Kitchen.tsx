'use client';
import {useEffect,useState} from 'react';
import {kitchenPreview,emptyKitchen,type Kitchen} from '@/lib/life/domain/kitchen';
import {formatMinor,parseMoneyToMinor} from '@/lib/life/domain/money';
import type {Entry} from '@/lib/life/domain/journal';
import type {Plan} from '@/lib/life/domain/plan';
import s from './journal.module.css';

const portion=(p:{name:string;qty:number;unit:string})=>p.name+' · '+String(p.qty).replace('.',',')+' '+p.unit;
const date=(day:string)=>day.split('-').reverse().join('.');
export function CookingTimer({recipe}:{recipe:Entry}){
  const [minutes,set]=useState('5');
  const [end,deadline]=useState(0);
  const [left,tick]=useState(0);
  useEffect(()=>{
    if(!end)return;
    const id=setInterval(()=>{
      const t=Math.max(0,Math.ceil((end-Date.now())/1000));
      tick(t);
      if(!t)clearInterval(id);
    },500);
    return ()=>clearInterval(id);
  },[end]);
  return <>
    <small>{[recipe.cook?.equipment,recipe.cook?.minutes?recipe.cook.minutes+' хв':'',
      recipe.estimate?'≈ '+formatMinor(recipe.estimate)+(recipe.cook?.priced?' · '+date(recipe.cook.priced):''):'Ціну не вказано'].filter(Boolean).join(' · ')}</small>
    <div className={s.line}>
      {end?<><strong role="timer">{left?Math.floor(left/60)+':'+String(left%60).padStart(2,'0'):'Час вийшов'}</strong>
        <button onClick={()=>deadline(0)}>Скинути</button></>:<>
        <label>Крок, хв<input type="number" min={1} max={1440} value={minutes} onChange={e=>set(e.target.value)}/></label>
        <button disabled={!Number.isInteger(+minutes)||+minutes<1||+minutes>1440}
          onClick={()=>{tick(+minutes*60);deadline(Date.now()+(+minutes)*60000)}}>Запустити таймер</button></>}
      <small>Таймер працює, поки відкритий рецепт.</small>
    </div>
  </>;
}

type Props={body:Plan;today:string;busy:boolean;home:boolean;edit:(e:Entry)=>void;show:(id:string)=>void;
  apply:(k:Kitchen,rows:Entry[],message:string)=>void};
export function KitchenPanel({body,today,busy,home,edit,show,apply}:Props){
  const k=body.kitchen??emptyKitchen;
  const preview=kitchenPreview(body,today);
  const recipes=(body.journal??[]).filter(e=>e.kind==='recipe'&&!e.archived);
  const [equipment,tool]=useState('');
  const [minutes,time]=useState('');
  const [budget,cost]=useState('');
  const [available,ready]=useState(false);
  const [confirm,ask]=useState(false);
  const [problem,warn]=useState('');
  const candidates=recipes.filter(e=>(!available||preview.ready.includes(e.id))&&
    (!minutes||!!e.cook?.minutes&&e.cook.minutes<=Number(minutes))&&
    (!budget||!!e.estimate&&e.estimate<=(parseMoneyToMinor(budget)??-1))&&
    (!equipment||e.cook?.equipment.toLowerCase().includes(equipment.trim().toLowerCase())));
  const pending=k.menu.filter(m=>!m.packed);
  function pack(){
    const rows:Entry[]=preview.buy.map(p=>({id:crypto.randomUUID(),title:p.name,day:today,area:'kitchen',kind:'buy',
      text:portion(p)+' · Меню '+date(today),due:'',archived:false,completed:''}));
    apply({stock:preview.remaining,menu:k.menu.map(m=>({...m,packed:true}))},rows,
      'Запаси оновлено. Додано до покупок · '+rows.length);
    ask(false);
  }
  return <fieldset disabled={busy} className={s.paper}>
    {!home&&<>
      <h2>Меню й закупівля</h2>
      <details><summary>Стартові рецепти · {preview.samples.length}</summary>
        {preview.samples.map(e=><button key={e.id} onClick={()=>edit({...e,id:''})}>+ {e.title} · {e.cook?.minutes} хв</button>)}
        <small>Можна змінити інгредієнти й кроки перед збереженням.</small>
      </details>
      {recipes.length>0&&<details><summary>Вибрати страву · {candidates.length} із {recipes.length}</summary>
        <div className={s.line}>
          <label>Обладнання<input value={equipment} onChange={e=>tool(e.target.value)}/></label>
          <label>До хвилин<input type="number" min="1" value={minutes} onChange={e=>time(e.target.value)}/></label>
          <label>До ₴ за базові порції<input inputMode="decimal" value={budget} onChange={e=>cost(e.target.value)}/></label>
          <button aria-pressed={available} onClick={()=>ready(!available)}>{available?'✓ ':''}Є всі продукти</button>
        </div>
        {candidates.map(e=><button key={e.id} onClick={()=>show(e.id)}>{e.title} · {e.estimate?formatMinor(e.estimate):'Ціна невідома'}</button>)}
      </details>}
      {recipes.some(r=>r.ingredients?.length)&&<form className={s.line} onSubmit={ev=>{
        ev.preventDefault();
        const d=new FormData(ev.currentTarget);
        const row={id:crypto.randomUUID(),recipe:String(d.get('recipe')),day:String(d.get('day')),portions:Number(d.get('portions')),packed:false};
        ask(false);apply({...k,menu:[...k.menu,row]},[],'Страву додано до меню');
      }}>
        <label>Рецепт<select name="recipe" required>{recipes.filter(r=>r.ingredients?.length).map(r=><option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
        <label>День<input type="date" required name="day" defaultValue={today}/></label>
        <label>Порцій<input type="number" required min="1" max="100" name="portions" defaultValue="2"/></label>
        <button className={s.primary} disabled={k.menu.length>=180}>До меню</button>
      </form>}
      {[...k.menu].sort((a,b)=>a.day.localeCompare(b.day)).map(m=><div key={m.id} className={s.line}>
        <span>{date(m.day)} · {body.journal?.find(e=>e.id===m.recipe)?.title??'Рецепт видалено'} · {m.portions} порц.{m.packed?' · враховано':''}</span>
        <button onClick={()=>{ask(false);apply({...k,menu:k.menu.filter(x=>x.id!==m.id)},[],'Страву прибрано. Покупки й запаси збережено.')}}>З меню прибрати</button>
      </div>)}
    </>}
    <details><summary>Підтверджені запаси · {k.stock.length}</summary>
      {k.stock.map(p=><div key={p.id} className={s.line}><span>{portion(p)}</span>
        <button onClick={()=>{ask(false);apply({...k,stock:k.stock.filter(x=>x.id!==p.id)},[],'Залишок прибрано')}}>Прибрати</button></div>)}
      <form className={s.line} onSubmit={ev=>{
        ev.preventDefault();
        const d=new FormData(ev.currentTarget);
        const p={name:String(d.get('product')).trim(),id:crypto.randomUUID(),qty:Number(String(d.get('qty')).replace(',','.')),unit:String(d.get('unit')).trim()};
        if(!p.name||!(p.qty>0&&p.qty<=1e6))return warn('Введи назву й кількість до мільйона.');
        warn('');ask(false);apply({...k,stock:[...k.stock,p]},[],'Запас додано');
      }}>
        <label>Продукт або річ<input name="product" required maxLength={80}/></label>
        <label>Кількість<input name="qty" required inputMode="decimal"/></label>
        <label>Одиниця<input name="unit" maxLength={12} defaultValue="г"/></label>
        <button disabled={k.stock.length>=160}>+ Запас</button>
      </form>
      {problem&&<p role="alert">{problem}</p>}
    </details>
    {!home&&pending.length>0&&(preview.missing?<p role="alert">У меню є недоступні рецепти або страви без інгредієнтів. Віднови їх або прибери з меню.</p>:<>
      <h3>Докупити для меню · {preview.buy.length}</h3>
      {preview.buy.map((p,i)=><p key={i}>{portion(p)}</p>)}
      {preview.used.length>0&&<p>Із запасів · {preview.used.map(portion).join(', ')}</p>}
      {confirm?<><p>Списати вказані запаси й додати решту до покупок? Наявні покупки не зміняться. Зняття страви з меню не скасує списання.</p>
        <div className={s.line}><button className={s.primary} onClick={pack}>Підтвердити</button><button onClick={()=>ask(false)}>Скасувати</button></div></>:
        <button onClick={()=>ask(true)}>Підготувати покупки</button>}
    </>)}
  </fieldset>;
}
