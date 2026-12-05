-- Bind MobiMarket Care installation_id to in-stock device before sale
ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS care_installation_id TEXT NULL;

CREATE INDEX IF NOT EXISTS idx_devices_care_installation_id
  ON public.devices(care_installation_id)
  WHERE care_installation_id IS NOT NULL;
