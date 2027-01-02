-- B06. Standalone receipts only. No conversion of earlier purchases or debt.
set local lock_timeout = '4s';

create table public.crm_inventory_receipts (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  actor_id uuid not null references public.profiles(id),
  kind text not null check (kind in ('device','part','debt')),
  device_id uuid references public.devices(id),
  part_id uuid references public.parts(id),
  quantity integer not null check (quantity > 0),
  amount integer not null check (amount >= 0),
  mode text not null check (mode in ('safe','deferred','outside','recorded','free')),
  safe_id uuid references public.safes(id),
  method text check (method in ('cash','cashless')),
  due date,
  note text,
  transaction_id uuid references public.transactions(id),
  movement_id uuid unique references public.inventory_movements(id),
  created_at timestamptz not null default now(),
  check (num_nonnulls(device_id,part_id)=1 and (kind='device')=(device_id is not null)),
  check ((kind='debt')=(movement_id is null)),
  check ((mode in ('safe','recorded'))=(transaction_id is not null)),
  check ((mode='safe')=(safe_id is not null) and (mode='safe')=(method is not null)),
  check ((mode='outside')=(note is not null) and (mode='deferred')=(due is not null)),
  check ((mode='free')=(amount=0))
);
create index crm_receipt_device on public.crm_inventory_receipts(device_id);
create index crm_receipt_part on public.crm_inventory_receipts(part_id);
create index crm_receipt_tx on public.crm_inventory_receipts(transaction_id);
alter table public.crm_inventory_receipts enable row level security;
revoke all on public.crm_inventory_receipts from public,anon,authenticated,service_role;
grant select on public.crm_inventory_receipts to service_role;

