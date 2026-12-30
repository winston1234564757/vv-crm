// Run with @electric-sql/pglite on NODE_PATH. No remote database or personal records.
const { PGlite } = require('@electric-sql/pglite');
const assert = require('node:assert/strict');
const sql = name => require('node:fs').readFileSync('supabase/migrations/' + name + '.sql', 'utf8');
const user = crypto.randomUUID(), other = crypto.randomUUID();
const old = crypto.randomUUID(), fresh = crypto.randomUUID();

(async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key); insert into auth.users values ('${user}'), ('${other}');
      create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
      grant usage on schema auth to authenticated; set test.uid='${user}';
      create function public.trigger_set_updated_at() returns trigger language plpgsql as $$
      begin new.updated_at=now();return new;end;$$;`);
    await db.exec(sql('20261223200000_life_os_foundation'));
    const create = id => db.query(`insert into life_debts(id,user_id,direction,counterparty,principal_minor,start_date)
      values ($1,$2,'owe','Example',100000,'2026-12-01')`, [id, user]);
    const history = async id => (await db.query('select * from life_debt_terms where debt_id=$1 order by revision',[id])).rows;
    await create(old);
    await db.exec(sql('20261230081500_life_debt_terms'));
    await db.exec('set role authenticated');
    await create(fresh);
    assert.equal((await history(old))[0].partial_start,true);
    assert.equal((await history(fresh))[0].partial_start,false);
    await db.query('update life_debts set interest_rate_bps=750, payment_day=31 where id=$1',[old]);
    await db.query('update life_debts set interest_rate_bps=750, note=$1 where id=$2',['note',old]);
    await db.query('update life_debts set minimum_payment_minor=3000, due_date=$1 where id=$2',['2027-05-02',old]);
    const rows = await history(old);
    assert.deepEqual(rows.map(r=>[r.revision,r.previous_revision,r.interest_rate_bps,r.payment_day]),[
      [1,null,null,null],[2,1,750,31],[3,2,750,31],
    ]);
    assert.equal(Number(rows[2].minimum_payment_minor),3000);
    await db.exec('begin');
    await db.query('update life_debts set payment_day=2 where id=$1',[old]);
    await db.exec('rollback');
    assert.equal((await history(old)).length,3);
    const balance=await db.query('select count(*)::int as n, sum(principal_minor)::int as total from life_debts where id=$1',[old]);
    assert.deepEqual(balance.rows,[{n:1,total:100000}]);
    assert.equal((await db.query('select * from life_transactions')).rows.length,0);
    assert.equal((await db.query('select * from life_debt_payments')).rows.length,0);
    for (const statement of ['update life_debt_terms set revision=9','delete from life_debt_terms','insert into life_debt_terms default values']) {
      await assert.rejects(db.exec(statement),{code:'42501'});
    }
    await db.exec(`set test.uid='${other}'`);
    assert.equal((await history(old)).length,0);
    await db.exec('set role anon');
    await assert.rejects(history(old),{code:'42501'});
    console.log('PASS debt terms: prior snapshot, new debt, linked revisions, no-op, rollback, RLS, one balance, no payments');
  } finally { await db.close(); }
})().catch(e=>{console.error(e.message);process.exitCode=1});
