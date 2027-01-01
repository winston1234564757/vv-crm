-- Private Supabase Storage bucket for Life OS V2 attachments (photos, audio, PDFs).
-- Replaces storing raw base64 payloads inside PostgreSQL rows.
-- Path convention: {user_id}/{folder}/{filename}

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'life-media',
  'life-media',
  false,
  5242880,
  array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','application/pdf']
)
on conflict (id) do update
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','audio/webm','audio/mp4','application/pdf'];

drop policy if exists life_media_owner_select on storage.objects;
create policy life_media_owner_select on storage.objects
  for select to authenticated
  using (bucket_id = 'life-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists life_media_owner_insert on storage.objects;
create policy life_media_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'life-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists life_media_owner_update on storage.objects;
create policy life_media_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'life-media' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'life-media' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists life_media_owner_delete on storage.objects;
create policy life_media_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'life-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
