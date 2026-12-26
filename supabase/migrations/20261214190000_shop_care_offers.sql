-- Run after shop_checkout_holds. Server-only history, one revision per device and coverage.
create table if not exists shop_private.care_prices (
  device_id uuid not null,
  kind text not null check(kind in ('display','battery')),
  revision integer not null check(revision>0),
  snapshot jsonb not null,
  model_id text not null check(length(btrim(model_id)) between 1 and 100),
  model_label text not null check(length(btrim(model_label)) between 1 and 200),
  tier text not null check(tier in ('standard','optimal','original')),
  price integer not null check(price>0),
  active boolean not null,
  actor uuid not null,
  changed_at timestamptz not null default now(),
  primary key(device_id,kind,revision)
);
alter table shop_private.care_prices enable row level security;
revoke all on shop_private.care_prices from public,anon,authenticated;

create or replace function shop_private.care_device(d public.devices)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',d.id,'type',d.type,'brand',d.brand,'model',d.model,
    'storage',d.storage,'color',d.color,'price',d.price)
$$;
revoke all on function shop_private.care_device(public.devices) from public,anon,authenticated;

create or replace function public.set_shop_care_price(
 p_actor uuid,p_device uuid,p_kind text,p_revision integer,p_offer jsonb
) returns integer language plpgsql security definer set search_path='' as $$
declare
 d public.devices%rowtype;
 prior shop_private.care_prices%rowtype;
 next_rev integer;
begin
 if not exists(select 1 from public.profiles where id=p_actor and role='owner') then
   raise exception 'owner only' using errcode='42501';
 end if;
 select * into strict d from public.devices where id=p_device for update;
 select * into prior from shop_private.care_prices where device_id=p_device and kind=p_kind
   order by revision desc limit 1;
 if p_revision is distinct from coalesce(prior.revision,0) then
   raise exception 'stale' using errcode='MM004';
 end if;
 next_rev:=p_revision+1;
 if p_offer is null then
   if prior.active is not true then raise exception 'not active'; end if;
   insert into shop_private.care_prices(device_id,kind,revision,snapshot,model_id,model_label,tier,price,active,actor)
   values (d.id,p_kind,next_rev,prior.snapshot,prior.model_id,prior.model_label,prior.tier,prior.price,false,p_actor);
 else
   if d.status is distinct from 'in_stock' or d.is_visible is not true or coalesce(d.price,0)<=0
       or (p_offer->'device') is distinct from shop_private.care_device(d)
       or p_offer->>'category' is distinct from d.type::text
       or d.type::text not in ('phone','tablet','laptop') or (d.type::text='laptop' and p_kind='display')
       or exists(select 1 from shop_private.holds where kind='device' and item_id=d.id)
   then raise exception 'stale device' using errcode='MM004'; end if;
   insert into shop_private.care_prices(device_id,kind,revision,snapshot,model_id,model_label,tier,price,active,actor)
   values (d.id,p_kind,next_rev,shop_private.care_device(d),p_offer->>'model_id',p_offer->>'model_label',
     p_offer->>'tier',(p_offer->>'price')::integer,true,p_actor);
 end if;
 return next_rev;
end $$;

create or replace function public.shop_care_prices(p_device uuid, p_history boolean default false)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
     'device_id',c.device_id,'kind',c.kind,'revision',c.revision,'tier',c.tier,
     'price',c.price,'model_id',c.model_id,'model_label',c.model_label,
     'active',c.active,'changed_at',c.changed_at,
     'current',coalesce(c.snapshot=shop_private.care_device(d) and d.status='in_stock'
       and d.is_visible and c.rn=1 and not exists(select 1 from shop_private.holds h where h.item_id=d.id and h.kind='device'),false)
   ) order by c.changed_at desc,c.revision desc),'[]'::jsonb)
  from (select a.*,row_number() over(partition by device_id,kind order by revision desc) as rn
        from shop_private.care_prices a where p_device is null or device_id=p_device) c
  join public.devices d on d.id=c.device_id
  where c.rn=1 or (p_device is not null and p_history);
$$;
revoke all on function public.set_shop_care_price(uuid,uuid,text,integer,jsonb) from public,anon,authenticated;
revoke all on function public.shop_care_prices(uuid,boolean) from public,anon,authenticated;
grant execute on function public.set_shop_care_price(uuid,uuid,text,integer,jsonb) to service_role;
grant execute on function public.shop_care_prices(uuid,boolean) to service_role;
