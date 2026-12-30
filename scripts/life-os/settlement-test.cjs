// Run from the repository root with @electric-sql/pglite on NODE_PATH.
// The isolated in-memory cluster uses only synthetic records. No credentials.
const {PGlite}=require('@electric-sql/pglite'), {readFileSync:read}=require('fs'), assert=require('assert/strict');
const uid='11111111-1111-4111-8111-111111111111',acc=crypto.randomUUID(), debt=crypto.randomUUID(), pay=crypto.randomUUID();
(async()=>{
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);insert into auth.users values('${uid}');
 create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;grant usage on schema auth to authenticated;
 create function public.trigger_set_updated_at() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end;$$;`);
 await db.exec(read('supabase/migrations/20261223200000_life_os_foundation.sql','utf8'));
 await db.exec(read('supabase/migrations/20261227140000_life_settle_v1.sql','utf8'));
 await db.exec(`set role authenticated;insert into life_settings(user_id) values(auth.uid());
 insert into life_accounts(id,user_id,name,type,opening_balance_minor) values('${acc}',auth.uid(),'Test','cash',1000000);
 insert into life_categories(id,user_id,name,kind,is_system) values(gen_random_uuid(),auth.uid(),'Pay','expense',true),(gen_random_uuid(),auth.uid(),'Receive','income',true);
 insert into life_debts(id,user_id,direction,counterparty,principal_minor,start_date,interest_rate_bps) values('${debt}',auth.uid(),'owe','Test',365000,'2024-01-01',1000);`);
 const input={id:pay,paid_on:'2024-01-31',amount_minor:20000,account_id:acc,fee_minor:500,quoted_interest_minor:3000,quoted_balance_minor:365000};
 const call=async(op,data)=> (await db.query('select life_settle_v1($1,$2,$3) as result',[op,debt,JSON.stringify(data)])).rows[0].result;
 const tx=async()=> (await db.query('select * from life_transactions where deleted_at is null')).rows;
 const fresh=()=>({...input,id:crypto.randomUUID(),quoted_interest_minor:0,quoted_balance_minor:348500});
 const a=await call('create',input);assert.equal(a.payment.principal_minor,16500);assert.equal((await tx())[0].amount_minor,20000);
 assert.equal((await call('create',input)).created,false);assert.equal((await tx()).length,1);
 await assert.rejects(call('create',{...input,id:crypto.randomUUID()}),/QUOTE_CHANGED/);
 await assert.rejects(call('create',{...fresh(),amount_minor:600000}),/OVERPAYMENT/);
 await assert.rejects(call('create',{...fresh(),account_id:crypto.randomUUID()}),/ACCOUNT_MISSING/);
 await assert.rejects(db.exec("update life_transactions set deleted_at=now()"),/LINKED_PAYMENT/);
 assert.equal((await tx()).length,1);
 const b=await call('create',{...fresh(),manual_interest_minor:30000,quoted_interest_minor:30000});
 assert.equal(b.payment.carry_minor,10500);assert.equal(b.payment.principal_minor,0);
 await assert.rejects(call('undo',{id:pay}),/LATEST_ONLY/);
 await call('undo',{id:b.payment.id});
 const e=await call('edit',{...input,manual_interest_minor:1000,quoted_interest_minor:1000,amount_minor:30000});
 assert.equal(e.payment.principal_minor,28500); assert.equal((await tx())[0].amount_minor,30000);
 await call('undo',{id:pay}); assert.equal((await tx()).length,0);
 await db.exec("update life_debts set direction='owed_to_me'");
 await call('create',{...input,id:crypto.randomUUID(),fee_minor:0});assert.equal((await tx())[0].kind,'income');
 console.log('PostgreSQL PASS split, retries, stale quote, invalid account, overpay, guarded transaction, carry, latest only, edit, undo, incoming');
 await db.close()
})().catch(e=>{console.log(e.message,e.where,e.detail);process.exitCode=1})
