BEGIN;

CREATE TABLE public.passport_repairs (
  passport_id uuid NOT NULL REFERENCES public.device_passports(id) ON DELETE CASCADE,
  repair_id uuid NOT NULL REFERENCES public.repairs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (passport_id, repair_id)
);

CREATE INDEX passport_repairs_repair_idx ON public.passport_repairs (repair_id);
ALTER TABLE public.passport_repairs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.passport_repairs FROM anon, authenticated;
GRANT SELECT, INSERT ON public.passport_repairs TO service_role;

-- Preserve legacy links only when the CRM confirms both the customer and device.
INSERT INTO public.passport_repairs (passport_id, repair_id)
SELECT p.id, r.id
FROM public.device_passports p
JOIN public.sales s ON s.id = p.sale_id
JOIN public.repairs r ON r.id = p.repair_id
WHERE r.customer_id = s.customer_id
  AND r.inventory_device_id = p.device_id;

-- Repair activation previously accepted public receipt numbers and model matches.
-- Invalidate sessions issued through these legacy paths and require the private QR.
UPDATE public.repairs SET care_installation_id = NULL WHERE care_installation_id IS NOT NULL;

UPDATE public.device_passports p
SET client_session_hash = NULL,
    token_version = token_version + 1,
    diagnostic_id = CASE
      WHEN EXISTS (
        SELECT 1 FROM public.device_diagnostics d
        WHERE d.id = p.diagnostic_id AND d.repair_id IS NOT NULL
      ) THEN NULL
      ELSE p.diagnostic_id
    END,
    status = CASE
      WHEN p.revoked_reason = 'Заявку на ремонт скасовано'
        AND s.status NOT IN ('returned', 'cancelled', 'refunded')
      THEN 'active'
      ELSE p.status
    END,
    revoked_reason = CASE
      WHEN p.revoked_reason = 'Заявку на ремонт скасовано'
        AND s.status NOT IN ('returned', 'cancelled', 'refunded') THEN NULL
      ELSE p.revoked_reason
    END,
    repair_id = NULL,
    passport_type = 'sale',
    updated_at = now()
FROM public.sales s
WHERE s.id = p.sale_id AND p.repair_id IS NOT NULL;

UPDATE public.device_passports
SET client_session_hash = NULL, token_version = token_version + 1,
    installation_id = NULL, activation_count = 0, updated_at = now()
WHERE sale_id IS NULL AND repair_id IS NOT NULL;

ALTER TABLE public.device_passports ADD CONSTRAINT device_passports_single_source
  CHECK ((passport_type = 'sale' AND sale_id IS NOT NULL AND repair_id IS NULL)
      OR (passport_type = 'repair' AND repair_id IS NOT NULL AND sale_id IS NULL));

CREATE OR REPLACE FUNCTION public.sync_device_passport_on_repair_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.device_passports
    SET status = 'revoked', revoked_reason = 'Заявку на ремонт скасовано',
        client_session_hash = NULL, token_version = token_version + 1, updated_at = now()
    WHERE repair_id = NEW.id AND passport_type = 'repair' AND status <> 'revoked';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
