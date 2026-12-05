-- Add compatibility specification columns for smart storefront recommendations
ALTER TABLE public.accessories
  ADD COLUMN IF NOT EXISTS screen_size text;

ALTER TABLE public.devices
  ADD COLUMN IF NOT EXISTS charging_port text,
  ADD COLUMN IF NOT EXISTS max_charging_watts integer;
