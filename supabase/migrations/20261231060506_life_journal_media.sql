-- Optional private attachment per journal entry. No objects or public links in the plan.
create table public.life_journal_media (
  user_id uuid not null references public.life_plans(user_id) on delete cascade,
  entry_id uuid not null,
  id uuid not null,
  mime text not null check (mime in ('image/jpeg','image/png','image/webp','audio/webm','audio/mp4','application/pdf')),
  payload text not null check (octet_length(payload) between 4 and 2097152),
  created_at timestamptz not null default now(),
  primary key(user_id,entry_id)
);
alter table public.life_journal_media enable row level security;
revoke all on public.life_journal_media from public, anon, authenticated;
grant select,insert,delete on public.life_journal_media to authenticated;
create policy journal_media_owner_read on public.life_journal_media for select to authenticated
  using (user_id=(select auth.uid()));
create policy journal_media_owner_insert on public.life_journal_media for insert to authenticated
  with check (user_id=(select auth.uid()));
create policy journal_media_owner_delete on public.life_journal_media for delete to authenticated
  using (user_id=(select auth.uid()));

create function public.life_media_require_parent() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
  perform 1 from public.life_plans p where p.user_id=new.user_id
    and ((p.body->'journal') @> jsonb_build_array(jsonb_build_object('id',new.entry_id::text))
      or (p.body->'projectLog') @> jsonb_build_array(jsonb_build_object('id',new.entry_id::text)))
    for share;
  if not found then raise exception 'Missing journal entry' using errcode='23503'; end if;
  return new;
end $$;
create trigger life_media_parent before insert on public.life_journal_media
  for each row execute function public.life_media_require_parent();

create function public.life_media_prune() returns trigger language plpgsql
security invoker set search_path='' as $$
begin
  delete from public.life_journal_media m where m.user_id=new.user_id
    and not ((coalesce(new.body->'journal','[]'::jsonb) || coalesce(new.body->'projectLog','[]'::jsonb))
      @> jsonb_build_array(jsonb_build_object('id',m.entry_id::text)));
  return new;
end $$;
create trigger life_media_cleanup after update of body on public.life_plans for each row
  when ((old.body->'journal') is distinct from (new.body->'journal')
    or (old.body->'projectLog') is distinct from (new.body->'projectLog'))
  execute function public.life_media_prune();
revoke execute on function public.life_media_prune(), public.life_media_require_parent() from public,anon,authenticated;
