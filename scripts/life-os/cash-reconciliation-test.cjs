const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const sql=name=>require('node:fs').readFileSync('supabase/migrations/'+name+'.sql','utf8');
const uid=crypto.randomUUID(),other=crypto.randomUUID(),account=crypto.randomUUID(),second=crypto.randomUUID();
(async()=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon;create role authenticated;create schema auth;
      create table auth.users(id uuid primary key);insert into auth.users values('${uid}'),('${other}');
      create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
      set test.uid='${uid}';grant usage on schema auth to authenticated;
      create function public.trigger_set_updated_at() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end;$$;`);
    await db.exec(sql('20261223200000_life_os_foundation'));
    await db.exec(sql('20261229235600_life_cash_reconciliation'));
    await db.exec(`insert into life_settings(user_id) values('${uid}'),('${other}');
      insert into life_accounts(id,user_id,name,type,opening_balance_minor)
        values('${account}','${uid}','A','cash',124000),('${second}','${uid}','B','card',0);
      set role authenticated;`);
    const check=async (id,quote,amount,acc=account)=>(await db.query(
      'select life_reconcile_cash_v1($1,$2,$3,$4) as id',[id,acc,quote,amount])).rows[0].id;
    const rows=async table=>(await db.query('select * from '+table)).rows;
    const first=crypto.randomUUID(),secondId=crypto.randomUUID();
    assert.equal(await check(crypto.randomUUID(),124000,124000),null);
    assert.equal(await check(first,124000,107000),first);
    assert.equal(await check(first,124000,107000),first);
    const records=await rows('life_transactions');
    assert.equal(records.length,1);
    assert.equal(records[0].amount_minor,17000);
    assert.equal(records[0].kind,'expense');
    await assert.rejects(()=>check(first,107000,108000),/RECONCILE_CONFLICT/);
    await assert.rejects(()=>check(secondId,124000,130000),/RECONCILE_STALE/);
    assert.equal(await check(secondId,107000,117000),secondId);
    assert.equal(await check(secondId,107000,117000),secondId);
    assert.equal((await rows('life_transactions')).length,1);
    assert.equal((await rows('life_cash_reconciliations')).reduce((s,r)=>s+r.correction_minor,0),10000);
    assert.equal(await check(crypto.randomUUID(),117000,117000),null);
    await assert.rejects(()=>check(crypto.randomUUID(),0,2000,second),/RECONCILE_ACCOUNT/);
    await db.exec(`set test.uid='${other}'`);
    assert.equal((await rows('life_cash_reconciliations')).length,0);
    await assert.rejects(()=>check(crypto.randomUUID(),117000,120000),/RECONCILE_ACCOUNT/);
    await assert.rejects(()=>db.exec('delete from life_cash_reconciliations'),/permission denied/);
    console.log('PASS exact match, shortfall, surplus, replay, stale balance, ownership, permissions');
  }finally { await db.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1});
