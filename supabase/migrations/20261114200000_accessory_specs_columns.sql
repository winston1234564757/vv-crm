-- Додаємо структуровані технічні характеристики для кабелів, зарядних блоків та павербанків
ALTER TABLE public.accessories
  ADD COLUMN IF NOT EXISTS connector_in text,
  ADD COLUMN IF NOT EXISTS connector_out text,
  ADD COLUMN IF NOT EXISTS ports_count integer,
  ADD COLUMN IF NOT EXISTS power_watts integer;

-- ============================================================================
-- Автоматичний бекфіл існуючих кабелів (type = 'cable')
-- ============================================================================
UPDATE public.accessories
SET
  connector_in = CASE
    WHEN name ILIKE '%Type-C to%' THEN 'Type-C'
    WHEN name ILIKE '%USB to%' THEN 'USB-A'
    WHEN name ILIKE '%Lightning to%' THEN 'Lightning'
    WHEN name ILIKE '%Aux%' THEN 'AUX 3.5mm'
    ELSE connector_in
  END,
  connector_out = CASE
    WHEN name ILIKE '%to Type-C%' THEN 'Type-C'
    WHEN name ILIKE '%to Lightning%' THEN 'Lightning'
    WHEN name ILIKE '%to MicroUSB%' OR name ILIKE '%to Micro%' THEN 'Micro-USB'
    WHEN name ILIKE '%to AUX%' OR name ILIKE '%Aux%' THEN 'AUX 3.5mm'
    ELSE connector_out
  END,
  ports_count = 1,
  power_watts = CASE
    WHEN name ~* '100W' THEN 100
    WHEN name ~* '60W' THEN 60
    WHEN name ~* '30W' THEN 30
    WHEN name ~* '27W' THEN 27
    WHEN name ~* '20W' THEN 20
    WHEN name ~* '3A' THEN 18
    WHEN name ~* '2\.4A|2\.1A' THEN 12
    ELSE power_watts
  END
WHERE type = 'cable';

-- ============================================================================
-- Автоматичний бекфіл існуючих зарядних пристроїв (type = 'charger')
-- ============================================================================
UPDATE public.accessories
SET
  connector_in = CASE
    WHEN name ILIKE '%АЗП%' THEN '12-24V (АЗП)'
    ELSE '220V (МЗП)'
  END,
  connector_out = CASE
    WHEN name ILIKE '%1USB-A/2C%' THEN 'USB-A + 2×Type-C'
    WHEN name ILIKE '%1USB-A/1C%' THEN 'USB-A + Type-C'
    WHEN name ILIKE '%1USB-C%' THEN 'Type-C'
    WHEN name ILIKE '%1USB-A%' OR name ILIKE '%USB to%' THEN 'USB-A'
    ELSE 'Type-C'
  END,
  ports_count = CASE
    WHEN name ILIKE '%1USB-A/2C%' THEN 3
    WHEN name ILIKE '%1USB-A/1C%' THEN 2
    WHEN name ILIKE '%1USB-C%' OR name ILIKE '%1USB-A%' OR name ILIKE '%CS21A%' THEN 1
    ELSE 1
  END,
  power_watts = CASE
    WHEN name ~* '100W' THEN 100
    WHEN name ~* '67W' THEN 67
    WHEN name ~* '65W' THEN 65
    WHEN name ~* '45W' THEN 45
    WHEN name ~* '35W' THEN 35
    WHEN name ~* '30W' THEN 30
    WHEN name ~* '22\.5W' THEN 22
    WHEN name ~* '20W' THEN 20
    WHEN name ~* '18W' THEN 18
    ELSE power_watts
  END
WHERE type = 'charger';

-- ============================================================================
-- Автоматичний бекфіл існуючих павербанків (type = 'powerbank')
-- ============================================================================
UPDATE public.accessories
SET
  connector_in = 'Type-C',
  connector_out = CASE
    WHEN name ILIKE '%чотирма кабелями%' OR name ILIKE '%four cables%' THEN 'USB-A + Type-C + Кабелі'
    WHEN name ILIKE '%з БЗП з кабелем%' THEN 'Type-C + MagSafe + Кабель'
    WHEN name ILIKE '%з БЗП%' THEN 'Type-C + MagSafe'
    ELSE 'USB-A + Type-C'
  END,
  ports_count = CASE
    WHEN name ILIKE '%чотирма кабелями%' OR name ILIKE '%four cables%' OR name ILIKE '%Giant%' THEN 4
    WHEN name ILIKE '%з БЗП з кабелем%' THEN 2
    WHEN name ILIKE '%з БЗП%' THEN 1
    ELSE 3
  END,
  power_watts = CASE
    WHEN name ~* '100W' THEN 100
    WHEN name ~* '65W' THEN 65
    WHEN name ~* '22\.5W' THEN 22
    WHEN name ~* '20W' THEN 20
    ELSE 20
  END
WHERE type = 'powerbank';
