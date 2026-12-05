-- ==============================================================================
-- Fix transfer_funds to automatically enforce payment_method based on cash register types
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.transfer_funds(
  from_id        uuid,
  from_type      text,
  to_id          uuid,
  to_type        text,
  amount         integer,
  desc_text      text,
  user_id        uuid,
  payment_method text DEFAULT 'cash'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_from_name   text;
  v_from_kind   text;
  v_from_method text;
  v_from_bb     integer;
  v_from_ba     integer;
  v_to_name     text;
  v_to_kind     text;
  v_to_method   text;
  v_to_bb       integer;
  v_to_ba       integer;
  v_eff_method  text;
BEGIN
  IF from_type NOT IN ('cash_register', 'safe') OR to_type NOT IN ('cash_register', 'safe') THEN
    RAISE EXCEPTION 'Невалідний тип джерела або одержувача';
  END IF;
  IF amount <= 0 THEN RAISE EXCEPTION 'Сума переказу має бути більше 0'; END IF;
  IF from_id = to_id AND from_type = to_type THEN
    RAISE EXCEPTION 'Джерело та одержувач не можуть бути однаковими';
  END IF;

  -- 1. Визначаємо фактичний метод переказу:
  IF from_type = 'cash_register' THEN
    SELECT type, name INTO v_from_kind, v_from_name FROM public.cash_registers WHERE id = from_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Касу джерела не знайдено'; END IF;
    
    IF v_from_kind = 'cashless' THEN
      v_eff_method := 'cashless';
    ELSE
      v_eff_method := 'cash';
    END IF;
  ELSIF to_type = 'cash_register' THEN
    SELECT type, name INTO v_to_kind, v_to_name FROM public.cash_registers WHERE id = to_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Касу одержувача не знайдено'; END IF;
    
    IF v_to_kind = 'cashless' THEN
      v_eff_method := 'cashless';
    ELSE
      v_eff_method := 'cash';
    END IF;
  ELSE
    -- safe -> safe
    v_eff_method := COALESCE(payment_method, 'cash');
    IF v_eff_method NOT IN ('cash', 'cashless') THEN
      v_eff_method := 'cash';
    END IF;
  END IF;

  -- Списання з джерела
  SELECT o_name, o_method, o_balance_before, o_balance_after
    INTO v_from_name, v_from_method, v_from_bb, v_from_ba
  FROM public.account_apply(from_type, from_id, -amount, v_eff_method);

  -- Зарахування одержувачу + snapshot
  IF to_type = 'safe' THEN
    SELECT o_name, o_balance_before, o_balance_after
      INTO v_to_name, v_to_bb, v_to_ba
    FROM public.account_apply('safe', to_id, amount, v_eff_method);
  ELSE
    SELECT name, type, balance INTO v_to_name, v_to_kind, v_to_bb
    FROM public.cash_registers WHERE id = to_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Касу одержувача не знайдено'; END IF;
    UPDATE public.cash_registers SET balance = balance + amount, updated_at = now() WHERE id = to_id;
    v_to_ba := v_to_bb + amount;
  END IF;

  INSERT INTO public.transactions (
    amount, from_type, from_id, to_type, to_id,
    reference_type, description, created_by, payment_method,
    from_balance_before, from_balance_after,
    to_balance_before,   to_balance_after
  ) VALUES (
    amount, from_type, from_id, to_type, to_id,
    'distribution',
    COALESCE(desc_text, 'Внутрішній переказ: ' || v_from_name || ' → ' || v_to_name),
    user_id, v_eff_method,
    v_from_bb, v_from_ba,
    v_to_bb,   v_to_ba
  );
END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.transfer_funds(uuid, text, uuid, text, integer, text, uuid, text) FROM anon, public;
GRANT  EXECUTE ON FUNCTION public.transfer_funds(uuid, text, uuid, text, integer, text, uuid, text) TO authenticated, service_role;