create function public.post_crm_inventory_receipt(
  p_actor uuid, p_request uuid, p_kind text, p_item uuid, p_quantity integer,
  p_amount integer, p_mode text, p_safe uuid, p_method text, p_due date, p_note text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  prev public.crm_inventory_receipts%rowtype;
  part public.parts%rowtype;
  device public.devices%rowtype;
  receipt uuid := gen_random_uuid();
  v_type text := case when p_kind='device' then 'device' else 'part' end;
  label text;
  cost integer;
  prior integer;
  tx uuid;
  movement uuid;
  bb integer;
  ba integer;
begin
  if not exists(select 1 from public.profiles where id=p_actor and role in ('owner','manager')) then
    raise exception 'Недостатньо прав для приймання або оплати';
  end if;
  if num_nulls(p_request,p_kind,p_item,p_quantity,p_amount,p_mode)>0
    or p_kind not in ('device','part','debt') or p_quantity<=0 or p_amount<0
    or (p_kind<>'part' and p_quantity<>1)
    or p_mode not in ('safe','outside','recorded','deferred','free')
    or (p_mode='free')<>(p_amount=0)
    or (p_kind='debt' and p_mode<>'safe')
    or (p_mode='deferred' and p_kind<>'part')
    or (p_mode='deferred')<>(p_due is not null)
    or (p_mode='outside')<>(p_note is not null)
    or (p_note is not null and (length(p_note)>500 or p_note !~ '[^[:space:]]'))
    or (p_mode='safe')<>(p_safe is not null) or (p_mode='safe')<>(p_method is not null)
    or p_method not in ('cash','cashless') then
    raise exception 'Перевірте кількість, суму й умови оплати';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request::text,606));
  select * into prev from public.crm_inventory_receipts where request_id=p_request;
  if found then
    if row(prev.actor_id,prev.kind,coalesce(prev.device_id,prev.part_id),prev.quantity,prev.amount,
           prev.mode,prev.safe_id,prev.method,prev.due,prev.note)
       is distinct from row(p_actor,p_kind,p_item,p_quantity,p_amount,p_mode,p_safe,p_method,p_due,p_note) then
      raise exception 'Іншу операцію вже проведено. Оновіть сторінку';
    end if;
    return prev.id;
  end if;

  if p_kind='device' then
    select * into device from public.devices where id=p_item for update;
    if not found or device.status is distinct from 'transit' then
      raise exception 'Пристрій більше не в дорозі. Оновіть сторінку';
    end if;
    cost := device.cost_price;
    label := concat_ws(' ',device.brand,device.model);
  else
    select * into part from public.parts where id=p_item for update;
    if not found then raise exception 'Деталь не знайдено'; end if;
    if p_kind='debt' then
      if part.status is distinct from 'in_stock' or part.payment_status is distinct from 'deferred'
        or part.debt_amount is distinct from p_amount then
        raise exception 'Борг змінився або вже сплачений. Оновіть сторінку';
      end if;
    elsif part.status is distinct from 'transit' or part.debt_amount is distinct from 0
      or part.payment_status is distinct from 'paid' or part.paid_at is not null or part.paid_from_safe_id is not null then
      raise exception 'Перевірте статус деталі та попередню оплату';
    end if;
    cost := part.cost_price;
    label := part.name;
  end if;
  if p_kind<>'debt' and cost::bigint*p_quantity is distinct from p_amount::bigint then
    raise exception 'Собівартість змінилася. Оновіть сторінку та перевірте суму';
  end if;
  if coalesce(device.purchase_id,part.purchase_id) is not null or
    (p_kind<>'debt' and exists (
      select 1 from public.purchase_items i join public.purchases p on p.id=i.purchase_id
      where i.item_id=p_item and i.item_type=v_type and p.status='pending'
    )) then
    raise exception 'Прийміть всю поставку в розділі «Закупівлі»';
  end if;

  -- A transit flag alone says nothing about prior payment. Only re-use a single
  -- matching purchase, never an adjustment, partial payment or conflicting row.
  select count(*),(array_agg(t.id))[1] into prior,tx from public.transactions t
    where t.reference_id=p_item and t.reference_type in ('inventory',v_type);
  if p_mode='recorded' then
    if prior<>1 or not exists(select 1 from public.transactions t where t.id=tx
       and t.from_type in ('safe','cash_register') and t.to_type in ('external','supplier')
       and t.amount=p_amount) then
      raise exception 'Немає однозначної оплати на цю суму. Звірте журнал';
    end if;
  elsif prior<>0 then
    raise exception 'Вже є рух коштів. Перевірте журнал та оберіть «Оплачено в CRM» для підтвердженої закупівлі';
  end if;

  if p_mode='safe' and p_kind='device' and exists(
    select 1 from public.crm_inventory_receipts where device_id=p_item and mode='outside'
  ) then
    raise exception 'За пристрій уже платили поза CRM. Перевірте попереднє приймання';
  end if;
  if p_mode='safe' then
    select o_balance_before,o_balance_after into strict bb,ba
      from public.safe_apply(p_safe,-p_amount,p_method);
    insert into public.transactions(amount,from_type,from_id,to_type,reference_type,reference_id,
      description,created_by,payment_method,from_balance_before,from_balance_after)
    values(p_amount,'safe',p_safe,'external',v_type,p_item,
      case when p_kind='debt' then 'Погашення боргу за деталь · ' else 'Приймання на склад · ' end || label,
      p_actor,p_method,bb,ba) returning id into tx;
  end if;

  if p_kind='device' then
    update public.devices set status='in_stock',updated_at=now() where id=p_item;
  elsif p_kind='debt' then
    update public.parts set payment_status='paid',debt_amount=0,paid_from_safe_id=p_safe,paid_at=now(),
      updated_at=now() where id=p_item;
  else
    update public.parts set status='in_stock',stock=stock+p_quantity,
      payment_status=case when p_mode='deferred' then 'deferred' else 'paid' end,
      debt_amount=case when p_mode='deferred' then p_amount else 0 end,
      payment_due_date=p_due,paid_from_safe_id=p_safe,
      paid_at=case when p_mode='safe' then now() end,updated_at=now() where id=p_item;
  end if;
  if not found then raise exception 'Склад не оновлено'; end if;
  if p_kind<>'debt' then
    insert into public.inventory_movements(item_type,item_id,quantity_change,reason,reference_id,created_by,unit_cost,note)
      values(v_type,p_item,p_quantity,'purchase',receipt,p_actor,cost,'Приймання з дороги')
      returning id into movement;
  end if;
  insert into public.crm_inventory_receipts(id,request_id,actor_id,kind,device_id,part_id,quantity,
    amount,mode,safe_id,method,due,note,transaction_id,movement_id)
    values(receipt,p_request,p_actor,p_kind,device.id,part.id,p_quantity,p_amount,p_mode,p_safe,
      p_method,p_due,p_note,tx,movement);
  return receipt;
end $$;
revoke all on function public.post_crm_inventory_receipt(uuid,uuid,text,uuid,integer,integer,text,uuid,text,date,text)
  from public,anon,authenticated;
grant execute on function public.post_crm_inventory_receipt(uuid,uuid,text,uuid,integer,integer,text,uuid,text,date,text)
  to service_role;
