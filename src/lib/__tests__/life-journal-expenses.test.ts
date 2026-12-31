import {it, expect, vi} from 'vitest';
import {emptyPlan,planSchema,preservePlanFields,progress,removeItem} from '../life/domain/plan';
import {projectCosts} from '../life/domain/project-costs';
import {journalExpenses,savePlan} from '../life/services/plan';
import type {LifeSupabase} from '../life/supabase/server';

const owner=crypto.randomUUID();
const day='2027-01-02';
const item={id:crypto.randomUUID(),area:'car' as const,kind:'repair' as const,day,title:'Test',due:'',completed:'',archived:false,text:'',estimate:75000};
const recipe={...item,id:crypto.randomUUID(),area:'kitchen' as const,kind:'recipe' as const,value:2};
const body={...emptyPlan,journal:[item,recipe]};
const project=crypto.randomUUID();
const assigned={...item,expenseProject:project};
const projects=[{id:project,passport:{budget_minor:60000}}];
it('rejects assignment to a project outside the owner’s list before writing a plan',async()=>{
  const is=vi.fn().mockResolvedValue({data:[],error:null});
  const eq=vi.fn(()=>({is}));
  const from=vi.fn(()=>({select:()=>({eq})}));
  const db={from} as unknown as LifeSupabase;
  await expect(savePlan(db,owner,{revision:0,body:{...body,journal:[assigned]}}))
    .rejects.toMatchObject({code:'PROJECT_MISSING',status:409});
  expect(eq).toHaveBeenCalledWith('user_id',owner);
  expect(is).toHaveBeenCalledWith('deleted_at',null);
  expect(from.mock.calls).toEqual([['life_projects']]);
});
it('moves the same payment to another project and leaves the original budget intact',()=>{
  const other=crypto.randomUUID();
  const rows=[{...assigned,expenseProject:other}];
  const totals=projectCosts([...projects,{id:other}],rows,{[item.id]:{amount:65432,day,voided:false}});
  expect(totals?.[project]).toEqual({spent:0,remaining:60000,entries:[]});
  expect(totals?.[other]).toEqual({spent:65432,remaining:null,entries:[item.id]});
});
it('counts a confirmed archived purchase once and keeps estimates and voids out of actuals',()=>{
  const other={...assigned,id:crypto.randomUUID()};
  const rows=[{...assigned,archived:true},other,{...assigned,id:crypto.randomUUID()}];
  const result=projectCosts(projects,rows,{
    [item.id]:{amount:65432,day,voided:false},
    [other.id]:{amount:8000,day,voided:true},
  });
  expect(result?.[project]).toEqual({spent:65432,remaining:-5432,entries:[item.id]});
  expect(projectCosts(projects,rows,null)).toBeNull();
  expect(projectCosts(projects,rows,{})?.[project]).toEqual({spent:0,remaining:60000,entries:[]});
  expect(projectCosts([{id:project}],rows,{})?.[project].remaining).toBeNull();
});
it('retains project assignment on legacy writes, permits explicit removal and rejects recipes',()=>{
  const previous=planSchema.parse({...body,journal:[assigned]});
  expect(preservePlanFields(body,previous).journal?.[0].expenseProject).toBe(project);
  const unlink={...body,journal:[{...item,expenseProject:''}]};
  expect(preservePlanFields(unlink,previous).journal?.[0].expenseProject).toBe('');
  expect(planSchema.safeParse({...body,journal:[{...recipe,expenseProject:project}]}).success).toBe(false);
});
it('keeps one payment when two goals share a project, task completion and unlinking are independent',()=>{
  const goal=()=>({id:crypto.randomUUID(),kind:'goal' as const,title:'Goal',projects:[project],
    parent:'',archived:false,description:'',date:'',target:0,current:0,unit:'',done:false});
  const one=goal(),two=goal();
  const plan={...body,items:[one,two],journal:[assigned]};
  const task={project_id:project,parent_task_id:null,status:'todo'};
  const facts={[item.id]:{amount:65432,day,voided:false}};
  expect(progress(plan,[task])[one.id]).toBe(0);
  expect(progress(plan,[{...task,status:'done'}])[two.id]).toBe(100);
  const remaining=removeItem(plan,one.id);
  expect(remaining.items[0].projects).toEqual([project]);
  expect(remaining.journal).toEqual(plan.journal);
  expect(projectCosts(projects,remaining.journal!,facts)).toEqual({
    [project]:{spent:65432,remaining:-5432,entries:[item.id]},
  });
});
function query(rows:unknown[] | null) {
  const filter=vi.fn().mockResolvedValue({data:rows,error:rows?null:new Error()});
  const eq=vi.fn(()=>({in:filter}));
  const db={from:()=>({select:()=>({eq})})} as unknown as LifeSupabase;
  return {db,filter,eq};
}
it('shows only confirmed payments for this owner and excludes reusable recipes',async()=>{
  const {db,filter,eq}=query([{id:item.id,kind:'expense',amount_minor:'65432',occurred_on:day}]);
  expect(await journalExpenses(db,owner,body)).toEqual({[item.id]:{amount:65432,day,voided:false}});
  expect(eq).toHaveBeenCalledWith('user_id',owner);
  expect(filter).toHaveBeenCalledWith('id',[item.id]);
});
it('distinguishes an unknown result, missing expense, and voided expense',async()=>{
  expect(await journalExpenses(query(null).db,owner,body)).toBeNull();
  expect(await journalExpenses(query([]).db,owner,body)).toEqual({});
  const {db}=query([{id:item.id,kind:'expense',amount_minor:65432,occurred_on:day,deleted_at:day}]);
  expect(await journalExpenses(db,owner,body)).toEqual({[item.id]:{amount:0,day,voided:true}});
});
it('limits query length and never looks up unrelated transactions',async()=>{
  const {db,filter}=query([]);
  await journalExpenses(db,owner,emptyPlan);
  expect(filter).not.toHaveBeenCalled();
  await journalExpenses(db,owner,{...body,journal:Array.from({length:101},()=>({...item,id:crypto.randomUUID()}))});
  expect(filter).toHaveBeenCalledTimes(3);
});
