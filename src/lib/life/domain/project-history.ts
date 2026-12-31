import {z} from 'zod';
import {dateInTimeZone,isValidIsoDate} from './dates';
import {addDaysIso} from './recurrence';
import type {LifeProjectRow,LifeTaskRow} from './tasks';

export const eventNames={
  work:'Робота',decision:'Рішення',material:'Матеріал',block:'Перешкода',step:'Наступний крок',
  pause:'Призупинити',resume:'Повернути в роботу',finish:'Завершити',
};
const eventSchema=z.object({
  id:z.string().uuid(),project:z.string().uuid(),day:z.string().refine(isValidIsoDate),
  kind:z.enum(Object.keys(eventNames) as [keyof typeof eventNames,...(keyof typeof eventNames)[]]),
  text:z.string().trim().min(1).max(600),minutes:z.number().int().min(0).max(1440),
  link:z.union([z.literal(''),z.string().max(800).url().regex(/^https:\/\//i)]),
  dependency:z.union([z.string().uuid(),z.literal('')]),
}).strict().refine(e=>e.project!==e.dependency && (e.kind!=='work'||e.minutes>0));
export const projectLogSchema=z.array(eventSchema).max(600).refine(rows=>new Set(rows.map(e=>e.id)).size===rows.length);
export type ProjectEvent=z.infer<typeof eventSchema>;
export function projectHistory(projects:LifeProjectRow[],tasks:LifeTaskRow[],log:ProjectEvent[],date:string,zone:string) {
  return Object.fromEntries(projects.map(p=>{
    const events=log.filter(e=>e.project===p.id);
    const rows=tasks.filter(t=>t.project_id===p.id&&t.status!=='cancelled');
    const since=dateInTimeZone(zone,new Date(p.created_at));
    const latest=events.find(e=>['pause','resume','finish'].includes(e.kind));
    const state=latest?.kind==='pause'?'pause':latest?.kind==='finish'?'finish':'active';
    const moved=[since,...events.map(e=>e.day),...rows.flatMap(t=>t.completed_at?[dateInTimeZone(zone,new Date(t.completed_at))]:[])].sort().at(-1)!;
    const stuck=state==='active'&&!p.archived_at&&(moved<=addDaysIso(date,-7)||rows.some(t=>t.status==='todo'&&(t.postponement_count??0)>=2));
    const end=state==='active'?date:latest!.day;
    const elapsed=Math.max(1,1+(Date.parse(end)-Date.parse(since))/86400000);
    const minutes=events.reduce((n,e)=>n+e.minutes,0);
    const missing=rows.filter(t=>t.status==='todo'&&!t.parent_task_id).map(t=>t.title);
    const criteria=(p.passport?.criteria??[]).filter(c=>!c.done).map(c=>c.title);
    const lastStep=events.find(e=>e.kind==='work'||(e.kind==='step'&&!tasks.some(t=>t.id===e.id&&t.status!=='todo')));
    const next=lastStep?.kind==='step'?lastStep.text:p.passport?.next_action||missing[0]||criteria[0]||'';
    return [p.id,{state,since,moved,elapsed,minutes,stuck,missing,criteria,next,reason:latest?.text??''}] as const;
  }));
}
