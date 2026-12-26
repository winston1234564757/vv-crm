-- Apply after the shop holds and the structured assessment migrations.
-- A draft lives on its request until receipt. It cannot be paid as a normal invoice.
alter table public.trade_in_requests
  add column if not exists review_version integer not null default 0,
  add column if not exists review_history jsonb not null default '[]'::jsonb,
  add column if not exists draft_id uuid unique,
  add column if not exists purchase_id uuid unique references public.purchases(id) on delete restrict;
-- Staff read through the existing RLS policy. Mutations go through the versioned operation.
revoke insert, update, delete on public.trade_in_requests from public, anon, authenticated;

create or replace function public.review_shop_trade(p_id uuid, p_version integer, p_input jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  actor_name text;
  r public.trade_in_requests%rowtype;
  previous jsonb;
  item public.devices%rowtype;
  action text := p_input->>'action';
  operation text;
  estimate integer;
  amount integer;
  reason text;
  target uuid;
  price integer;
  label text;
  bonus integer;
  balance integer;
  channel text;
  agreement text;
  event jsonb;
  purchase uuid;
  incoming uuid;
  category text;
  brand text;
  model text;
begin
  select full_name into actor_name from public.profiles where id=actor and role in ('owner','manager');
  if not found then raise exception 'Недостатньо прав' using errcode='42501'; end if;
  select * into strict r from public.trade_in_requests where id=p_id for update;
  previous := r.review_history->-1;
  if action='approve' and r.draft_id is not null and p_version=r.review_version-1
    and previous->>'action'='approve' and previous->>'channel'=p_input->>'channel' then
    return to_jsonb(r);
  end if;
  if action='receive' and r.purchase_id is not null and p_input->>'draft_id'=r.draft_id::text then
    return to_jsonb(r);
  end if;
  if p_version is distinct from r.review_version then
    raise exception 'Заявку вже змінили. Оновіть сторінку та звірте оцінку.';
  end if;
  if r.purchase_id is not null then raise exception 'Пристрій уже оприбутковано'; end if;
  if action='save' then
    if r.draft_id is not null then raise exception 'Спершу відкличте погодження'; end if;
    operation := coalesce(r.operation, p_input->>'operation');
    if coalesce(operation,'') not in ('buyout','exchange') then raise exception 'Уточніть тип операції'; end if;
    r.status := p_input->>'status';
    if coalesce(r.status,'') not in ('new','reviewed','rejected','completed')
       or (r.status='completed' and (select status from public.trade_in_requests where id=p_id)<>'completed') then
      raise exception 'Завершення можливе лише після приймання';
    end if;
    estimate := (p_input->>'estimated_price')::integer;
    amount := (p_input->>'final_price')::integer;
    reason := nullif(btrim(p_input->>'reason'),'');
    bonus := coalesce((p_input->>'bonus')::integer,0);
    target := (p_input->>'target_id')::uuid;
    price := (p_input->>'target_price')::integer;
    r.manager_note := nullif(btrim(p_input->>'manager_note'),'');
    if estimate<0 or amount<0 or bonus<0 or length(reason)>500 or length(r.manager_note)>1000 then
      raise exception 'Перевірте суми та довжину пояснення';
    end if;
    if reason is null and (
      (estimate is distinct from r.estimated_price and r.estimated_price is not null)
      or (amount is distinct from (previous->>'final_price')::integer and previous->>'final_price' is not null)
      or (amount is not null and estimate is not null and amount<>estimate
          and (amount is distinct from (previous->>'final_price')::integer or estimate is distinct from r.estimated_price))
    ) then raise exception 'Поясніть зміну оцінки після огляду'; end if;
    if operation='buyout' and (target is not null or price is not null or bonus<>0) then
      raise exception 'Для викупу немає бонусу чи товару на заміну';
    end if;
    if target is null and (price is not null or bonus<>0) then raise exception 'Спочатку оберіть товар'; end if;
    r.estimated_price := estimate;
    r.operation := operation;
  elsif action in ('approve','withdraw','receive','difference') then
    amount := (previous->>'final_price')::integer;
    bonus := (previous->>'bonus')::integer;
    price := (previous->>'target_price')::integer;
    target := (previous->>'target_id')::uuid;
    label := previous->>'target_label';
    if action='approve' then
      channel := p_input->>'channel';
      if previous->>'action' is distinct from 'save' or r.status<>'reviewed' or r.draft_id is not null
        or amount is null or (r.operation='buyout' and amount=0) or coalesce(channel,'') not in ('phone','messenger','store')
        or (r.operation='exchange' and target is null) then
        raise exception 'Збережіть остаточну пропозицію та вкажіть канал погодження';
      end if;
      r.draft_id := gen_random_uuid();
    else
      if r.draft_id is null or r.draft_id is distinct from (p_input->>'draft_id')::uuid then
        raise exception 'Перевірте чернетку';
      end if;
      if action='difference' then
        channel := p_input->>'channel';
        agreement := nullif(btrim(p_input->>'agreement'),'');
        if previous->>'action' is distinct from 'approve' or r.operation is distinct from 'exchange'
          or target is null or coalesce(price-amount-bonus,0)>=0
          or (p_input->>'agreed_amount')::integer is distinct from amount+bonus-price
          or coalesce(channel,'') not in ('phone','messenger','store')
          or agreement is null or length(agreement)>500 then
          raise exception 'Перевірте суму різниці, домовленість та канал погодження';
        end if;
        -- Record the terms only. No payment, transaction, sale or stock movement.
      elsif action='withdraw' then
        reason := nullif(btrim(p_input->>'reason'),'');
        if reason is null or length(reason)>500 then raise exception 'Вкажіть причину відкликання'; end if;
        r.draft_id := null;
      else
        if r.operation is distinct from 'buyout' then raise exception 'Для обміну потрібен пов’язаний продаж'; end if;
        if amount is null or amount<=0 then raise exception 'Перевірте суму викупу'; end if;
        category := p_input->>'category';
        brand := btrim(p_input->>'brand');
        model := btrim(p_input->>'model');
        if coalesce(category,'') not in ('phone','tablet','laptop') or coalesce(length(brand),0) not between 1 and 60
          or coalesce(length(model),0) not between 1 and 120 or p_input->>'received' is distinct from 'true' then
          raise exception 'Підтвердьте отримання і перевірте категорію, бренд та модель';
        end if;
        insert into public.purchases(created_by,status,payment_type,received_at,total_amount,notes)
          values(actor,'received','on_receipt',now(),amount,'Викуп · '||brand||' '||model||' · заявка '||r.id)
          returning id into purchase;
        insert into public.devices(type,brand,model,storage,cost_price,price,is_visible,status,source,
          source_reference,purchase_id,repair_parts_replaced)
          values(category,brand,model,r.storage,amount,amount,false,'in_stock','buyout',r.id::text,purchase,'[]')
          returning id into incoming;
        insert into public.purchase_items(purchase_id,item_type,item_id,quantity,unit_price,total_price)
          values(purchase,'device',incoming,1,amount,amount);
        r.status := 'completed';
        r.purchase_id := purchase;
      end if;
    end if;
  else
    raise exception 'Невідома дія';
  end if;
  if target is not null and action in ('save','approve','difference') then
    select * into item from public.devices where id=target and status='in_stock' and trade_in_enabled and is_visible for share;
    if not found or exists(select 1 from shop_private.holds where kind='device' and item_id=target) then
      raise exception 'Товар для обміну недоступний. Оновіть сторінку та оберіть інший.';
    end if;
    if price is distinct from item.price or item.price is null or item.price<=0 then
      raise exception 'Ціна товару змінилася. Оновіть сторінку та погодьте новий розрахунок.';
    end if;
    label := concat_ws(' ',item.brand,item.model,item.storage,item.color);
    if action in ('approve','difference') and label is distinct from previous->>'target_label' then
      raise exception 'Дані товару змінилися. Збережіть пропозицію повторно.';
    end if;
  end if;
  balance := price - amount - bonus;
  event := jsonb_build_object(
    'action',action,'at',clock_timestamp(),'by',actor,'name',actor_name,'operation',r.operation,'status',r.status,
    'prior_estimate',(select estimated_price from public.trade_in_requests where id=p_id),
    'estimate',r.estimated_price,'final_price',amount,'reason',reason,'channel',channel,'agreement',agreement,
    'target_id',target,'target_price',price,'target_label',label,'bonus',bonus,'balance',balance,
    'draft_id',case when action='withdraw' then (previous->>'draft_id')::uuid else r.draft_id end,'purchase_id',purchase,'device_id',incoming
  );
  update public.trade_in_requests set status=r.status, operation=r.operation, estimated_price=r.estimated_price,
    manager_note=r.manager_note, draft_id=r.draft_id, purchase_id=r.purchase_id,
    review_version=r.review_version+1, review_history=r.review_history||jsonb_build_array(event)
    where id=p_id returning * into r;
  return to_jsonb(r);
end $$;
revoke all on function public.review_shop_trade(uuid,integer,jsonb) from public,anon,service_role;
grant execute on function public.review_shop_trade(uuid,integer,jsonb) to authenticated;

-- An overlapping second debit in pay_purchase_atomic must roll back with its account change.
create or replace function shop_private.protect_buyout_payment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists(select 1 from public.trade_in_requests where purchase_id=old.id)
    and (new.total_amount is distinct from old.total_amount or new.status not in ('received','paid')
      or old.status='paid') then
    raise exception 'Ця закупівля вже прийнята. Перевірте оплату.';
  end if;
  return new;
end $$;
drop trigger if exists protect_buyout_payment on public.purchases;
create trigger protect_buyout_payment before update of status,paid_at,total_amount on public.purchases
  for each row execute function shop_private.protect_buyout_payment();
