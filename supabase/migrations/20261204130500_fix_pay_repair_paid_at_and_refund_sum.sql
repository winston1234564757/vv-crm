-- Fix pay_repair:
-- 1) Subtract refunds (from_type = 'cash_register') when computing v_paid,
--    matching recalcRepairPaymentStatus and RepairDetailView.
-- 2) Set paid_at when payment_status transitions to 'paid'.

CREATE OR REPLACE FUNCTION public.pay_repair(
  p_repair_id        uuid,
  p_cash_register_id uuid,
  p_amount           integer,
  p_user_id          uuid,
  p_cashless_channel text DEFAULT 'terminal'::text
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

  SELECT COALESCE(SUM(CASE WHEN from_type = 'cash_register' THEN -amount ELSE amount END), 0) INTO v_paid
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
      paid_at = CASE
        WHEN v_paid + p_amount >= v_price THEN COALESCE(paid_at, NOW())
        ELSE NULL
      END,
      updated_at = NOW()
  WHERE id = p_repair_id;
END;
$function$;
