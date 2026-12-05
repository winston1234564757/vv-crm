-- Атомарний розрахунок бандлів, промокодів і партнерських знижок у create_public_storefront_order
-- та синхронізація лічильника використань shop_promotions у process_pos_sale (без оверлоаду сигнатур).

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
  v_dev_type            text;
  v_acc_name            text;
  v_acc_price           integer;
  v_acc_stock           integer;
  v_acc_type            text;
  v_srv_name            text;
  v_srv_price           integer;

  v_resolved_items      jsonb := '[]'::jsonb;
  v_device_types        text[] := ARRAY[]::text[];
  v_acc_items           jsonb := '[]'::jsonb;
  v_acc_units           jsonb := '[]'::jsonb;
  v_acc_entry           jsonb;
  v_acc_unit_idx        integer := 0;
  v_device_count        integer := 0;
  v_cap_qty             integer := 0;
  v_i                   integer := 0;

  v_devices_subtotal    integer := 0;
  v_accessories_subtotal integer := 0;
  v_services_subtotal   integer := 0;
  v_subtotal            integer := 0;
  v_bundle_discount     integer := 0;
  v_subtotal_after_bundle integer := 0;
  v_promo_discount      integer := 0;
  v_eligible_amount     integer := 0;
  v_agreed_price        integer := 0;

  v_used_devices        integer[] := ARRAY[]::integer[];
  v_used_acc_units      integer[] := ARRAY[]::integer[];
  v_cand                record;

  v_partner_id          uuid := NULL;
  v_partner             record;
  v_promo               public.shop_promotions%ROWTYPE;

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
  v_promo_code        := NULLIF(UPPER(btrim(COALESCE(p_promo_code, ''))), '');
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

  -- 2. Перевірка кожної позиції проти каталогу та обчислення підсумків по категоріях.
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
        NULLIF(btrim(COALESCE(type, '')), ''),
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
      INTO v_dev_price, v_dev_type, v_dev_title
      FROM public.devices
      WHERE id = v_item_id
        AND is_visible = true
        AND status = 'in_stock'
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Обраний пристрій уже недоступний або проданий';
      END IF;

      v_seen_devices     := array_append(v_seen_devices, v_item_id);
      v_device_id        := v_item_id;
      v_unit_price       := GREATEST(0, COALESCE(v_dev_price, 0));
      v_item_name        := COALESCE(v_dev_title, 'Пристрій');
      v_devices_subtotal := v_devices_subtotal + (v_unit_price * v_qty);
      v_device_types     := array_append(v_device_types, v_dev_type);

    ELSIF v_item_type = 'accessory' THEN
      SELECT name, price, stock, NULLIF(btrim(COALESCE(type, '')), '')
        INTO v_acc_name, v_acc_price, v_acc_stock, v_acc_type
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

      v_acc_qty_map          := jsonb_set(v_acc_qty_map, ARRAY[v_item_id_raw], to_jsonb(v_prev_acc_qty + v_qty));
      v_accessory_id         := v_item_id;
      v_unit_price           := GREATEST(0, COALESCE(v_acc_price, 0));
      v_item_name            := v_acc_name;
      v_accessories_subtotal := v_accessories_subtotal + (v_unit_price * v_qty);

      IF v_acc_type IS NOT NULL AND v_unit_price > 0 THEN
        v_acc_items := v_acc_items || jsonb_build_array(
          jsonb_build_object(
            'type', v_acc_type,
            'price', v_unit_price,
            'qty', v_qty
          )
        );
      END IF;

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

      v_service_id        := v_item_id;
      v_unit_price        := GREATEST(0, COALESCE(v_srv_price, 0));
      v_item_name         := v_srv_name;
      v_services_subtotal := v_services_subtotal + (v_unit_price * v_qty);

    ELSE
      RAISE EXCEPTION 'Непідтримуваний тип позиції для онлайн-замовлення: %', COALESCE(v_item_type, 'не вказано');
    END IF;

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

  v_subtotal := v_devices_subtotal + v_accessories_subtotal + v_services_subtotal;
  v_device_count := COALESCE(array_length(v_device_types, 1), 0);

  -- 3. Розрахунок знижки комплектів (shop_bundles): максимум 1 знижкова одиниця аксесуара на 1 пристрій,
  --    жадібний відбір за (unit_discount DESC, priority ASC).
  IF v_device_count > 0 AND jsonb_array_length(v_acc_items) > 0 THEN
    FOR v_acc_entry IN SELECT * FROM jsonb_array_elements(v_acc_items)
    LOOP
      v_cap_qty := LEAST((v_acc_entry->>'qty')::integer, v_device_count);
      FOR v_i IN 1..v_cap_qty LOOP
        v_acc_unit_idx := v_acc_unit_idx + 1;
        v_acc_units := v_acc_units || jsonb_build_array(
          jsonb_build_object(
            'idx', v_acc_unit_idx,
            'price', (v_acc_entry->>'price')::integer,
            'type', v_acc_entry->>'type'
          )
        );
      END LOOP;
    END LOOP;

    IF jsonb_array_length(v_acc_units) > 0 THEN
      FOR v_cand IN
        WITH dev_units AS (
          SELECT d.ord::integer AS dev_idx, d.dev_type
          FROM unnest(v_device_types) WITH ORDINALITY AS d(dev_type, ord)
        ),
        acc_units AS (
          SELECT (a->>'idx')::integer AS acc_idx,
                 (a->>'price')::integer AS unit_price,
                 a->>'type' AS acc_type
          FROM jsonb_array_elements(v_acc_units) AS a
        ),
        active_rules AS (
          SELECT trigger_device_type, target_accessory_type, discount_type, discount_value, priority
          FROM public.shop_bundles
          WHERE is_active = true
            AND (starts_at IS NULL OR starts_at <= now())
            AND (ends_at IS NULL OR ends_at > now())
        ),
        pair_best AS (
          SELECT
            au.acc_idx,
            du.dev_idx,
            best.unit_discount,
            best.priority
          FROM acc_units au
          CROSS JOIN dev_units du
          CROSS JOIN LATERAL (
            SELECT
              CASE
                WHEN r.discount_type = 'percent'
                  THEN LEAST(au.unit_price, ROUND((au.unit_price * LEAST(100, r.discount_value))::numeric / 100)::integer)
                ELSE LEAST(au.unit_price, r.discount_value)
              END AS unit_discount,
              r.priority
            FROM active_rules r
            WHERE r.target_accessory_type = au.acc_type
              AND (r.trigger_device_type IS NULL OR r.trigger_device_type = du.dev_type)
            ORDER BY
              CASE
                WHEN r.discount_type = 'percent'
                  THEN LEAST(au.unit_price, ROUND((au.unit_price * LEAST(100, r.discount_value))::numeric / 100)::integer)
                ELSE LEAST(au.unit_price, r.discount_value)
              END DESC,
              r.priority ASC
            LIMIT 1
          ) best
          WHERE best.unit_discount > 0
        )
        SELECT acc_idx, dev_idx, unit_discount
        FROM pair_best
        ORDER BY unit_discount DESC, priority ASC, acc_idx ASC, dev_idx ASC
      LOOP
        IF NOT (v_cand.dev_idx = ANY(v_used_devices)) AND NOT (v_cand.acc_idx = ANY(v_used_acc_units)) THEN
          v_used_devices    := array_append(v_used_devices, v_cand.dev_idx);
          v_used_acc_units  := array_append(v_used_acc_units, v_cand.acc_idx);
          v_bundle_discount := v_bundle_discount + v_cand.unit_discount;
        END IF;
      END LOOP;

      v_bundle_discount := LEAST(v_accessories_subtotal, GREATEST(0, v_bundle_discount));
    END IF;
  END IF;

  v_subtotal_after_bundle := GREATEST(0, v_subtotal - v_bundle_discount);

  -- 4. Валідація та розрахунок промокоду (спочатку partners, інакше shop_promotions).
  --    used_count НЕ інкрементуємо тут — лише при фактичній видачі в process_pos_sale.
  IF v_promo_code IS NOT NULL THEN
    SELECT id, discount_percent
      INTO v_partner
      FROM public.partners
     WHERE UPPER(BTRIM(promo_code)) = v_promo_code
       AND status = 'active'
     LIMIT 1;

    IF FOUND THEN
      v_partner_id := v_partner.id;
      v_eligible_amount := v_devices_subtotal + GREATEST(0, v_accessories_subtotal - v_bundle_discount);

      IF v_eligible_amount <= 0 OR COALESCE(v_partner.discount_percent, 0) <= 0 THEN
        RAISE EXCEPTION 'Промокод недійсний або не застосовується до замовлення';
      END IF;

      v_promo_discount := LEAST(
        v_subtotal_after_bundle,
        v_eligible_amount,
        ROUND((v_eligible_amount * LEAST(100, v_partner.discount_percent))::numeric / 100)::integer
      );
    ELSE
      SELECT *
        INTO v_promo
        FROM public.shop_promotions
       WHERE UPPER(BTRIM(code)) = v_promo_code
         AND is_active = true
       FOR UPDATE;

      IF NOT FOUND
         OR (v_promo.starts_at IS NOT NULL AND v_promo.starts_at > now())
         OR (v_promo.ends_at IS NOT NULL AND v_promo.ends_at <= now())
         OR (v_promo.usage_limit IS NOT NULL AND v_promo.used_count >= v_promo.usage_limit) THEN
        RAISE EXCEPTION 'Промокод недійсний або не застосовується до замовлення';
      END IF;

      IF v_subtotal_after_bundle < v_promo.min_order_amount THEN
        RAISE EXCEPTION 'Мінімальна сума замовлення для цього промокоду — % грн', v_promo.min_order_amount;
      END IF;

      IF v_promo.applies_to = 'devices' THEN
        v_eligible_amount := v_devices_subtotal;
      ELSIF v_promo.applies_to = 'accessories' THEN
        v_eligible_amount := GREATEST(0, v_accessories_subtotal - v_bundle_discount);
      ELSE
        v_eligible_amount := v_devices_subtotal + GREATEST(0, v_accessories_subtotal - v_bundle_discount);
      END IF;

      IF v_eligible_amount <= 0 THEN
        RAISE EXCEPTION 'Промокод не застосовується до обраних товарів';
      END IF;

      IF v_promo.discount_type = 'percent' THEN
        v_promo_discount := ROUND((v_eligible_amount * LEAST(100, v_promo.discount_value))::numeric / 100)::integer;
        IF v_promo.max_discount_amount IS NOT NULL THEN
          v_promo_discount := LEAST(v_promo_discount, v_promo.max_discount_amount);
        END IF;
      ELSE
        v_promo_discount := v_promo.discount_value;
      END IF;

      v_promo_discount := GREATEST(0, LEAST(v_subtotal_after_bundle, v_eligible_amount, v_promo_discount));
    END IF;
  END IF;

  v_agreed_price := GREATEST(0, v_subtotal - v_bundle_discount - v_promo_discount);

  -- 5. Створення заголовку замовлення та позицій.
  INSERT INTO public.client_orders (
    customer_id,
    agreed_price,
    subtotal_amount,
    bundle_discount_amount,
    discount_amount,
    partner_id,
    promo_applied_at_sale,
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
    v_agreed_price,
    v_subtotal,
    v_bundle_discount,
    v_promo_discount,
    v_partner_id,
    false,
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
    'total', v_agreed_price,
    'subtotal', v_subtotal,
    'bundle_discount', v_bundle_discount,
    'discount_amount', v_promo_discount,
    'partner_id', v_partner_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_storefront_order(text,text,text,text,text,text,text,text,text,text,jsonb) TO service_role;

-- ============================================================
-- process_pos_sale: збереження рівно 19 параметрів (без оверлоаду)
-- + атомарний інкремент shop_promotions.used_count при продажу
-- ============================================================
CREATE OR REPLACE FUNCTION public.process_pos_sale(
    p_customer_id          UUID,
    p_total_amount         INTEGER,
    p_discount             INTEGER,
    p_notes                TEXT,
    p_sale_type            TEXT,
    p_delivery_needed      BOOLEAN,
    p_delivery_address     TEXT,
    p_delivery_tracking    TEXT,
    p_warranty_start       TIMESTAMP WITH TIME ZONE,
    p_warranty_end         TIMESTAMP WITH TIME ZONE,
    p_partner_id           UUID,
    p_promo_code_used      TEXT,
    p_user_id              UUID,
    p_items                JSONB,
    p_payments             JSONB,
    p_order_id             UUID    DEFAULT NULL,
    p_deposit              INTEGER DEFAULT 0,
    p_deposit_method       TEXT    DEFAULT NULL,
    p_deposit_register_id  UUID    DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_sale_id            UUID;
    v_item               JSONB;
    v_payment            JSONB;
    v_dev_status         TEXT;
    v_acc_stock          INT;
    v_part_stock         INT;
    v_cr_id              UUID;
    v_order              public.client_orders%ROWTYPE;
    v_paid               INT;
    v_pay_method         TEXT;
    v_effective_promo    TEXT;
    v_should_mark_promo  BOOLEAN := FALSE;
BEGIN
    -- 0. Блокуємо замовлення від дублів
    IF p_order_id IS NOT NULL THEN
        SELECT * INTO v_order FROM public.client_orders WHERE id = p_order_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Замовлення не знайдено'; END IF;
        IF v_order.sale_id IS NOT NULL THEN RAISE EXCEPTION 'За цим замовленням продаж уже проведено'; END IF;
        IF v_order.status = 'cancelled' THEN RAISE EXCEPTION 'Замовлення скасоване'; END IF;
        IF COALESCE(p_deposit, 0) > v_order.deposit THEN
            RAISE EXCEPTION 'Зараховано більше, ніж внесений аванс: % ₴ проти % ₴', p_deposit, v_order.deposit;
        END IF;
        IF COALESCE(p_deposit, 0) > 0 AND p_deposit_register_id IS NULL THEN
            RAISE EXCEPTION 'Не вказано касу, в якій лежить аванс';
        END IF;

        SELECT COALESCE(SUM((p->>'amount')::INT), 0) INTO v_paid
        FROM jsonb_array_elements(COALESCE(p_payments, '[]'::jsonb)) p;

        IF ABS(v_paid + COALESCE(p_deposit, 0) - p_total_amount) > 1 THEN
            RAISE EXCEPTION 'Оплати (% ₴) плюс аванс (% ₴) не дорівнюють сумі чека (% ₴)',
                v_paid, COALESCE(p_deposit, 0), p_total_amount;
        END IF;

        v_effective_promo := NULLIF(UPPER(BTRIM(COALESCE(v_order.promo_code, p_promo_code_used, ''))), '');
    ELSE
        v_effective_promo := NULLIF(UPPER(BTRIM(COALESCE(p_promo_code_used, ''))), '');
    END IF;

    -- 1. Sale header
    INSERT INTO public.sales (
        customer_id, total_amount, discount, notes, created_by, sale_type,
        delivery_needed, delivery_address, delivery_tracking,
        warranty_start, warranty_end, partner_id, promo_code_used
    ) VALUES (
        p_customer_id, p_total_amount, p_discount, p_notes, p_user_id,
        p_sale_type::public.sale_type,
        p_delivery_needed, p_delivery_address, p_delivery_tracking,
        p_warranty_start, p_warranty_end, p_partner_id, p_promo_code_used
    ) RETURNING id INTO v_sale_id;

    -- 2. Items
    FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
        IF v_item->>'item_type' = 'device' THEN
            SELECT status INTO v_dev_status FROM public.devices WHERE id = (v_item->>'item_id')::UUID FOR UPDATE;
            IF NOT FOUND THEN RAISE EXCEPTION 'Пристрій не знайдено'; END IF;
            IF v_dev_status != 'in_stock' THEN RAISE EXCEPTION 'Пристрій вже продано або заброньовано'; END IF;
            UPDATE public.devices SET status = 'sold' WHERE id = (v_item->>'item_id')::UUID;

        ELSIF v_item->>'item_type' = 'accessory' THEN
            SELECT stock INTO v_acc_stock FROM public.accessories WHERE id = (v_item->>'item_id')::UUID FOR UPDATE;
            IF NOT FOUND THEN RAISE EXCEPTION 'Аксесуар не знайдено'; END IF;
            IF v_acc_stock < (v_item->>'quantity')::INT THEN RAISE EXCEPTION 'Недостатньо аксесуарів на складі'; END IF;
            UPDATE public.accessories SET stock = stock - (v_item->>'quantity')::INT WHERE id = (v_item->>'item_id')::UUID;

        ELSIF v_item->>'item_type' = 'part' THEN
            SELECT stock INTO v_part_stock FROM public.parts WHERE id = (v_item->>'item_id')::UUID FOR UPDATE;
            IF NOT FOUND THEN RAISE EXCEPTION 'Запчастину не знайдено'; END IF;
            IF v_part_stock < (v_item->>'quantity')::INT THEN RAISE EXCEPTION 'Недостатньо запчастин на складі'; END IF;
            UPDATE public.parts SET stock = stock - (v_item->>'quantity')::INT WHERE id = (v_item->>'item_id')::UUID;
        END IF;

        INSERT INTO public.sale_items (
            sale_id, item_type, item_id, quantity, unit_price, total_price, unit_cost
        ) VALUES (
            v_sale_id, v_item->>'item_type', (v_item->>'item_id')::UUID,
            (v_item->>'quantity')::INT, (v_item->>'unit_price')::INT,
            (v_item->>'quantity')::INT * (v_item->>'unit_price')::INT, (v_item->>'unit_cost')::INT
        );
    END LOOP;

    -- 3. Payments
    FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments) LOOP
        v_cr_id      := (v_payment->>'cash_register_id')::UUID;
        v_pay_method := COALESCE(v_payment->>'method', 'cash');

        INSERT INTO public.payment_splits (sale_id, amount, method, cash_register_id)
        VALUES (v_sale_id, (v_payment->>'amount')::INT, v_pay_method, v_cr_id);

        INSERT INTO public.transactions (
            amount, from_type, from_id, to_type, to_id,
            reference_type, reference_id, description, created_by,
            payment_method
        ) VALUES (
            (v_payment->>'amount')::INT,
            CASE WHEN p_customer_id IS NOT NULL THEN 'customer' ELSE 'external' END,
            p_customer_id, 'cash_register', v_cr_id, 'sale', v_sale_id,
            v_payment->>'description', p_user_id,
            CASE WHEN v_pay_method IN ('cash','cashless') THEN v_pay_method ELSE 'cashless' END
        );

        UPDATE public.cash_registers SET balance = balance + (v_payment->>'amount')::INT WHERE id = v_cr_id;
    END LOOP;

    -- 4. Аванс, завершення замовлення та інкремент лічильника промокоду
    IF p_order_id IS NOT NULL THEN
        IF COALESCE(p_deposit, 0) > 0 THEN
            INSERT INTO public.payment_splits (sale_id, amount, method, cash_register_id, is_prepaid)
            VALUES (v_sale_id, p_deposit, COALESCE(p_deposit_method, 'cash'), p_deposit_register_id, true);
        END IF;

        IF NOT COALESCE(v_order.promo_applied_at_sale, false)
           AND v_effective_promo IS NOT NULL
           AND COALESCE(p_partner_id, v_order.partner_id) IS NULL THEN
            UPDATE public.shop_promotions
               SET used_count = used_count + 1
             WHERE UPPER(BTRIM(code)) = v_effective_promo;
            v_should_mark_promo := TRUE;
        END IF;

        UPDATE public.client_orders
           SET sale_id = v_sale_id,
               status = 'completed',
               promo_applied_at_sale = CASE
                 WHEN v_should_mark_promo THEN TRUE
                 ELSE promo_applied_at_sale
               END
         WHERE id = p_order_id;
    ELSIF v_effective_promo IS NOT NULL AND p_partner_id IS NULL THEN
        UPDATE public.shop_promotions
           SET used_count = used_count + 1
         WHERE UPPER(BTRIM(code)) = v_effective_promo
           AND is_active = true;
    END IF;

    RETURN v_sale_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.process_pos_sale(uuid,integer,integer,text,text,boolean,text,text,timestamptz,timestamptz,uuid,text,uuid,jsonb,jsonb,uuid,integer,text,uuid) TO service_role;
