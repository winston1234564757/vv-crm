'use client';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import r from './rhythm.module.css';

type LocalSpeech={
  processLocally:boolean;lang:string;start():void;abort():void;
  onerror:()=>void;onend:()=>void;
  onresult:(event:{results:{0:{0:{transcript:string}}}})=>void;
};
type SpeechWindow=Window & {SpeechRecognition?:new()=>LocalSpeech;webkitSpeechRecognition?:new()=>LocalSpeech};
const subscribe=()=>()=>{};
function localDictationAvailable(){
  const w=window as SpeechWindow;
  const Speech=w.SpeechRecognition??w.webkitSpeechRecognition;
  return !!Speech&&'processLocally' in Speech.prototype;
}
export function Dictation({money=false,fill}:{money?:boolean;fill:(value:string)=>void}){
  const active=useRef<LocalSpeech|null>(null);
  const [message,report]=useState('');
  const [listening,listen]=useState(false);
  const available=useSyncExternalStore(subscribe,localDictationAvailable,()=>false);
  useEffect(()=>{
    const stop=()=>{const current=active.current;active.current=null;current?.abort();listen(false);};
    document.addEventListener('visibilitychange',stop);
    return ()=>{document.removeEventListener('visibilitychange',stop);stop();};
  },[]);
  if(!available)return null;
  function toggle(){
    if(active.current){const current=active.current;active.current=null;current.abort();listen(false);report('');return;}
    const w=window as SpeechWindow;
    const Speech=w.SpeechRecognition??w.webkitSpeechRecognition;
    if(!Speech)return;
    try{
      const recognition=new Speech();
      if(!('processLocally' in recognition))return;
      recognition.lang='uk-UA';recognition.processLocally=true;
      active.current=recognition;
      recognition.onend=()=>{if(active.current===recognition){active.current=null;listen(false);}};
      recognition.onerror=()=>{if(active.current===recognition)report('Локальне диктування недоступне. Введи вручну.');};
      recognition.onresult=event=>{
        if(active.current!==recognition)return;
        const text=event.results[0][0].transcript.trim();
        const amount=text.match(/^(?:(?:витрата|дохід|сума)\s+)?(\d+(?:[.,]\d{1,2})?)\s*(?:гривень|грн|₴)?[.!]?$/iu)?.[1];
        const value=money?amount:text;
        if(value){fill(value);report('Переглянь перед збереженням.');}
        else report('Продиктуй лише суму або введи її вручну.');
      };
      report('');listen(true);recognition.start();
    }catch{active.current=null;listen(false);report('Введи вручну.');}
  }
  return <div><button type="button" className={r.action} data-variant="quiet" onClick={toggle}>
    {listening?'Скасувати диктування':money?'Продиктувати суму':'Продиктувати текст'}
  </button>{message&&<small role="status">{message}</small>}</div>;
}
