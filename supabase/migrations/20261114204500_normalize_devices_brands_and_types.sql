-- Normalize device brands (trim trailing spaces, unify case) and fix laptop/tablet categories
-- while preserving historical updated_at timestamps.

BEGIN;

ALTER TABLE public.devices DISABLE TRIGGER set_updated_at_devices;

-- 1. Trim whitespace on brand and model
UPDATE public.devices
SET
  brand = BTRIM(brand),
  model = BTRIM(model)
WHERE brand != BTRIM(brand) OR model != BTRIM(model);

-- 2. Fix Dell & HP laptops that were saved with default type = 'phone'
UPDATE public.devices
SET type = 'laptop'
WHERE LOWER(brand) IN ('dell', 'hp', 'lenovo', 'asus', 'acer')
  AND type = 'phone';

-- 3. Fix tablets saved as 'phone'
UPDATE public.devices
SET
  brand = 'Apple',
  model = 'iPad Air 2013',
  type = 'tablet'
WHERE id = 'cb2f8f0e-139d-4d90-bdcc-b530452c4b30';

UPDATE public.devices
SET type = 'tablet'
WHERE id = 'fe1f2cbd-9cd2-4560-9745-ffadeb77ed00'; -- Xiaomi Pad 5

-- 4. Fix brand/model swaps and case duplicates
UPDATE public.devices
SET
  brand = 'Apple',
  model = 'iPhone 14 Pro'
WHERE id = '39c9f3fa-43c9-4f80-aaa9-e76d696184ff';

UPDATE public.devices
SET brand = 'Poco'
WHERE brand = 'POCO';

UPDATE public.devices
SET
  brand = 'Samsung',
  model = 'GT-I'
WHERE id = 'd4350a94-b813-4ebf-ada0-17783c6c8bab';

UPDATE public.devices
SET brand = 'OnePlus'
WHERE brand = 'One Plus';

ALTER TABLE public.devices ENABLE TRIGGER set_updated_at_devices;

COMMIT;
