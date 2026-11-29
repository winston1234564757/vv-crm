ALTER TYPE public.repair_source ADD VALUE IF NOT EXISTS 'site_booking';
ALTER TYPE public.repair_source ADD VALUE IF NOT EXISTS 'care_app';

ALTER TABLE public.repairs
  ADD COLUMN IF NOT EXISTS passport_request_id UUID NULL REFERENCES public.passport_service_requests(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS client_order_id UUID NULL REFERENCES public.client_orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_repairs_passport_request_id
  ON public.repairs(passport_request_id)
  WHERE passport_request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_repairs_client_order_id
  ON public.repairs(client_order_id)
  WHERE client_order_id IS NOT NULL;
