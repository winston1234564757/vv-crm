-- Migration: Add attach_part_to_device RPC
CREATE OR REPLACE FUNCTION public.attach_part_to_device(
  p_device_id uuid,
  p_part_id uuid,
  p_quantity integer,
  p_user_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_device public.devices%rowtype;
  v_part public.parts%rowtype;
  v_new_part jsonb;
  v_total_cost integer;
BEGIN
  IF p_quantity <= 0 THEN RAISE EXCEPTION 'Кількість має бути більше 0'; END IF;

  SELECT * INTO v_device FROM public.devices WHERE id = p_device_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Техніку не знайдено'; END IF;
  
  IF v_device.status = 'sold' THEN RAISE EXCEPTION 'Неможливо встановити деталь на продану техніку'; END IF;

  SELECT * INTO v_part FROM public.parts WHERE id = p_part_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Деталь не знайдено'; END IF;
  
  IF v_part.stock < p_quantity THEN 
    RAISE EXCEPTION 'Недостатньо деталей на складі: потрібно %, в наявності %', p_quantity, v_part.stock; 
  END IF;

  v_total_cost := v_part.cost_price * p_quantity;

  -- 1. Списуємо зі складу
  UPDATE public.parts SET stock = stock - p_quantity WHERE id = p_part_id;

  -- 2. Логуємо рух інвентарю
  INSERT INTO public.inventory_movements (
    item_type, item_id, quantity_change, reason, unit_cost, reference_id, created_by, note
  ) VALUES (
    'part', p_part_id, -p_quantity, 'repair', v_part.cost_price, p_device_id, p_user_id, 
    'Встановлено на пристрій: ' || COALESCE(v_device.brand || ' ' || v_device.model, v_device.id::text)
  );

  -- 3. Готуємо jsonb для деталі
  v_new_part := jsonb_build_object(
    'name', v_part.name || CASE WHEN p_quantity > 1 THEN ' (' || p_quantity || ' шт.)' ELSE '' END,
    'cost', v_total_cost,
    'origin', 'inventory',
    'part_id', p_part_id
  );

  -- 4. Оновлюємо техніку
  UPDATE public.devices 
  SET 
    cost_price = COALESCE(cost_price, 0) + v_total_cost,
    repair_parts_replaced = COALESCE(repair_parts_replaced, '[]'::jsonb) || v_new_part,
    updated_at = NOW()
  WHERE id = p_device_id;

END;
$function$;
