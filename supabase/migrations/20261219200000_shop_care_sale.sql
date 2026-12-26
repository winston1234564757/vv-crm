-- Service-only sale of a manager-confirmed subset of the immutable storefront quote.
-- Obtain actor from the authenticated server session. Never accept a client-supplied actor.
alter table public.sales
  add column if not exists shop_care_paid jsonb,
  add column if not exists shop_care_issued_on date,
  add column if not exists shop_care_issued_by uuid;
alter table public.client_orders add column if not exists shop_care_paid jsonb;

create or replace function public.checkout_care_sale(p_actor uuid, p_sale jsonb, p_care jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  ord public.client_orders%rowtype;
  picked jsonb;
  premium integer;
  received integer;
  cost_sum numeric;
  cost_paid integer;
  margin integer;
  reinvest_share numeric;
  reinvest integer;
  sold_id uuid;
  gross integer := (p_sale->>'p_total_amount')::integer;
  advance integer := (p_sale->>'p_deposit')::integer;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('owner','manager'))
    then raise exception 'Manager required' using errcode='42501'; end if;
  select * into strict ord from public.client_orders where id=(p_sale->>'p_order_id')::uuid for update;
  if ord.source is distinct from 'storefront' or ord.shop_reservation is null or ord.sale_id is not null
    or ord.status in ('cancelled','completed') or ord.shop_care_paid is not null
    or ord.shop_care_requests is null or jsonb_typeof(p_care) is distinct from 'array'
    or jsonb_array_length(p_care) not between 1 and 40
    or advance is distinct from coalesce(ord.deposit,0) or advance<0 or advance>ord.agreed_price
    then raise exception 'Check order or selections' using errcode='MM006'; end if;

  -- Serialize price changes and stock movements in the same device order as checkout.
  perform d.id from public.devices d join shop_private.holds h on h.item_id=d.id
    where h.order_id=ord.id and h.kind='device' order by d.id for update of d;
  with selected as (
    select value as pick, count(*) over(partition by value->>'device_id', value->>'kind') as copies
    from jsonb_array_elements(p_care)
  )
  select jsonb_agg(s.pick order by c.device_id,c.kind),sum(c.price)
    into picked,premium
    from selected s
    join shop_private.holds h on h.order_id=ord.id and h.kind='device' and h.item_id=(s.pick->>'device_id')::uuid
    join public.devices d on d.id=h.item_id
    cross join lateral (
      select * from shop_private.care_prices r where r.device_id=d.id and r.kind=s.pick->>'kind'
      order by r.revision desc limit 1
    ) c
    where s.copies=1 and c.active and c.snapshot=shop_private.care_device(d)
      and c.price=(s.pick->>'price')::integer and c.tier=s.pick->>'tier' and c.revision=(s.pick->>'revision')::integer
      and exists(select 1 from jsonb_array_elements(ord.shop_care_requests) q where q=s.pick);
  if jsonb_array_length(picked) is distinct from jsonb_array_length(p_care)
    or gross is distinct from ord.agreed_price+premium
    then raise exception 'Recheck quote' using errcode='MM006'; end if;
  select sum((p->>'amount')::integer) into received from jsonb_array_elements(p_sale->'p_payments') p;
  if received is distinct from gross-advance or exists (
    select 1 from jsonb_array_elements(p_sale->'p_payments') p
    left join public.cash_registers r on r.id=(p->>'cash_register_id')::uuid
    where coalesce((p->>'amount')::integer,0)<=0 or coalesce(p->>'method','') not in ('cash','card','transfer')
      or r.type::text is distinct from case when p->>'method'='cash' then 'repairs' else 'cashless' end
  ) then raise exception 'Check payments' using errcode='MM006'; end if;
  select sum((i->>'unit_cost')::numeric*(i->>'quantity')::integer) into cost_sum
    from jsonb_array_elements(p_sale->'p_items') i;
  if cost_sum is null or cost_sum<0 then raise exception 'Check cost' using errcode='MM006'; end if;

  -- Frozen delivery charge and discounts are retained. The original sale function
  -- checks the order, all its held items, customer and deposit before consuming stock.
  update public.client_orders set agreed_price=gross,shop_care_paid=picked where id=ord.id;
  sold_id:=public.process_pos_sale(
    (p_sale->>'p_customer_id')::uuid,gross,(p_sale->>'p_discount')::integer,p_sale->>'p_notes',
    p_sale->>'p_sale_type',(p_sale->>'p_delivery_needed')::boolean,p_sale->>'p_delivery_address',
    p_sale->>'p_delivery_tracking',(p_sale->>'p_warranty_start')::timestamptz,(p_sale->>'p_warranty_end')::timestamptz,
    (p_sale->>'p_partner_id')::uuid,p_sale->>'p_promo_code_used',p_actor,p_sale->'p_items',p_sale->'p_payments',
    ord.id,advance,p_sale->>'p_deposit_method',(p_sale->>'p_deposit_register_id')::uuid
  );
  update public.sales set shop_care_paid=picked,
    shop_care_issued_on=case when ord.delivery_method='pickup' then (now() at time zone 'Europe/Kyiv')::date end,
    shop_care_issued_by=case when ord.delivery_method='pickup' then p_actor end
    where id=sold_id and total_amount=gross;
  if not found then raise exception 'Check receipt' using errcode='MM006'; end if;

  -- Apply the CRM profit split to merchandise only. All Care revenue goes to
  -- working capital. A prepaid amount is excluded from today's receipts.
  cost_paid:=case when ord.agreed_price>0 then
    least(received-premium,round(cost_sum*(received-premium)/ord.agreed_price)::integer) else 0 end;
  margin:=received-premium-cost_paid;
  select (value->>'reinvest_percent')::numeric into reinvest_share from public.settings where key='finance_distribution_shares';
  reinvest_share:=coalesce(reinvest_share,40);
  if reinvest_share not between 0 and 100 then raise exception 'Check shares' using errcode='MM006'; end if;
  reinvest:=premium+cost_paid+round(margin*reinvest_share/100)::integer;
  insert into public.settings as f(key,value) values
    ('finance_profit_fund',jsonb_build_object('amount',received-reinvest)),
    ('finance_reinvest_fund',jsonb_build_object('amount',reinvest))
  on conflict(key) do update set value=jsonb_set(coalesce(f.value,'{}'),'{amount}',
    to_jsonb(coalesce((f.value->>'amount')::numeric,0)+(excluded.value->>'amount')::numeric));
  return sold_id;
end $$;

create or replace function public.issue_shop_care(p_actor uuid,p_sale uuid,p_day date)
returns date language plpgsql security definer set search_path='' as $$
declare
  sale public.sales%rowtype;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('owner','manager'))
    then raise exception 'Manager required' using errcode='42501'; end if;
  select * into strict sale from public.sales where id=p_sale for update;
  if sale.status is distinct from 'completed' or sale.shop_care_paid is null or p_day is null
    or p_day<(sale.created_at at time zone 'Europe/Kyiv')::date or p_day>(now() at time zone 'Europe/Kyiv')::date
    then raise exception 'Check delivery date' using errcode='MM007'; end if;
  if sale.shop_care_issued_on is not null then
    if sale.shop_care_issued_on=p_day then return p_day; end if;
    raise exception 'Already issued' using errcode='MM007';
  end if;
  update public.sales set shop_care_issued_on=p_day,shop_care_issued_by=p_actor where id=p_sale;
  return p_day;
end $$;
revoke all on function public.checkout_care_sale(uuid,jsonb,jsonb),public.issue_shop_care(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.checkout_care_sale(uuid,jsonb,jsonb),public.issue_shop_care(uuid,uuid,date) to service_role;
