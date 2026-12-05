-- Client Warranty Passports & Service Requests for MobiMarket Care APK
-- 1. device_passports
CREATE TABLE IF NOT EXISTS public.device_passports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id UUID NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  sale_item_id UUID NULL REFERENCES public.sale_items(id) ON DELETE SET NULL,
  device_id UUID NULL REFERENCES public.devices(id) ON DELETE SET NULL,
  diagnostic_id UUID NULL REFERENCES public.device_diagnostics(id) ON DELETE SET NULL,
  warranty_token_hash TEXT NOT NULL UNIQUE,
  client_session_hash TEXT NULL,
  installation_id TEXT NULL,
  token_version INTEGER NOT NULL DEFAULT 1,
  activation_count INTEGER NOT NULL DEFAULT 0,
  max_activations INTEGER NOT NULL DEFAULT 3,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked', 'expired')),
  revoked_reason TEXT NULL,
  warranty_start TIMESTAMPTZ NOT NULL,
  warranty_end TIMESTAMPTZ NOT NULL,
  warranty_terms_snapshot TEXT NULL,
  purchase_price NUMERIC(12,2) NULL,
  device_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  activated_at TIMESTAMPTZ NULL,
  last_seen_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_device_passports_sale_item
  ON public.device_passports(sale_item_id)
  WHERE sale_item_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_device_passports_sale_id
  ON public.device_passports(sale_id);

CREATE INDEX IF NOT EXISTS idx_device_passports_session_hash
  ON public.device_passports(client_session_hash)
  WHERE client_session_hash IS NOT NULL;

-- 2. passport_service_requests (max 1 open/in_progress request per passport)
CREATE TABLE IF NOT EXISTS public.passport_service_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  passport_id UUID NOT NULL REFERENCES public.device_passports(id) ON DELETE CASCADE,
  device_id UUID NULL REFERENCES public.devices(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'cancelled')),
  issue_category TEXT NOT NULL DEFAULT 'other',
  description TEXT NOT NULL,
  self_check_summary JSONB NULL,
  contact_phone TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_passport_service_requests_one_open
  ON public.passport_service_requests(passport_id)
  WHERE status IN ('open', 'in_progress');

CREATE INDEX IF NOT EXISTS idx_passport_service_requests_created_at
  ON public.passport_service_requests(created_at DESC);

-- 3. Serverless Postgres rate-limiting store
CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_expires_at TIMESTAMPTZ NOT NULL
);

CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key TEXT,
  p_max INTEGER,
  p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now TIMESTAMPTZ := now();
  v_count INTEGER;
BEGIN
  INSERT INTO public.api_rate_limits (key, count, window_expires_at)
  VALUES (p_key, 1, v_now + make_interval(secs => p_window_seconds))
  ON CONFLICT (key) DO UPDATE
  SET
    count = CASE
      WHEN api_rate_limits.window_expires_at <= v_now THEN 1
      ELSE api_rate_limits.count + 1
    END,
    window_expires_at = CASE
      WHEN api_rate_limits.window_expires_at <= v_now THEN v_now + make_interval(secs => p_window_seconds)
      ELSE api_rate_limits.window_expires_at
    END
  RETURNING count INTO v_count;

  RETURN v_count <= p_max;
END;
$$;

-- 4. Auto-revoke passport when sale is returned or cancelled
CREATE OR REPLACE FUNCTION public.sync_device_passport_on_sale_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status IN ('returned', 'cancelled', 'refunded') AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    UPDATE public.device_passports
    SET
      status = 'revoked',
      revoked_reason = COALESCE(NULLIF(trim(NEW.return_reason), ''), 'Товар повернено або замовлення скасовано'),
      client_session_hash = NULL,
      token_version = token_version + 1,
      updated_at = now()
    WHERE sale_id = NEW.id
      AND status = 'active';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_device_passport_on_sale_update ON public.sales;
CREATE TRIGGER trg_sync_device_passport_on_sale_update
  AFTER UPDATE OF status, return_reason ON public.sales
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_device_passport_on_sale_update();

-- 5. Enable Row Level Security
ALTER TABLE public.device_passports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passport_service_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated staff can manage device passports"
  ON public.device_passports
  FOR ALL
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated staff can manage passport service requests"
  ON public.passport_service_requests
  FOR ALL
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);
