import type {LifeSupabase} from '../supabase/server';
import type {Plan} from '../domain/plan';
import type {JournalExpenses} from '../domain/journal';
import {listCategories} from './finance';

// A price comparison only. No change to balances, transaction categories or income.
export async function workValue(db:LifeSupabase,uid:string,today:string,plan:Plan,paid:JournalExpenses|null){
  const month=today.slice(0,7);
  const active=plan.workTime?.find(w=>w.month===month&&w.through<=today);
  const through=active?.through??today;
  const categories=await listCategories(db,uid);
  const choices=categories.filter(c=>c.kind==='income'&&!c.is_system&&!c.deleted_at&&(!c.archived_at||active?.included.includes(c.id)))
    .map(c=>({id:c.id,name:c.name}));
  const included=new Set(choices.filter(c=>active?.included.includes(c.id)).map(c=>c.id));
  const {data,count,error}=await db.from('life_transactions').select('amount_minor,crm_payout_id,category_id',{count:'exact'})
    .eq('user_id',uid).eq('kind','income').is('deleted_at',null).gte('occurred_on',month+'-01').lte('occurred_on',through);
  if(error||!data||data.length!==count)return null;
  const income=data.filter(t=>!!t.crm_payout_id||!!t.category_id&&included.has(t.category_id))
    .reduce((n,t)=>n+Number(t.amount_minor),0);
  if(!Number.isSafeInteger(income)||income<0)return null;
  const minutes=active?.minutes??0;
  const cost:Record<string,number>={};
  if(minutes&&income&&paid!==null){
    for(const e of plan.journal??[]){
      if(e.archived||e.kind==='recipe')continue;
      const actual=paid[e.id];
      const amount=actual&&!actual.voided?actual.amount:e.estimate;
      if(!amount||!Number.isSafeInteger(amount))continue;
      const n=BigInt(amount)*BigInt(minutes),d=BigInt(income);
      const value=Number((n+d/BigInt(2))/d);
      if(Number.isSafeInteger(value))cost[e.id]=value;
    }
  }
  return {month,through,income,minutes,choices,cost};
}
export type WorkValue=NonNullable<Awaited<ReturnType<typeof workValue>>>;
