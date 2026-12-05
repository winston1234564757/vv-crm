-- ============================================================
-- Hardening: distribute_register_funds з FOR UPDATE
-- ============================================================
-- Constraints вже існують:
--   cash_registers_balance_non_negative (balance >= 0)    -- з 20260806
--   safes_halves_non_negative (balance_cash/cashless >= 0) -- з 20260803
--   safes_balance_halves_check (balance = cash + cashless) -- з 20260803
--
-- Що змінюємо: додаємо FOR UPDATE при читанні балансу каси,
-- щоб виключити race condition між паралельними розподілами.
-- ============================================================

CREATE OR REPLACE FUNCTION public.distribute_register_funds(
  cash_register_id UUID,
  amount INT,
  opex_amount INT,
  growth_amount INT,
  net_profit_amount INT,
  desc_text TEXT,
  user_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
  v_method TEXT;
  current_balance INT;
  reg_name TEXT;
  opex_id UUID;
  growth_id UUID;
  net_profit_id UUID;
BEGIN
  IF amount <= 0 THEN
    RAISE EXCEPTION 'Сума розподілу має бути більше 0';
  END IF;

  IF (opex_amount + growth_amount + net_profit_amount) <> amount THEN
    RAISE EXCEPTION 'Сума частин (% + % + % = %) не дорівнює загальній сумі (%)',
      opex_amount, growth_amount, net_profit_amount,
      (opex_amount + growth_amount + net_profit_amount), amount;
  END IF;

  -- FOR UPDATE: блокує рядок одразу при читанні, виключає race condition
  SELECT balance, name,
         CASE WHEN type = 'cashless' THEN 'cashless' ELSE 'cash' END
    INTO current_balance, reg_name, v_method
  FROM public.cash_registers
  WHERE id = cash_register_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Касу не знайдено';
  END IF;

  IF current_balance < amount THEN
    RAISE EXCEPTION 'Недостатньо коштів у касі "%". Доступно: % грн, запитано: % грн',
      reg_name, current_balance, amount;
  END IF;

  SELECT id INTO opex_id       FROM public.safes WHERE type = 'opex';
  SELECT id INTO growth_id     FROM public.safes WHERE type = 'growth';
  SELECT id INTO net_profit_id FROM public.safes WHERE type = 'net_profit';

  IF opex_id IS NULL OR growth_id IS NULL OR net_profit_id IS NULL THEN
    RAISE EXCEPTION 'Один або кілька цільових сейфів не знайдено';
  END IF;

  -- cash_registers_balance_non_negative CHECK підхопить якщо щось пішло не так
  UPDATE public.cash_registers
  SET balance = balance - amount
  WHERE id = cash_register_id;

  PERFORM public.safe_apply(opex_id,       opex_amount,       v_method);
  PERFORM public.safe_apply(growth_id,     growth_amount,     v_method);
  PERFORM public.safe_apply(net_profit_id, net_profit_amount, v_method);

  IF opex_amount > 0 THEN
    INSERT INTO public.transactions (
      amount, from_type, from_id, to_type, to_id,
      reference_type, description, created_by, payment_method
    ) VALUES (
      opex_amount, 'cash_register', cash_register_id,
      'safe', opex_id, 'distribution',
      COALESCE(desc_text, 'Розподіл каси: ' || reg_name || ' - OPEX'),
      user_id, v_method
    );
  END IF;

  IF growth_amount > 0 THEN
    INSERT INTO public.transactions (
      amount, from_type, from_id, to_type, to_id,
      reference_type, description, created_by, payment_method
    ) VALUES (
      growth_amount, 'cash_register', cash_register_id,
      'safe', growth_id, 'distribution',
      COALESCE(desc_text, 'Розподіл каси: ' || reg_name || ' - Growth'),
      user_id, v_method
    );
  END IF;

  IF net_profit_amount > 0 THEN
    INSERT INTO public.transactions (
      amount, from_type, from_id, to_type, to_id,
      reference_type, description, created_by, payment_method
    ) VALUES (
      net_profit_amount, 'cash_register', cash_register_id,
      'safe', net_profit_id, 'distribution',
      COALESCE(desc_text, 'Розподіл каси: ' || reg_name || ' - Чистий прибуток'),
      user_id, v_method
    );
  END IF;
END;
$function$;
