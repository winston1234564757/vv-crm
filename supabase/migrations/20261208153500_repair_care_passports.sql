-- Support repair warranty passports & Care app installation binding on repairs
ALTER TABLE public.device_passports
  ALTER COLUMN sale_id DROP NOT NULL;

ALTER TABLE public.device_passports
  ADD COLUMN IF NOT EXISTS repair_id UUID NULL REFERENCES public.repairs(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS passport_type TEXT NOT NULL DEFAULT 'sale' CHECK (passport_type IN ('sale', 'repair'));

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'device_passports_source_check'
  ) THEN
    ALTER TABLE public.device_passports
      ADD CONSTRAINT device_passports_source_check CHECK (sale_id IS NOT NULL OR repair_id IS NOT NULL);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_device_passports_repair_id
  ON public.device_passports(repair_id)
  WHERE repair_id IS NOT NULL;

ALTER TABLE public.repairs
  ADD COLUMN IF NOT EXISTS care_installation_id TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_repairs_care_installation_id
  ON public.repairs(care_installation_id)
  WHERE care_installation_id IS NOT NULL;

-- Auto-revoke repair passport when repair is cancelled
CREATE OR REPLACE FUNCTION public.sync_device_passport_on_repair_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'cancelled' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    UPDATE public.device_passports
    SET
      status = 'revoked',
      revoked_reason = 'Заявку на ремонт скасовано',
      client_session_hash = NULL,
      token_version = token_version + 1,
      updated_at = now()
    WHERE repair_id = NEW.id
      AND status = 'active';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_device_passport_on_repair_update ON public.repairs;
CREATE TRIGGER trg_sync_device_passport_on_repair_update
  AFTER UPDATE OF status ON public.repairs
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_device_passport_on_repair_update();
