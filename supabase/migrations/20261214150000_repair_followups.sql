-- One customer-facing update per repair. No contact details or workshop notes.
create table if not exists public.repair_followups (
  repair_id uuid primary key references public.repairs(id) on delete cascade,
  revision integer not null check (revision > 0),
  next_contact_at timestamptz,
  waiting_part text check (length(waiting_part) between 1 and 100),
  approval_channel text check (approval_channel in ('phone','messenger')),
  approved_price numeric check (approved_price > 0),
  approved_at timestamptz,
  received_at timestamptz,
  updated_by uuid not null,
  updated_at timestamptz not null default now(),
  check (num_nonnulls(approval_channel, approved_price, approved_at) in (0,3))
);
alter table public.repair_followups enable row level security;
revoke all on public.repair_followups from public, anon, authenticated;
grant select on public.repair_followups to service_role;
create index if not exists repair_followups_due on public.repair_followups(next_contact_at)
  where next_contact_at is not null;

create or replace function public.save_repair_followup(
  p_id uuid, p_revision integer, p_status text, p_price numeric,
  p_contact text, p_part text, p_channel text, p_received boolean
) returns integer language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  r public.repairs%rowtype;
  prev public.repair_followups%rowtype;
  contact_time timestamptz;
  part text := nullif(trim(p_part),'');
  channel text := nullif(p_channel,'');
  checked_in timestamptz;
begin
  if not exists (select 1 from public.profiles where id=actor and role in ('owner','manager','technician')) then
    raise insufficient_privilege;
  end if;
  select * into r from public.repairs where id=p_id for update;
  if not found or r.status::text in ('cancelled','completed','handed_over') then
    raise exception 'closed';
  end if;
  select * into prev from public.repair_followups where repair_id=p_id;
  if p_revision is distinct from coalesce(prev.revision,0) or
     p_status is distinct from r.status::text or p_price is distinct from r.price then
    raise exception 'stale';
  end if;
  if nullif(p_contact,'') is not null then
    if p_contact !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}$' then raise exception 'date'; end if;
    contact_time := p_contact::timestamp at time zone 'Europe/Kyiv';
    if to_char(contact_time at time zone 'Europe/Kyiv','YYYY-MM-DD"T"HH24:MI') <> p_contact or
       (contact_time <= now() and contact_time is distinct from prev.next_contact_at) then raise exception 'date'; end if;
  end if;
  if part is not null and (r.status::text <> 'awaiting_parts' or length(part)>100 or part ~ '[[:cntrl:]]') then raise exception 'part'; end if;
  if channel is not null and (channel not in ('phone','messenger') or coalesce(r.price,0)<=0) then raise exception 'price'; end if;
  checked_in := prev.received_at;
  if p_received and r.source::text='site_booking' and r.status::text='received' then
    checked_in := coalesce(checked_in,now());
  end if;
  insert into public.repair_followups(repair_id,revision,next_contact_at,waiting_part,approval_channel,
    approved_price,approved_at,received_at,updated_by)
  values (p_id,p_revision+1,contact_time,part,channel,
    case when channel is not null then r.price end,
    case when channel=prev.approval_channel and prev.approved_price=r.price then prev.approved_at
         when channel is not null then now() end,checked_in,actor)
  on conflict (repair_id) do update set
    revision=excluded.revision, next_contact_at=excluded.next_contact_at,
    waiting_part=excluded.waiting_part, approval_channel=excluded.approval_channel,
    approved_price=excluded.approved_price, approved_at=excluded.approved_at,
    received_at=excluded.received_at, updated_by=actor, updated_at=now();
  return p_revision+1;
end;
$$;
revoke all on function public.save_repair_followup(uuid,integer,text,numeric,text,text,text,boolean) from public,anon,service_role;
grant execute on function public.save_repair_followup(uuid,integer,text,numeric,text,text,text,boolean) to authenticated;

-- Invalidate the previous agreement even if a later edit restores the old price.
create or replace function public.reset_repair_followup() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  price_changed boolean := old.price is distinct from new.price;
  closed boolean := new.status::text in ('cancelled','completed','handed_over');
begin
  update public.repair_followups set
    approval_channel = case when not price_changed then approval_channel end,
    approved_price = case when not price_changed then approved_price end,
    approved_at = case when not price_changed then approved_at end,
    waiting_part = case when new.status::text='awaiting_parts' then waiting_part end,
    next_contact_at = case when not closed then next_contact_at end,
    revision = revision + 1, updated_at=now()
  where repair_id=new.id;
  return new;
end;
$$;
revoke all on function public.reset_repair_followup() from public,anon,authenticated;
drop trigger if exists sync_repair_followup on public.repairs;
create trigger sync_repair_followup after update of price,status on public.repairs
  for each row when (old.price is distinct from new.price or old.status is distinct from new.status)
  execute function public.reset_repair_followup();
