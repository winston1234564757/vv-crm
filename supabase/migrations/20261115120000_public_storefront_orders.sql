-- Публічні замовлення з вітрини (/shop):
-- 1. Метадані замовлення (джерело, доставка, оплата, месенджер, промокод) у client_orders.
-- 2. Посилання на каталог (device_id / accessory_id / service_id) у client_order_items.
-- 3. Частковий індекс для швидкого відбору нових заявок з вітрини в адмінці.
-- 4. SECURITY DEFINER RPC create_public_storefront_order з авторитетними цінами та
--    перевіркою наявності на складі на боці БД (доступ лише для service_role).

ALTER TABLE public.client_orders
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'admin'
    CHECK (source = ANY (ARRAY['admin','storefront'])),
  ADD COLUMN IF NOT EXISTS delivery_method text NOT NULL DEFAULT 'pickup'
    CHECK (delivery_method = ANY (ARRAY['pickup','nova_poshta'])),
  ADD COLUMN IF NOT EXISTS delivery_address text,
  ADD COLUMN IF NOT EXISTS payment_note text,
  ADD COLUMN IF NOT EXISTS preferred_messenger text
    CHECK (preferred_messenger IS NULL OR preferred_messenger = ANY (ARRAY['telegram','viber','whatsapp','call'])),
  ADD COLUMN IF NOT EXISTS messenger_contact text,
  ADD COLUMN IF NOT EXISTS promo_code text;

