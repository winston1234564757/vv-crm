-- Additive B05. Only receipts created by post_crm_sale acquire fund entries.
set local lock_timeout='4s';
create table public.crm_sale_funds (
  id uuid primary key default gen_random_uuid(),
  operation_xid bigint not null default txid_current(),
  sale_id uuid not null references public.sales(id) on delete restrict,
  actor_id uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  kind text not null check(kind in ('pos','quick','refund')),
  request_id uuid unique,
  request_digest bytea,
  order_id uuid,
  reversal_of uuid unique references public.crm_sale_funds(id),
  reason text,
  gross integer not null check(gross>=0),
  fee integer not null check(fee between 0 and gross),
  prepaid integer not null default 0 check(prepaid between 0 and gross),
  cost integer not null check(cost>=0),
  share numeric not null check(share between 0 and 100),
  reinvest_delta integer not null,
  profit_delta integer not null,
  fee_expense_id uuid unique references public.expenses(id) on delete restrict,
  check (
    (kind in ('quick','pos') and request_id is not null and request_digest is not null
     and reversal_of is null and fee_expense_id is null and reinvest_delta>=0 and profit_delta>=0
     and reinvest_delta+profit_delta=gross-fee)
    or (kind='refund' and request_id is null and request_digest is null and reversal_of is not null
     and reason is not null and reinvest_delta<=0 and profit_delta<=0 and (fee>0)=(fee_expense_id is not null)
     and reinvest_delta+profit_delta=fee-gross)
  )
);
create unique index crm_sale_funds_once on public.crm_sale_funds(sale_id) where reversal_of is null;
alter table public.crm_sale_funds enable row level security;
revoke all on public.crm_sale_funds from public,anon,authenticated,service_role;
grant select on public.crm_sale_funds to service_role;

-- Every writer takes register locks first, then profit and reinvest in key order.
-- An absent or malformed balance must not be replaced with a guessed value.
create function public.apply_crm_fund_delta(p_reinvest integer,p_profit integer)
returns void language plpgsql security definer set search_path='' as $$
declare
  entry record;
  balance jsonb;
  delta integer;
  seen integer:=0;
begin
  if p_reinvest is null or p_profit is null then raise exception 'Невідома сума фонду'; end if;
  for entry in select key,value from public.settings
    where key in ('finance_profit_fund','finance_reinvest_fund') order by key for update loop
    seen:=seen+1;
    balance:=entry.value;
    if jsonb_typeof(balance)='number' then balance:=jsonb_build_object('amount',balance); end if;
    if jsonb_typeof(balance->'amount') is distinct from 'number' then raise exception 'Потрібна звірка фондів'; end if;
    delta:=case entry.key when 'finance_profit_fund' then p_profit else p_reinvest end;
    if delta<>0 then
      update public.settings set value=jsonb_set(balance,'{amount}',to_jsonb((balance->>'amount')::numeric+delta))
        where key=entry.key;
    end if;
  end loop;
  if seen<>2 then raise exception 'Не знайдено обидва фонди'; end if;
end $$;
revoke all on function public.apply_crm_fund_delta(integer,integer) from public,anon,authenticated;
grant execute on function public.apply_crm_fund_delta(integer,integer) to service_role;

