-- Apply before enabling the new checkout. No backfill of unverified historical orders.
-- Only the order RPC touches checkout keys. Availability exposes aggregate quantities.
create schema if not exists shop_private;
revoke all on schema shop_private from public, anon, authenticated, service_role;

alter table public.client_orders
  add column if not exists shop_reservation text check (shop_reservation in ('delivery','pickup','extended')),
  add column if not exists shop_hold_until timestamptz;

create table if not exists shop_private.requests (
  request_id uuid primary key,
  fingerprint bytea not null,
  order_id uuid unique references public.client_orders(id) on delete set null,
  result jsonb,
  created_at timestamptz not null default now()
);
create table if not exists shop_private.holds (
  order_id uuid not null references public.client_orders(id) on delete cascade,
  kind text not null check (kind in ('device','accessory','promo')),
  item_id uuid not null,
  quantity integer not null check (quantity > 0 and (kind = 'accessory' or quantity = 1)),
  primary key (order_id,kind,item_id)
);
create index if not exists shop_holds_lookup on shop_private.holds(kind,item_id);
revoke all on shop_private.requests, shop_private.holds from public, anon, authenticated, service_role;

create or replace function public.shop_held_quantities() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(kind || ':' || item_id::text, qty), '{}'::jsonb)
  from (select kind, item_id, sum(quantity) as qty from shop_private.holds group by kind,item_id) h
$$;
revoke all on function public.shop_held_quantities() from public,anon,authenticated;
grant execute on function public.shop_held_quantities() to service_role;

-- A physical stock change, including a walk-in sale, may only consume unheld units.
-- A sale linked to an order releases its own holds inside that same transaction.
create or replace function shop_private.protect_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  held bigint;
begin
  select coalesce(sum(quantity),0) into held from shop_private.holds
    where kind = tg_argv[0] and item_id = old.id;
  if held > 0 then
    if tg_op = 'DELETE' then
      raise exception 'Позиція зарезервована для замовлення магазину';
    elsif tg_argv[0] = 'device' then
      if new.status is distinct from old.status then
        raise exception 'Пристрій зарезервований. Проведіть видачу через замовлення';
      end if;
    elsif tg_argv[0] = 'accessory' then
      if coalesce(new.stock,0) < held then
        raise exception 'Частину залишку зарезервовано для замовлень магазину';
      end if;
    elsif new.code is distinct from old.code or
          (new.usage_limit is not null and new.used_count + held > new.usage_limit) then
      raise exception 'Використання промокоду вже зарезервовано';
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
drop trigger if exists shop_device_guard on public.devices;
create trigger shop_device_guard before update of status or delete on public.devices
  for each row execute function shop_private.protect_stock('device');
drop trigger if exists shop_accessory_guard on public.accessories;
create trigger shop_accessory_guard before update of stock or delete on public.accessories
  for each row execute function shop_private.protect_stock('accessory');
drop trigger if exists shop_promo_guard on public.shop_promotions;
create trigger shop_promo_guard before update of code,used_count,usage_limit or delete on public.shop_promotions
  for each row execute function shop_private.protect_stock('promo');

-- The date is a reminder for staff. Time alone never releases stock or keeps a deposit.
create or replace function shop_private.transition_hold() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.shop_reservation is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    if exists (select 1 from shop_private.holds where order_id = old.id) then
      raise exception 'Спочатку зв’яжіться з покупцем і скасуйте резерв';
    end if;
    return old;
  end if;
  if new.shop_reservation is distinct from old.shop_reservation then
    raise exception 'Тип резерву вже зафіксовано';
  end if;
  if old.status in ('cancelled','completed') and new.status <> old.status then
    raise exception 'Закритий резерв не можна відновити зміною статусу';
  end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    delete from shop_private.holds where order_id = old.id;
  elsif new.status = 'completed' and exists (select 1 from shop_private.holds where order_id = old.id) then
    raise exception 'Проведіть видачу через касу цього замовлення';
  end if;
  new.shop_hold_until := old.shop_hold_until;
  if new.status not in ('new','cancelled','completed') and old.shop_hold_until is null then
    if new.shop_reservation = 'pickup' then
      new.shop_hold_until := now() + interval '24 hours';
    elsif new.shop_reservation = 'extended' and new.deposit >= 1000 then
      new.shop_hold_until := now() + interval '168 hours';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists shop_hold_transition on public.client_orders;
create trigger shop_hold_transition before update or delete on public.client_orders
  for each row execute function shop_private.transition_hold();

