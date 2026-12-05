-- Відновлення історичних зв'язків sale_items для видалених дублікатів захисного скла та кабелів
-- (знайдених за записами в sales.notes)

-- 1. Redmi 14C / 17C / A4 / A5 / Poco C75 / C71 / M7 5G (7 проданих шт зі старого дубліката без слова "Чорний")
UPDATE public.sale_items
SET item_id = 'af3dbc7b-af5a-4188-b1bf-956463656421'
WHERE item_id = 'b6a1537a-5bd5-4571-9f55-e6843e6b1580';

-- 2. Samsung Galaxy A24 4G (3 продані шт зі старого дубліката)
UPDATE public.sale_items
SET item_id = 'd3f973ec-38b3-4721-8089-048c3c7edae8'
WHERE item_id = '41aa7d5f-4eea-4158-9955-91159433d1ab';

-- 3. Xiaomi Redmi Note 9s / Note 9 Pro / Note 9 Pro Max (3 продані шт зі старого дубліката)
UPDATE public.sale_items
SET item_id = '925a0507-3e8c-4581-b762-894da2341ea3'
WHERE item_id = 'e634134a-26e0-4bad-9bf9-57a1419c3f5e';

-- 4. Samsung Galaxy A07 / A06 / A08 (3 продані шт з двох видалених дублікатів)
UPDATE public.sale_items
SET item_id = '7fe34aaf-e08b-414d-b3ee-75c8b7f90f3e'
WHERE item_id IN (
  'b8946980-1f62-4833-a0f3-f313293fe7eb',
  'ba9a8e81-55aa-42d6-950b-fd9d14928852'
);

-- 5. Apple iPhone 12 Pro / 12 (6.1") (2 продані шт зі старого дубліката)
UPDATE public.sale_items
SET item_id = 'a3383077-6d99-4316-9ac1-117d0b42594c'
WHERE item_id = '5872c5fb-b3c4-4cba-967a-2d5876da70bf';

-- 6. Remax 3D для Apple iPhone 17 Pro Max (6.9") Чорний (1 продана шт)
UPDATE public.sale_items
SET item_id = '850aecd5-47e9-4be3-a185-b89c755d3962'
WHERE item_id = '64119e54-f4ac-4308-a393-7ead173008f8';

-- 7. Redmi Note 13 (1 продана шт)
UPDATE public.sale_items
SET item_id = '12698d33-f7f5-41f8-bafb-ff8865163bfa'
WHERE item_id = 'c97b2215-6616-48cd-a62a-dfdfb6f24870';

-- 8. Redmi 12 / 13 (1 продана шт)
UPDATE public.sale_items
SET item_id = 'b78c2df9-463f-41fb-8ebe-7dec64155492'
WHERE item_id = 'c7b0f483-0af9-49ba-b831-6aa0ee24e75a';

-- 9. Кабель Hoco U127 Power Type-C to Lightning (1.2m) (4 продані шт зі старого дубліката)
UPDATE public.sale_items
SET item_id = 'f1f99d8f-072f-498a-8690-079d14a77197'
WHERE item_id = '0c9641a7-900a-4562-a837-38fd1a71c8ea';

-- 10. Об'єднуємо продажі повних дублікатів SKLO 5D без слова "Чорний" (де stock = 0) з активними позиціями зі словом "Чорний":
-- iPhone 11 (6.1") / XR (4 продані шт)
UPDATE public.sale_items
SET item_id = 'af7d0707-1844-4cf1-8485-b18105f2bbb6'
WHERE item_id = '96773dc1-342e-48e8-8e7d-b762410aefd4';

-- iPhone 13 Pro Max / 14 Plus (6.7") SKLO 5D (2 продані шт)
UPDATE public.sale_items
SET item_id = '9f08fab2-5333-4fb8-95cc-a062f4a3c72f'
WHERE item_id = '3fbc0142-6e8c-49db-8765-4ff02d6797fd';
