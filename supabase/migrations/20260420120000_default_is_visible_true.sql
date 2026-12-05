-- Set is_visible = true by default for accessories, devices, and services
ALTER TABLE public.accessories ALTER COLUMN is_visible SET DEFAULT true;
ALTER TABLE public.devices ALTER COLUMN is_visible SET DEFAULT true;
ALTER TABLE public.services ALTER COLUMN is_visible SET DEFAULT true;

-- Enable storefront visibility for existing active accessories
UPDATE public.accessories
SET is_visible = true
WHERE status = 'active' AND is_visible = false;
