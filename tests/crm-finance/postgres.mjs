import {verifyReceipts,receiptMigration} from "./receipts.mjs";
import {verifySales,salesMigration} from "./sales.mjs";
// Run from repository root. Never connect to an existing database.
import assert from "node:assert/strict";
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { mkdtempSync, writeFileSync, unlinkSync, rmSync, existsSync, readFileSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:net";

const run = promisify(execFile);
const temporary = mkdtempSync(join(tmpdir(), "vv-crm-pg-"));
const data = join(temporary, "data");
const bin = process.env.PG_BIN ?? (process.platform === "win32" ? "C:/Program Files/PostgreSQL/16/bin" : "");
const server = createServer();
await new Promise((resolve,reject)=>server.once("error", reject).listen(0,"127.0.0.1",resolve));
const port = server.address().port;
await new Promise(resolve=>server.close(resolve));
const password = randomUUID();
const env = Object.fromEntries(Object.entries(process.env).filter(([name])=>!/^PG/i.test(name)));
Object.assign(env,{ PGCLIENTENCODING:"UTF8", PGPASSWORD:password, PGCONNECT_TIMEOUT:"5" });
const command = async (exe,...args) => {
  if (exe === "pg_ctl") {
    // The Windows daemon can inherit pipe handles and keep execFile waiting.
    const result=spawnSync(join(bin,exe),args,{env,windowsHide:true,stdio:"ignore",timeout:45000});
    assert.equal(result.status,0,"pg_ctl "+args.at(-1)+" failed");
    return "";
  }
  const result = await run(join(bin,exe),args,{env,windowsHide:true,timeout:45000});
  return result.stdout.trim();
};
const connection = ["-h","127.0.0.1","-p",String(port),"-U","fixture"];
const psql = (...args)=>command("psql",...connection,"-X","-v","ON_ERROR_STOP=1","-Atq",...args);
const sql = statement=>psql("-d","postgres","-c",statement);
const file = name=>psql("-d","postgres","-1","-f",name);
const owner = "11111111-1111-4111-8111-111111111111";
const manager = "22222222-2222-4222-8222-222222222222";
const seller = "33333333-3333-4333-8333-333333333333";
const cash = "44444444-4444-4444-8444-444444444444";
const bank = "55555555-5555-4555-8555-555555555555";
const cat = "66666666-6666-4666-8666-666666666666";
const legacy = "77777777-7777-4777-8777-777777777777";
const post = (request,amount=100,reg=cash,actor=owner) =>
  `set role service_role; select post_crm_expense('${actor}','${request}','${reg}','${cat}',${amount},'test')`;
const reverse = (tx,actor=manager) =>
  `set role service_role; select reverse_crm_expense('${actor}','${tx}','Test correction')`;
const snapshot = `select (select string_agg(balance::text,',' order by id) from cash_registers),
  (select value->>'amount' from settings where key='finance_reinvest_fund'),
  (select count(*) from transactions),count(*),coalesce(sum(amount),0) from expenses`;
let running=false;
try {
  const keyfile = join(temporary,"key");
  writeFileSync(keyfile,password,{mode:0o600});
  await command("initdb","-D",data,"-E","UTF8","--no-locale","-A","scram-sha-256","-U","fixture","--pwfile="+keyfile);
  unlinkSync(keyfile);
  await command("pg_ctl","-D",data,"-l",join(temporary,"log"),"-o",`-p ${port} -h 127.0.0.1`,"-w","start");
  running=true;
  await file("tests/crm-finance/schema.sql");
  await assert.rejects(sql(`insert into expenses(category_id,amount) values ('${cat}',100)`),/23514|check|expenses_check/i);
  const start = await sql(snapshot);
  assert.equal(start,"2000,2000|4000|1|0|0");
  console.log("PASS old source constraint reproduced, legacy row present");
  const migration="supabase/migrations/20270101193117_crm_expense_postings.sql";
  if(existsSync(migration)) await file(migration);
  assert.equal(await sql(snapshot),start);
  assert.equal(await sql("select count(*) from pg_proc where proname in ('post_crm_expense','reverse_crm_expense')"),"2","expense RPCs missing");
  const request=randomUUID();
  await assert.rejects(sql(post(request,100,cash,seller)));
  await assert.rejects(sql(post(request,0)));
  await assert.rejects(sql(post(request,2001)));
  await assert.rejects(sql(reverse(legacy)));
  await assert.rejects(sql(`delete from transactions where id='${legacy}'`));
  await sql("update settings set value='{}'");
  await assert.rejects(sql(post(request)));
  await sql(`update settings set value='{"amount":4000,"other":true}'`);
  assert.equal(await sql(snapshot),start);
  await assert.rejects(sql(post(request).replace("service_role","authenticated")));
  for(const table of ["expenses","cash_registers","transactions","settings"]) {
    await sql(`create or replace function fail_step() returns trigger language plpgsql as $$ begin raise exception 'induced'; end $$;
      create trigger fail before insert or update on ${table} for each row execute function fail_step()`);
    await assert.rejects(sql(post(request)),/induced/);
    assert.equal(await sql(snapshot),start);
    await sql(`drop trigger fail on ${table}`);
  }
  console.log("PASS access, overdraft, legacy row, rollback at 4 failure points");
  const ids=await Promise.all(Array.from({length:5},()=>sql(post(request))));
  assert.equal(new Set(ids).size,1);
  const tx=ids[0];
  assert.match(tx,/^[0-9a-f-]{36}$/);
  await assert.rejects(sql(post(request,101)));
  await assert.rejects(sql(post(request,100,cash,manager)));
  assert.equal(await sql(snapshot),"1900,2000|3900|2|1|100");
  assert.equal(await sql(`select t.payment_method,e.paid_from_register_id,t.from_balance_before,t.from_balance_after
    from transactions t join expenses e on e.id=t.reference_id where t.id='${tx}'`),`cash|${cash}|2000|1900`);
  await assert.rejects(sql(`delete from transactions where id='${tx}'`));
  await assert.rejects(sql("update expenses set amount=1"));
  await assert.rejects(sql("update transactions set expense_request_id=null,expense_document_id=null"));
  await assert.rejects(sql(reverse(tx,seller)));
  await sql("create trigger fail before insert on transactions for each row execute function fail_step()");
  await assert.rejects(sql(reverse(tx)),/induced/);
  assert.equal(await sql(snapshot),"1900,2000|3900|2|1|100");
  await sql("drop trigger fail on transactions");
  const reversed=await Promise.all([sql(reverse(tx)),sql(reverse(tx))]);
  assert.equal(reversed[0],reversed[1]);
  await assert.rejects(sql(reverse(reversed[0])));
  assert.equal(await sql(post(request)),tx);
  assert.equal(await sql(snapshot),"2000,2000|4000|3|2|0");
  console.log("PASS concurrent retries, reversal, original history and replay");
  const race = await Promise.allSettled([sql(post(randomUUID(),1500)),sql(post(randomUUID(),1500))]);
  assert.equal(race.filter(r=>r.status==="fulfilled").length,1);
  await Promise.all([sql(post(randomUUID(),50,bank)),sql(post(randomUUID(),30))]);
  assert.equal(await sql(snapshot),"470,1950|2420|6|5|1580");
  assert.equal(await sql("select count(*) from transactions where payment_method='cashless'"),"1");
  assert.equal(await sql("select value->>'other' from settings where key='finance_reinvest_fund'"),"true");
  const payoutMigration="supabase/migrations/20270101194126_crm_owner_payout.sql";
  await file(payoutMigration);
  // Replay only the CRM-facing insert trigger on a synthetic destination.
  const mirror = readFileSync("supabase/migrations/20261229235500_life_explicit_payout_connection.sql","utf8");
  const first = mirror.indexOf("create function public.life_connect_personal_payout()");
  const last = mirror.indexOf("create function public.life_payout_connected(");
  assert.ok(first>=0 && last>first);
  await sql("create table life_payout_connections(user_id uuid primary key, connected_at timestamptz not null)");
  const triggerPath = join(temporary,"payout-trigger.sql");
  writeFileSync(triggerPath, mirror.slice(first,last), "utf8");
  await file(triggerPath);
  await sql(`insert into settings(key,value) values('finance_profit_fund','{"amount":600,"other":true}')`);
  const payout=(key,amount=200,reg=bank,actor=owner,self=false)=>
    `set role service_role; select post_crm_owner_payout('${actor}','${key}','${reg}',${amount},'test',${self})`;
  const funds = "select value->>'amount' from settings where key='finance_profit_fund'";
  const pk=randomUUID();
  await assert.rejects(sql(payout(pk,200,bank,manager)));
  await assert.rejects(sql(payout(pk).replace("service_role","authenticated")));
  await assert.rejects(sql(payout(pk,500,cash)));
  await assert.rejects(sql(payout(pk,601)));
  await assert.rejects(sql(payout(pk,0)));
  await sql("create trigger fail before insert on transactions for each row execute function fail_step()");
  await assert.rejects(sql(payout(pk)),/induced/);
  assert.equal(await sql(snapshot),"470,1950|2420|6|5|1580");
  assert.equal(await sql(funds),"600");
  await sql("drop trigger fail on transactions");
  const paid=await Promise.all(Array.from({length:5},()=>sql(payout(pk))));
  assert.equal(new Set(paid).size,1);
  await assert.rejects(sql(payout(pk,201)));
  await assert.rejects(sql(payout(pk,200,bank,owner,true)));
  await assert.rejects(sql(`delete from transactions where id='${paid[0]}'`));
  await assert.rejects(sql(`update transactions set amount=1 where id='${paid[0]}'`));
  assert.equal(await sql(`select payment_method,profit_before,profit_after,life_payout_recipient is null from transactions where id='${paid[0]}'`),"cashless|600|400|t");
  assert.equal(await sql("select count(*) from life_payout_connections"),"0");
  await sql("create trigger reject_link before insert on life_payout_connections for each row execute function fail_step()");
  await assert.rejects(sql(payout(randomUUID(),300,cash,owner,true)),/induced/);
  assert.equal(await sql(funds),"400");
  assert.equal(await sql("select sum(balance) from cash_registers"),"2220");
  await sql("drop trigger reject_link on life_payout_connections");
  const payoutRace=await Promise.allSettled([cash,bank].map(reg=>sql(payout(randomUUID(),300,reg,owner,true))));
  assert.equal(payoutRace.filter(r=>r.status==="fulfilled").length,1);
  assert.equal(await sql(funds),"100");
  assert.equal(await sql("select user_id from life_payout_connections"),owner);
  assert.equal(await sql("select sum(balance) from cash_registers"),"1920");
  assert.equal(await sql("select count(*) from transactions where life_payout_recipient=created_by"),"1");
  assert.equal(await sql("select bool_and((value->>'other')::boolean) from settings"),"t");
  console.log("PASS owner only, payout rollback, retries and competing withdrawals across registers");
  await verifySales({sql,file,temporary,owner,seller,cash,bank,payout});
  await verifyReceipts({sql,file,temporary,owner,manager,seller});
  const dump=join(temporary,"fixture.dump");
  await command("pg_dump",...connection,"-Fc","-f",dump,"postgres");
  await sql("create database restored");
  await command("pg_restore",...connection,"--exit-on-error","-d","restored",dump);
  const journal="select jsonb_agg(to_jsonb(x) order by id) from crm_inventory_receipts x";
  assert.equal(await psql("-d","restored","-c",journal),await sql(journal));
  assert.equal(await psql("-d","restored","-c",snapshot),await sql(snapshot));
  assert.equal(await psql("-d","restored","-c",post(request)),tx);
  assert.equal(await psql("-d","restored","-c",payout(pk)),paid[0]);
  console.log("PASS concurrent overdraft, two registers, pg_dump + pg_restore and replay");
  if (process.argv.includes("--verify-snapshot")) {
    // Hex input is decrypted by Windows DPAPI before piping. Keep it out of
    // argv and stdout. Restore rows only, never execute SQL from a dump.
    const input = readFileSync(0, "utf8").trim();
    if (!/^[0-9a-f]+$/i.test(input)) throw Error("Expected a hex-encoded snapshot");
    const tables = JSON.parse(Buffer.from(input,"hex").toString("utf8"));
    const hasInventory = tables.some(row=>row.t==="safes");
    const hasSales = tables.some(row=>row.t==="sales");
    const snapshotSchema = tables
      .find(row=>row.t==="transactions")?.cols ?? "";
    const migrations = [], additions = [];
    if(!snapshotSchema.includes("expense_request_id")) {
      migrations.push(readFileSync(migration,"utf8"));
      additions.push("expense_request_id","expense_reversal_of","expense_document_id");
    }
    if(!snapshotSchema.includes("payout_request_id")) {
      migrations.push(readFileSync(payoutMigration,"utf8"));
      additions.push("payout_request_id","profit_before","profit_after");
    }
    if(hasInventory) migrations.push(readFileSync(receiptMigration,"utf8"));
    else if(hasSales) migrations.push(readFileSync(salesMigration,"utf8"));
    await sql("create database recovery_check");
    const script = `set timezone='UTC';
      create table profiles(id uuid primary key, role text not null);
      create temp table backup as select * from jsonb_to_recordset(
        convert_from(decode('${input}','hex'),'UTF8')::jsonb
      ) as rowset(t text,cols text,rows jsonb);
      do $$ declare item record; begin
        if (select count(distinct t) from backup)<>${hasInventory ? 22 : hasSales ? 16 : 5} then raise exception 'snapshot incomplete'; end if;
        for item in select * from backup loop
          if item.t not in ('transactions','expenses','expense_categories','cash_registers','settings','sales','payment_splits','sale_items','devices','accessories','parts','services','client_orders','shop_promotions','partners','customers','safes','inventory_movements','purchases','purchase_items','crm_sale_funds','crm_fund_history')
            or item.cols !~ '^[][a-z0-9_ ,"()]+$' then raise exception 'unsupported schema'; end if;
          execute format('create table public.%I (%s, primary key(id))',item.t,item.cols);
          execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I,$1)',item.t,item.t)
            using item.rows;
        end loop;
      end $$;
      ${migrations.join("\n")}
      do $$ declare item record; actual jsonb; begin
        for item in select * from backup loop
          execute format('select coalesce(jsonb_agg((to_jsonb(x) - $1) order by id::text),''[]'') from public.%I x',item.t)
            into actual using string_to_array('${additions.join(",")}',',');
          if actual is distinct from item.rows then raise exception 'history changed'; end if;
        end loop;
      end $$;`;
    const restored = spawnSync(join(bin,"psql"),[...connection,"-X","-Atq","-v","ON_ERROR_STOP=1","-d","recovery_check","-1","-f","-"],
      {env,windowsHide:true,input:script,encoding:"utf8",timeout:90000});
    if(restored.status!==0) {
      const position=restored.stderr?.match(/stdin>?:(\d+):/);
      throw Error("Recovery validation failed at SQL line "+position?.[1]);
    }
    console.log("PASS recovery of all selected financial datasets, migration and unchanged historical rows");
  }
} finally {
  if(running) await command("pg_ctl","-D",data,"-m","fast","-w","stop");
  assert.equal(dirname(temporary),join(tmpdir(),"."));
  assert.match(basename(temporary),/^vv-crm-pg-[a-zA-Z0-9]{6}$/);
  rmSync(temporary,{recursive:true,force:true});
}
