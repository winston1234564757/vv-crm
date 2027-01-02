import assert from "node:assert/strict";
import {randomUUID as uuid} from "node:crypto";
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";

export const receiptMigration="supabase/migrations/20270102110216_crm_inventory_receipts.sql";

export async function verifyReceipts({sql,file,temporary,owner,manager,seller}) {
  await file("tests/crm-finance/receipts-schema.sql");
  const helper=readFileSync("supabase/migrations/20260812100000_transactions_balance_snapshot.sql","utf8");
  const fixture=join(temporary,"safe.sql");
  writeFileSync(fixture,helper.slice(helper.indexOf("CREATE OR REPLACE FUNCTION public.safe_apply"),
    helper.indexOf("REVOKE EXECUTE ON FUNCTION public.safe_apply")));
  await file(fixture);
  const safe=uuid(), device=uuid(), part=uuid(), key=uuid(), pending=uuid();
  await sql(`insert into safes values('${safe}','Safe',1050,50,1000);
    insert into devices(id,status,cost_price) values('${device}','transit',100);
    insert into parts(id,stock,cost_price) values('${part}',0,150)`);
  const state=`select (select status from devices where id='${device}'),balance,balance_cash,balance_cashless,
    (select count(*) from transactions where from_id='${safe}'),(select count(*) from inventory_movements),
    stock,status,payment_status,debt_amount from safes cross join parts where parts.id='${part}'`;
  const before=await sql(state);
  await sql(`update devices set status='in_stock' where id='${device}'`);
  await assert.rejects(sql(`select safe_apply('${safe}',-100,'cash')`));
  assert.equal(await sql(state),before.replace("transit","in_stock"));
  await sql(`update devices set status='transit' where id='${device}'`);
  console.log("PASS reproduced A4 with separate transactions");
  await file(receiptMigration);
  assert.equal(await sql(state),before);
  const call=({kind="device",id=device,req=key,actor=owner,qty=1,amount=100,mode="safe",
    method="cashless",due="null",note="null",source=mode==="safe" ? `'${safe}'` : "null"}={})=>
    `set role service_role;select post_crm_inventory_receipt('${actor}','${req}','${kind}','${id}',${qty},${amount},
      '${mode}',${source},${mode==="safe" ? "'"+method+"'" : "null"},${due},${note})`;
  const defer={kind:"part",id:part,qty:2,amount:300,mode:"deferred",due:"'2027-02-01'",req:pending};
  const debt={kind:"debt",id:part,amount:300,req:uuid(),actor:manager};
  await assert.rejects(sql(call().replace("service_role","authenticated")),/permission denied/);
  for(const invalid of [{actor:seller},{method:"cash"},{method:"cash"},{amount:99},{qty:2},
    {mode:"recorded"},{mode:"outside",note:"'   '"},{mode:"free"},{...defer,due:"null"},
    {...defer,qty:2147483647},{...defer,qty:0},debt]) await assert.rejects(sql(call(invalid)));
  assert.equal(await sql(state),before);
  async function rollback(params,tables) {
    const start=await sql(state);
    const count=await sql("select count(*) from crm_inventory_receipts");
    for(const table of tables) {
      await sql(`create trigger fail before insert or update on ${table} for each row execute function fail_step()`);
      await assert.rejects(sql(call(params)),/induced/);
      await sql(`drop trigger fail on ${table}`);
      assert.equal(await sql(state),start);
      assert.equal(await sql("select count(*) from crm_inventory_receipts"),count);
    }
  }
  await rollback({},["safes","transactions","devices","inventory_movements","crm_inventory_receipts"]);
  const retry=async params=>assert.equal(new Set(await Promise.all(Array.from({length:5},()=>sql(call(params))))).size,1);
  await retry({});
  assert.equal(await sql(state),"in_stock|950|50|900|1|1|0|transit|paid|0");
  for(const change of [{req:uuid()},{actor:manager},{method:"cash"}]) await assert.rejects(sql(call(change)));
  await rollback(defer,["parts","inventory_movements","crm_inventory_receipts"]);
  await retry(defer);
  assert.equal(await sql(state),"in_stock|950|50|900|1|2|2|in_stock|deferred|300");
  await sql(`update parts set cost_price=800,stock=0 where id='${part}'`);
  await assert.rejects(sql(call({...debt,amount:800})));
  await rollback(debt,["transactions","parts","crm_inventory_receipts"]);
  const results=await Promise.allSettled([sql(call(debt)),sql(call({...debt,req:uuid()}))]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  await sql(call(defer));
  assert.equal(await sql(state),"in_stock|650|50|600|2|2|0|in_stock|paid|0");
  assert.equal(await sql("select bool_and(from_balance_before-from_balance_after=amount) from transactions where from_id='"+safe+"'"),"t");
  console.log("PASS A4, half balance, rollback, repeated requests, concurrent debt closure at original debt");
  const extra=uuid(), paid=uuid(), zero=uuid(), order=uuid();
  await sql(`insert into parts(id,stock,cost_price) values('${extra}',0,25),('${paid}',0,20),('${zero}',0,0);
    insert into purchases values('${order}','pending');
    insert into purchase_items(purchase_id,item_id,item_type) values('${order}','${extra}','part')`);
  const outside={kind:"part",id:extra,req:uuid(),mode:"outside",amount:25,note:"'Bank payment'"};
  await assert.rejects(sql(call(outside)));
  await sql(`update purchases set status='cancelled'`);
  await retry(outside);
  assert.equal(await sql("select note from crm_inventory_receipts where mode='outside'"),"Bank payment");
  await assert.rejects(sql(call({...outside,note:"'changed'"})));
  await sql(call({kind:"part",id:zero,amount:0,mode:"free",req:uuid()}));
  const pay={kind:"part",id:paid,qty:2,amount:40,method:"cash",req:uuid()};
  await rollback(pay,["parts","transactions","inventory_movements"]);
  await retry(pay);
  await sql(`update devices set status='transit' where id='${device}'`);
  await assert.rejects(sql(call({req:uuid()})));
  await retry({mode:"recorded",req:uuid()});
  assert.equal(await sql("select balance,balance_cash,balance_cashless from safes"),"610|10|600");
  assert.equal(await sql("select count(*) from transactions where from_id='"+safe+"'"),"3");
  await assert.rejects(sql("delete from transactions where from_id='"+safe+"'"));
  await assert.rejects(sql("set role authenticated;select * from crm_inventory_receipts"));
  const another=uuid(), disputed=uuid();
  await sql(`insert into devices(id,status,cost_price) values('${another}','transit',100);
    insert into parts(id,stock,cost_price,status,payment_status,debt_amount) values('${disputed}',0,50,'in_stock','paid',100)`);
  await assert.rejects(sql(call({kind:"debt",id:disputed,req:uuid()})));
  await sql(call({id:another,mode:"outside",note:"'receipt 123'",req:uuid()}));
  await sql(`update devices set status='transit' where id='${another}'`);
  await assert.rejects(sql(call({id:another,req:uuid()})));
  assert.equal(await sql("select balance from safes"),"610");
  console.log("PASS linked order, explicit outside payment, zero cost, cash part, recorded purchase and protected journal");
}
