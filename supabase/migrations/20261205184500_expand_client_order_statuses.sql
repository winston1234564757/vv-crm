-- Розширення універсальних статусів client_orders для підтримки онлайн-вітрини,
-- доставки Новою Поштою, самовивозу, сервісних звернень та замовлень під клієнта.
ALTER TABLE public.client_orders
  DROP CONSTRAINT IF EXISTS client_orders_status_check;

ALTER TABLE public.client_orders
  ADD CONSTRAINT client_orders_status_check
  CHECK (
    status = ANY (
      ARRAY[
        'new'::text,
        'confirmed'::text,
        'ordered'::text,
        'arrived'::text,
        'ready'::text,
        'shipped'::text,
        'at_pickup'::text,
        'completed'::text,
        'cancelled'::text
      ]
    )
  );