create function public.post_crm_sale(p_actor uuid,p_request uuid,p_kind text,p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  prior public.crm_sale_funds%rowtype;
  fingerprint bytea:=sha256(convert_to(p_input::text,'UTF8'));
  sid uuid;
  oid_order uuid;
  advance integer:=0;
  amount_due integer;
  receipts integer;
  commission integer;
  deposit_rows integer;
  deposit_net integer;
  inventory_cost integer;
  net integer;
  recovered integer;
  working integer;
  pct numeric;
  shares jsonb;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('owner','manager','sales','technician'))
    then raise exception 'Недостатньо прав'; end if;
  if p_request is null or p_kind is null or p_kind not in ('quick','pos') or fingerprint is null
    or jsonb_typeof(p_input->'p_payments') is distinct from 'array' then raise exception 'Некоректний чек'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_request::text,17));
  select * into prior from public.crm_sale_funds where request_id=p_request;
  if found then
    if prior.actor_id<>p_actor or prior.kind<>p_kind or prior.request_digest<>fingerprint then
      raise exception 'Цей запит вже проведено з іншими даними. Перевірте журнал.';
    end if;
    return prior.sale_id;
  end if;
  if p_kind='pos' then
    oid_order:=(p_input->>'p_order_id')::uuid;
    advance:=coalesce((p_input->>'p_deposit')::integer,0);
    amount_due:=(p_input->>'p_total_amount')::integer;
    if coalesce(jsonb_array_length(p_input->'p_items'),0)=0 or advance<0
      or (advance>0 and oid_order is null) then raise exception 'Перевірте склад чека й аванс'; end if;
  else
    amount_due:=(p_input->>'p_amount')::integer;
  end if;
  if amount_due is null or amount_due<advance or exists(
    select from jsonb_array_elements(p_input->'p_payments') v
    where coalesce((v->>'amount')::integer,0)<=0 or (v->>'cash_register_id') is null)
    then raise exception 'Перевірте оплату'; end if;

  if p_kind='pos' and exists(select from jsonb_array_elements(p_input->'p_items') i
    where coalesce((i->>'quantity')::integer,0)<=0 or (i->>'unit_price')::integer<0
      or (i->>'item_type'='device' and (i->>'quantity')::integer<>1)) then
    raise exception 'Перевірте кількість та ціну товару';
  end if;

  if p_kind='quick' then
    sid:=public.process_quick_sale(
      (p_input->>'p_is_warranty')::boolean,(p_input->>'p_customer_id')::uuid,amount_due,
      (p_input->>'p_discount')::integer,p_input->>'p_notes',p_actor,p_input->>'p_sale_type',
      (p_input->>'p_delivery_needed')::boolean,p_input->>'p_delivery_address',p_input->>'p_delivery_tracking',
      (p_input->>'p_warranty_start')::timestamptz,(p_input->>'p_warranty_end')::timestamptz,
      p_input->>'p_return_reason',p_input->>'p_monobank_payment_id',(p_input->>'p_partner_id')::uuid,
      p_input->>'p_promo_code_used',p_input->>'p_item_category',(p_input->>'p_item_id')::uuid,
      (p_input->>'p_cash_register_id')::uuid,p_input->'p_payments');
  else
    sid:=public.process_pos_sale(
      (p_input->>'p_customer_id')::uuid,amount_due,(p_input->>'p_discount')::integer,
      p_input->>'p_notes',p_input->>'p_sale_type',(p_input->>'p_delivery_needed')::boolean,
      p_input->>'p_delivery_address',p_input->>'p_delivery_tracking',(p_input->>'p_warranty_start')::timestamptz,
      (p_input->>'p_warranty_end')::timestamptz,(p_input->>'p_partner_id')::uuid,p_input->>'p_promo_code_used',
      p_actor,p_input->'p_items',p_input->'p_payments',oid_order,advance,p_input->>'p_deposit_method',
      (p_input->>'p_deposit_register_id')::uuid);
  end if;
  select coalesce(sum(amount),0),coalesce(sum(fee_amount),0) into receipts,commission
    from public.payment_splits where sale_id=sid and not coalesce(is_prepaid,false);
  if receipts+advance<>amount_due or receipts-commission is distinct from
    (select coalesce(sum(amount),0) from public.transactions where reference_type='sale' and reference_id=sid
      and to_type='cash_register') then raise exception 'Оплати чека не збігаються з касою'; end if;
  if advance>0 then
    -- Release the actual advance at handover, never charge the register twice.
    select count(*),sum(amount) into deposit_rows,deposit_net from public.transactions
      where reference_type='client_order' and reference_id=oid_order and to_type='cash_register'
        and to_id=(p_input->>'p_deposit_register_id')::uuid and coalesce(gross_amount,amount)=advance;
    if deposit_rows<>1 or deposit_net not between 0 and advance then
      raise exception 'Потрібна звірка авансу замовлення';
    end if;
    commission:=commission+advance-deposit_net;
  end if;
  net:=amount_due-commission;
  select coalesce(round(sum(i.quantity*case when i.item_type='device'
    then coalesce(d.cost_price,i.unit_cost,0)+coalesce(d.repair_cost,0)
    else coalesce(i.unit_cost,0) end)),0) into inventory_cost
    from public.sale_items i left join public.devices d on i.item_type='device' and d.id=i.item_id
    where i.sale_id=sid;
  select value into shares from public.settings where key='finance_distribution_shares' for share;
  if jsonb_typeof(shares->'reinvest_percent') is distinct from 'number' then
    raise exception 'Перевірте відсотки фондів';
  end if;
  pct:=(shares->>'reinvest_percent')::numeric;
  recovered:=least(inventory_cost,net);
  working:=recovered+round((net-recovered)*pct/100)::integer;
  perform public.apply_crm_fund_delta(working,net-working);
  insert into public.crm_sale_funds(sale_id,actor_id,kind,request_id,request_digest,order_id,
      gross,fee,prepaid,cost,share,reinvest_delta,profit_delta)
    values(sid,p_actor,p_kind,p_request,fingerprint,oid_order,amount_due,commission,advance,inventory_cost,pct,working,net-working);
  return sid;
