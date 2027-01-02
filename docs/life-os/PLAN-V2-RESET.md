# Life OS · Єдиний майстер-план V2 (Web-first → Порт на Android)

> **Статус (02.01.2027):** **УСІ ФАЗИ F0–F8 ТА ANDROID 2.1.1 (22) ЗАВЕРШЕНО Й ВИКАЧЕНО НА ПРОД** (`https://mobimarket-ua.vercel.app`, `dpl_HhK3EqyVfJ62Auvh14FiR5ErFpqR`, коміти `d17aed9` + `14dcae1`, Android APK `2.1.1 (22)`, Checkpoint 118 у `docs/life-os/spec/00-CONTINUE.md`). Документ збережено як канон правил V2 та дорожню карту виконаних фаз.
> **Затверджений дизайн-канон V2:** `docs/life-os/design/DESIGN.md` (**Rhythm 2.0 Craft Edition**, затверджено власником `01.01.2027` на ПК + 390px, включно з матрицею унікалізації AAA-розділів).
> **Дизайн-специфікація:** `docs/superpowers/specs/2027-01-01-life-os-v2-design.md`
> **Незалежний QA-аудит бази `1.9.3`:** `docs/life-os/qa/2027-01-01-independent-full-qa.md`
> **Для всіх агентів:** виконувати строго по одній фазі; перед кодом Next.js читати `node_modules/next/dist/docs/`; застосовувати вказані скіли; жодних приватних даних із `~/.codex/life-os-private` у Git; жодного деплою без команди власника.

---

## 1. Узгоджена стратегія та 8 правил проти дрейфу

**Головна ідея V2:** Кожен розділ Life OS будується як **самостійний AAA-інструмент** (рівня Monobank, Linear/Things, Apple Fitness), об'єднаний спільною дизайн-мовою **«Ритм 2.0»**, чистою реляційною БД та командним центром «Сьогодні».

**Платформна стратегія:** Спочатку доводимо **Web-версію до 10/10** (зберігаючи зворотну сумісність API для поточного APK `1.9.3`), після чого виконуємо **чистий порт фінального затвердженого продукту на нативний Android** (`apps/life-os`) включно з автоматичним sync Mi Fitness → Health Connect.

### Залізні правила для кожного агента
1. **Прогресивна глибина:** на Рівні 1 екрана лише 3–5 ключових сенсів і 1–2 головні дії (читання ≤5 с); деталі/налаштування — на 1 клік далі.
2. **Анти-бюрократія:** створення в 1 поле + `Enter` + клікабельні чіпси; редагування inline з автозбереженням (явне «Підтвердити» — **тільки** для грошей).
3. **Ніяких нових фіч у `life_plans.body`:** усі зростаючі сутності живуть у власних таблицях Supabase з RLS і типізацією в `src/types/database.ts`.
4. **Нуль M0-латок і шаблонщини:** заборонені старі кольори (`#DDE4F0`, `#1338BE`, `#0B1220`, `bg-white`), `SectionBoard` як шаблон на кожній сторінці, `border-l-2`, голі `<details>/<progress>` і дрібні сині текстові стрілки.
5. **Візуальний гейт на старті:** спочатку виводимо й затверджуємо з власником еталонний візуал «Ритм 2.0» (F1 + перший екран F3) на живому Next.js, і тільки після «вогонь!» розповсюджуємо на решту екранів.
6. **Не вимагати ручної роботи там, де має бути готово/автоматично:** Кухня = готовий каталог 50+ бюджетних рецептів; Здоров'я = авто-синк Mi Fitness → Health Connect.
7. **Реальні перевірки:** жодних тестів «по статичному HTML-макету»; Playwright перевіряє реальний Next.js (390px + 1366px) + Vitest + `tsc` + `eslint`.
8. **Одна фаза за раз + чекпойнт `00-CONTINUE.md`** після кожної фази.

---

## 2. Затверджена дорожня карта (Порядок виконання)