-- A unique request serializes retries even when the first response was lost.
create or replace function public.checkout_shop_order(p_request_id uuid, p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
<<checkout_shop_order>>
declare
  digest bytea := sha256(convert_to(p_input::text, 'UTF8'));
  prior shop_private.requests%rowtype;
  line record;
  stock_count integer;
  unit_price integer;
  held bigint;
  result jsonb;
  order_uuid uuid;
  promo public.shop_promotions%rowtype;
  mode text := p_input->>'reservation';
  items jsonb := p_input->'items';
  expected jsonb := p_input->'expected';
begin
  if p_request_id is null or jsonb_typeof(items) is distinct from 'array'
     or jsonb_array_length(items) = 0 or mode is null or mode not in ('pickup','extended','delivery')
     or (mode = 'delivery') is distinct from (p_input->>'delivery_method' = 'nova_poshta') then
    raise exception 'Перевірте склад замовлення й спосіб отримання';
  end if;
  insert into shop_private.requests(request_id,fingerprint) values(p_request_id,digest)
    on conflict(request_id) do nothing;
  if not found then
    select * into strict prior from shop_private.requests where request_id = p_request_id;
    if prior.fingerprint is distinct from digest or prior.order_id is null then
      raise exception 'Це підтвердження вже використано. Перевірте замовлення';
    end if;
    return prior.result || '{"replayed":true}'::jsonb;
  end if;

  -- Lock all rows in a deterministic order, while retaining the original bundle order.
  for line in
    select item_type, item_id, quantity, price, count(*) over(partition by item_type,item_id) as copies
    from jsonb_to_recordset(items) as x(item_type text,item_id uuid,quantity integer,price integer)
    order by item_type,item_id
  loop
    if line.copies <> 1 or coalesce(line.quantity,0) < 1 then
      raise exception 'Перевірте кількість товарів у кошику';
    end if;
    if line.item_type = 'device' then
      select 1, d.price into stock_count, unit_price from public.devices d
        where d.id = line.item_id and d.is_visible and d.status = 'in_stock' for update;
    elsif line.item_type = 'accessory' then
      select a.stock, a.price into stock_count, unit_price from public.accessories a
        where a.id = line.item_id and a.is_visible and a.status = 'active' for update;
    else
      raise exception 'Невідома позиція магазину';
    end if;
    select coalesce(sum(quantity),0) into held from shop_private.holds
      where kind = line.item_type and item_id = line.item_id;
    if coalesce(stock_count,0) - held < line.quantity then
      raise exception using errcode='MM001', message='Товар уже зарезервовано або залишок змінився. Перевірте свій вибір';
    end if;
    if unit_price is null or unit_price is distinct from line.price then
      raise exception using errcode='MM002', message='Ціна змінилася. Перевірте замовлення ще раз';
    end if;
  end loop;

  -- Reuse the single authoritative calculation of customer, prices, bundles and offers.
  result := public.create_public_storefront_order(
    p_input->>'customer_name', p_input->>'customer_phone', p_input->>'phone_key',
    p_input->>'delivery_method', p_input->>'delivery_address', p_input->>'payment_note',
    p_input->>'preferred_messenger', p_input->>'messenger_contact', p_input->>'promo_code',
    p_input->>'notes', items
  );
  if expected is distinct from jsonb_build_object(
    'subtotal',result->'subtotal','bundle',result->'bundle_discount',
    'promo',result->'discount_amount','total',result->'total'
  ) then
    raise exception using errcode='MM002', message='Змінилася ціна або знижка. Перевірте підсумок';
  end if;
  if mode = 'extended' and ((result->>'total')::int < 1000 or
      not exists (select 1 from jsonb_array_elements(items) i where i->>'item_type' = 'device')) then
    raise exception 'Уточніть умови тривалого резерву з менеджером';
  end if;
  order_uuid := (result->>'id')::uuid;
  update public.client_orders set shop_reservation = mode where id = order_uuid;
  insert into shop_private.holds(order_id,kind,item_id,quantity)
    select order_uuid,item_type,item_id,quantity
    from jsonb_to_recordset(items) as x(item_type text,item_id uuid,quantity integer);

  if p_input->>'promo_code' is not null and result->>'partner_id' is null then
    select * into strict promo from public.shop_promotions
      where upper(btrim(code)) = upper(btrim(p_input->>'promo_code')) for update;
    select count(*) into held from shop_private.holds where kind = 'promo' and item_id = promo.id;
    if promo.usage_limit is not null and promo.used_count + held >= promo.usage_limit then
      raise exception 'Вільних використань цього промокоду вже немає';
    end if;
    insert into shop_private.holds values (order_uuid,'promo',promo.id,1);
  end if;
  update shop_private.requests r set order_id = order_uuid, result = checkout_shop_order.result
    where r.request_id = p_request_id;
  return result;
end $$;
revoke all on function public.checkout_shop_order(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.checkout_shop_order(uuid,jsonb) to service_role;

-- Keep the installed POS accounting implementation intact, including cashless fees.
-- The original signature, argument names and defaults remain available through this guard.
do $$
begin
  if to_regprocedure('shop_private.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid)') is null then
    alter function public.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid)
      set schema shop_private;
  end if;
end $$;
revoke all on function shop_private.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid)
  from public,anon,authenticated,service_role;

