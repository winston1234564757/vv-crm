import {expect,it} from 'vitest';
import {dayGuide} from '../life/domain/day-guide';
import {emptyPlan,planSchema,preservePlanFields} from '../life/domain/plan';
import {budgetSchema,forecastBudget} from '../life/domain/budget';
import {calendarRows} from '../life/services/reserves';
import {kitchenPreview} from '../life/domain/kitchen';
import type {LifeRecurringRow} from '../life/domain/finance';

const today='2026-12-31';
const now=Date.parse(today+'T07:00:00Z');
const guide=(body=emptyPlan)=>dayGuide(body,[],today,'Europe/Kyiv',null,new Set(),now,null,{free:-4500,day:'2027-01-01',overdue:0});
it('protects a strategic block and suggests income for near shortfall, without taking the evening after a hard shift',()=>{
  const day=guide();
  expect(day.focusId).toBe('income');
  expect(day.slots.map(s=>s.label)).toEqual(['Стратегічний блок','Дії для доходу','Дії для доходу']);
  expect(guide({...emptyPlan,rhythm:{shifts:[today],blocks:2,minutes:30,sessions:[]}}).slots).toEqual([]);
  const manual=guide({...emptyPlan,dayChoices:[{...day.selection,focus:'personal'}]});
  expect(manual.focusId).toBe('personal');
  expect(manual.payment?.free).toBe(-4500);
});
it('distinguishes absent budget data from a known safe payment window',()=>{
  expect(dayGuide(emptyPlan,[],today,'Europe/Kyiv',0,new Set(),now).context.shortfall).toBeNull();
  expect(dayGuide(emptyPlan,[],today,'Europe/Kyiv',0,new Set(),now,null,{day:null,free:0,overdue:0}).context.shortfall).toBe(0);
});
it('reserves only the selected occurrence, without a second debit after confirmation',()=>{
  const id=crypto.randomUUID();
  const template={id,kind:'expense',next_occurrence:today,anchor_date:today,active:true,amount_minor:1000,interval:1,freq:'monthly'} as LifeRecurringRow;
  const plan=budgetSchema.parse({days:60,items:[],occurrences:[id+'/'+today]});
  const calendar=calendarRows(plan,[],[template],'2027-02-28');
  expect(calendar.events.map(e=>e.date)).toEqual([today,'2027-01-31','2027-02-28']);
  expect(forecastBudget({...plan,items:calendar.commitments},2400,today).free).toBe(1400);
  expect(calendarRows(plan,[],[{...template,next_occurrence:'2027-01-31'}],'2027-02-28').commitments).toHaveLength(0);
  expect(calendarRows(plan,[],[{...template,kind:'income'}],'2027-02-28').commitments).toHaveLength(0);
  expect(()=>calendarRows(plan,[],null,today)).toThrow();
});
it('aggregates menu portions, keeping incompatible units separate, and ignores packed meals',()=>{
  const recipe=kitchenPreview({},today).samples[0];
  const stock=[{id:crypto.randomUUID(),name:'молоко',unit:'л',qty:1},{id:crypto.randomUUID(),name:'Молоко',unit:'шт',qty:2}];
  const menu=[2,1,3].map((portions,i)=>({recipe:recipe.id,id:crypto.randomUUID(),day:today,portions,packed:i===2}));
  const plan=planSchema.parse({...emptyPlan,journal:[recipe],kitchen:{stock,menu}});
  const data=kitchenPreview(plan,today);
  expect(data.used).toEqual([{name:'молоко',qty:600,unit:'мл'}]);
  expect(data.remaining.map(p=>p.qty)).toEqual([0.4,2]);
  expect(kitchenPreview(preservePlanFields(emptyPlan,plan),today)).toEqual(data);
});
