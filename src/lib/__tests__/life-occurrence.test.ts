import {it,expect} from 'vitest';
import {occurrenceId} from '../life/services/occurrence';
import {
  confirmRecurringOccurrence,
  revertPrematureRecurringTransaction,
} from '../life/services/finance';
import type {LifeSupabase} from '../life/supabase/server';

const owner=crypto.randomUUID();
const id=crypto.randomUUID();
const due='2027-01-31';
const tpl={id,user_id:owner,kind:'expense',amount_minor:12345,active:true,deleted_at:null,interval:1,
  next_occurrence:due,anchor_date:due,freq:'monthly',account_id:'account',category_id:'category',note:null};
type Row=Record<string,unknown>;
function setup(){
  const rows:Record<string,Row[]>={
    life_recurring:[{...tpl}],life_transactions:[],
    life_accounts:[{id:'account',user_id:owner,deleted_at:null,archived_at:null}],
    life_categories:[{id:'category',user_id:owner,kind:'expense',deleted_at:null,archived_at:null}],
  };
  let fail=false;
  const db={from(table:string){
    const where:Row={};
    let add:Row|undefined,edit:Row|undefined;
    const builder={
      select(){return builder;},
      eq(key:string,value:unknown){where[key]=value;return builder;},
      is(key:string,value:unknown){return builder.eq(key,value);},
      insert(value:Row){add=value;return builder;},
      update(value:Row){edit=value;return builder;},
      async single(){return builder.maybeSingle();},
      async maybeSingle():Promise<{data:Row|null;error:unknown}>{
        const list=rows[table];
        if(add){
          if(list.some(r=>r.id===add!.id))return {data:null,error:{code:'23505'}};
          list.push({...add,deleted_at:null});
          return {data:add,error:null};
        }
        const row=list.find(r=>Object.keys(where).every(key=>r[key]===where[key]));
        if(row&&edit){
          if(fail){fail=false;return {data:null,error:new Error('interrupted')};}
          Object.assign(row,edit);
        }
        return {data:row?{...row}:null,error:null};
      },
      then(resolve:(val:{data:Row[]|null;error:unknown})=>void){
        const list=rows[table];
        const matched=list.filter(r=>Object.keys(where).every(key=>r[key]===where[key]));
        if(edit){
          for(const row of matched) Object.assign(row,edit);
        }
        resolve({data:matched,error:null});
      },
    };
    return builder;
  }} as unknown as LifeSupabase;
  return {
    db,
    rows,
    interrupt:()=>{fail=true;},
    confirm:(
      date=due,
      uid=owner,
      extra?:{paid_on?:string;today?:string},
    )=>confirmRecurringOccurrence(db,uid,id,{occurrence_date:date,...extra}),
  };
}

it('gives both clients one key per schedule date',()=>{
  expect(occurrenceId(id,due)).toBe(occurrenceId(id.toUpperCase(),due));
  expect(occurrenceId(id,due)).not.toBe(occurrenceId(id,'2027-02-28'));
  expect(()=>occurrenceId(id,'2027-02-29')).toThrow();
});
it('confirms concurrently and advances once, including at month end',async()=>{
  const {rows,confirm}=setup();
  await Promise.all([confirm(),confirm()]);
  await confirm();
  expect(rows.life_transactions).toHaveLength(1);
  expect(rows.life_recurring[0].next_occurrence).toBe('2027-02-28');
  await confirm('2027-02-28');
  await confirm();
  expect(rows.life_recurring[0].next_occurrence).toBe('2027-03-31');
  expect(rows.life_transactions).toHaveLength(2);
});
it('repairs an interrupted schedule update without a second debit',async()=>{
  const {rows,confirm,interrupt}=setup();
  interrupt();
  await expect(confirm()).rejects.toThrow('interrupted');
  await confirm();
  expect(rows.life_transactions).toHaveLength(1);
  expect(rows.life_recurring[0].next_occurrence).toBe('2027-02-28');
});
it('blocks another owner and an invalid occurrence',async()=>{
  const {rows,confirm}=setup();
  await expect(confirm(due,crypto.randomUUID())).rejects.toMatchObject({status:404});
  await expect(confirm('2027-01-30')).rejects.toMatchObject({status:409});
  expect(rows.life_transactions).toHaveLength(0);
});

it('reactivates a reverted premature occurrence on later confirmation without 409 conflict',async()=>{
  const {db,rows,confirm}=setup();
  await confirm(due);
  expect(rows.life_recurring[0].next_occurrence).toBe('2027-02-28');
  const txId=String(rows.life_transactions[0].id);

  await revertPrematureRecurringTransaction(db,owner,txId,'2027-01-10');
  expect(rows.life_transactions[0].deleted_at).not.toBeNull();
  expect(rows.life_recurring[0].next_occurrence).toBe(due);

  const reconfirmed=await confirm(due);
  expect(reconfirmed.already_confirmed).toBe(false);
  expect(rows.life_transactions).toHaveLength(1);
  expect(rows.life_transactions[0].deleted_at).toBeNull();
  expect(rows.life_recurring[0].next_occurrence).toBe('2027-02-28');
});

it('allows early confirmation within 7 days posted on paid_on <= today and blocks >7 days or future paid_on',async()=>{
  const {rows,confirm}=setup();
  // > 7 days ahead -> blocked
  await expect(confirm(due,owner,{paid_on:'2027-01-20',today:'2027-01-20'})).rejects.toMatchObject({status:400});
  // paid_on > today -> blocked
  await expect(confirm(due,owner,{paid_on:'2027-01-31',today:'2027-01-26'})).rejects.toMatchObject({status:400});
  expect(rows.life_transactions).toHaveLength(0);

  // Within 7 days, posted on today -> succeeds with occurred_on = today and advances next_occurrence
  const early=await confirm(due,owner,{paid_on:'2027-01-26',today:'2027-01-26'});
  expect(early.already_confirmed).toBe(false);
  expect(early.transaction.occurred_on).toBe('2027-01-26');
  expect(rows.life_recurring[0].next_occurrence).toBe('2027-02-28');

  // Idempotent retry on same occurrence returns already_confirmed
  const retry=await confirm(due,owner,{paid_on:'2027-01-26',today:'2027-01-26'});
  expect(retry.already_confirmed).toBe(true);
  expect(rows.life_transactions).toHaveLength(1);
});
