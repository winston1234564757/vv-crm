-- Capture terms once. Carrier charges and COD commissions are outside the sale.
alter table public.client_orders drop constraint if exists client_orders_delivery_method_check;
alter table public.client_orders add constraint client_orders_delivery_method_check
  check(delivery_method in ('pickup','nova_poshta','berezivka'));
alter table public.client_orders
  add column if not exists shop_np_free boolean,
  add column if not exists shop_delivery_threshold numeric,
  add column if not exists shop_local_fee integer check (shop_local_fee in (0,100));

create or replace function public.checkout_shop_delivery(p_request_id uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  receipt jsonb;
  configured text;
  threshold numeric := 0;
  waived boolean;
  local_order boolean := p_input->>'delivery_method'='berezivka';
  charge integer;
  input jsonb := p_input;
begin
  if coalesce(p_input->>'delivery_method','') not in ('nova_poshta','berezivka') or
     (p_input->>'reservation') is distinct from 'delivery' or
     jsonb_typeof(p_input->'shipping_free') is distinct from 'boolean' then
    raise exception 'Перевірте спосіб отримання';
  end if;

  if local_order then
    if coalesce(p_input->>'payment_note','') not in ('courier_cash','manager_link') or
       length(trim(coalesce(p_input->>'delivery_address',''))) not between 5 and 300 then
      raise exception 'Перевірте адресу та спосіб оплати';
    end if;
    -- Reuse the existing delivery inventory path. No carrier request is made.
    input := input || '{"delivery_method":"nova_poshta","local":true}'::jsonb;
  elsif p_input->>'payment_note' is distinct from 'cod' then
    raise exception 'Перевірте післяплату';
  else
    input := input - 'local';
  end if;
  -- The existing RPC atomically locks stock, stores the request digest, recomputes
  -- discounts and returns the original receipt for an identical retry.
  receipt := public.checkout_shop_order(p_request_id,input);
  if receipt->>'replayed' = 'true' then return receipt; end if;

  select trim(value->>'free_shipping_threshold') into configured from public.settings
    where key='storefront_config' for share;
  if configured ~ '^[0-9]{1,12}([.][0-9]+)?$' then
    threshold := round(configured::numeric);
  end if;
  waived := threshold>0 and (receipt->>'total')::numeric >= threshold;
  if waived is distinct from (p_input->>'shipping_free')::boolean then
    raise exception using errcode='MM003',message='Умови доставки змінилися. Оновіть сторінку й перевірте підсумок.';
  end if;
  charge := case when local_order and not waived then 100 else 0 end;
  update public.client_orders set
    delivery_method=p_input->>'delivery_method',
    shop_np_free=case when not local_order then waived end,
    shop_delivery_threshold=threshold,
    shop_local_fee=case when local_order then charge end,
    agreed_price=agreed_price+charge
    where id=(receipt->>'id')::uuid;
  receipt := receipt || jsonb_build_object('delivery_fee',charge,'total',(receipt->>'total')::integer+charge);
  update shop_private.requests set result=receipt where request_id=p_request_id;
  return receipt;
end;
$$;
revoke all on function public.checkout_shop_delivery(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.checkout_shop_delivery(uuid,jsonb) to service_role;

-- Persist the delivery line on the sale so a reprint never consults a later campaign.
alter table public.sales add column if not exists shop_local_fee integer check(shop_local_fee in (0,100));
create or replace function shop_private.copy_courier_fee() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Gross payment rows already include the deposit once, before terminal fees.
  if (select coalesce(sum(amount),0) from public.payment_splits where sale_id=new.sale_id)
     is distinct from new.agreed_price then
    raise exception 'Сума платежів не збігається з вартістю замовлення з доставкою';
  end if;
  update public.sales set shop_local_fee=new.shop_local_fee
    where id=new.sale_id and customer_id=new.customer_id
      and total_amount=new.agreed_price and shop_local_fee is null;
  if not found then raise exception 'Не вдалося звірити доставку з чеком'; end if;
  return new;
end;
$$;
revoke all on function shop_private.copy_courier_fee() from public,anon,authenticated;
drop trigger if exists copy_shop_courier_fee on public.client_orders;
create trigger copy_shop_courier_fee after update of sale_id on public.client_orders
for each row when (old.sale_id is null and new.sale_id is not null and new.delivery_method='berezivka' and new.shop_local_fee is not null)
execute function shop_private.copy_courier_fee();
