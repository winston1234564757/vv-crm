-- Migration: Fix process_quick_sale to properly credit individual payment_split registers
-- When a sale is split (e.g. cash + card), cash must credit the category register (tech/acc),
-- and card must credit the cashless register.

CREATE OR REPLACE FUNCTION public.process_quick_sale(
  p_is_warranty         boolean,
  p_customer_id         uuid,
  p_amount              int,
  p_discount            int,
  p_notes               text,
  p_created_by          uuid,
  p_sale_type           text,
  p_delivery_needed     boolean,
  p_delivery_address    text,
  p_delivery_tracking   text,
  p_warranty_start      timestamp with time zone,
  p_warranty_end        timestamp with time zone,
  p_return_reason       text,
  p_monobank_payment_id text,
  p_partner_id          uuid,
  p_promo_code_used     text,
  p_item_category       text,
  p_item_id             uuid,
  p_cash_register_id    uuid,
  p_payments            jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $fn$
DECLARE
  v_sale_id     uuid;
  v_dev_status  text;
  v_dev_cost    int;
  v_acc_stock   int;
  v_acc_cost    int;
  v_payment     jsonb;
  v_amount      int;
  v_method      text;
  v_method_text text;
  v_target_reg  uuid;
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
    v_method_text := CASE v_method WHEN 'cash' THEN 'Готівка' WHEN 'card' THEN 'Картка' ELSE 'Переказ' END;

    -- Блокуємо та зчитуємо баланс відповідної каси
    SELECT balance INTO v_reg_balance FROM public.cash_registers WHERE id = v_target_reg FOR UPDATE;
    v_bb          := v_reg_balance;
    v_ba          := v_reg_balance + v_amount;

    INSERT INTO public.payment_splits (sale_id, amount, method, cash_register_id)
    VALUES (v_sale_id, v_amount, v_method, v_target_reg);

    INSERT INTO public.transactions (
      amount, payment_method, from_type, from_id, to_type, to_id,
      reference_type, reference_id, description, created_by,
      to_balance_before, to_balance_after
    ) VALUES (
      v_amount,
      CASE WHEN v_method = 'cash' THEN 'cash' ELSE 'cashless' END,
      CASE WHEN p_customer_id IS NOT NULL THEN 'customer' ELSE 'external' END,
      p_customer_id, 'cash_register', v_target_reg,
      'sale', v_sale_id,
      p_notes || ' [Оплата: ' || v_method_text || ']',
      p_created_by,
      v_bb, v_ba
    );

    UPDATE public.cash_registers SET balance = balance + v_amount WHERE id = v_target_reg;
  END LOOP;

  RETURN v_sale_id;
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.process_quick_sale(boolean, uuid, int, int, text, uuid, text, boolean, text, text, timestamptz, timestamptz, text, text, uuid, text, text, uuid, uuid, jsonb) FROM anon, public;
GRANT  EXECUTE ON FUNCTION public.process_quick_sale(boolean, uuid, int, int, text, uuid, text, boolean, text, text, timestamptz, timestamptz, text, text, uuid, text, text, uuid, uuid, jsonb) TO authenticated, service_role;
