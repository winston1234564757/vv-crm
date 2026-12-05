-- ============================================================
-- Financial System Bug Fixes — Phase 1 + 2
-- 29.08.2026
-- ============================================================

-- ============================================================
-- FIX #1: refund_sale — фільтр is_prepaid + додати created_by
-- ============================================================
-- Проблема: обидва цикли не фільтрували is_prepaid=true записи.
-- При поверненні замовлення з авансом — подвійне списання з каси.
-- Також: не передавався created_by → аудит був неможливий.
-- ============================================================
CREATE OR REPLACE FUNCTION public.refund_sale(sale_id_to_refund uuid, p_user_id uuid DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    item_record    RECORD;
    payment_record RECORD;
    v_balance      INTEGER;
    v_method       TEXT;
    v_touched      INTEGER;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.sales WHERE id = sale_id_to_refund AND status = 'completed') THEN
        RAISE EXCEPTION 'Продаж не знайдено або він вже повернутий';
    END IF;

    -- Фаза 1: перевірка балансів (тільки реальні оплати, БЕЗ авансу)
    FOR payment_record IN
        SELECT cash_register_id, amount, method
        FROM public.payment_splits
        WHERE sale_id = sale_id_to_refund
          AND NOT COALESCE(is_prepaid, false)  -- ← FIX: ігноруємо is_prepaid
    LOOP
        SELECT balance INTO v_balance
        FROM public.cash_registers
        WHERE id = payment_record.cash_register_id
        FOR UPDATE;

        IF v_balance IS NULL THEN
            RAISE EXCEPTION 'Касу % не знайдено', payment_record.cash_register_id;
        END IF;

        IF v_balance < payment_record.amount THEN
            RAISE EXCEPTION
              'У касі недостатньо коштів для повернення: потрібно % грн, є % грн. Спершу поверніть гроші із сейфа в касу.',
              payment_record.amount, v_balance;
        END IF;
    END LOOP;

    -- Фаза 2: повернення стоків
    FOR item_record IN
        SELECT item_type, item_id, quantity
        FROM public.sale_items
        WHERE sale_id = sale_id_to_refund
    LOOP
        IF item_record.item_type = 'device' THEN
            UPDATE public.devices SET status = 'in_stock', updated_at = now() WHERE id = item_record.item_id;
        ELSIF item_record.item_type = 'accessory' THEN
            UPDATE public.accessories SET stock = stock + item_record.quantity, updated_at = now() WHERE id = item_record.item_id;
        ELSIF item_record.item_type = 'part' THEN
            UPDATE public.parts SET stock = stock + item_record.quantity, updated_at = now() WHERE id = item_record.item_id;
        ELSIF item_record.item_type = 'service' THEN
            CONTINUE;
        END IF;

        GET DIAGNOSTICS v_touched = ROW_COUNT;
        IF v_touched = 0 AND item_record.item_type <> 'service' THEN
            RAISE WARNING
              'Повернення %: позиція % (%) не знайдена в каталозі, залишок не відновлено',
              sale_id_to_refund, item_record.item_id, item_record.item_type;
        END IF;
    END LOOP;

    -- Фаза 3: списання з кас (тільки реальні оплати, БЕЗ авансу)
    FOR payment_record IN
        SELECT cash_register_id, amount, method
        FROM public.payment_splits
        WHERE sale_id = sale_id_to_refund
          AND NOT COALESCE(is_prepaid, false)  -- ← FIX: ігноруємо is_prepaid
    LOOP
        v_method := CASE WHEN payment_record.method = 'cash' THEN 'cash' ELSE 'cashless' END;

        UPDATE public.cash_registers
           SET balance = balance - payment_record.amount, updated_at = now()
         WHERE id = payment_record.cash_register_id;

        INSERT INTO public.transactions (
            amount, from_type, from_id, to_type, to_id,
            reference_type, reference_id, description, payment_method, created_by
        ) VALUES (
            payment_record.amount,
            'cash_register',
            payment_record.cash_register_id,
            'external',
            NULL,
            'refund',
            sale_id_to_refund,
            'Повернення продажу #' || substring(sale_id_to_refund::text, 1, 8),
            v_method,
            p_user_id  -- ← FIX: тепер фіксуємо хто повертав
        );
    END LOOP;

    UPDATE public.sales SET status = 'refunded' WHERE id = sale_id_to_refund;
