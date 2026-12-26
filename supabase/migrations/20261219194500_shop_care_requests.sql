-- A request for a quote is never a payment, a policy or a warranty claim.
alter table public.client_orders add column if not exists shop_care_requests jsonb
  check (shop_care_requests is null or jsonb_typeof(shop_care_requests) = 'array');

create or replace function public.checkout_shop_care(p_request_id uuid, p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  picks jsonb := p_input->'care';
  receipt jsonb;
  approved jsonb;
begin
  if jsonb_typeof(picks) is distinct from 'array' or jsonb_array_length(picks) not between 1 and 40 then
    raise exception 'Invalid Care request' using errcode='MM005';
  end if;

  -- The existing checkout fingerprints the whole input including the selection.
  -- It locks devices in order, also serializing against set_shop_care_price.
  if p_input->>'delivery_method'='pickup' then
    receipt := public.checkout_shop_order(p_request_id,p_input);
  else
    receipt := public.checkout_shop_delivery(p_request_id,p_input);
  end if;
  if receipt->>'replayed'='true' then return receipt; end if;

  -- Validate *after* stock locks. A mismatch rolls back the entire order and holds.
  -- The new hold must belong to this exact order. Never copy client prices.
  with selection as (
    select x.*, count(*) over(partition by device_id,kind) as copies
    from jsonb_to_recordset(picks) as x(device_id uuid,kind text,tier text,price integer)
  )
  select jsonb_agg(jsonb_build_object(
    'device_id',c.device_id,'kind',c.kind,'tier',c.tier,'price',c.price,
    'revision',c.revision,'model',concat_ws(' ',d.brand,d.model,d.storage,d.color)
  ) order by c.device_id,c.kind) into approved
  from selection s
  join shop_private.holds h on h.order_id=(receipt->>'id')::uuid and h.kind='device' and h.item_id=s.device_id
  join public.devices d on d.id=s.device_id
  cross join lateral (
    select * from shop_private.care_prices r
    where r.device_id=s.device_id and r.kind=s.kind
    order by r.revision desc limit 1
  ) c
  where s.copies=1 and c.active and c.tier=s.tier and c.price=s.price
    and c.snapshot=shop_private.care_device(d);

  if jsonb_array_length(approved) is distinct from jsonb_array_length(picks) then
    raise exception 'Care quote changed' using errcode='MM005';
  end if;
  update public.client_orders set shop_care_requests=approved where id=(receipt->>'id')::uuid;
  if not found then raise exception 'Missing order' using errcode='MM005'; end if;
  return receipt;
end $$;

revoke all on function public.checkout_shop_care(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.checkout_shop_care(uuid,jsonb) to service_role;
