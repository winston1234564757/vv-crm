-- Додаємо канал безготівкової оплати (terminal | transfer), повну суму (gross_amount) та комісію (fee_amount)

ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS cashless_channel text CHECK (cashless_channel IN ('terminal', 'transfer')),
  ADD COLUMN IF NOT EXISTS gross_amount integer,
  ADD COLUMN IF NOT EXISTS fee_amount integer NOT NULL DEFAULT 0;

ALTER TABLE public.payment_splits
  ADD COLUMN IF NOT EXISTS cashless_channel text CHECK (cashless_channel IN ('terminal', 'transfer')),
  ADD COLUMN IF NOT EXISTS fee_amount integer NOT NULL DEFAULT 0;

UPDATE public.transactions
SET gross_amount = amount
WHERE gross_amount IS NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_cashless_ledger
  ON public.transactions (created_at DESC)
  WHERE to_type = 'cash_register' OR from_type = 'cash_register';

-- 1. Оплата ремонту з вибором каналу (terminal = -1.3%, transfer = 0%)
CREATE OR REPLACE FUNCTION public.pay_repair(
  p_repair_id uuid,
  p_cash_register_id uuid,
  p_amount integer,
  p_user_id uuid,
  p_cashless_channel text DEFAULT 'terminal'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_price       integer;
  v_device_name text;
  v_paid        integer;
  v_register    text;
  v_reg_type    text;
  v_bb          integer;
  v_ba          integer;
  v_fee         integer := 0;
  v_channel     text;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN RAISE EXCEPTION 'Сума оплати має бути більше 0'; END IF;

  SELECT price, device_name INTO v_price, v_device_name FROM public.repairs WHERE id = p_repair_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Ремонт не знайдено'; END IF;

  SELECT name, type, balance INTO v_register, v_reg_type, v_bb
  FROM public.cash_registers WHERE id = p_cash_register_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Касу не знайдено'; END IF;

  SELECT COALESCE(SUM(amount), 0) INTO v_paid
  FROM public.transactions
  WHERE reference_type = 'repair_payment' AND reference_id = p_repair_id;

  IF v_paid + p_amount > v_price THEN
    RAISE EXCEPTION 'Переплата: ціна %, вже сплачено %, залишок %', v_price, v_paid, v_price - v_paid;
  END IF;

  v_channel := CASE
    WHEN v_reg_type <> 'cashless' THEN NULL
    WHEN p_cashless_channel = 'transfer' THEN 'transfer'
    ELSE 'terminal'
  END;

  IF v_channel = 'terminal' THEN
    v_fee := p_amount - ROUND(p_amount * 0.987)::integer;
  END IF;

  v_ba := v_bb + p_amount;

  INSERT INTO public.transactions (
    amount, gross_amount, fee_amount, cashless_channel,
    payment_method, from_type, from_id, to_type, to_id,
    reference_type, reference_id, description, created_by,
    to_balance_before, to_balance_after
  ) VALUES (
    p_amount,
    p_amount,
    v_fee,
    v_channel,
    CASE WHEN v_reg_type = 'cashless' THEN 'cashless' ELSE 'cash' END,
    'customer', NULL, 'cash_register', p_cash_register_id,
    'repair_payment', p_repair_id,
    'Оплата ремонту: ' || COALESCE(v_device_name, '—') ||
      CASE
        WHEN v_channel = 'transfer' THEN ' [Переказ 0%]'
        WHEN v_fee > 0 THEN ' [Термінал -1.3%: -' || v_fee || ' ₴]'
        ELSE ''
      END,
    p_user_id,
    v_bb, v_ba
  );

  IF v_fee > 0 THEN
    INSERT INTO public.transactions (
      amount, gross_amount, fee_amount, cashless_channel,
      payment_method, from_type, from_id, to_type, to_id,
      reference_type, reference_id, description, created_by,
      from_balance_before, from_balance_after
    ) VALUES (
      v_fee,
      v_fee,
      0,
      'terminal',
      'cashless',
      'cash_register', p_cash_register_id, 'external', NULL,
      'terminal_fee', p_repair_id,
      'Комісія терміналу 1.3%: ' || COALESCE(v_device_name, '—'),
      p_user_id,
      v_ba, v_ba - v_fee
    );
  END IF;

  UPDATE public.cash_registers
  SET balance = balance + (p_amount - v_fee), updated_at = NOW()
  WHERE id = p_cash_register_id;

  UPDATE public.repairs
  SET payment_status = CASE
        WHEN v_paid + p_amount >= v_price THEN 'paid'::payment_status
        ELSE 'partial'::payment_status
      END,
      updated_at = NOW()
  WHERE id = p_repair_id;
END;
$function$;

-- 2. Швидкий продаж з каналом безготівкової оплати
CREATE OR REPLACE FUNCTION public.process_quick_sale(
  p_is_warranty boolean,
  p_customer_id uuid,
  p_amount integer,
  p_discount integer,
  p_notes text,
  p_created_by uuid,
  p_sale_type text,
  p_delivery_needed boolean,
  p_delivery_address text,
  p_delivery_tracking text,
  p_warranty_start timestamp with time zone,
  p_warranty_end timestamp with time zone,
  p_return_reason text,
  p_monobank_payment_id text,
  p_partner_id uuid,
  p_promo_code_used text,
  p_item_category text,
  p_item_id uuid,
  p_cash_register_id uuid,
  p_payments jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_sale_id     uuid;
  v_dev_status  text;
  v_dev_cost    int;
  v_acc_stock   int;
  v_acc_cost    int;
  v_payment     jsonb;
  v_amount      int;
  v_credited    int;
  v_fee         int;
  v_method      text;
  v_channel     text;
  v_method_text text;
  v_target_reg  uuid;
  v_reg_type    text;
  v_reg_balance int;
  v_bb          int;
  v_ba          int;
BEGIN
  INSERT INTO public.sales (
    is_warranty, customer_id, total_amount, discount, notes, created_by, sale_type,
    delivery_needed, delivery_address, delivery_tracking, warranty_start, warranty_end,
    return_reason, monobank_payment_id, partner_id, promo_code_used
  ) VALUES (
    p_is_warranty, p_customer_id, p_amount, p_discount, p_notes, p_created_by,
    p_sale_type::public.sale_type,
    p_delivery_needed, p_delivery_address, p_delivery_tracking, p_warranty_start, p_warranty_end,
    p_return_reason, p_monobank_payment_id, p_partner_id, p_promo_code_used
  ) RETURNING id INTO v_sale_id;

  IF p_item_category = 'device' AND p_item_id IS NOT NULL THEN
    SELECT status, COALESCE(cost_price, 0) INTO v_dev_status, v_dev_cost
      FROM public.devices WHERE id = p_item_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Пристрій не знайдено'; END IF;
    IF v_dev_status <> 'in_stock' THEN RAISE EXCEPTION 'Пристрій вже продано або заброньовано'; END IF;
    UPDATE public.devices SET status = 'sold' WHERE id = p_item_id;
    INSERT INTO public.sale_items (sale_id, item_type, item_id, quantity, unit_price, total_price, unit_cost)
    VALUES (v_sale_id, 'device', p_item_id, 1, p_amount, p_amount, v_dev_cost);

  ELSIF p_item_category = 'accessory' AND p_item_id IS NOT NULL THEN
    SELECT stock, COALESCE(cost_price, 0) INTO v_acc_stock, v_acc_cost
      FROM public.accessories WHERE id = p_item_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Аксесуар не знайдено'; END IF;
    IF v_acc_stock < 1 THEN RAISE EXCEPTION 'Аксесуар закінчився на складі'; END IF;
    UPDATE public.accessories SET stock = stock - 1 WHERE id = p_item_id;
    INSERT INTO public.sale_items (sale_id, item_type, item_id, quantity, unit_price, total_price, unit_cost)
    VALUES (v_sale_id, 'accessory', p_item_id, 1, p_amount, p_amount, v_acc_cost);
  END IF;

  FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments)
  LOOP
    v_amount := (v_payment->>'amount')::int;
    IF v_amount <= 0 THEN CONTINUE; END IF;
    v_method      := v_payment->>'method';
    v_target_reg  := COALESCE((v_payment->>'cash_register_id')::uuid, p_cash_register_id);

    SELECT type, balance INTO v_reg_type, v_reg_balance
      FROM public.cash_registers WHERE id = v_target_reg FOR UPDATE;

    IF v_method = 'card' OR v_reg_type = 'cashless' THEN
      v_channel := CASE
        WHEN COALESCE(v_payment->>'cashless_channel', '') = 'transfer' OR v_method = 'transfer' THEN 'transfer'
        ELSE 'terminal'
      END;
      IF v_channel = 'terminal' THEN
        v_credited := ROUND(v_amount * 0.987)::int;
        v_fee      := v_amount - v_credited;
      ELSE
        v_credited := v_amount;
        v_fee      := 0;
      END IF;
    ELSE
      v_channel  := NULL;
      v_credited := v_amount;
      v_fee      := 0;
    END IF;

    v_method_text := CASE
      WHEN v_method = 'cash' THEN 'Готівка'
      WHEN v_channel = 'transfer' THEN 'Переказ'
      ELSE 'Термінал'
    END;

    v_bb := v_reg_balance;
    v_ba := v_reg_balance + v_credited;

    INSERT INTO public.payment_splits (sale_id, amount, method, cash_register_id, cashless_channel, fee_amount)
    VALUES (v_sale_id, v_amount, v_method, v_target_reg, v_channel, v_fee);

    INSERT INTO public.transactions (
      amount, gross_amount, fee_amount, cashless_channel,
      payment_method, from_type, from_id, to_type, to_id,
      reference_type, reference_id, description, created_by,
      to_balance_before, to_balance_after
    ) VALUES (
      v_credited,
      v_amount,
      v_fee,
      v_channel,
      CASE WHEN v_method = 'cash' THEN 'cash' ELSE 'cashless' END,
      CASE WHEN p_customer_id IS NOT NULL THEN 'customer' ELSE 'external' END,
      p_customer_id, 'cash_register', v_target_reg,
      'sale', v_sale_id,
      p_notes || ' [Оплата: ' || v_method_text ||
        CASE WHEN v_fee > 0 THEN ', -1.3% термінал: -' || v_fee || ' ₴' ELSE '' END || ']',
      p_created_by,
      v_bb, v_ba
    );

    UPDATE public.cash_registers SET balance = balance + v_credited WHERE id = v_target_reg;
  END LOOP;

  RETURN v_sale_id;
END;
$function$;

-- 3. Мультитоварний POS-продаж з каналом безготівкової оплати
CREATE OR REPLACE FUNCTION public.process_pos_sale(
  p_customer_id uuid,
  p_total_amount integer,
  p_discount integer,
  p_notes text,
  p_sale_type text,
  p_delivery_needed boolean,
  p_delivery_address text,
  p_delivery_tracking text,
  p_warranty_start timestamp with time zone,
  p_warranty_end timestamp with time zone,
  p_partner_id uuid,
  p_promo_code_used text,
  p_user_id uuid,
  p_items jsonb,
  p_payments jsonb,
  p_order_id uuid DEFAULT NULL::uuid,
  p_deposit integer DEFAULT 0,
  p_deposit_method text DEFAULT NULL::text,
  p_deposit_register_id uuid DEFAULT NULL::uuid
)
RETURNS uuid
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
    v_reg_type           TEXT;
    v_bb                 INT;
    v_pay_amount         INT;
    v_credited           INT;
    v_fee                INT;
    v_channel            TEXT;
    v_order              public.client_orders%ROWTYPE;
    v_paid               INT;
    v_pay_method         TEXT;
    v_effective_promo    TEXT;
    v_should_mark_promo  BOOLEAN := FALSE;
BEGIN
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

    FOR v_payment IN SELECT * FROM jsonb_array_elements(p_payments) LOOP
        v_cr_id      := (v_payment->>'cash_register_id')::UUID;
        v_pay_method := COALESCE(v_payment->>'method', 'cash');
        v_pay_amount := (v_payment->>'amount')::INT;

        SELECT type, balance INTO v_reg_type, v_bb
        FROM public.cash_registers WHERE id = v_cr_id FOR UPDATE;

        IF v_pay_method = 'card' OR v_reg_type = 'cashless' THEN
            v_channel := CASE
              WHEN COALESCE(v_payment->>'cashless_channel', '') = 'transfer' OR v_pay_method = 'transfer' THEN 'transfer'
              ELSE 'terminal'
            END;
            IF v_channel = 'terminal' THEN
                v_credited := ROUND(v_pay_amount * 0.987)::INT;
                v_fee      := v_pay_amount - v_credited;
            ELSE
                v_credited := v_pay_amount;
                v_fee      := 0;
            END IF;
        ELSE
            v_channel  := NULL;
            v_credited := v_pay_amount;
            v_fee      := 0;
        END IF;

        INSERT INTO public.payment_splits (sale_id, amount, method, cash_register_id, cashless_channel, fee_amount)
        VALUES (v_sale_id, v_pay_amount, v_pay_method, v_cr_id, v_channel, v_fee);

        INSERT INTO public.transactions (
            amount, gross_amount, fee_amount, cashless_channel,
            from_type, from_id, to_type, to_id,
            reference_type, reference_id, description, created_by,
            payment_method, to_balance_before, to_balance_after
        ) VALUES (
            v_credited, v_pay_amount, v_fee, v_channel,
            CASE WHEN p_customer_id IS NOT NULL THEN 'customer' ELSE 'external' END,
            p_customer_id, 'cash_register', v_cr_id, 'sale', v_sale_id,
            COALESCE(v_payment->>'description', '') ||
              CASE WHEN v_fee > 0 THEN ' (-1.3% термінал: -' || v_fee || ' ₴)' ELSE '' END,
            p_user_id,
            CASE WHEN v_pay_method IN ('cash','cashless') THEN v_pay_method ELSE 'cashless' END,
            v_bb, v_bb + v_credited
        );

        UPDATE public.cash_registers SET balance = balance + v_credited WHERE id = v_cr_id;
    END LOOP;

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

-- 4. Аванс при створенні замовлення клієнта
CREATE OR REPLACE FUNCTION public.create_client_order(
  p_customer_id uuid,
  p_total integer,
  p_deposit integer,
  p_deadline date,
  p_notes text,
  p_user_id uuid,
  p_register_id uuid,
  p_items jsonb,
  p_cashless_channel text DEFAULT 'terminal'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_id uuid;
  v_no text;
  v_token text;
  v_item jsonb;
  v_reg_type text;
  v_bb integer;
  v_credited integer;
  v_fee integer := 0;
  v_channel text;
BEGIN
  INSERT INTO public.client_orders (customer_id, agreed_price, deposit, deadline, notes, created_by)
  VALUES (p_customer_id, COALESCE(p_total, 0), COALESCE(p_deposit, 0), p_deadline, p_notes, p_user_id)
  RETURNING id, order_no, public_token INTO v_id, v_no, v_token;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    INSERT INTO public.client_order_items (order_id, item_type, item_name, item_url, unit_price, quantity)
    VALUES (
      v_id,
      v_item->>'item_type',
      v_item->>'item_name',
      NULLIF(v_item->>'item_url', ''),
      COALESCE((v_item->>'unit_price')::int, 0),
      COALESCE((v_item->>'quantity')::int, 1)
    );
  END LOOP;

  IF COALESCE(p_deposit, 0) > 0 THEN
    IF p_register_id IS NULL THEN
      RAISE EXCEPTION 'Каса не вказана для авансу';
    END IF;

    SELECT type, balance INTO v_reg_type, v_bb
    FROM public.cash_registers WHERE id = p_register_id FOR UPDATE;

    v_channel := CASE
      WHEN v_reg_type <> 'cashless' THEN NULL
      WHEN p_cashless_channel = 'transfer' THEN 'transfer'
      ELSE 'terminal'
    END;

    IF v_channel = 'terminal' THEN
      v_credited := ROUND(p_deposit * 0.987)::int;
      v_fee      := p_deposit - v_credited;
    ELSE
      v_credited := p_deposit;
    END IF;

    INSERT INTO public.transactions (
      amount, gross_amount, fee_amount, cashless_channel,
      payment_method, from_type, from_id, to_type, to_id,
      reference_type, reference_id, description, created_by,
      to_balance_before, to_balance_after
    ) VALUES (
      v_credited, p_deposit, v_fee, v_channel,
      CASE WHEN v_reg_type = 'cashless' THEN 'cashless' ELSE 'cash' END,
      'customer', p_customer_id, 'cash_register', p_register_id,
      'client_order', v_id,
      'Аванс за замовлення ' || v_no ||
        CASE
          WHEN v_channel = 'transfer' THEN ' [Переказ 0%]'
          WHEN v_fee > 0 THEN ' (-1.3% термінал: -' || v_fee || ' ₴)'
          ELSE ''
        END,
      p_user_id,
      v_bb, v_bb + v_credited
    );
    UPDATE public.cash_registers SET balance = balance + v_credited WHERE id = p_register_id;
  END IF;

  RETURN jsonb_build_object('id', v_id, 'order_no', v_no, 'public_token', v_token);
END;
$function$;
