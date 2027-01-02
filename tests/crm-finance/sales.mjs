import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export const salesMigration="supabase/migrations/20270102053418_crm_sale_funds.sql";
export async function verifySales({sql,file,temporary,owner,seller,cash,bank,payout}) {
  await file("tests/crm-finance/sales-schema.sql");
  const routine = (path,name) => {
    const body=readFileSync("supabase/migrations/"+path,"utf8");
    const start=body.toLowerCase().indexOf("create or replace function public."+name+"(");
    assert.ok(start>=0);
    const routine=body.slice(start).match(/^[\s\S]*?\$\w*\$;/);
    assert.ok(routine);
    return routine[0];
  };
  const pay="20261121220000_cashless_channel_and_ledger_fields.sql";
  const base=join(temporary,"sale-functions.sql");
  writeFileSync(base,[
    routine(pay,"process_quick_sale"),
    routine(pay,"process_pos_sale").replace("public.process_pos_sale","shop_private.process_pos_sale"),
    routine("20261213210000_shop_checkout_holds.sql","process_pos_sale"),
    routine("20260829162400_financial_system_bugfixes.sql","refund_sale"),
  ].join("\n"));
  await file(base);
  const acc="88888888-8888-4888-8888-888888888888";
  const state=`select (select sum(balance) from cash_registers),
    (select value->>'amount' from settings where key='finance_reinvest_fund'),
    (select value->>'amount' from settings where key='finance_profit_fund'),
    (select stock from accessories),(select count(*) from sales),(select count(*) from expenses)`;
  const initial=await sql(state);
  assert.equal(initial,"1920|2420|100|10|0|5");
  await file(salesMigration);
  const input=(reg=cash)=>({p_total_amount:1000,p_sale_type:"retail",p_discount:0,
    p_items:[{item_type:"accessory",item_id:acc,quantity:1,unit_cost:400,unit_price:1000}],
    p_payments:[{cash_register_id:reg,amount:1000,method:reg===cash?"cash":"card"}]});
  const post=(key,data=input(),kind="pos")=>
    `set role service_role; select post_crm_sale('${seller}','${key}','${kind}','${JSON.stringify(data)}')`;
  const undo=(id,actor=owner)=>`set role service_role; select reverse_crm_sale('${actor}','${id}','test correction')`;
  const key=randomUUID();
  await assert.rejects(sql(post(key).replace("service_role","authenticated")));
  await assert.rejects(sql(post(key,{...input(),p_total_amount:900})));
  await sql("create trigger reject_fund before insert on crm_sale_funds for each row execute function fail_step()");
  await assert.rejects(sql(post(key)),/induced/);
  assert.equal(await sql(state),initial);
  await sql("drop trigger reject_fund on crm_sale_funds");
  const ids=await Promise.all(Array.from({length:5},()=>sql(post(key))));
  assert.equal(new Set(ids).size,1);
  const id=ids[0];
  await assert.rejects(sql(post(key,input(bank))));
  assert.equal(await sql(state),"2920|3060|460|9|1|5");
  await sql(`update settings set value='{"reinvest_percent":70,"profit_percent":30}' where key='finance_distribution_shares'`);
  await assert.rejects(sql(undo(id,seller)));
  await assert.rejects(sql(`select refund_sale('${id}','${owner}')`));
  await Promise.all([sql(undo(id)),sql(undo(id))]);
  assert.equal(await sql(state),"1920|2420|100|10|1|5");
  assert.equal(await sql(post(key)),id);
  console.log("PASS A1 exact reversal after 40 -> 70, stock and cash rollback, concurrent retry");
  await sql(`update settings set value='{"reinvest_percent":40,"profit_percent":60}' where key='finance_distribution_shares'`);
  const quick={p_amount:1000,p_item_category:"accessory",p_item_id:acc,p_is_warranty:false,
    p_sale_type:"retail",p_discount:0,p_cash_register_id:bank,p_payments:input(bank).p_payments};
  const qid=await sql(post(randomUUID(),quick,"quick"));
  assert.equal(await sql(state),"2907|3055|452|9|2|5");
  await sql("create trigger reject_fee before insert on expenses for each row execute function fail_step()");
  await assert.rejects(sql(undo(qid)),/induced/);
  assert.equal(await sql(state),"2907|3055|452|9|2|5");
  await sql("drop trigger reject_fee on expenses");
  await Promise.all([sql(undo(qid)),sql(undo(qid))]);
  assert.equal(await sql(state),"1907|2407|100|10|2|6");
  assert.equal(await sql("select sum(e.amount) from expenses e join crm_sale_funds l on e.id=l.fee_expense_id"),"13");
  console.log("PASS quick sale 1000, net 987, refund 1000, one fee expense 13");
  await Promise.all([sql(post(randomUUID())),sql(payout(randomUUID(),50,bank))]);
  assert.equal(await sql(state),"2857|3047|410|9|3|6");
  console.log("PASS sale and concurrent owner payout across registers");
  // Change one register by a bank transfer and reverse without a fee.
  const transfer=input(bank);
  transfer.p_payments[0].method="transfer";
  transfer.p_payments[0].cashless_channel="transfer";
  const transferId=await sql(post(randomUUID(),transfer));
  assert.equal(await sql(`select method,cashless_channel,fee_amount from payment_splits where sale_id='${transferId}'`),"transfer|transfer|0");
  await assert.rejects(sql(`insert into payment_splits(sale_id,amount,method,cash_register_id)
    values ('${transferId}',1,'cash','${cash}')`));
  await assert.rejects(sql(`update sale_items set quantity=3 where sale_id='${transferId}'`));
  await assert.rejects(sql("set role authenticated; select apply_crm_fund_delta(1,1)"));
  await assert.rejects(sql("set role authenticated; select * from crm_fund_history"));
  assert.equal(await sql(`select count(*) from crm_sale_funds f join crm_fund_history h using(operation_xid)
    where f.sale_id='${transferId}'`),"2");
  await sql(undo(transferId));
  assert.equal(await sql(state),"2857|3047|410|9|4|6");

  // A gross 500 advance credited 494. Only the remaining 500 moves at handover.
  const order=randomUUID();
  await sql(`insert into client_orders(id,status,deposit,agreed_price) values('${order}','ready',500,1000);
    insert into transactions(amount,gross_amount,fee_amount,from_type,to_type,to_id,reference_type,reference_id)
    values(494,500,6,'customer','cash_register','${bank}','client_order','${order}');
    update cash_registers set balance=balance+494 where id='${bank}'`);
  const handover={...input(),p_order_id:order,p_deposit:500,p_deposit_method:"card",p_deposit_register_id:bank};
  handover.p_payments[0].amount=500;
  const orderId=await sql(post(randomUUID(),handover));
  assert.equal(await sql(state),"3851|3685|766|8|5|6");
  await assert.rejects(sql(undo(orderId)));
  await assert.rejects(sql(post(randomUUID(),handover)));
  assert.equal(await sql(`select gross,fee,prepaid from crm_sale_funds where sale_id='${orderId}'`),"1000|6|500");

  // Stock and repair costs on a device are recovered exactly once.
  const device=randomUUID();
  await sql(`insert into devices(id,status,cost_price,repair_cost) values('${device}','in_stock',300,100)`);
  const deviceSale={...input(),p_items:[{item_type:"device",item_id:device,quantity:1,unit_price:1000,unit_cost:400}]};
  const did=await sql(post(randomUUID(),deviceSale));
  assert.equal(await sql(`select cost,reinvest_delta,profit_delta from crm_sale_funds where sale_id='${did}'`),"400|640|360");
  await sql(undo(did));
  assert.equal(await sql(state),"3851|3685|766|8|6|6");
  console.log("PASS history, transfer, advance applied once, device cost and service permissions");
  // A5. One terminal charge even when a receipt spans two product categories.
  const unit=randomUUID();
  await sql(`insert into devices(id,status,cost_price,repair_cost) values('${unit}','in_stock',2600,0)`);
  const mixed={...input(bank),p_total_amount:5000,
    p_items:[
      {item_type:"device",item_id:unit,quantity:1,unit_price:3500,unit_cost:2600},
      {item_type:"accessory",item_id:acc,quantity:1,unit_price:1500,unit_cost:400},
    ],
    p_payments:[{cash_register_id:bank,amount:5000,method:"card",cashless_channel:"terminal"}]};
  const a5=await sql(post(randomUUID(),mixed));
  assert.equal(await sql(`select gross,fee,cost,reinvest_delta,profit_delta from crm_sale_funds where sale_id='${a5}'`),"5000|65|3000|3774|1161");
  assert.equal(await sql(`select count(*),sum(amount),sum(fee_amount) from payment_splits where sale_id='${a5}'`),"1|5000|65");
  assert.equal(await sql(`select count(*),sum(amount) from transactions where reference_id='${a5}'`),"1|4935");
  await sql(undo(a5));
  assert.equal(await sql(state),"3786|3620|766|8|7|7");
  for(const channel of ["terminal","transfer"]) {
    const split={...quick,p_payments:[
      {cash_register_id:cash,method:"cash",amount:300},
      {cash_register_id:bank,method:channel==="transfer"?"transfer":"card",cashless_channel:channel,amount:700}]};
    const req=randomUUID(), sale=await sql(post(req,split,"quick"));
    const fee=channel==="terminal" ? 9 : 0;
    assert.equal(await sql(post(req,split,"quick")),sale);
    assert.equal(await sql(`select method,cashless_channel from payment_splits where sale_id='${sale}' and amount=700`),
      channel==="transfer" ? "transfer|transfer" : "card|terminal");
    assert.equal(await sql(`select fee,reinvest_delta+profit_delta from crm_sale_funds where sale_id='${sale}'`),fee+"|"+(1000-fee));
    assert.equal(await sql(`select count(*),sum(amount),sum(fee_amount) from payment_splits where sale_id='${sale}'`),"2|1000|"+fee);
    assert.equal(await sql(`select sum(amount) from transactions where reference_id='${sale}'`),String(1000-fee));
    await sql(undo(sale));
  }
  assert.equal(await sql(state),"3777|3611|766|8|9|8");
  console.log("PASS A5 single terminal charge, mixed categories, quick split, transfer, full refunds and retained fees");
}