| Порядок | Фаза | Статус | Що отримує власник | Скіли перед стартом |
|---|---|---|---|---|
| **1** | **F0 · Фундамент даних, швидкодія і єдиний двигун дня** | **✅ Готово (прод)** | Немає `409 STALE_PLAN`, немає ліміту 300 записів, швидкий SSR (Open-Meteo винесено в `/api/life/weather`), running balance у фінансах, поля задач під «Між клієнтами», єдиний мозок `selectDayFocus`, 16 міграцій `life*` живі в Supabase. | `supabase-postgres-best-practices`, `database-design`, `architecture`, `typescript-expert`, `life-os-finance` |
| **2** | **F1 · Дизайн-система «Ритм 2.0», Навігація + Візуальний гейт** | **✅ Готово (прод)** | Чиста бібліотека UI-примітивів (`src/components/life/ui/`), 0 старих M0-кольорів, сайдбар + мобільний dark dock + глобальний перемикач 5 режимів OS, затверджений візуальний канон Craft Edition. | `impeccable` (`docs/life-os/design`), `design-system-patterns`, `information-architecture`, `responsive-design` |
| **3** | **F3 · AAA «Мрії, Цілі, Проєкти й Задачі» + Ієрархія × 3 рівні** | **✅ Готово (прод)** | Бенто «Цілі й проєкти» без обкладинок, «Дерево року», 3-рівневі Мрії (12 градієнтів, WOOP), Цілі (4/12/52 тиж. + прямі задачі), Проєкти (`area`), 3-рівневі Задачі + 4-год Моноліти (`GlobalFocusTimer`), 5 подань задач, Шаблони між клієнтами (`≤20 хв`). | `impeccable`, `frontend-design`, `react-best-practices`, `nextjs-app-router-patterns` |
| **4** | **F4 · AAA «Фінанси й Борги»** *(«як у банкінгу!»)* | **✅ Готово (прод)** | Стрічка транзакцій як у Monobank із **running balance**, живі графіки витрат/доходів/категорій/капіталу, 2–5 с запис + 3-кол. `ExpensePicker`, «Вільно до платежу» + ліміти + відновлення архівних категорій, мотиватор боргів «−N днів / −M ₴», CRM-виплати. | `life-os-finance`, `impeccable`, `kpi-dashboard-design` |
| **5** | **F2 · Чистий бенто «Сьогодні»** | **✅ Готово (прод)** | Компактна головна **без панорами й без M0-хвоста**: 1 фокусна дія з `selectDayFocus` + «Я застряг» (3 опції), `QuickCaptureSheet`, живий пульс грошей / MobiMarket / Elastic Habits / боргів, план дня, тижневий мінімум, вечірній підсумок. | `impeccable`, `kpi-dashboard-design`, `react-best-practices` |
| **6** | **F5 · AAA «9 Сфер життя»** | **✅ Готово (прод)** | Окремі самостійні інструменти: **Люди (CRM + ДН + обіцянки → задачі) · Авто (Гараж, л/100 км, ₴/км) · Кухня (54 готові бюджетні рецепти України, порції, таймери, меню, авто-покупки, КБЖВ → Здоров’я) · Здоров’я (`/api/life/health/sync`) · Дім · Магазин (CEO) · Розвиток · Особисте**. | `impeccable`, `product-manager`, `frontend-design` |
| **7** | **F6 · AAA «Мій прогрес», «Аналітика», «Я», «Звички», «Налаштування»** | **✅ Готово (прод)** | 16-тижнева теплова карта + рівні 9 сфер (`/life/progress`), KPI `7/30/90 дн.` із дельтами (`/life/analytics`), 14-денне дзеркало «Пріоритети vs Реальні дії» (`/life/me`), AAA Elastic Habits (`/life/habits`), візуальний конструктор правил `Коли → Якщо → Тоді` + симулятор (`/life/settings`). | `kpi-dashboard-design`, `impeccable`, `life-os-qa`, `traceability-audit` |
| **8** | **F7 · Android 2.0.0 → 2.1.1 (`apps/life-os`) + Mi Fitness Health Connect + 8 інтерактивних Craft Bento віджетів** | **✅ Готово (прод `2.1.1 (22)`)** | **Затверджена Опція 1 + Підхід A:** нативна оболонка `2.1.1 (22)` із 100% Craft Edition V2 у захищеному WebView поверх HttpOnly `POST /api/life/auth/web-session`, **авто-синк Mi Fitness → Health Connect → Supabase** (7 днів + 6-год `WorkManager`, крос-північний сон), **8 живих інтерактивних Craft Bento віджетів** (відкриті суми без маскування, 10-хв автооновлення, 1-тап дії на місці + новий `HabitsWidget`), прозорий Compose-оверлей `QuickWidgetSheetActivity` (20+ витрат / 5 доходів + `+ Своя`, думки/задачі, Keystore-офлайн-черга), біометрія/PIN, `AlarmManager`, Quick Tile, Share, Craft Offline Companion. *(Debug keystore збережено для безшовного оновлення; окремий upload keystore — перед Google Play.)* | `life-os-android`, `android-compose-foundations`, `android-material3-compose`, `android-health-connect`, `life-os-qa` |
| **9** | **F8 · AAA Craft Edition `/life/inbox`, `/life/notes` та `/life/search`** | **✅ Готово (прод `14dcae1`)** | Закрито останні 3 legacy V1-маршрути: `/life/inbox` (інлайн-запис + 1-тап GTD-тріаж у `life_tasks` / Нотатки / V2 `life_aims` / Архів із Undo), `/life/notes` (вкладки `Усі / Нотатки / Щоденник / Перемоги / Експерименти`, 9 сфер `AREA_BENTO_THEMES`, «Цього дня раніше», `DrawerSheet` із фото/PDF/голосом), `/life/search` (живий пошук по реальних V2-таблицях `life_tasks`, `life_aims`, `life_projects`, `life_habits`, `life_area_entities`, `life_area_events`, журналу та 9 сферах). | `impeccable`, `test-driven-development`, `nextjs-app-router-patterns`, `verification-before-completion` |

