import {z} from 'zod';

export const focusNames={balance:'Баланс',income:'Дохід',strategic:'Розвиток бізнесу',backlog:'Закрити накопичене',
  personal:'Особистий розвиток',rest:'Відпочинок',custom:'Власний сценарій'};
export const focusSchema=z.enum(['balance','income','strategic','backlog','personal','rest','custom']);
export const triggerNames={
  energy:'Енергія не вище',sleep:'Сон до хвилин включно',receipts:'Чеків від',upcoming:'Справ із терміном до сьогодні від',
  free:'Вільних хвилин від',left:'Блоків до мінімуму від',weekday:'День тижня, пн = 1',heavy:'Важка зміна, так = 1',
  over:'Перевищено ліміт дня, так = 1',
  payment:'Платіж за три дні або прострочений, так = 1',shortfall:'Бракує на найближчі платежі, так = 1',
};
const trigger=z.enum(['energy','sleep','receipts','upcoming','free','left','weekday','heavy','over','payment','shortfall']);
export const ruleSchema=z.object({id:z.string().uuid(),title:z.string().trim().min(1).max(70),enabled:z.boolean(),
  trigger,threshold:z.number().int().min(1).max(10000),focus:focusSchema,mode:z.enum(['light','steady','deep']),
  minutes:z.number().int().min(5).max(240)}).strict().refine(r=>r.threshold<=triggerLimits[r.trigger]);
export const triggerLimits={energy:5,sleep:1440,receipts:10000,upcoming:10000,free:1440,left:14,weekday:7,heavy:1,over:1,payment:1,shortfall:1};
export const dayRules=z.array(ruleSchema).max(24).refine(rows=>new Set(rows.map(r=>r.id)).size===rows.length);
export type Routine=z.infer<typeof ruleSchema>;
export type Signals=Record<Routine['trigger'],number|null>;
export const examples:Omit<Routine,'id'>[]=[
  {title:'Після важкої зміни',enabled:true,trigger:'heavy',threshold:1,focus:'rest',mode:'light',minutes:10},
  {title:'Завершити важливе',enabled:true,trigger:'upcoming',threshold:3,focus:'backlog',mode:'steady',minutes:45},
  {title:'Є час на розвиток',enabled:true,trigger:'free',threshold:60,focus:'personal',mode:'steady',minutes:30},
  {title:'Відновитися',enabled:true,trigger:'energy',threshold:2,focus:'rest',mode:'light',minutes:10},
  {title:'Переглянути бюджет',enabled:true,trigger:'over',threshold:1,focus:'custom',mode:'steady',minutes:15},
];
export function meetsRule(r:Pick<Routine,'trigger'|'threshold'>,signals:Signals){
  const n=signals[r.trigger];
  if(n==null)return null;
  return r.trigger==='weekday'?n===r.threshold:['energy','sleep'].includes(r.trigger)?n<=r.threshold:n>=r.threshold;
}