create or replace function public.process_pos_sale(
  p_customer_id uuid, p_total_amount integer, p_discount integer, p_notes text,
  p_sale_type text, p_delivery_needed boolean, p_delivery_address text,
  p_delivery_tracking text, p_warranty_start timestamptz, p_warranty_end timestamptz,
  p_partner_id uuid, p_promo_code_used text, p_user_id uuid, p_items jsonb,
  p_payments jsonb, p_order_id uuid default null, p_deposit integer default 0,
  p_deposit_method text default null, p_deposit_register_id uuid default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  ord public.client_orders%rowtype;
begin
  if p_order_id is not null then
    select * into ord from public.client_orders where id = p_order_id for update;
    if ord.shop_reservation is not null then
      if ord.status in ('cancelled','completed') or ord.sale_id is not null then
        raise exception 'Замовлення закрито';
      end if;
      if p_total_amount is distinct from ord.agreed_price or p_customer_id is distinct from ord.customer_id
         or coalesce(p_deposit,0) is distinct from coalesce(ord.deposit,0) then
        raise exception 'Перевірте покупця, внесок і суму замовлення перед видачею';
      end if;
      if not exists(select 1 from shop_private.holds where order_id = p_order_id and kind <> 'promo')
        or exists (
          with held as (
            select kind,item_id,quantity from shop_private.holds where order_id = p_order_id and kind <> 'promo'
          ), supplied as (
            select item_type as kind,item_id,quantity from jsonb_to_recordset(p_items)
              as x(item_type text,item_id uuid,quantity integer)
          )
          (select * from held except all select * from supplied)
          union all
          (select * from supplied except all select * from held)
        ) then
        raise exception 'Склад чека відрізняється від резерву';
      end if;
      delete from shop_private.holds where order_id = p_order_id;
      p_partner_id := ord.partner_id;
      p_promo_code_used := ord.promo_code;
    end if;
  end if;
  return shop_private.process_pos_sale(
    p_customer_id,p_total_amount,p_discount,p_notes,p_sale_type,p_delivery_needed,
    p_delivery_address,p_delivery_tracking,p_warranty_start,p_warranty_end,p_partner_id,
    p_promo_code_used,p_user_id,p_items,p_payments,p_order_id,p_deposit,p_deposit_method,p_deposit_register_id
  );
end $$;
revoke all on function public.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid) from public,anon;
grant execute on function public.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid) to authenticated,service_role;

-- Record an already verified incoming payment, never initiate or retain a payment here.
-- Same cashless ledger conventions as create_client_order (20261121220000).
create or replace function public.record_shop_deposit(p_order_id uuid, p_actor uuid, p_channel text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  ord public.client_orders%rowtype;
  register_id uuid;
  before_balance integer;
  fee integer;
begin
  if not exists(select 1 from public.profiles where id = p_actor and role in ('owner','manager')) then
    raise exception 'Немає прав підтвердити внесок';
  end if;
  if p_channel is null or p_channel not in ('transfer','terminal') then
    raise exception 'Оберіть канал оплати';
  end if;
  select * into strict ord from public.client_orders where id = p_order_id for update;
  if ord.shop_reservation is distinct from 'extended' or ord.source <> 'storefront'
    or ord.status <> 'confirmed' or ord.sale_id is not null or ord.agreed_price < 1000
    or ord.deposit is distinct from 0 or not exists(
      select 1 from shop_private.holds where order_id = p_order_id and kind = 'device'
    ) or exists (
      select 1 from public.transactions where reference_type = 'client_order' and reference_id = p_order_id
    ) then
    raise exception 'Перевірте статус броні та вже зараховані платежі';
  end if;
  select id,balance into strict register_id,before_balance
    from public.cash_registers where type = 'cashless' for update;
  fee := case when p_channel = 'terminal' then 13 else 0 end;
  insert into public.transactions(
    amount,gross_amount,fee_amount,cashless_channel,payment_method,
    from_type,from_id,to_type,to_id,reference_type,reference_id,description,
    created_by,to_balance_before,to_balance_after
  ) values (
    1000-fee,1000,fee,p_channel,'cashless',
    'customer',ord.customer_id,'cash_register',register_id,'client_order',ord.id,
    'Аванс за бронювання ' || ord.order_no,p_actor,before_balance,before_balance+1000-fee
  );
  update public.cash_registers set balance = balance+1000-fee where id = register_id;
  update public.client_orders set deposit = 1000 where id = ord.id;
end $$;
revoke all on function public.record_shop_deposit(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.record_shop_deposit(uuid,uuid,text) to service_role;