---

## 3. Деталізація найближчих 4 ударних фаз (F0 → F1 → F3 → F4)

### Фаза 0 (F0) — Фундамент даних і швидкодії
**Файли / Міграції:**
- `supabase/migrations/20270101120000_life_v2_tables.sql` — розширення `life_tasks` (`estimated_minutes`, `interruptible`, `area`, `energy_level`, `waiting_on`, `depends_on_task_id`) + таблиці `life_aims`, `life_aim_projects`, `life_project_events`, `life_task_collections`, `life_habits`, `life_habit_logs`, `life_area_entities`, `life_area_events`, `life_measurements`, `life_meals`, `life_day_rules`, `life_profile` + RLS + індекси + non-destructive backfill із `life_plans.body`.
- `supabase/migrations/20270101120100_life_media_bucket.sql` — приватний Storage bucket `life-media` з owner-only RLS.
- `src/types/database.ts` — повна типізація всіх таблиць `life_*`.
- `src/lib/life/domain/day-focus.ts` — єдиний детермінований двигун `selectDayFocus(...)` (замінює конфлікт `next-action.ts` vs `day-guide.ts`) + спільна фікстура `tests/fixtures/life-os/day-focus.json`.
- `src/lib/life/domain/finance.ts` — додати серверну функцію `withRunningBalances(accounts, transactions)` у цілих копійках (для Monobank-стрічки в F4).
- `src/app/api/life/weather/route.ts` — винести Open-Meteo з SSR `loadPlan()` в кешований API (TTL 30 хв).
- `src/lib/life/services/aims.ts`, `collections.ts`, `habits.ts` — чисті точкові сервіси з валідацією Zod.

**Перевірка F0:**
- Vitest: нові тести `day-focus.test.ts`, `running-balance.test.ts`, `aims-service.test.ts` + усі існуючі `1083` тести зелені.
- SQL / RLS: перевірка ізоляції 2 користувачів + backfill без втрат + збереження сумісності `life_plans`.
- `tsc --noEmit` + `eslint` зелені; SSR `/life` більше не викликає `open-meteo.com`.

---

