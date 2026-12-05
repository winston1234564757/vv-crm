# Sales Page Redesign & KPI Reports Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Масштабно перебудувати сторінку `/admin/sales` за стандартами `ui-craft-dense-dashboard`, `metrics-dashboard` та `lean-analytics`: перевести лейаут на компактну 3-вкладкову робочу область, додати повний KPI-блок із прибутком, маржею %, комісіями терміналу та порівнянням `Δ%` з попереднім періодом, додати звіти та CSV-експорт.

**Architecture:** Розширюємо серверну аналітику в `src/lib/data-sales.ts` (додаємо `cogs`, `grossProfit`, `marginPct`, `totalDiscounts`, `terminalFees`, попередній період для `Δ%`, та денний тренд `revenue` + `profit`). На рівні UI розділяємо `/admin/sales` на 3 чіткі вкладки (`?view=journal|reports|drilldown`), щоб оператор одразу бачив KPI-смугу та журнал операцій без скролу, а глибока аналітика й товарний drilldown жили в окремих табах.

**Tech Stack:** Next.js 16 App Router, TypeScript (strict), Supabase Postgres, Recharts (`AreaChart`), Tailwind CSS (4/8px grid, `tabular-nums`, semantic OKLCH palette), Vitest.

---

## Multi-Agent Brainstorming & Decision Log

| Role | Key Finding / Objection | Resolution |
|---|---|---|
| **Primary Designer** | 3-tab workspace (`Журнал та KPI`, `Звіти та прибуток`, `Товарна аналітика`), 5-KPI strip з `Δ%` та `Маржа %`, AreaChart (Оборот vs Прибуток), щільна таблиця з прибутком по чеку та CSV-експортом. | Прийнято як базовий дизайн. |
| **Skeptic / Challenger** | 1) Для `period = "all"` немає попереднього періоду для `Δ%`. 2) Прибуток ремонтів треба рахувати з урахуванням `repair_parts.unit_cost * quantity`, а продажі — з `sale_items.unit_cost * quantity`. | 1) Для `all` `Δ%` не показуємо (`null`). 2) У `data-sales.ts` рахуємо `cogs` однаково точно для обох джерел і тестуємо формулу юніт-тестом. |
| **Constraint Guardian** | `SalesDrilldown` (936 рядків) і важкі звіти не мають гальмувати відкриття журналу; URL-параметри (`view`, `period`, `page`, `q`, `cat`, `pay`, `sort`, `dir`) мають зберігатися. | `getSalesDrilldown` викликаємо лише коли `view === "drilldown"` (або ледаче), зберігаємо всі параметри в URL. |
| **User Advocate** | У шапці бракує швидкої кнопки `+ Новий продаж (POS)` та кнопки `Експорт CSV` (з UTF-8 BOM для коректної кирилиці в Excel). | Додаємо обидві кнопки в компактну шапку сторінки. |
| **Arbiter** | Усі заперечення вирішено. | **APPROVED** до виконання. |

---

### Task 1: Pure KPI & Delta Helpers + Unit Tests (TDD)

**Files:**
- Create: `src/lib/sales-kpi.ts`
- Test: `src/lib/__tests__/sales-kpi.test.ts`

**Step 1: Write the failing test**
Тестуємо:
- `computeDeltaPct(current, previous)`: повертає `null` якщо `previous <= 0`, інакше округлений до 0.1% відсоток зміни.
- `computeMarginPct(profit, revenue)`: повертає `0` при `revenue <= 0`, інакше `Math.round((profit / revenue) * 1000) / 10`.
- `previousPeriodWindow(from, to)`: повертає рівне за тривалістю вікно безпосередньо перед `from`.
- `buildSalesCsv(rows)`: формує CSV з UTF-8 BOM (`\uFEFF`), коректним екрануванням лапок і колонками `Дата;Тип;Клієнт;Позиції;Метод;Сума;Собівартість;Прибуток`.

**Step 2: Implement `src/lib/sales-kpi.ts` & verify Vitest PASS.**

---

### Task 2: Extend `getSalesAnalytics` & `SalesPage` Data Layer

**Files:**
- Modify: `src/lib/data-sales.ts`
- Modify: `src/app/admin/sales/period.ts` (додати підтримку `custom` діапазону `from`/`to` з URL)
- Modify: `src/app/admin/sales/page.tsx`

**Step 1:** У `SalesAnalyticsResult` додати поля:
- `cogs: number` (собівартість проданих товарів і запчастин у ремонтах)
- `grossProfit: number` (`revenue - cogs`)
- `marginPct: number`
- `totalDiscounts: number` (сума наданих знижок)
- `terminalFees: number` (сума комісій терміналу 1.3% із `transactions.fee_amount` / `terminal_fee`)
- `repairsRevenue: number` та `salesRevenue: number`
- `prev: { revenue: number; count: number; avgCheck: number; grossProfit: number } | null`
- `trend: Array<{ bucket: string; revenue: number; profit: number }>`
- У `byCategory` / `bySeller` додати `profit: number` для звіту маржинальності.

