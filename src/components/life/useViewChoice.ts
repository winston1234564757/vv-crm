'use client';

import { useState, useSyncExternalStore } from 'react';

function watchPhone(notify:()=>void) {
  const media=window.matchMedia('(max-width: 767px)');
  media.addEventListener('change',notify);
  return ()=>media.removeEventListener('change',notify);
}

export function usePhoneLayout() {
  return useSyncExternalStore(watchPhone,()=>window.matchMedia('(max-width: 767px)').matches,()=>false);
}

function subscribe(notify:()=>void) {
  window.addEventListener('storage',notify);
  return ()=>window.removeEventListener('storage',notify);
}

// Only non-personal display choices are kept here.
export function useViewChoice<T extends string>(name:string, options:readonly T[]): [T,(next:T)=>void] {
  const key='life.view.'+name;
  const [local,change]=useState<T>();
  const stored=useSyncExternalStore(subscribe,()=>{
    try {return localStorage.getItem(key);} catch {return null;}
  },()=>null);
  const selected=options.find(value=>value===(local??stored))??options[0];
  return [selected,next=>{
    change(next);
    try {localStorage.setItem(key,next);} catch { /* Use in-memory choice. */ }
  }];
}
