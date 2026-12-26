-- Repair intake has no payable amount until the workshop and customer agree.
-- A request key is private and never exposed by the public tracker.
create schema if not exists shop_private;
revoke all on schema shop_private from public,anon,authenticated,service_role;
alter table public.repairs
  add column if not exists site_booking jsonb check (jsonb_typeof(site_booking) = 'object');
create table if not exists shop_private.repair_requests (
  request_id uuid primary key, fingerprint bytea not null,
  repair_id uuid unique references public.repairs(id) on delete set null,
  result jsonb, created_at timestamptz not null default now()
);
revoke all on shop_private.repair_requests from public,anon,authenticated,service_role;

create or replace function public.book_shop_repair(p_request_id uuid,p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  digest bytea := sha256(convert_to(p_input::text, 'UTF8'));
  prior shop_private.repair_requests%rowtype;
  customer uuid;
  order_uuid uuid;
  order_number text;
  repair_uuid uuid;
  tracker text;
  receipt text;
  line text;
  service_uuid uuid := (p_input->>'service_id')::uuid;
  request_lines jsonb := p_input->'works';
  handover text := p_input->>'delivery_method';
  response jsonb;
begin
  if coalesce(p_input->>'phone_key','') !~ '^[0-9]{9}$' or
    coalesce(handover,'') not in ('pickup','nova_poshta') or
    (handover = 'nova_poshta' and nullif(btrim(p_input->>'delivery_address'),'') is null) or
    coalesce(length(btrim(p_input->>'device_model')),0) < 2 then
    raise exception 'Перевірте модель, контакти й спосіб передачі';
  end if;
  insert into shop_private.repair_requests(request_id,fingerprint) values (p_request_id,digest)
    on conflict(request_id) do nothing;
  if not found then
    select * into strict prior from shop_private.repair_requests where request_id=p_request_id;
    if prior.repair_id is null or prior.fingerprint is distinct from digest then
      raise exception 'Запит уже використано. Перевірте ваш запис';
    end if;
    return prior.result || '{"replayed":true}'::jsonb;
  end if;
  if service_uuid is not null then
    select name into line from public.services where id=service_uuid and is_visible and status='active' for share;
    if not found then raise exception 'Послуга вже недоступна. Оберіть іншу або зверніться до майстра'; end if;
    request_lines := jsonb_build_array(line);
  end if;
  if jsonb_typeof(request_lines) is distinct from 'array' or jsonb_array_length(request_lines) not between 1 and 12 then
    raise exception 'Перевірте перелік робіт';
  end if;
  select id into customer from public.customers
    where right(regexp_replace(phone,'\D','','g'),9) = p_input->>'phone_key' order by created_at limit 1;
  if customer is null then
    insert into public.customers(name,phone,source)
      values(p_input->>'customer_name',p_input->>'customer_phone','online')
      on conflict(phone) do nothing returning id into customer;
    if customer is null then
      select id into strict customer from public.customers where phone=p_input->>'customer_phone';
    end if;
  end if;
  insert into public.client_orders(customer_id,agreed_price,subtotal_amount,bundle_discount_amount,
    discount_amount,deposit,notes,source,delivery_method,delivery_address,preferred_messenger,messenger_contact)
    values(customer,0,0,0,0,0,p_input->>'summary','storefront',handover,
      case when handover='nova_poshta' then p_input->>'delivery_address' end,
      p_input->>'preferred_messenger',p_input->>'messenger_contact')
    returning id,order_no into order_uuid,order_number;
  for line in select jsonb_array_elements_text(request_lines) loop
    insert into public.client_order_items(order_id,item_type,item_name,unit_price,quantity,service_id)
      values(order_uuid,'service',line,0,1,service_uuid);
  end loop;
  insert into public.repairs(customer_id,device_name,issue,notes,price,source,status,is_warranty,client_order_id,site_booking)
    values(customer,p_input->>'device_model',array_to_string(array(select jsonb_array_elements_text(request_lines)),', '),
      'Запис із сайту #' || order_number || chr(10) || (p_input->>'summary'),0,'site_booking','received',false,
      order_uuid,jsonb_build_object('quote',p_input->'quote','visit',case when handover='pickup' then p_input->>'visit' end,
        'photos',p_input->'photos','handover',handover,'works',request_lines))
    returning id,public_token,tracking_token into repair_uuid,tracker,receipt;
  response := jsonb_build_object('id',order_uuid,'order_no',coalesce(receipt,order_number),
    'crm_order_no',order_number,'public_token',tracker,'total',0,'works',request_lines);
  update shop_private.repair_requests set repair_id=repair_uuid,result=response where request_id=p_request_id;
  return response;
end $$;

revoke all on function public.book_shop_repair(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.book_shop_repair(uuid,jsonb) to service_role;
