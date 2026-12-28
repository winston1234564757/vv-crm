-- A verified payout is mirrored once. The source stays authoritative.
alter table public.life_transactions add column crm_payout_id uuid unique;
alter table public.transactions add column life_payout_recipient uuid references auth.users(id) on delete set null;
create index life_payout_recipient_idx on public.transactions(life_payout_recipient, created_at)
where life_payout_recipient is not null;

create function public.life_guard_payout_recipient() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.life_payout_recipient is not null then
      raise exception 'PAYOUT_RECIPIENT_REQUIRES_CONFIRMATION';
    elsif tg_op = 'UPDATE' and new.life_payout_recipient is distinct from old.life_payout_recipient then
      raise exception 'PAYOUT_RECIPIENT_REQUIRES_CONFIRMATION';
    end if;
  end if;
  return new;
end;
$$;
create trigger life_guard_payout_recipient before insert or update on public.transactions
for each row execute function public.life_guard_payout_recipient();

create policy life_mirror_insert_guard on public.life_transactions as restrictive
for insert to authenticated with check (crm_payout_id is null);
create policy life_mirror_update_guard on public.life_transactions as restrictive
for update to authenticated using (crm_payout_id is null) with check (crm_payout_id is null);
create policy life_mirror_delete_guard on public.life_transactions as restrictive
for delete to authenticated using (crm_payout_id is null);

create function public.life_confirm_crm_payout(
  source_id uuid, beneficiary_id uuid, destination_id uuid, income_category_id uuid
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  payout public.transactions%rowtype;
  received_on date;
  entry_id uuid;
begin
  select * into payout from public.transactions where id = source_id for update;
  received_on := (payout.created_at at time zone 'Europe/Kyiv')::date;
  if not found or received_on < date '2027-01-01' or payout.amount <= 0
    or payout.life_payout_recipient is distinct from beneficiary_id
    or payout.reference_type is distinct from 'distribution'
    or payout.from_type is distinct from 'cash_register'
    or payout.to_type is distinct from 'external'
    or coalesce(payout.description, '') not like 'Вилучення чистого прибутку%' then
    raise exception 'PAYOUT_NOT_ELIGIBLE';
  end if;

  perform 1 from public.life_accounts
    where id = destination_id and user_id = beneficiary_id
    and archived_at is null and deleted_at is null for share;
  if not found then raise exception 'PAYOUT_ACCOUNT_NOT_AVAILABLE'; end if;
  perform 1 from public.life_categories
    where id = income_category_id and user_id = beneficiary_id and kind = 'income'
    and not is_system and archived_at is null and deleted_at is null for share;
  if not found then raise exception 'PAYOUT_CATEGORY_NOT_AVAILABLE'; end if;

  insert into public.life_transactions
    (id, user_id, kind, amount_minor, account_id, category_id, occurred_on, note, crm_payout_id)
  values (gen_random_uuid(), beneficiary_id, 'income', round(payout.amount::numeric * 100)::bigint,
    destination_id, income_category_id, received_on, 'Виплата власнику · CRM', source_id)
  on conflict (crm_payout_id) do nothing
  returning id into entry_id;
  if not found then
    select id into entry_id from public.life_transactions where crm_payout_id = source_id
      and user_id = beneficiary_id and deleted_at is null
      and account_id = destination_id and category_id = income_category_id;
    if not found then raise exception 'PAYOUT_LINK_CONFLICT'; end if;
  end if;
  return entry_id;
end;
$$;
revoke all on function public.life_confirm_crm_payout(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.life_confirm_crm_payout(uuid,uuid,uuid,uuid) to service_role;

create function public.life_pending_crm_payouts(beneficiary_id uuid)
returns table (id uuid, date date, amount_minor bigint, method text)
language sql stable security definer set search_path = ''
as $$
  select payout.id, (payout.created_at at time zone 'Europe/Kyiv')::date,
    round(payout.amount::numeric * 100)::bigint, payout.payment_method::text
  from public.transactions as payout
  where payout.life_payout_recipient = beneficiary_id
    and payout.created_at >= (timestamp '2027-01-01' at time zone 'Europe/Kyiv')
    and payout.reference_type = 'distribution'
    and payout.from_type = 'cash_register'
    and payout.to_type = 'external'
    and payout.description like 'Вилучення чистого прибутку%'
    and payout.amount > 0
    and not exists (
      select 1 from public.life_transactions as entry where entry.crm_payout_id = payout.id
    )
  order by payout.created_at, payout.id
  limit 100
$$;
revoke all on function public.life_pending_crm_payouts(uuid) from public,anon,authenticated;
grant execute on function public.life_pending_crm_payouts(uuid) to service_role;

create function public.life_refresh_confirmed_crm_payout() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    update public.life_transactions set deleted_at = now(), updated_at = now()
    where crm_payout_id = old.id and deleted_at is null;
  elsif new.id <> old.id or new.life_payout_recipient is distinct from old.life_payout_recipient
    or new.reference_type is distinct from 'distribution'
    or new.from_type is distinct from 'cash_register' or new.to_type is distinct from 'external'
    or coalesce(new.description, '') not like 'Вилучення чистого прибутку%'
    or new.amount <= 0 or (new.created_at at time zone 'Europe/Kyiv')::date < date '2027-01-01' then
    update public.life_transactions set deleted_at = now(), updated_at = now()
    where crm_payout_id = old.id and deleted_at is null;
  else
    update public.life_transactions
    set amount_minor = round(new.amount::numeric * 100)::bigint,
      occurred_on = (new.created_at at time zone 'Europe/Kyiv')::date,
      updated_at = now()
    where crm_payout_id = old.id and deleted_at is null
      and (amount_minor, occurred_on) is distinct from (
        round(new.amount::numeric * 100)::bigint, (new.created_at at time zone 'Europe/Kyiv')::date
      );
  end if;
  return null;
end;
$$;
revoke all on function public.life_refresh_confirmed_crm_payout() from public,anon,authenticated;
create trigger life_refresh_confirmed_crm_payout
after update or delete on public.transactions
for each row execute function public.life_refresh_confirmed_crm_payout();
