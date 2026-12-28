import {describe,it,expect} from 'vitest';
import {emptyPlan,planSchema,progress,removeItem,readStoredPlan,sleepWeek,updateSleepHistory} from '../life/domain/plan';
const dream={id:crypto.randomUUID(),kind:'dream' as const,title:'Баланс',description:'',date:'',parent:'',projects:[],target:0,current:0,unit:'',done:false,archived:false};
const p=crypto.randomUUID();
const goal={...dream,kind:'goal' as const,id:crypto.randomUUID(),parent:dream.id,projects:[p]};
const body={...emptyPlan,items:[dream,goal]};
describe('personal planning',()=>{
 it('keeps previous nights across legacy client saves and distinguishes missing nights',()=>{
   const {plan,history}=readStoredPlan({...emptyPlan,night:'2026-12-31',sleep:430});
   const current={...plan,night:'2027-01-01',sleep:370};
   const stored={...current,sleepHistory:updateSleepHistory(history,current)};
   expect(readStoredPlan(current,stored.sleepHistory).plan).toEqual(current);
   expect(sleepWeek(stored.sleepHistory,current.night).map(day=>day.minutes))
     .toEqual([null,null,null,null,null,430,370]);
   expect(updateSleepHistory(stored.sleepHistory,{...current,sleep:0})).toEqual({'2026-12-31':430});
   expect(planSchema.safeParse(stored).success).toBe(false);
 });
 it('prevents cycles, missing parents, duplicates and bad dates',()=>{
   expect(planSchema.safeParse(body).success).toBe(true);
   for(const items of [[goal],[dream,dream],[{...dream,date:'2026-02-30'}],[dream,{...goal,parent:goal.id}]])
     expect(planSchema.safeParse({...body,items}).success).toBe(false);
 });
 it('detaches goals without cascading project removal',()=>{
   expect(removeItem(body,dream.id).items).toEqual([{...goal,parent:''}]);
 });
 it('counts top-level tasks once and rolls progress up to a dream',()=>{
   const task={project_id:p,status:'done',parent_task_id:null};
   const scores=progress(body,[task,{...task,status:'todo'},{...task,status:'cancelled'},{...task,parent_task_id:'x'}]);
   expect(scores[goal.id]).toBe(50);
   expect(scores[dream.id]).toBe(50);
   expect(progress({...body,items:[{...dream,current:23,target:40}]},[])[dream.id]).toBe(58);
 });
});