ALTER TABLE public.client_order_items
  ADD COLUMN IF NOT EXISTS device_id uuid REFERENCES public.devices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS accessory_id uuid REFERENCES public.accessories(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_client_orders_storefront_new
  ON public.client_orders(created_at DESC)
  WHERE source = 'storefront' AND status = 'new';

CREATE OR REPLACE FUNCTION public.create_public_storefront_order(
  p_customer_name       text,
  p_customer_phone      text,
  p_phone_key           text,
  p_delivery_method     text,
  p_delivery_address    text,
  p_payment_note        text,
  p_preferred_messenger text,
  p_messenger_contact   text,
  p_promo_code          text,
  p_notes               text,
  p_items               jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_customer_name       text;
  v_customer_phone      text;
  v_phone_key           text;
  v_delivery_method     text;
  v_delivery_address    text;
  v_payment_note        text;
  v_preferred_messenger text;
  v_messenger_contact   text;
  v_promo_code          text;
  v_notes               text;
  v_customer_id         uuid;

  v_item                jsonb;
  v_item_type           text;
  v_item_id_raw         text;
  v_item_id             uuid;
  v_qty                 integer;
  v_unit_price          integer;
  v_item_name           text;
  v_device_id           uuid;
  v_accessory_id        uuid;
  v_service_id          uuid;

  v_seen_devices        uuid[] := ARRAY[]::uuid[];
  v_acc_qty_map         jsonb := '{}'::jsonb;
  v_prev_acc_qty        integer;

  v_dev_price           integer;
  v_dev_title           text;
  v_acc_name            text;
  v_acc_price           integer;
  v_acc_stock           integer;
  v_srv_name            text;
  v_srv_price           integer;

  v_resolved_items      jsonb := '[]'::jsonb;
  v_total               integer := 0;

  v_id                  uuid;
  v_no                  text;
  v_token               text;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Кошик порожній — додайте хоча б один товар';
  END IF;

  v_phone_key := btrim(COALESCE(p_phone_key, ''));
  IF length(v_phone_key) <> 9 OR v_phone_key !~ '^\d{9}$' THEN
    RAISE EXCEPTION 'Некоректний формат номера телефону';
  END IF;

  v_customer_name := NULLIF(btrim(COALESCE(p_customer_name, '')), '');
  IF v_customer_name IS NULL THEN
    RAISE EXCEPTION 'Вкажіть ім''я клієнта';
  END IF;

  v_customer_phone := NULLIF(btrim(COALESCE(p_customer_phone, '')), '');
  IF v_customer_phone IS NULL THEN
    RAISE EXCEPTION 'Вкажіть номер телефону';
  END IF;

  v_delivery_method := COALESCE(NULLIF(btrim(p_delivery_method), ''), 'pickup');
  IF v_delivery_method NOT IN ('pickup', 'nova_poshta') THEN
    RAISE EXCEPTION 'Некоректний спосіб доставки';
  END IF;

  v_delivery_address := NULLIF(btrim(COALESCE(p_delivery_address, '')), '');
  IF v_delivery_method = 'nova_poshta' AND v_delivery_address IS NULL THEN
    RAISE EXCEPTION 'Вкажіть місто та відділення або поштомат Нової Пошти';
  END IF;

  v_preferred_messenger := NULLIF(btrim(COALESCE(p_preferred_messenger, '')), '');
  IF v_preferred_messenger IS NOT NULL
     AND v_preferred_messenger NOT IN ('telegram', 'viber', 'whatsapp', 'call') THEN
    RAISE EXCEPTION 'Некоректний спосіб зв''язку';
  END IF;

  v_payment_note      := NULLIF(btrim(COALESCE(p_payment_note, '')), '');
  v_messenger_contact := NULLIF(btrim(COALESCE(p_messenger_contact, '')), '');
  v_promo_code        := NULLIF(btrim(COALESCE(p_promo_code, '')), '');
  v_notes             := NULLIF(btrim(COALESCE(p_notes, '')), '');

  -- 1. Пошук існуючого клієнта за останніми 9 цифрами номера або створення нового.
  SELECT id
    INTO v_customer_id
    FROM public.customers
   WHERE right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 9) = v_phone_key
   ORDER BY created_at ASC
   LIMIT 1;

  IF v_customer_id IS NULL THEN
    INSERT INTO public.customers (name, phone, source)
    VALUES (v_customer_name, v_customer_phone, 'online')
    ON CONFLICT (phone) DO NOTHING
    RETURNING id INTO v_customer_id;

    IF v_customer_id IS NULL THEN
      SELECT id
        INTO v_customer_id
        FROM public.customers
       WHERE phone = v_customer_phone
          OR right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 9) = v_phone_key
       ORDER BY created_at ASC
       LIMIT 1;
    END IF;
  END IF;

  IF v_customer_id IS NULL THEN
    RAISE EXCEPTION 'Не вдалося визначити профіль клієнта';
  END IF;

  -- 2. Перевірка кожної позиції проти каталогу та обчислення підсумку на боці БД.
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_item_type   := NULLIF(btrim(COALESCE(v_item->>'item_type', '')), '');
    v_item_id_raw := NULLIF(btrim(COALESCE(v_item->>'item_id', '')), '');

    IF v_item_id_raw IS NULL
       OR v_item_id_raw !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN
      RAISE EXCEPTION 'Некоректний ідентифікатор товару в замовленні';
    END IF;
    v_item_id := v_item_id_raw::uuid;

    BEGIN
      v_qty := COALESCE((v_item->>'quantity')::integer, 1);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Некоректна кількість товару';
    END;

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Кількість товару має бути більшою за 0';
    END IF;

    v_device_id    := NULL;
    v_accessory_id := NULL;
    v_service_id   := NULL;

    IF v_item_type = 'device' THEN
      IF v_qty <> 1 THEN
        RAISE EXCEPTION 'Кожен пристрій можна замовити лише в кількості 1 шт.';
      END IF;
      IF v_item_id = ANY(v_seen_devices) THEN
        RAISE EXCEPTION 'Один і той самий пристрій додано до замовлення двічі';
      END IF;

      SELECT
        price,
        NULLIF(
          concat_ws(
            ' ',
            NULLIF(btrim(brand), ''),
            NULLIF(btrim(model), ''),
            NULLIF(btrim(storage), ''),
            NULLIF(btrim(color), '')
          ),
          ''
        )
      INTO v_dev_price, v_dev_title
      FROM public.devices
      WHERE id = v_item_id
        AND is_visible = true
        AND status = 'in_stock'
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Обраний пристрій уже недоступний або проданий';
      END IF;

      v_seen_devices := array_append(v_seen_devices, v_item_id);
      v_device_id    := v_item_id;
      v_unit_price   := COALESCE(v_dev_price, 0);
      v_item_name    := COALESCE(v_dev_title, 'Пристрій');

    ELSIF v_item_type = 'accessory' THEN
      SELECT name, price, stock
        INTO v_acc_name, v_acc_price, v_acc_stock
        FROM public.accessories
       WHERE id = v_item_id
         AND is_visible = true
         AND status = 'active'
       FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Обраний аксесуар не знайдено або він недоступний';
      END IF;

      v_prev_acc_qty := COALESCE((v_acc_qty_map->>v_item_id_raw)::integer, 0);
      IF v_acc_stock < (v_prev_acc_qty + v_qty) THEN
        RAISE EXCEPTION 'Недостатньо на складі для "%": доступно % шт.', v_acc_name, GREATEST(v_acc_stock, 0);
      END IF;

      v_acc_qty_map  := jsonb_set(v_acc_qty_map, ARRAY[v_item_id_raw], to_jsonb(v_prev_acc_qty + v_qty));
      v_accessory_id := v_item_id;
      v_unit_price   := COALESCE(v_acc_price, 0);
      v_item_name    := v_acc_name;

    ELSIF v_item_type = 'service' THEN
      SELECT name, price
        INTO v_srv_name, v_srv_price
        FROM public.services
       WHERE id = v_item_id
         AND is_visible = true
         AND status = 'active';

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Обрану послугу не знайдено або вона недоступна';
      END IF;

      v_service_id := v_item_id;
      v_unit_price := COALESCE(v_srv_price, 0);
      v_item_name  := v_srv_name;

    ELSE
      RAISE EXCEPTION 'Непідтримуваний тип позиції для онлайн-замовлення: %', COALESCE(v_item_type, 'не вказано');
    END IF;

    v_total := v_total + (v_unit_price * v_qty);
    v_resolved_items := v_resolved_items || jsonb_build_array(
      jsonb_build_object(
        'item_type', v_item_type,
        'item_name', v_item_name,
        'unit_price', v_unit_price,
        'quantity', v_qty,
        'device_id', v_device_id,
        'accessory_id', v_accessory_id,
        'service_id', v_service_id
      )
    );
  END LOOP;

  -- 3. Створення заголовку замовлення та позицій.
  INSERT INTO public.client_orders (
    customer_id,
    agreed_price,
    deposit,
    notes,
    source,
    delivery_method,
    delivery_address,
    payment_note,
    preferred_messenger,
    messenger_contact,
    promo_code
  ) VALUES (
    v_customer_id,
    v_total,
    0,
    v_notes,
    'storefront',
    v_delivery_method,
    v_delivery_address,
    v_payment_note,
    v_preferred_messenger,
    v_messenger_contact,
    v_promo_code
  )
  RETURNING id, order_no, public_token INTO v_id, v_no, v_token;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_resolved_items)
  LOOP
    INSERT INTO public.client_order_items (
      order_id,
      item_type,
      item_name,
      unit_price,
      quantity,
      device_id,
      accessory_id,
      service_id
    ) VALUES (
      v_id,
      v_item->>'item_type',
      v_item->>'item_name',
      (v_item->>'unit_price')::integer,
      (v_item->>'quantity')::integer,
      NULLIF(v_item->>'device_id', '')::uuid,
      NULLIF(v_item->>'accessory_id', '')::uuid,
      NULLIF(v_item->>'service_id', '')::uuid
    );
  END LOOP;

  RETURN jsonb_build_object(
    'id', v_id,
    'order_no', v_no,
    'public_token', v_token,
    'total', v_total
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) TO service_role;
