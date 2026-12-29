const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');

async function run() {
  const db = new PGlite();
  try {
    await db.exec(`
      create table public.life_tasks (
        id integer primary key, status text not null default 'todo',
        due_date date, deleted_at timestamptz, notes text
      );
      insert into public.life_tasks (id, due_date) values (1, '2027-01-01'), (2, null);
    `);
    const migration = readFileSync('supabase/migrations/20261229110000_life_task_postponements.sql', 'utf8');
    await db.exec(migration);
    await db.exec(migration);
    async function snapshot(id = 1) {
      return (await db.query('select postponement_count, postponement_reason from life_tasks where id=$1', [id])).rows[0];
    }
    assert.deepEqual(await snapshot(), { postponement_count: 0, postponement_reason: null });
    for (const due of ['2027-01-02', '2027-01-03', '2027-01-04', '2027-01-04', '2027-01-02']) {
      await db.query('update life_tasks set due_date=$1 where id=1', [due]);
    }
    assert.deepEqual(await snapshot(), { postponement_count: 3, postponement_reason: null });
    await db.exec("update life_tasks set postponement_reason='not_needed' where id=1");
    await db.exec("update life_tasks set notes='other change' where id=1");
    assert.deepEqual(await snapshot(), { postponement_count: 3, postponement_reason: 'not_needed' });
    await db.exec("update life_tasks set due_date='2027-01-05' where id=1");
    assert.deepEqual(await snapshot(), { postponement_count: 4, postponement_reason: null });
    await db.exec("update life_tasks set status='done', due_date='2027-01-06' where id=1");
    await db.exec("update life_tasks set due_date='2027-01-07' where id=1");
    assert.equal((await snapshot()).postponement_count, 4);
    await db.exec("update life_tasks set due_date='2027-01-02' where id=2");
    assert.equal((await snapshot(2)).postponement_count, 0);
    await assert.rejects(db.exec("update life_tasks set postponement_reason='invalid' where id=1"));
    console.log('PASS task postponement migration: retries, earlier dates, status, reason and new tasks');
  } finally {
    await db.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
