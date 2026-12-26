-- Nullable for existing inventory. Only the editor writes public observations.
alter table public.devices add column if not exists public_condition jsonb;
comment on column public.devices.public_condition is 'Public condition findings with links to device gallery photos only. No internal notes.';

do $migration$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.devices'::regclass
                 and conname = 'devices_public_condition_shape') then
    alter table public.devices add constraint devices_public_condition_shape check (
      case when public_condition is null then true
           when jsonb_typeof(public_condition) = 'array' then
             jsonb_array_length(public_condition) <= 12 and octet_length(public_condition::text) <= 131072
           else false end
    ) not valid;
  end if;
end $migration$;
alter table public.devices validate constraint devices_public_condition_shape;

-- The original RPC stays available for old clients. An inspection failure
-- rolls back the purchase and stock operations in the same transaction.
create or replace function public.register_inspected_device_purchase(
  p_public_condition jsonb,
  p_type                  text,
  p_brand                 text,
  p_model                 text,
  p_imei                  text,
  p_price                 int,
  p_cost_price            int,
  p_ram                   text,
  p_storage               text,
  p_color                 text,
  p_battery_health        int,
  p_screen_size           text,
  p_cpu                   text,
  p_gpu                   text,
  p_needs_repair          boolean,
  p_repair_node           text,
  p_repair_cost           int,
  p_repair_np_ttn         text,
  p_repair_status         text,
  p_repair_parts_replaced jsonb,
  p_description           text,
  p_is_visible            boolean,
  p_source                text,
  p_source_reference      text,
  p_purchased_from        text,
  p_condition_grade       text,
  p_condition_description text,
  p_original_box          boolean,
  p_accessories_included  text,
  p_serial_number         text,
  p_warehouse_location    text,
  p_photo_urls            text[],
  p_safe_id               uuid,
  p_user_id               uuid,
  p_payment_method        text DEFAULT 'cash',
  p_source_type           text DEFAULT 'safe',
  p_source_id             uuid DEFAULT NULL
) returns uuid language plpgsql security invoker set search_path = '' as $body$
declare
  device_id uuid;
begin
  if auth.uid() is null or p_user_id is distinct from auth.uid() then
    raise exception 'Purchase requires the current user';
  end if;
  device_id := public.register_device_purchase(
    p_type, p_brand, p_model, p_imei, p_price, p_cost_price,
    p_ram, p_storage, p_color, p_battery_health, p_screen_size, p_cpu,
    p_gpu, p_needs_repair, p_repair_node, p_repair_cost, p_repair_np_ttn, p_repair_status,
    p_repair_parts_replaced, p_description, p_is_visible, p_source, p_source_reference, p_purchased_from,
    p_condition_grade, p_condition_description, p_original_box, p_accessories_included, p_serial_number, p_warehouse_location,
    p_photo_urls, p_safe_id, p_user_id, p_payment_method, p_source_type, p_source_id
  );
  update public.devices set public_condition = p_public_condition where id = device_id;
  if not found then raise exception 'Could not save device inspection'; end if;
  return device_id;
end $body$;
revoke all on function public.register_inspected_device_purchase from public, anon;
grant execute on function public.register_inspected_device_purchase to authenticated;
notify pgrst, 'reload schema';