end $$;
revoke all on function public.post_crm_sale(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.post_crm_sale(uuid,uuid,text,jsonb) to service_role;

-- A fee expense describes the part of the full customer refund that the bank
-- retains. refund_sale already debits the full gross price, never debit it again.
create function public.reverse_crm_sale(p_actor uuid,p_sale uuid,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  original public.crm_sale_funds%rowtype;
  receipt public.sales%rowtype;
  correction uuid;
  fee_category uuid;
  fee_doc uuid;
  fee_register uuid;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('owner','manager')) then
    raise exception 'Недостатньо прав';
  end if;
  if length(btrim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Вкажіть причину повернення'; end if;
  select * into receipt from public.sales where id=p_sale for update;
  select * into original from public.crm_sale_funds where sale_id=p_sale and reversal_of is null;
  if not found or original.order_id is not null or receipt.shop_care_paid is not null
    or original.prepaid<>0 or original.gross=0 then
    raise exception 'Потрібна окрема звірка чека, авансу або Care';
  end if;
  select id into correction from public.crm_sale_funds where reversal_of=original.id;
  if found then return correction; end if;
  perform 1 from public.payment_splits where sale_id=p_sale for update;
  perform 1 from public.sale_items where sale_id=p_sale for update;
  if receipt.status is distinct from 'completed' or receipt.total_amount is distinct from original.gross
    or (select sum(amount) from public.payment_splits where sale_id=p_sale and not coalesce(is_prepaid,false))
      is distinct from original.gross
    or (select coalesce(sum(fee_amount),0) from public.payment_splits where sale_id=p_sale)
      is distinct from original.fee then raise exception 'Оплати змінилися. Потрібна звірка.'; end if;
  if exists(select from public.sale_items i where sale_id=p_sale and (
    (item_type='device' and not exists(select from public.devices where id=i.item_id and status='sold')) or
    (item_type='accessory' and not exists(select from public.accessories where id=i.item_id)) or
    (item_type='part' and not exists(select from public.parts where id=i.item_id)))) then
    raise exception 'Перевірте склад перед поверненням';
  end if;
  if original.fee>0 then
    select distinct cash_register_id into strict fee_register from public.payment_splits
      where sale_id=p_sale and fee_amount>0;
    perform pg_advisory_xact_lock(1713,5);
    select id into fee_category from public.expense_categories
      where name='Неповернена комісія термінала' and safe_type='opex' order by id limit 1;
    if not found then
      insert into public.expense_categories(name,safe_type) values('Неповернена комісія термінала','opex')
        returning id into fee_category;
    end if;
    insert into public.expenses(category_id,amount,paid_from_register_id,description,created_by)
      values(fee_category,original.fee,fee_register,'Комісія за повернення чека #'||left(p_sale::text,8),p_actor)
      returning id into fee_doc;
  end if;
  insert into public.crm_sale_funds(sale_id,actor_id,kind,reversal_of,reason,gross,fee,cost,share,
      reinvest_delta,profit_delta,fee_expense_id)
    values(p_sale,p_actor,'refund',original.id,btrim(p_reason),original.gross,original.fee,original.cost,
      original.share,-original.reinvest_delta,-original.profit_delta,fee_doc) returning id into correction;
  perform public.refund_sale(p_sale,p_actor);
  perform public.apply_crm_fund_delta(-original.reinvest_delta-original.fee,-original.profit_delta);
  return correction;
end $$;
revoke all on function public.reverse_crm_sale(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.reverse_crm_sale(uuid,uuid,text) to service_role;

create function public.guard_crm_sale_funds() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='sales' then
    if new.status is distinct from old.status and exists(
      select from public.crm_sale_funds f where f.sale_id=old.id and f.reversal_of is null
        and (old.status<>'completed' or new.status is distinct from 'refunded'
          or not exists(select from public.crm_sale_funds u where u.reversal_of=f.id))) then
      raise exception 'Потрібне зв’язане сторно фондів';
    end if;
  elsif tg_table_name='expenses' then
    if exists(select from public.crm_sale_funds where fee_expense_id=old.id) then
      raise exception 'Комісія пов’язана з поверненням';
    end if;
  elsif exists(select from public.crm_sale_funds where reversal_of is null
      and (sale_id=old.sale_id or sale_id=new.sale_id)) then
    raise exception 'Склад проведеного чека та його оплати не можна змінити';
  end if;
  if tg_op='DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.guard_crm_sale_funds() from public,anon,authenticated,service_role;
create trigger crm_sale_status before update of status on public.sales
  for each row execute function public.guard_crm_sale_funds();
create trigger crm_sale_fee_doc before update on public.expenses
  for each row execute function public.guard_crm_sale_funds();
create trigger crm_sale_items before insert or delete or update of sale_id,item_type,item_id,quantity,unit_cost,unit_price,total_price
  on public.sale_items for each row execute function public.guard_crm_sale_funds();
create trigger crm_sale_splits before insert or delete or update of sale_id,amount,method,cash_register_id,fee_amount,is_prepaid,cashless_channel
  on public.payment_splits for each row execute function public.guard_crm_sale_funds();
-- Track only future changes, including the remaining inventory and repair paths.
create table public.crm_fund_history (
  id bigint generated always as identity primary key,
  operation_xid bigint not null default txid_current(),
  created_at timestamptz not null default clock_timestamp(),
  fund text not null check (fund in ('finance_reinvest_fund','finance_profit_fund')),
  amount_before numeric,
  amount_after numeric
);
create index crm_fund_history_tx on public.crm_fund_history(operation_xid);
alter table public.crm_fund_history enable row level security;
revoke all on public.crm_fund_history from public,anon,authenticated,service_role;
grant select on public.crm_fund_history to service_role;

create function public.log_crm_fund_change() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  before_amount numeric;
  after_amount numeric;
  fund_key text;
begin
  if tg_op='DELETE' then fund_key:=old.key; else fund_key:=new.key; end if;
  if fund_key not in ('finance_reinvest_fund','finance_profit_fund') then return null; end if;
  if tg_op<>'INSERT' then
    before_amount:=case jsonb_typeof(old.value) when 'number' then old.value::numeric
      else (old.value->>'amount')::numeric end;
  end if;
  if tg_op<>'DELETE' then
    after_amount:=case jsonb_typeof(new.value) when 'number' then new.value::numeric
      else (new.value->>'amount')::numeric end;
  end if;
  if before_amount is distinct from after_amount then
    insert into public.crm_fund_history(fund,amount_before,amount_after)
      values(fund_key,before_amount,after_amount);
  end if;
  return null;
end $$;
revoke all on function public.log_crm_fund_change() from public,anon,authenticated,service_role;
create trigger crm_fund_amounts after insert or update of value or delete on public.settings
  for each row execute function public.log_crm_fund_change();