### Фаза 1 (F1) — Дизайн-система «Ритм 2.0», Навігація + Візуальний гейт
**Файли:**
- `src/app/life/life-theme.module.css` — оновлені токени «Ритм 2.0» (додати палітру 12 OKLCH-градієнтів для мрій, поверхні, типографіку, тіні/радіуси, темні фінтех-поверхні для контрастних блоків).
- `src/components/life/ui/` — чистий UI-кіт: `BentoCard.tsx`, `HeroCard.tsx`, `SlideOver.tsx`, `BottomSheet.tsx`, `Chip.tsx`, `SegmentedControl.tsx`, `Charts.tsx` (Sparkline, BarChart, ProgressRing, Donut, Heatmap), `EmptyState.tsx`.
- `src/components/life/LifeShell.tsx` — сайдбар строго за Q&A 28.9.2 (Пошук + `+ Додати`, 6 основних розділів, компактні *Закріплені* та згорнуті *Сфери*, внизу *Я* та *Налаштування*; 0 синіх текстових стрілок).
- **Візуальний гейт (перший екран F3 на реальному Next.js):** зібрати й показати власнику скріни на 390px + 1366px перед повним розгортанням F3/F4/F2.

---

### Фаза 3 (F3) — AAA «Мрії, Цілі, Проєкти й Задачі»
**Файли:**
- `src/app/life/(app)/plans/page.tsx` + `src/app/life/(app)/plans/[id]/page.tsx` + `src/components/life/plans/`:
  - `PlansHub.tsx` (бенто-вхід без обкладинок + перемикач `Огляд / Галерея / Список / Дерево року / Інкубатор / Архів`),
  - `YearTreePlanner.tsx` (інтерактивне дерево планування року з клавіатури `Enter` / `Tab`),
  - `DreamsWorkspace.tsx` (12 градієнтів + 4 подання: Великі картки, Дошка бажань, За сферами, Карта `1 / 3 / 5 / 10 років`),
  - `ProjectDashboard.tsx` (власний налаштовуваний бенто-дашборд проєкту, 3 пресети, 5 вкладок, `many-to-many` зв'язки з цілями без подвійного обліку витрат/задач).
- `src/app/life/(app)/tasks/page.tsx` + `src/components/life/tasks/`:
  - `TasksWorkspace.tsx` (5 подань: Список, Канбан, Матриця Ейзенхауера, Дерево, Фокус; смарт-добірки включно з «Між клієнтами ≤10 хв»),
  - `TaskRowInline.tsx` (1-клік чіпси дати/тривалості/пріоритету/підзадач прямо в рядку),
  - `TaskDetailDrawer.tsx` (права панель на ПК / BottomSheet на мобілці з автозбереженням і переходом на повний екран зі збереженням позиції).

---

### Фаза 4 (F4) — AAA «Фінанси й Борги» (рівень Monobank)
**Файли:**
- `src/components/life/finance/` (повна зачистка M0-стилів `#DDE4F0`/`#1338BE`/`bg-white`):
  - `FinanceOverview.tsx` (насичений hero-блок «Вільно до платежу» + авто-денний орієнтир + живий графік витрат + топ-категорії + найближчі платежі + рахунки + CRM-виплати),
  - `BankingFeed.tsx` (стрічка транзакцій як у Monobank: групування по днях, денний підсумок, **running balance після кожної операції**, фільтри, права панель деталей/редагування),
  - `QuickTransactionDrawer.tsx` (2–5 с запис витрати/доходу/переказу, фокус на сумі, шаблони, закріплені + часті категорії),
  - `BudgetUnified.tsx` (календар платежів і резервів + місячні ліміти по категоріях в одному чистому просторі),
  - `FinanceAnalytics.tsx` (графіки доходів/витрат, категорій, чистого капіталу, ціни в годинах роботи).
- `src/components/life/debts/DebtsWorkspace.tsx`:
  - Повний переїзд на фіолетову палітру «Ритм 2.0» (`#6C3CCE`), графік погашення, **мотиватор «−N днів до свободи · −M ₴ переплати»** (Q&A 27.7) і підказка при несподіваному доході.

---

## 4. Критерії завершення кожної фази (QA Gate)

Фаза вважається закритою **тільки** коли:
1. `npx tsc --noEmit` = 0 помилок, `0` `any`.
2. `npx eslint` на змінених файлах = 0 помилок.
3. `npx vitest run` = 100% PASS (включно з новими тестами фази).
4. `grep` не знаходить старих M0-кольорів у змінених UI-файлах.
5. Пройдено перевірку на **реальному Next.js** (390px + 1366px) зі скріншотами та підтвердженням власника.
6. Оновлено верх `docs/life-os/spec/00-CONTINUE.md`.