**Step 2:** У `SalesRow` (таблиця операцій) додати розраховані `costTotal` і `profit` (для кожного чека `sale` — сума `unit_cost * quantity`, для `repair` — сума `repair_parts`), а також `cashlessChannel` з `payment_splits`, щоб у таблиці був бейдж `💳 Термінал` / `📲 Переказ`.

**Step 3:** У `src/app/admin/sales/page.tsx` читати `?view=journal|reports|drilldown` (за замовчуванням `journal`), викликати `getSalesDrilldown` тільки коли `view === "drilldown"`.

---

### Task 3: Dense Command Header + 5-Card KPI Strip with `Δ%`

**Files:**
- Create: `src/app/admin/sales/SalesHeader.tsx`
- Create: `src/app/admin/sales/SalesKpiStrip.tsx`

**Step 1:** `SalesHeader.tsx` (за `ui-craft-dense-dashboard`):
- Ліворуч: заголовок `Продажі` + лічильник операцій (`tabular-nums`), нижче 3 таби робочої області (`📋 Журнал та KPI` | `📊 Звіти та маржа` | `🔍 Товарна аналітика`).
- Праворуч: перемикач періоду (`Сьогодні`, `7 днів`, `30 днів`, `Весь час`, `Свій період`), кнопка `Експорт CSV` і головна CTA-кнопка `+ Новий продаж (POS)` (`/admin/sales/pos`).

**Step 2:** `SalesKpiStrip.tsx` — 5 компактних щільних KPI-карток (`p-4`, `1px border`, `tabular-nums`, без важких тіней):
1. **Оборот** (`revenue`) + plain-text дельта `+12.4%` vs попередній період
2. **Валовий прибуток** (`grossProfit`) + **Маржа `X%`** + дельта
3. **Операцій** (`count`) + розбивка `Продажі: N · Ремонти: M · Гарантійних: K`
4. **Середній чек** (`avgCheck`) + дельта
5. **Знижки та комісії 1.3%** (`totalDiscounts + terminalFees`) з деталізацією `Знижки: X ₴ · Термінал: Y ₴`

---

### Task 4: Reports View (`SalesReportsTab.tsx`) — Charts & Margin Breakdowns

**Files:**
- Create: `src/app/admin/sales/SalesReportsTab.tsx`
- Modify: `src/app/admin/sales/SalesAnalytics.tsx` (або замінити на `SalesKpiStrip` + `SalesReportsTab` для чистоти)

**Step 1:** **Графік динаміки (Recharts `AreaChart`)** — дві серії на одному графіку:
- `Оборот` (основна лінія + gradient fill 15% → 0%)
- `Прибуток` (акцентна лінія `success` + легка заливка)
- Кастомний темний/контрастний тултіп з `Оборот`, `Прибуток`, `Маржа %`.
*(Дотримуємось `ui-craft-dense-dashboard`: жодних pie/donut/3D графіків!)*

**Step 2:** **Звіти по розрізах (4 картки з горизонтальними барами `Meter`)**:
- За категоріями (`Техніка`, `Аксесуари`, `Запчастини`, `Послуги`, `Ремонти`) — з показом **Обороту, Прибутку та Маржі %**.
- За методами оплати (`Готівка`, `Термінал -1.3%`, `Переказ 0%`).
- За продавцями — з показом **Обороту, Прибутку, Кількості чеків**.
- Зведення втрат/вирахувань: Знижки клієнтам vs Комісія терміналу `1.3%` vs Гарантійні видачі.

---

### Task 5: Upgraded Dense `SalesTable.tsx` + CSV Export

**Files:**
- Modify: `src/app/admin/sales/table.tsx`

**Step 1:** Ущільнити таблицю (`px-3 py-2`, `tabular-nums`, моноширинні ID/дати):
- Додати колонку **Прибуток / Маржа** (`+1 250 ₴ · 28%`) для кожного рядка!
- Для карткових оплат показувати точний бейдж `💳 Термінал` або `📲 Переказ` (замість просто `Картка`).
- Додати швидкі фільтр-чіпси над таблицею (`Усі`, `Зі знижкою`, `Висока маржа >30%`, `Гарантійні`).
- Підключити кнопку `Експорт CSV` (експортує поточну вибірку через `buildSalesCsv`).

---

### Task 6: Verification

**Step 1:** `npx vitest run` — усі юніт-тести (включно з `sales-kpi.test.ts`) проходять.
**Step 2:** `npx tsc --noEmit` — 0 помилок типізації.
**Step 3:** `npm run build` — production-збірка проходить без помилок.