END;
$function$;


-- ============================================================
-- FIX #2: delete_sale — FOR UPDATE + баланс-перевірка
-- ============================================================
-- Проблема: списання з кас без перевірки балансу → constraint error
-- при видаленні після розподілу (каса = 0).
-- ============================================================
CREATE OR REPLACE FUNCTION public.delete_sale(sale_id_to_delete uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    item_record    RECORD;
    payment_record RECORD;
    v_balance      INTEGER;
    v_reg_name     TEXT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.sales WHERE id = sale_id_to_delete) THEN
        RAISE EXCEPTION 'Продаж із вказаним ID не знайдено';
    END IF;

    -- FIX: Перевіряємо баланси ПЕРЕД видаленням (з FOR UPDATE)
    FOR payment_record IN
        SELECT ps.cash_register_id, ps.amount
        FROM public.payment_splits ps
        WHERE ps.sale_id = sale_id_to_delete AND NOT COALESCE(ps.is_prepaid, false)
    LOOP
        SELECT balance, name INTO v_balance, v_reg_name
        FROM public.cash_registers
        WHERE id = payment_record.cash_register_id
        FOR UPDATE;

        IF v_balance IS NULL THEN
            RAISE EXCEPTION 'Касу не знайдено (ID: %)', payment_record.cash_register_id;
        END IF;

        IF v_balance < payment_record.amount THEN
            RAISE EXCEPTION
              'У касі "%" недостатньо коштів для скасування продажу: є % грн, потрібно % грн. '
              'Спочатку поверніть гроші з сейфа в касу.',
              v_reg_name, v_balance, payment_record.amount;
        END IF;
    END LOOP;

    -- Повернення стоків
    FOR item_record IN
        SELECT item_type, item_id, quantity
        FROM public.sale_items
        WHERE sale_id = sale_id_to_delete
    LOOP
        IF item_record.item_type = 'device' THEN
            UPDATE public.devices
            SET status = 'in_stock', updated_at = NOW()
            WHERE id = item_record.item_id;

        ELSIF item_record.item_type = 'accessory' THEN
            UPDATE public.accessories
            SET stock = stock + item_record.quantity, updated_at = NOW()
            WHERE id = item_record.item_id;

        ELSIF item_record.item_type = 'part' THEN
            UPDATE public.parts
            SET stock = stock + item_record.quantity, updated_at = NOW()
            WHERE id = item_record.item_id;
        END IF;
    END LOOP;

    -- Списуємо з кас (вже перевірили баланс вище)
    FOR payment_record IN
        SELECT cash_register_id, amount
        FROM public.payment_splits
        WHERE sale_id = sale_id_to_delete AND NOT COALESCE(is_prepaid, false)
    LOOP
        UPDATE public.cash_registers
        SET balance = balance - payment_record.amount, updated_at = NOW()
        WHERE id = payment_record.cash_register_id;
    END LOOP;

    DELETE FROM public.transactions
    WHERE reference_type = 'sale' AND reference_id = sale_id_to_delete;

    UPDATE public.client_orders
       SET sale_id = NULL, status = 'ready'
     WHERE sale_id = sale_id_to_delete;

    DELETE FROM public.sales
    WHERE id = sale_id_to_delete;
END;
$function$;


