-- Keep internal POS item 'Чай' hidden, enable storefront visibility for real services,
-- and seed core repair services calibrated from the historical repairs database.

UPDATE public.services
SET is_visible = false
WHERE name ILIKE '%чай%';

UPDATE public.services
SET
  is_visible = true,
  duration_minutes = COALESCE(duration_minutes, 60),
  warranty_days = COALESCE(warranty_days, 30)
WHERE name NOT ILIKE '%чай%' AND status = 'active';

INSERT INTO public.services (category, name, price, duration_minutes, warranty_days, description, is_visible, status)
SELECT v.category, v.name, v.price, v.duration_minutes, v.warranty_days, v.description, true, 'active'
FROM (
  VALUES
    (
      'diagnostics',
      'Первинна діагностика пристрою',
      0,
      30,
      0,
      'Огляд майстром, перевірка живлення та вузлів пристрою з узгодженням точної вартості до початку робіт.'
    ),
    (
      'display',
      'Заміна дисплейного модуля смартфона',
      1600,
      90,
      90,
      'Встановлення нового дисплейного модуля (Original / високоякісна копія) з перевіркою сенсора, яскравості та True Tone.'
    ),
    (
      'display',
      'Заводська переклейка скла дисплея',
      600,
      120,
      90,
      'Збереження оригінальної матриці дисплея за заводськими стандартами, якщо екран показує без плям і смуг.'
    ),
    (
      'battery',
      'Заміна акумулятора (АКБ)',
      1600,
      60,
      90,
      'Встановлення нового акумулятора оригінальної або посиленої ємності з відновленням автономності та проклейкою корпусу.'
    ),
    (
      'charging',
      'Заміна роз''єму зарядки / нижньої плати (SUB)',
      800,
      60,
      90,
      'Усунення проблем із заряджанням, швидкою зарядкою та контактом кабелю (Type-C, Lightning, Micro-USB).'
    ),
    (
      'cleaning',
      'Чистка після вологи та відновлення плати',
      800,
      180,
      30,
      'Ультразвукова чистка материнської плати від корозії, відновлення доріжок і коннекторів після потрапляння рідини.'
    ),
    (
      'cleaning',
      'Чистка охолодження ноутбука / PS5 + заміна термопасти',
      1200,
      90,
      90,
      'Повне розбирання системи охолодження, видалення пилу та нанесення високопродуктивної термопасти (Arctic MX-4) або термопрокладок.'
    ),
    (
      'software',
      'Встановлення Windows + драйвери та налаштування',
      800,
      90,
      30,
      'Чисте встановлення Windows 10/11, офіційних драйверів, базових програм та оптимізація швидкодії ноутбука або ПК.'
    ),
    (
      'other',
      'Заміна мікрофона, динаміка або кнопок',
      800,
      60,
      90,
      'Відновлення чистого звуку розмовного чи поліфонічного динаміка, заміна мікрофона або шлейфу кнопок гучності/живлення.'
    ),
    (
      'board',
      'Компонентний ремонт материнської плати',
      1800,
      240,
      90,
      'Складна BGA-пайка контролерів живлення, модемів зв''язку, аудіокодеків та відновлення пристроїв, які не вмикаються.'
    ),
    (
      'cleaning',
      'Профілактика та ремонт принтерів (Canon / Epson)',
      800,
      120,
      30,
      'Чистка друкуючої головки, обслуговування СНПЧ, усунення друку смугами та ремонт вузла подачі паперу.'
    )
) AS v(category, name, price, duration_minutes, warranty_days, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.services s WHERE lower(btrim(s.name)) = lower(btrim(v.name))
);
