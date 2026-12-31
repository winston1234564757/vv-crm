import {z} from 'zod';
import {addDaysIso} from './recurrence';
import {adaptiveInput,adaptiveScenarios} from './adaptive-day';
import {focusNames,focusSchema,meetsRule,type Signals} from './routines';
import {isValidIsoDate,zonedLocalInputToUtcIso,utcIsoToZonedLocalInput} from './dates';
import type {Plan} from './plan';
import type {LifeTaskRow} from './tasks';

const day=z.string().refine(isValidIsoDate);
export const choices=z.array(adaptiveInput.omit({strategicMinutes:true}).extend({
  day,appliedAt:z.number().int().nonnegative(),mode:z.enum(['auto','light','steady','deep']),focus:focusSchema,
  label:z.string().trim().max(70).default(''),minutes:z.number().int().min(5).max(240).default(120),
  receiptLimit:z.number().int().min(0).max(999).default(8),
})).max(366);
export const measurements=z.array(z.object({
  day,grams:z.number().int().min(1).max(1000000).nullable(),
  steps:z.number().int().min(0).max(500000).nullable(),
  energy:z.number().int().min(1).max(5).nullable(),
  training:z.number().int().min(0).max(1440).nullable(),
  sleep:z.number().int().min(1).max(1440).nullable(),
  note:z.string().trim().max(240),
}).strict().refine(m=>m.note||[m.grams,m.steps,m.energy,m.training,m.sleep].some(n=>n!==null)))
.max(730).refine(list=>new Set(list.map(m=>m.day)).size===list.length);
export type Measurement=z.infer<typeof measurements>[number];
export type Choice=z.infer<typeof choices>[number];

