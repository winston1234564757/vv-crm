'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {useRouter} from 'next/navigation';
import {dateInTimeZone} from '@/lib/life/domain/dates';
import r from './rhythm.module.css';
import {Dictation} from './Dictation';

type Draft={id:string;title:string;day:string;owner:string};
export function OfflineInbox({owner,zone}:{owner:string;zone:string}){
  const [queue,update]=useState<Draft[]>([]);
  const [value,edit]=useState('');
  const [target,mount]=useState<HTMLElement|null>(null);
  const [error,warn]=useState('');
  const sending=useRef(false);
  const router=useRouter();
  const submit=useCallback(async()=>{
    if(sending.current||!navigator.onLine||!queue.length)return;
    sending.current=true;
    warn('');
    try{
      for(const draft of queue){
        const result=await fetch('/api/life/inbox',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)});
        if(!result.ok||(await result.json()).data?.id!==draft.id)throw Error();
        update(list=>list.filter(d=>d.id!==draft.id));
      }
      router.refresh();
    }catch{warn('Не вдалося зберегти всі думки. Залиш вкладку відкритою й повтори.');}
    finally{sending.current=false;}
  },[queue,router]);
  useEffect(()=>{
    const frame=requestAnimationFrame(()=>mount(document.getElementById('life-offline-inbox')));
    window.addEventListener('online',submit);
    const leave=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    if(queue.length||value)window.addEventListener('beforeunload',leave);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('online',submit);window.removeEventListener('beforeunload',leave);};
  },[queue.length,submit,value]);
  const form=<form className="mt-3 grid gap-2" onSubmit={e=>{
    e.preventDefault();if(!value.trim())return;
    update(old=>[...old,{id:crypto.randomUUID(),owner,day:dateInTimeZone(zone),title:value.trim()}]);edit('');
  }}>
    <label>Швидка думка<input className={r.field} value={value} maxLength={140} onChange={e=>edit(e.target.value)}/></label>
    <Dictation fill={text=>edit(text.slice(0,140))}/>
    <button type="submit" className={r.action} disabled={!value.trim()||queue.length>=20}>До черги</button>
    <small>У черзі · {queue.length}. Не закривай вкладку до синхронізації.</small>
  </form>;
  return <>
    {target&&createPortal(form,target)}
    {(queue.length>0||value)&&<section className={r.panel}>
      {value&&form}
      <p aria-live="polite">{error||'Думок у черзі · '+queue.length}</p>
      {queue.length>0&&<button className={r.action} onClick={submit}>Зберегти у «Вхідні»</button>}
    </section>}
  </>;
}
