-- ── Fix register_device_purchase function overload and enum types ───────────
-- 1. Drops duplicated jsonb vs text[] overloads
-- 2. Casts p_source and p_condition_grade to their respective PostgreSQL ENUMs (device_source, device_condition)
-- 3. Retains balance snapshot logic and parts stock deduction

DROP FUNCTION IF EXISTS public.register_device_purchase(
  text, text, text, text, integer, integer, text, text, text, integer, text, text,
  text, boolean, text, integer, text, text, jsonb, text, boolean, text, text, text,
  text, text, boolean, text, text, text, text[], uuid, uuid, text, text, uuid
);

DROP FUNCTION IF EXISTS public.register_device_purchase(
  text, text, text, text, integer, integer, text, text, text, integer, text, text,
  text, boolean, text, integer, text, text, jsonb, text, boolean, text, text, text,
  text, text, boolean, text, text, text, jsonb, uuid, uuid, text, text, uuid
);

CREATE OR REPLACE FUNCTION public.register_device_purchase(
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
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_device_id     uuid;
  v_description   text;
  v_src_type      text := COALESCE(NULLIF(p_source_type, ''), 'safe');
  v_src_id        uuid := COALESCE(p_source_id, p_safe_id);
  v_name          text;
  v_method        text;
  v_bb            integer;
  v_ba            integer;
  v_part_elem     jsonb;
  v_p_id          uuid;
  v_p_stock       integer;
  v_part_id_str   text;
  v_source_enum   public.device_source;
  v_cond_enum     public.device_condition;
BEGIN
  -- Safe enum conversions
  v_source_enum := COALESCE(NULLIF(p_source, '')::public.device_source, 'supplier'::public.device_source);
  v_cond_enum   := COALESCE(NULLIF(p_condition_grade, '')::public.device_condition, 'good'::public.device_condition);

  INSERT INTO public.devices (
    type, brand, model, imei, price, cost_price, ram, storage, color, battery_health,
    screen_size, cpu, gpu, needs_repair, repair_node, repair_cost, repair_np_ttn,
    repair_status, repair_parts_replaced, description, is_visible,
    source, source_reference, purchased_from, condition_grade, condition_description,
    original_box, accessories_included, serial_number, warehouse_location, photo_urls, status
  ) VALUES (
    p_type, p_brand, p_model, p_imei, p_price, p_cost_price, p_ram, p_storage, p_color, p_battery_health,
    p_screen_size, p_cpu, p_gpu, p_needs_repair, p_repair_node, p_repair_cost, p_repair_np_ttn,
    p_repair_status, p_repair_parts_replaced, p_description, p_is_visible,
    v_source_enum, p_source_reference, p_purchased_from,
    v_cond_enum, p_condition_description,
    p_original_box, p_accessories_included,
    p_serial_number, p_warehouse_location,
    COALESCE(p_photo_urls, '{}'::text[]), 'in_stock'
  ) RETURNING id INTO v_device_id;

  IF p_cost_price > 0 AND v_src_id IS NOT NULL THEN
    v_description := 'Закупівля техніки: ' || p_brand || ' ' || p_model;
    IF p_imei IS NOT NULL AND p_imei <> '' THEN
      v_description := v_description || ' (IMEI: ' || p_imei || ')';
    END IF;

    SELECT o_name, o_method, o_balance_before, o_balance_after
      INTO v_name, v_method, v_bb, v_ba
    FROM public.account_apply(v_src_type, v_src_id, -p_cost_price, p_payment_method);

    INSERT INTO public.transactions (
      amount, from_type, from_id, to_type, to_id,
      reference_type, reference_id, description, created_by, payment_method,
      from_balance_before, from_balance_after
    ) VALUES (
      p_cost_price, v_src_type, v_src_id, 'external', NULL,
      'inventory', v_device_id, v_description, p_user_id, v_method,
      v_bb, v_ba
    );
  END IF;

  -- Deduct inventory for any used repair parts
  IF p_repair_parts_replaced IS NOT NULL
     AND jsonb_typeof(p_repair_parts_replaced) = 'array'
     AND jsonb_array_length(p_repair_parts_replaced) > 0 THEN
    FOR v_part_elem IN SELECT * FROM jsonb_array_elements(p_repair_parts_replaced) LOOP
      v_part_id_str := v_part_elem->>'part_id';
      IF v_part_id_str IS NOT NULL AND v_part_id_str <> '' THEN
        v_p_id := v_part_id_str::uuid;
        SELECT stock INTO v_p_stock FROM public.parts WHERE id = v_p_id FOR UPDATE;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'Деталь не знайдено (ID: %)', v_p_id;
        END IF;
        IF v_p_stock < 1 THEN
          RAISE EXCEPTION 'Недостатньо запчастин на складі (ID: %)', v_p_id;
        END IF;
        UPDATE public.parts SET stock = stock - 1 WHERE id = v_p_id;
      END IF;
    END LOOP;
  END IF;

  RETURN v_device_id;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.register_device_purchase(
  text, text, text, text, integer, integer, text, text, text, integer, text, text,
  text, boolean, text, integer, text, text, jsonb, text, boolean, text, text, text,
  text, text, boolean, text, text, text, text[], uuid, uuid, text, text, uuid
) TO authenticated, service_role;