export function dayGuide(body:Plan,tasks:LifeTaskRow[],date:string,zone:string,receipts:number|null,
    stopped:Set<string>,now=Date.now(),available:number|null=null,
    payment:{day:string|null;free:number;overdue:number}|null=null){
  const options=body.dayChoices??[];
  const saved=options.find(c=>c.day===date);
  const selection:Choice=saved??{day:date,appliedAt:now,mode:'auto',focus:'balance',label:'',minutes:120,busyMinutes:0,endTime:options[0]?.endTime??'19:00',receiptLimit:options[0]?.receiptLimit??8};
  const rhythm=body.rhythm??{blocks:2,minutes:30,sessions:[],shifts:[]};
  const monday=addDaysIso(date,-((new Date(date+'T12:00Z').getUTCDay()+6)%7));
  const left=Math.max(0,rhythm.blocks-rhythm.sessions.filter(d=>d>=monday&&d<=date).length);
  const energy=body.measurements?.find(m=>m.day===date)?.energy??
    body.journal?.find(e=>e.kind==='energy'&&e.day===date&&!e.archived)?.value;
  const heavy=rhythm.shifts.includes(date);
  const signals:string[]=[];
  if(heavy)signals.push('Позначено важку зміну');
  if(energy!==undefined&&energy!==null&&energy<=2)signals.push('Енергія '+energy+' із 5');
  if(selection.receiptLimit>0&&receipts!==null&&receipts>=selection.receiptLimit)signals.push('Сьогодні вже '+receipts+' чеків');
  const end=Date.parse(zonedLocalInputToUtcIso(date+'T'+selection.endTime,zone)??'')||now;
  const occupied=tasks.filter(t=>t.status==='todo'&&t.scheduled_start&&t.scheduled_end)
    .map(t=>({from:Date.parse(t.scheduled_start!),to:Date.parse(t.scheduled_end!)}));
  occupied.push({from:now,to:Math.max(now,selection.appliedAt+selection.busyMinutes*60000)});
  const target=left?rhythm.minutes:0;
  const result=adaptiveScenarios(now,end,occupied,target);
  const open=tasks.filter(t=>t.status==='todo'&&!t.parent_task_id);
  const upcoming=open.filter(t=>t.due_date&&t.due_date<=date).length;
  const urgent=!!payment&&(payment.overdue>0||!!payment.day&&payment.day<=addDaysIso(date,3));
  const deficit=!!payment&&payment.free<0;
  const context:Signals={energy:energy??null,sleep:body.measurements?.find(m=>m.day===date)?.sleep??(body.night===date&&body.sleep?body.sleep:null),
    receipts,upcoming,free:result.freeMinutes,left,weekday:new Date(date+'T12:00Z').getUTCDay()||7,
    heavy:heavy?1:0,over:available===null?null:available<0?1:0,
    payment:payment?Number(urgent):null,shortfall:payment?Number(deficit):null};
  const rules=body.rules??[];
  const winner=saved?undefined:rules.find(r=>r.enabled&&meetsRule(r,context));
  const suggestion=signals.length?'rest':urgent&&deficit?'income':upcoming>0?'backlog':left>0?'strategic':'balance';
  const focusId=saved?selection.focus:winner?.focus??suggestion;
  const label=focusId==='custom'?(winner?.title||selection.label||focusNames.custom):focusNames[focusId];
  const mode=focusId==='rest'?'light':selection.mode!=='auto'?selection.mode:signals.length?'light':winner?.mode??'steady';
  const reason=[saved?'Вручну на сьогодні':winner?'Правило «'+winner.title+'»':'План дня',label,
    ...(!saved&&!winner&&suggestion==='income'?['У найближчі три дні можливий дефіцит']:[]),
    ...(selection.mode==='auto'?signals:[])].join(' · ');
  const decisions=rules.map(r=>({id:r.id,text:!r.enabled?'Вимкнено':saved?'Діє ручний вибір':
    meetsRule(r,context)===null?'Немає даних':!meetsRule(r,context)?'Умова не виконана':
    r.id===winner?.id?'Застосовано':'Вище є активне правило'}));
  const chosen=result.scenarios.find(s=>s.id===focusId);
  const cap=Math.min(winner?.minutes??selection.minutes,mode==='light'?10:mode==='steady'?120:240);
  const strategy=mode==='light'?0:Math.min(cap,chosen?.strategyMinutes??(cap>=target+5?result.strategicMinutes:0),mode==='deep'?120:60);
  const flexible=focusId==='rest'?0:Math.min(cap-strategy,result.freeMinutes-strategy,mode==='light'?10:mode==='steady'?60:120);
  const next=open.filter(t=>!t.scheduled_start&&(!t.project_id||!stopped.has(t.project_id))&&(!t.due_date||t.due_date<=date))
    .sort((a,b)=>(a.due_date??'9999').localeCompare(b.due_date??'9999')||b.priority-a.priority);
  const slots:{start:string;end:string;label:string;taskId:string}[]=[];
  let cursor=Math.ceil(now/60000)*60000,focusLeft=strategy,flexLeft=flexible,index=0;
  const clock=(instant:number)=>utcIsoToZonedLocalInput(new Date(instant).toISOString(),zone).slice(11,16);
  for(const busy of [...occupied,{from:end,to:end}].sort((a,b)=>a.from-b.from)){
    const until=Math.min(end,busy.from);
    while(until-cursor>=5*60000&&slots.length<6&&(focusLeft>=5||flexLeft>=5)){
      const focus=focusLeft>=5;
      const size=Math.min(Math.floor((until-cursor)/60000),focus?focusLeft:flexLeft,focus?60:30);
      const dedicated=focusId==='custom'||focusId==='personal'||focusId==='income';
      const task=focus||dedicated?undefined:next[index++];
      if(!focus&&!task&&focusId==='backlog'){flexLeft=0;continue}
      const name=focus?'Стратегічний блок':task?.title??(focusId==='income'?'Дії для доходу':dedicated?label:'Вільний блок');
      slots.push({start:clock(cursor),end:clock(cursor+size*60000),label:name,taskId:task?.id??''});
      cursor+=size*60000;
      if(focus)focusLeft-=size;else flexLeft-=size;
    }
    cursor=Math.max(cursor,Math.ceil(busy.to/60000)*60000);
    if(cursor>=end)break;
  }
  const alternatives=[...new Set([focusId,...(urgent&&deficit?['income']:[]),...(upcoming?['backlog']:[]),
    ...(left?['strategic']:[]),'balance','rest'])].filter(k=>k!==focusId).slice(0,2);
  return {selection,manual:!!saved,mode,reason,left,minutes:rhythm.minutes,upcoming,slots,context,decisions,focusId,payment,alternatives,
    free:result.freeMinutes,conflict:focusId!=='rest'&&left>0&&strategy-focusLeft<target};
}