-- ============================================================
-- FIX #3: withdraw_owner_share — FOR UPDATE у safe-гілці
-- ============================================================
-- Проблема: SELECT balance без FOR UPDATE → неточний snapshot,
-- race condition між паралельними вилученнями.
-- ============================================================
CREATE OR REPLACE FUNCTION public.withdraw_owner_share(
    source_type   TEXT,
    source_id     UUID,
    amount        NUMERIC,
    desc_text     TEXT,
    user_id       UUID,
    payment_method TEXT
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
    v_name TEXT;
    v_bb   INTEGER;
    v_ba   INTEGER;
    v_int  INTEGER := round(amount)::INTEGER;
BEGIN
    IF amount <= 0 THEN RAISE EXCEPTION 'Сума має бути більше 0'; END IF;

    IF source_type = 'safe' THEN
        -- FIX: FOR UPDATE запобігає race condition і дає точний snapshot
        SELECT balance, name INTO v_bb, v_name
        FROM public.safes WHERE id = source_id FOR UPDATE;

        IF NOT FOUND THEN RAISE EXCEPTION 'Сейф не знайдено'; END IF;

        PERFORM public.safe_apply(source_id, -v_int, payment_method);
        v_ba := v_bb - v_int;

    ELSIF source_type = 'cash_register' THEN
        SELECT balance, name INTO v_bb, v_name
        FROM public.cash_registers WHERE id = source_id FOR UPDATE;

        IF NOT FOUND THEN RAISE EXCEPTION 'Касу не знайдено'; END IF;

        IF v_bb < v_int THEN
            RAISE EXCEPTION 'У касі "%" лише % грн, а вилучити треба % грн', v_name, v_bb, v_int;
        END IF;

        UPDATE public.cash_registers SET balance = balance - v_int, updated_at = now() WHERE id = source_id;
        v_ba := v_bb - v_int;
    ELSE
        RAISE EXCEPTION 'Невідомий тип джерела: %', source_type;
    END IF;

    INSERT INTO public.transactions (
        amount, from_type, from_id, to_type, to_id,
        reference_type, description, created_by, payment_method,
        from_balance_before, from_balance_after
    ) VALUES (
        v_int, source_type, source_id, 'external', NULL,
        'distribution',
        COALESCE(desc_text, 'Вилучення частки прибутку з ' || COALESCE(v_name, source_type)),
        user_id, payment_method,
        v_bb, v_ba
    );
END;
$function$;


-- ============================================================
-- FIX #4: process_pos_sale — payment_method у transactions
-- ============================================================
-- Проблема: transactions.payment_method = NULL для всіх POS продажів.
-- Аналітика по методах оплати неправильна.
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
AS $function$
DECLARE
    v_sale_id    UUID;
    v_item       JSONB;
    v_payment    JSONB;
    v_dev_status TEXT;
    v_acc_stock  INT;
    v_part_stock INT;
    v_cr_id      UUID;
    v_order      public.client_orders%ROWTYPE;
    v_paid       INT;
    v_pay_method TEXT;  -- FIX: зберігаємо метод оплати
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
        v_pay_method := COALESCE(v_payment->>'method', 'cash');  -- FIX: читаємо метод

        INSERT INTO public.payment_splits (sale_id, amount, method, cash_register_id)
        VALUES (v_sale_id, (v_payment->>'amount')::INT, v_pay_method, v_cr_id);

        INSERT INTO public.transactions (
            amount, from_type, from_id, to_type, to_id,
            reference_type, reference_id, description, created_by,
            payment_method  -- FIX: тепер заповнюємо
        ) VALUES (
            (v_payment->>'amount')::INT,
            CASE WHEN p_customer_id IS NOT NULL THEN 'customer' ELSE 'external' END,
            p_customer_id, 'cash_register', v_cr_id, 'sale', v_sale_id,
            v_payment->>'description', p_user_id,
            CASE WHEN v_pay_method IN ('cash','cashless') THEN v_pay_method ELSE 'cashless' END
        );

        UPDATE public.cash_registers SET balance = balance + (v_payment->>'amount')::INT WHERE id = v_cr_id;
    END LOOP;

    -- 4. Аванс
    IF p_order_id IS NOT NULL THEN
        IF COALESCE(p_deposit, 0) > 0 THEN
            INSERT INTO public.payment_splits (sale_id, amount, method, cash_register_id, is_prepaid)
            VALUES (v_sale_id, p_deposit, COALESCE(p_deposit_method, 'cash'), p_deposit_register_id, true);
        END IF;

        UPDATE public.client_orders SET sale_id = v_sale_id, status = 'completed' WHERE id = p_order_id;
    END IF;

    RETURN v_sale_id;
END;
$function$;


-- ============================================================
-- FIX #5: delete_transaction — заблокувати 'inventory'
-- ============================================================
-- Проблема: можна видалити транзакцію закупівлі техніки/деталей
-- і отримати гроші назад без повернення товару.
-- ============================================================
CREATE OR REPLACE FUNCTION public.delete_transaction(transaction_id_to_delete uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    tx_record RECORD;
    v_method  TEXT;
BEGIN
    SELECT * INTO tx_record FROM public.transactions WHERE id = transaction_id_to_delete;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Транзакцію з вказаним ID не знайдено';
    END IF;

    v_method := COALESCE(tx_record.payment_method, 'cash');

    -- FIX: додали 'inventory' до заблокованих типів
    IF tx_record.reference_type IN ('sale', 'repair_payment', 'purchase', 'device', 'accessory', 'part', 'inventory') THEN
        RAISE EXCEPTION 'Транзакції цієї сутності не можна видалити напряму. Будь ласка, видаліть первинну сутність (продаж/ремонт/закупівлю/товар).';
    END IF;

    IF tx_record.reference_type = 'expense' AND tx_record.reference_id IS NOT NULL THEN
        IF tx_record.from_type = 'cash_register' AND tx_record.from_id IS NOT NULL THEN
            UPDATE public.cash_registers
            SET balance = balance + tx_record.amount, updated_at = NOW()
            WHERE id = tx_record.from_id;
        ELSIF tx_record.from_type = 'safe' AND tx_record.from_id IS NOT NULL THEN
            PERFORM public.safe_apply(tx_record.from_id, tx_record.amount, v_method);
        END IF;

        DELETE FROM public.expenses WHERE id = tx_record.reference_id;
    ELSE
        -- Зняти з отримувача
        IF tx_record.to_type = 'cash_register' AND tx_record.to_id IS NOT NULL THEN
            UPDATE public.cash_registers
            SET balance = balance - tx_record.amount, updated_at = NOW()
            WHERE id = tx_record.to_id;
        ELSIF tx_record.to_type = 'safe' AND tx_record.to_id IS NOT NULL THEN
            PERFORM public.safe_apply(tx_record.to_id, -tx_record.amount, v_method);
        END IF;

        -- Повернути відправнику
        IF tx_record.from_type = 'cash_register' AND tx_record.from_id IS NOT NULL THEN
            UPDATE public.cash_registers
            SET balance = balance + tx_record.amount, updated_at = NOW()
            WHERE id = tx_record.from_id;
        ELSIF tx_record.from_type = 'safe' AND tx_record.from_id IS NOT NULL THEN
            PERFORM public.safe_apply(tx_record.from_id, tx_record.amount, v_method);
        END IF;
    END IF;

    DELETE FROM public.transactions WHERE id = transaction_id_to_delete;
END;
$function$;


-- ============================================================
-- FIX #7: Індекс на transactions для швидкості pay_repair і аудиту
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_transactions_reference
    ON public.transactions(reference_type, reference_id);

CREATE INDEX IF NOT EXISTS idx_transactions_created_at
    ON public.transactions(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_splits_sale_id
    ON public.payment_splits(sale_id, is_prepaid);
