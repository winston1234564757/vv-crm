-- Supply only the prepared, redacted story image. No original in public Storage.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('shop_reviews','shop_reviews',false,4194304,array['image/webp'])
on conflict(id) do update set public=false,file_size_limit=4194304,allowed_mime_types=array['image/webp'];
drop policy if exists shop_reviews_server_only on storage.objects;
create policy shop_reviews_server_only on storage.objects as restrictive for all to anon,authenticated
using (bucket_id <> 'shop_reviews') with check (bucket_id <> 'shop_reviews');

create table if not exists public.shop_review_stories(
  id uuid primary key,
  category text not null check(category in ('purchase','repair','trade')),
  alt text not null check(length(btrim(alt)) between 5 and 700),
  source text check(length(source)<=180),
  position int not null default 0 check(position between 0 and 9999),
  consent boolean not null default false,
  redacted boolean not null default false,
  visible boolean not null default false,
  version integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid not null,
  updated_at timestamptz not null default now(),
  updated_by uuid not null,
  revoked_at timestamptz,
  check(not visible or (consent and redacted and revoked_at is null))
);
alter table public.shop_review_stories enable row level security;
revoke all on public.shop_review_stories from public,anon,authenticated;
grant select,insert,update on public.shop_review_stories to service_role;
create index if not exists shop_visible_stories on public.shop_review_stories(position,created_at desc)
  where visible and consent and redacted and revoked_at is null;
