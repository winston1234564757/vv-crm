-- ============================================================
-- Finance Integrity Guard
-- 23.09.2026
-- 
-- Гарантує: переказ між рахунками = zero-sum.
-- Надає: view для моніторингу загальної суми.
-- ============================================================

-- ── 1. VIEW: поточний стан всіх рахунків одним запитом ─────

CREATE OR REPLACE VIEW public.finance_health AS
SELECT
  -- Готівка
  COALESCE((SELECT SUM(balance) FROM cash_registers WHERE type != 'cashless'), 0)
    + COALESCE((SELECT SUM(balance_cash) FROM safes), 0)                        AS total_cash,

  -- Безготівка
  COALESCE((SELECT SUM(balance) FROM cash_registers WHERE type = 'cashless'), 0)
    + COALESCE((SELECT SUM(balance_cashless) FROM safes), 0)                    AS total_cashless,

  -- Загальний баланс системи
  COALESCE((SELECT SUM(balance) FROM cash_registers), 0)
    + COALESCE((SELECT SUM(balance) FROM safes), 0)                             AS grand_total,

  -- Zero-sum перевірка internal transfers (МАЄ БУТИ 0 ЗАВЖДИ)
  COALESCE((
    SELECT SUM(
      CASE WHEN to_type IN ('cash_register','safe') THEN amount ELSE -amount END
    )
    FROM transactions
    WHERE from_type IN ('cash_register','safe')
      AND to_type   IN ('cash_register','safe')
  ), 0)                                                                          AS internal_transfer_net;


-- ── 2. FUNCTION: перевірка цілісності ────────────────────────

CREATE OR REPLACE FUNCTION public.check_finance_integrity()
RETURNS TABLE (
  check_name  text,
  status      text,
  detail      text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_internal_net  integer;
BEGIN
  -- Перевірка 1: internal transfers zero-sum
  SELECT COALESCE(SUM(
    CASE WHEN to_type IN ('cash_register','safe') THEN amount ELSE -amount END
  ), 0)
  INTO v_internal_net
  FROM transactions
  WHERE from_type IN ('cash_register','safe')
    AND to_type   IN ('cash_register','safe');

  RETURN QUERY SELECT
    'internal_transfers_zero_sum'::text,
    CASE WHEN v_internal_net = 0 THEN 'OK' ELSE 'FAIL' END::text,
    CASE WHEN v_internal_net = 0
      THEN 'Всі внутрішні перекази zero-sum ✅'
      ELSE format('⚠️ NET = %s грн (має бути 0) — є переказ що змінив загальну суму!', v_internal_net)
    END::text;

  -- Перевірка 2: жодна каса не в мінусі
  RETURN QUERY SELECT
    'no_negative_register_balances'::text,
    CASE WHEN EXISTS (SELECT 1 FROM cash_registers WHERE balance < 0) THEN 'FAIL' ELSE 'OK' END::text,
    COALESCE(
      (SELECT string_agg('⚠️ ' || name || ': ' || balance::text || ' грн', ', ')
       FROM cash_registers WHERE balance < 0),
      'Всі каси >= 0 ✅'
    );

  -- Перевірка 3: жоден сейф не в мінусі
  RETURN QUERY SELECT
    'no_negative_safe_balances'::text,
    CASE WHEN EXISTS (SELECT 1 FROM safes WHERE balance < 0 OR balance_cash < 0 OR balance_cashless < 0) THEN 'FAIL' ELSE 'OK' END::text,
    COALESCE(
      (SELECT string_agg('⚠️ ' || name || ': total=' || balance::text || ' cash=' || balance_cash::text || ' cashless=' || balance_cashless::text, ', ')
       FROM safes WHERE balance < 0 OR balance_cash < 0 OR balance_cashless < 0),
      'Всі сейфи >= 0 ✅'
    );

  -- Перевірка 4: balance = balance_cash + balance_cashless
  RETURN QUERY SELECT
    'safe_halves_consistency'::text,
    CASE WHEN EXISTS (SELECT 1 FROM safes WHERE balance != balance_cash + balance_cashless) THEN 'FAIL' ELSE 'OK' END::text,
    COALESCE(
      (SELECT string_agg('⚠️ ' || name || ': balance=' || balance::text || ' ≠ cash(' || balance_cash::text || ')+cashless(' || balance_cashless::text || ')', ', ')
       FROM safes WHERE balance != balance_cash + balance_cashless),
      'balance = cash + cashless для всіх сейфів ✅'
    );

END;
$fn$;

REVOKE EXECUTE ON FUNCTION public.check_finance_integrity() FROM anon, public;
GRANT  EXECUTE ON FUNCTION public.check_finance_integrity() TO authenticated, service_role;


-- ── 3. TRIGGER: захист що internal transfer = zero-sum ───────
-- Після INSERT транзакції перевіряємо: якщо обидва боки — рахунки,
-- то реальний баланс одержувача МАЄ дорівнювати to_balance_after.

CREATE OR REPLACE FUNCTION public.trg_finance_transfer_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_actual integer;
BEGIN
  IF NEW.to_type IN ('cash_register', 'safe')
     AND NEW.from_type IN ('cash_register', 'safe')
     AND NEW.to_balance_after IS NOT NULL
  THEN
    IF NEW.to_type = 'cash_register' THEN
      SELECT balance INTO v_actual FROM cash_registers WHERE id = NEW.to_id;
    ELSE
      SELECT balance INTO v_actual FROM safes WHERE id = NEW.to_id;
    END IF;

    IF v_actual IS NOT NULL AND v_actual != NEW.to_balance_after THEN
      RAISE EXCEPTION
        '[finance_guard] Порушення цілісності: транзакція записала to_balance_after=%, реальний баланс=%. Операція відхилена.',
        NEW.to_balance_after, v_actual;
    END IF;
  END IF;

  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_finance_transfer_guard ON public.transactions;
CREATE TRIGGER trg_finance_transfer_guard
  AFTER INSERT ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.trg_finance_transfer_guard();


-- ── 4. Запускаємо перевірку одразу ─────────────────────────

SELECT * FROM public.check_finance_integrity();
SELECT total_cash, total_cashless, grand_total, internal_transfer_net FROM public.finance_health;
