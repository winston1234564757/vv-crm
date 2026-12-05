-- Атомарне повернення деталі постачальнику (одна ACID-транзакція)
-- Запобігає частковим збоям (коли гроші повернулись, а stock/витрата не записались).

CREATE OR REPLACE FUNCTION public.return_part_to_supplier(
  p_part_id       uuid,
  p_quantity      integer,
  p_source_type   text,
  p_source_id     uuid,
  p_method        text,
  p_refund_amount integer,
  p_user_id       uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_part             record;
  v_purchase_amount  integer;
  v_actual_refund    integer;
  v_delivery_expense integer;
  v_new_debt         integer;
  v_cat_id           uuid;
  v_fallback_reg_id  uuid;
  v_acc_method       text;
  v_bb               integer;
  v_ba               integer;
  v_cur_reinvest     integer;
BEGIN
  IF p_quantity IS NULL OR p_quantity < 1 THEN
    RAISE EXCEPTION 'Кількість для повернення має бути не менше 1';
  END IF;

  SELECT id, name, cost_price, stock, payment_status, debt_amount
    INTO v_part
    FROM public.parts
   WHERE id = p_part_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Деталь не знайдено';
  END IF;

  IF v_part.stock < p_quantity THEN
    RAISE EXCEPTION 'На складі лише % шт.', v_part.stock;
  END IF;

  v_purchase_amount  := v_part.cost_price * p_quantity;
  v_actual_refund    := GREATEST(0, COALESCE(p_refund_amount, v_purchase_amount));
  v_delivery_expense := GREATEST(0, v_purchase_amount - v_actual_refund);

  IF v_part.payment_status = 'paid' AND p_source_type IS NOT NULL AND p_source_id IS NOT NULL THEN
    IF v_actual_refund > 0 THEN
      SELECT o_method, o_balance_before, o_balance_after
        INTO v_acc_method, v_bb, v_ba
        FROM public.account_apply(p_source_type, p_source_id, v_actual_refund, COALESCE(p_method, 'cash'));

      INSERT INTO public.transactions (
        amount, from_type, from_id, to_type, to_id,
        reference_type, reference_id, description, created_by,
        payment_method, to_balance_before, to_balance_after
      ) VALUES (
        v_actual_refund, 'external', NULL, p_source_type, p_source_id,
        'part', p_part_id,
        'Повернення деталі постачальнику (+' || v_actual_refund || ' грн): ' || v_part.name || ' (' || p_quantity || ' шт)',
        p_user_id,
        COALESCE(v_acc_method, p_method, 'cash'),
        v_bb, v_ba
      );

      IF p_source_type = 'cash_register' THEN
        SELECT COALESCE((value->>'amount')::integer, 0)
          INTO v_cur_reinvest
          FROM public.settings
         WHERE key = 'finance_reinvest_fund'
           FOR UPDATE;

        INSERT INTO public.settings (key, value)
        VALUES ('finance_reinvest_fund', jsonb_build_object('amount', COALESCE(v_cur_reinvest, 0) + v_actual_refund))
        ON CONFLICT (key) DO UPDATE
          SET value = jsonb_build_object('amount', COALESCE(v_cur_reinvest, 0) + v_actual_refund);
      END IF;
    END IF;

    IF v_delivery_expense > 0 THEN
      SELECT id INTO v_cat_id
        FROM public.expense_categories
       WHERE lower(name) = 'доставка'
       LIMIT 1;

      IF v_cat_id IS NULL THEN
        INSERT INTO public.expense_categories (name, safe_type, description)
        VALUES ('Доставка', 'opex', 'Витрати на доставку товарів та запчастин')
        RETURNING id INTO v_cat_id;
      END IF;

      INSERT INTO public.expenses (
        category_id, amount, description, created_by,
        paid_from_safe_id, paid_from_register_id
      ) VALUES (
        v_cat_id,
        v_delivery_expense,
        'Доставка при поверненні деталі: ' || v_part.name || ' (' || p_quantity || ' шт)',
        p_user_id,
        CASE WHEN p_source_type = 'safe' THEN p_source_id ELSE NULL END,
        CASE WHEN p_source_type = 'cash_register' THEN p_source_id ELSE NULL END
      );
    END IF;

  ELSIF v_part.payment_status = 'deferred' THEN
    IF v_actual_refund > 0 THEN
      v_new_debt := GREATEST(0, v_part.debt_amount - v_actual_refund);
      UPDATE public.parts
         SET debt_amount = v_new_debt,
             payment_status = CASE WHEN v_new_debt = 0 THEN 'paid' ELSE 'deferred' END
       WHERE id = p_part_id;
    END IF;

    IF v_delivery_expense > 0 THEN
      SELECT id INTO v_cat_id
        FROM public.expense_categories
       WHERE lower(name) = 'доставка'
       LIMIT 1;

      IF v_cat_id IS NULL THEN
        INSERT INTO public.expense_categories (name, safe_type, description)
        VALUES ('Доставка', 'opex', 'Витрати на доставку товарів та запчастин')
        RETURNING id INTO v_cat_id;
      END IF;

      SELECT id INTO v_fallback_reg_id
        FROM public.cash_registers
       ORDER BY created_at ASC
       LIMIT 1;

      IF v_fallback_reg_id IS NOT NULL THEN
        INSERT INTO public.expenses (
          category_id, amount, description, created_by,
          paid_from_safe_id, paid_from_register_id
        ) VALUES (
          v_cat_id,
          v_delivery_expense,
          'Доставка при поверненні деталі (в борг): ' || v_part.name || ' (' || p_quantity || ' шт)',
          p_user_id,
          NULL,
          v_fallback_reg_id
        );
      END IF;
    END IF;
  END IF;

  UPDATE public.parts
     SET stock = stock - p_quantity
   WHERE id = p_part_id;

  INSERT INTO public.inventory_movements (
    item_type, item_id, quantity_change, reason, note, created_by
  ) VALUES (
    'part', p_part_id, -p_quantity, 'return', 'Повернення постачальнику', p_user_id
  );

  RETURN jsonb_build_object(
    'refund_amount', v_actual_refund,
    'delivery_expense', v_delivery_expense
  );
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.return_part_to_supplier(uuid, integer, text, uuid, text, integer, uuid) FROM anon, public;
GRANT  EXECUTE ON FUNCTION public.return_part_to_supplier(uuid, integer, text, uuid, text, integer, uuid) TO authenticated, service_role;
