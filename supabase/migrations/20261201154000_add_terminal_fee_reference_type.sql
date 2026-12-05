-- Додаємо 'terminal_fee' до дозволених значень reference_type у таблиці transactions
-- (потрібно для автоматичних транзакцій комісії терміналу 1.3% у pay_repair / process_quick_sale)

ALTER TABLE public.transactions
  DROP CONSTRAINT IF EXISTS transactions_reference_type_check;

ALTER TABLE public.transactions
  ADD CONSTRAINT transactions_reference_type_check
  CHECK (reference_type = ANY (ARRAY[
    'sale'::text,
    'repair_payment'::text,
    'purchase'::text,
    'expense'::text,
    'distribution'::text,
    'top_up'::text,
    'adjustment'::text,
    'device'::text,
    'accessory'::text,
    'part'::text,
    'inventory'::text,
    'client_order'::text,
    'refund'::text,
    'convert'::text,
    'terminal_fee'::text
  ]));
