# Life OS · Єдиний майстер-план V2 (Web-first → Порт на Android)

> **Статус:** Синхронізовано з усіма рішеннями Q&A 01–92.1 та `grill-me` + `brainstorming` (Раунди 1–4 від 01.01.2027).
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

| Порядок | Фаза | Що отримує власник | Скіли перед стартом |
|---|---|---|---|
| **1** | **F0 · Фундамент даних, швидкодія і єдиний двигун дня** | Немає `409 STALE_PLAN`, немає ліміту 300 записів, швидкий SSR (Open-Meteo винесено), running balance у фінансах, поля задач під «Між клієнтами», єдиний мозок `selectDayFocus`, чистий `database.ts`. | `supabase-postgres-best-practices`, `database-design`, `architecture`, `typescript-expert`, `life-os-finance` |
| **2** | **F1 · Дизайн-система «Ритм 2.0», Навігація + Візуальний гейт** | Чиста бібліотека UI-примітивів (`src/components/life/ui/`), 0 старих M0-кольорів, сайдбар на 6 основних розділів, перша жива вітрина на затвердження власнику. | `impeccable` (`docs/life-os/design`), `design-system-patterns`, `information-architecture`, `responsive-design` |
| **3** | **F3 · AAA «Мрії, Цілі, Проєкти й Задачі»** *(під планування року!)* | Бенто «Цілі й проєкти» без обкладинок, швидке «Дерево року» з клавіатури, Мрії з 12 градієнтами й 4 поданнями (1/3/5/10 р.), власний бенто-дашборд кожного проєкту, 5 подань задач, inline-чіпси, права панель, добірка «Між клієнтами». | `impeccable`, `frontend-design`, `react-best-practices`, `nextjs-app-router-patterns` |
| **4** | **F4 · AAA «Фінанси й Борги»** *(«як у банкінгу від завтра!»)* | Стрічка транзакцій як у Monobank із **running balance**, живі графіки витрат/доходів/категорій/капіталу, 2–5 с запис витрати, порядок у бюджетах («Вільно до платежу» + авто-денний ліміт), мотиватор боргів «−N днів / −M ₴», CRM-виплати. | `life-os-finance`, `impeccable`, `kpi-dashboard-design` |
| **5** | **F2 · Чистий бенто «Сьогодні»** | Компактна головна **без панорами й без M0-хвоста**: 1 фокусна дія з єдиного двигуна + «Я застряг» (3 опції), швидкі дії, 4–6 живих віджетів (гроші, MobiMarket, план дня, звички, тижневий мінімум / важка зміна, цілі/борги). | `impeccable`, `kpi-dashboard-design`, `react-best-practices` |
| **6** | **F5 · AAA «9 Сфер життя» (по одному модулю)** | Окремі повноцінні інструменти замість `JournalEditor`: **1) Люди (CRM) → 2) Авто (Гараж) → 3) Кухня (50+ готових рецептів, порції, таймер, меню, покупки) + Дім → 4) Здоров'я (підготовка під авто-синк Mi Fitness) → 5) Магазин (CEO) → 6) Розвиток + Особисте**. | `impeccable`, `product-manager`, `frontend-design` |
| **7** | **F6 · AAA «Мій прогрес», «Аналітика», «Я», «Звички», «Налаштування»** | 3 розведені інструменти зі справжніми графіками, 4 типи звичок + heatmap, візуальні правила `Коли → Якщо → Тоді`, повноцінний `/life/settings`, живий E2E Playwright-сьют. | `kpi-dashboard-design`, `impeccable`, `life-os-qa`, `traceability-audit` |
| **8** | **F7 · Чистий порт на нативний Android (`apps/life-os`) + Mi Fitness Sync** | Перенесення всього затвердженого Web V2 у Compose Material 3 (`ModalBottomSheet`), фоновий авто-синк **Mi Fitness → Health Connect → Supabase**, production signing keystore, Android Lint, шифрування сесії в Keystore, приймання на фізичному Samsung Galaxy A15 + Redmi Watch. | `life-os-android`, `android-compose-foundations`, `android-material3-compose`, `android-health-connect`, `life-os-qa` |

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
