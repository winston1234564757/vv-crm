-- Hide glass reglue service from public storefront (storefront does not perform glass regluing)
UPDATE public.services
SET is_visible = false
WHERE name ILIKE '%переклей%';
