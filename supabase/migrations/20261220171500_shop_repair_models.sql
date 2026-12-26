-- Supplemental models shared by the repair calculator and Care. No public cost reads.
create table if not exists shop_private.repair_models (
  id uuid primary key default gen_random_uuid(),
  category text not null check(category in ('phone','tablet','laptop')),
  brand text not null check(length(btrim(brand)) between 1 and 50),
  label text not null check(length(btrim(label)) between 2 and 120),
  costs jsonb not null check(jsonb_typeof(costs)='object' and costs <> '{}'::jsonb),
  revision int not null default 1,
  actor uuid not null,
  updated_at timestamptz not null default now()
);
alter table shop_private.repair_models enable row level security;
revoke all on shop_private.repair_models from public,anon,authenticated;
create unique index if not exists repair_models_name on shop_private.repair_models
(category,lower(regexp_replace(label,'[[:space:]-]+','','g')));

create or replace function public.shop_repair_models() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(m) - 'actor' - 'updated_at' order by label), '[]'::jsonb)
 from shop_private.repair_models m;
$$;
create or replace function public.save_shop_repair_model(
 p_actor uuid,p_id uuid,p_revision int,p_category text,p_brand text,p_label text,p_costs jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not exists (select 1 from public.profiles where id=p_actor and role='owner') then
   raise exception 'owner only' using errcode='42501';
 end if;
 if p_costs is null or jsonb_typeof(p_costs)<>'object' or p_costs='{}'::jsonb or exists (
   select from jsonb_each(p_costs) c where
   c.key !~ '^(display|battery)_(standard|optimal|original)$'
   or (p_category='laptop' and c.key like 'display%')
   or jsonb_typeof(c.value)<>'number' or c.value::text !~ '^[1-9][0-9]{0,6}$'
 ) then raise exception 'invalid costs' using errcode='22023'; end if;
 if p_id is null and p_revision=0 then
   insert into shop_private.repair_models(category,brand,label,costs,actor)
   values(p_category,btrim(p_brand),btrim(p_label),p_costs,p_actor) returning id into result;
 else
   update shop_private.repair_models set costs=p_costs, revision=revision+1,actor=p_actor,updated_at=now()
   where id=p_id and revision=p_revision and category=p_category and brand=p_brand and label=p_label
   returning id into result;
   if result is null then raise exception 'stale model' using errcode='MM004'; end if;
 end if;
 return result;
end;
$$;
revoke all on function public.shop_repair_models(), public.save_shop_repair_model(uuid,uuid,int,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.shop_repair_models(), public.save_shop_repair_model(uuid,uuid,int,text,text,text,jsonb) to service_role;
