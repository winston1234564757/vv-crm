// Run with @electric-sql/pglite on NODE_PATH. No remote database or customer data.
const {PGlite}=require('@electric-sql/pglite');
const assert=require('node:assert/strict');
const sql=name=>require('node:fs').readFileSync('supabase/migrations/'+name+'.sql','utf8');
const uid=crypto.randomUUID(), other=crypto.randomUUID(), account=crypto.randomUUID(), category=crypto.randomUUID();
(async()=>{
  const db=new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
      create schema auth;create table auth.users(id uuid primary key);
      insert into auth.users values('${uid}'),('${other}');
      create function auth.uid() returns uuid language sql as $$select '${uid}'::uuid$$;
      grant usage on schema auth to authenticated;
      create function public.trigger_set_updated_at() returns trigger language plpgsql as $$begin new.updated_at=now();return new;end;$$;
      create table public.transactions(id uuid primary key, created_at timestamptz,created_by uuid,
        amount numeric,reference_type text,from_type text,to_type text,description text,payment_method text);`);
    await db.exec(sql('20261223200000_life_os_foundation'));
    await db.exec(sql('20261228080200_life_confirmed_crm_payout'));
    await db.exec(`insert into life_accounts(id,user_id,name,type) values('${account}','${uid}','Test','cash');
      insert into life_categories(id,user_id,name,kind) values('${category}','${uid}','Test','income');`);
    async function add(days, type='distribution', recipient=uid) {
      const id=crypto.randomUUID();
      await db.query(`insert into transactions values($1,now()-$2*interval '1 day',$3,35.50,$4,
        'cash_register','external','Вилучення чистого прибутку','cash',$5)`,[id,days,uid,type,recipient]);
      return id;
    }
    const old=await add(10);
    await db.exec(sql('20261229235500_life_explicit_payout_connection'));
    const pending=async id=>(await db.query('select * from life_pending_crm_payouts($1)',[id])).rows;
    const confirm=async (source,user=uid)=>(await db.query('select life_confirm_crm_payout($1,$2,$3,$4) as id',
      [source,user,account,category])).rows[0].id;
    await add(8,'customer_deposit');
    await add(6,'distribution',null);
    assert.equal((await pending(uid)).length,0);
    const first=await add(4);
    await add(5);
    await add(-2);
    assert.deepEqual((await pending(uid)).map(row=>row.id),[first]);
    assert.equal((await pending(other)).length,0);
    await assert.rejects(()=>confirm(old),/PAYOUT_NOT_ELIGIBLE/);
    await assert.rejects(()=>confirm(first,other),/PAYOUT_NOT_ELIGIBLE/);
    const entry=await confirm(first);
    assert.equal(await confirm(first),entry);
    assert.equal((await pending(uid)).length,0);
    await db.query('update transactions set amount=40 where id=$1',[first]);
    assert.equal((await db.query('select amount_minor from life_transactions where id=$1',[entry])).rows[0].amount_minor,4000);
    await db.query('delete from transactions where id=$1',[first]);
    assert.equal((await db.query('select * from life_transactions where deleted_at is null')).rows.length,0);
    await db.exec('set role authenticated');
    await assert.rejects(()=>pending(uid),/permission denied/);
    await assert.rejects(()=>db.query('select * from life_payout_connections'),/permission denied/);
    console.log('PASS payout connection, receipt, isolation, retry, change and cancellation');
  } finally { await db.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1});
