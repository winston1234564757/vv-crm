import {it, expect, vi} from 'vitest';
import {emptyPlan} from '../life/domain/plan';
import {journalExpenses} from '../life/services/plan';
import type {LifeSupabase} from '../life/supabase/server';

const owner=crypto.randomUUID();
const day='2027-01-02';
const item={id:crypto.randomUUID(),area:'car' as const,kind:'repair' as const,day,title:'Test',due:'',completed:'',archived:false,text:'',estimate:75000};
const recipe={...item,id:crypto.randomUUID(),area:'kitchen' as const,kind:'recipe' as const,value:2};
const body={...emptyPlan,journal:[item,recipe]};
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
