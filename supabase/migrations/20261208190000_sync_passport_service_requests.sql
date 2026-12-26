BEGIN;

-- Sync passport_service_requests.status whenever the linked CRM repair moves stages.
CREATE OR REPLACE FUNCTION public.sync_passport_service_request_on_repair_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_status TEXT;
BEGIN
  IF NEW.passport_request_id IS NULL OR OLD.status IS NOT DISTINCT FROM NEW.status THEN
    RETURN NEW;
  END IF;

  v_next_status := CASE
    WHEN NEW.status IN ('diagnostics', 'awaiting_parts', 'in_progress') THEN 'in_progress'
    WHEN NEW.status IN ('ready', 'handed_over', 'completed') THEN 'resolved'
    WHEN NEW.status = 'cancelled' THEN 'cancelled'
    ELSE NULL
  END;

  IF v_next_status IS NOT NULL THEN
    UPDATE public.passport_service_requests
    SET
      status = v_next_status,
      updated_at = now()
    WHERE id = NEW.passport_request_id
      AND status IN ('open', 'in_progress')
      AND status IS DISTINCT FROM v_next_status;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_passport_service_request_on_repair_update ON public.repairs;
CREATE TRIGGER trg_sync_passport_service_request_on_repair_update
  AFTER UPDATE OF status ON public.repairs
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_passport_service_request_on_repair_update();

-- Backfill any existing service requests whose linked repair has already progressed.
UPDATE public.passport_service_requests psr
SET
  status = CASE
    WHEN r.status IN ('diagnostics', 'awaiting_parts', 'in_progress') THEN 'in_progress'
    WHEN r.status IN ('ready', 'handed_over', 'completed') THEN 'resolved'
    WHEN r.status = 'cancelled' THEN 'cancelled'
    ELSE psr.status
  END,
  updated_at = now()
FROM public.repairs r
WHERE r.passport_request_id = psr.id
  AND psr.status IN ('open', 'in_progress')
  AND r.status IN ('diagnostics', 'awaiting_parts', 'in_progress', 'ready', 'handed_over', 'completed', 'cancelled');

COMMIT;
