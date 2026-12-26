-- Only server routes with a validated session or staff role read this private bucket.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('shop_intake','shop_intake',false,8388608,array['image/webp'])
on conflict (id) do update set public=false,file_size_limit=8388608,allowed_mime_types=array['image/webp'];
drop policy if exists shop_intake_server_only on storage.objects;
create policy shop_intake_server_only on storage.objects as restrictive for all to anon, authenticated
using (bucket_id <> 'shop_intake') with check (bucket_id <> 'shop_intake');
