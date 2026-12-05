-- Move AUX audio cables from 'cable' to 'other' periphery category and clear false wattage on UPA33A
UPDATE public.accessories
SET
  type = 'other',
  power_watts = NULL
WHERE
  type = 'cable'
  AND (
    name ILIKE '%aux%'
    OR connector_in ILIKE '%aux%'
    OR connector_out ILIKE '%aux%'
  );
