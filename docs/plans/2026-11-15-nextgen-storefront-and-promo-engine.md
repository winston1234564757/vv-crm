# Next-Gen Storefront, Promo & Banner Engine Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Перетворити онлайн-вітрину `/shop` (та кореневий маршрут `/`) на першокласний e-commerce магазин нового покоління з повноцінним БД-орієнтованим Promo & Banner Engine, багаторівневою навігацією та миттєвим пошуком, пакетними комплектами, інтерактивними воронками ремонту/Trade-In і наскрізною інтеграцією промокодів/знижок у POS-касу CRM.

**Architecture:**
- **Promo & Banner Engine (DB + Server-Authoritative Pricing):** Нові таблиці `shop_banners`, `shop_promotions`, `shop_bundles`, `trade_in_requests` та `public_rate_limits` із рольовим RLS (`owner` | `manager`, 0 політик для `anon`). Ціни, закреслені `old_price`, знижки на комплекти (макс. 1 акційний аксесуар на 1 пристрій) та промокоди (партнерські з `partners.promo_code` або акційні з `shop_promotions` з перехресною унікальністю) перераховуються атомарно на боці БД у `create_public_storefront_order` та успадковуються POS-продажем `createMultiSaleAction` → `process_pos_sale`.
- **Next.js 16 Caching & Security:** Публічні каталоги, банери, комплекти та контакти кешуються через `unstable_cache` (TTL 60s + `revalidateTag(tag, { expire: 0 })` на мутаціях), причому фільтрація часових вікон `starts_at`/`ends_at` виконується під час рендеру поза кешем. Миттєвий пошук винесено в легкий `/api/shop/search` (додано в `src/proxy.ts`), а `src/app/manifest.ts` переводиться на `start_url: '/admin'` перед ввімкненням `redirect('/shop')` на `/`.
- **Conversion-First UI & Navigation (OKLCH v3):** Не-sticky Top Announcement Bar, компактний 1-рядковий мобільний `ShopHeader` (4 слоти на 360px + drawer меню + fullscreen search modal) і динамічне десктопне меню з реального каталогу, Hero-карусель з автоматичним згортанням промо-верху при активних фільтрах/пошуку, горизонтальні scroll-snap полиці, 6-пунктний стандарт діагностики вище каталогу, єдиний стан кошика/промокодів між `CartDrawer` і `CheckoutModal`, та адмін-центр `/admin/storefront`.

**Tech Stack:** Next.js 16.2.7 (App Router, `next/image`, Server Actions, `revalidateTag(tag, { expire: 0 })`), React 19, TypeScript (strict, zero `any`), Tailwind CSS v4 (OKLCH tokens), Framer Motion (`AnimatePresence mode="popLayout"`), Zod 4, Supabase PostgreSQL + Storage (`crm_media`), Vitest.

**Skills Referenced:**
- `@storefront-best-practices` (`reference/components/navbar.md`, `megamenu.md`, `hero.md`, `search.md`, `features/promotions.md`, `layouts/home-page.md`, `agent-friendly.md`)
- `@cro`, `@copywriting`, `@marketing-psychology`, `@popups`, `@offers`, `@pricing`
- `@site-architecture`, `@seo-ecommerce`, `@navigation-patterns`, `@ux-heuristics`
- `@supabase-postgres-best-practices`, `@nextjs-best-practices`

---

## Multi-Agent Brainstorming Summary & Decision Log

**Process Disposition:** `APPROVED` (Phase 3 Integrator/Arbiter verdict after sequential Skeptic/Challenger → Constraint Guardian → User Advocate review).

| # | Decision / Issue | Rejected / Naive Alternative | Final Accepted Resolution & Rationale |
|---|---|---|---|
| D1 | Root `/` & Staff PWA | Render storefront directly on `/` or leave `manifest.ts` untouched | `src/app/page.tsx` redirects `/` → `/shop`; `src/app/manifest.ts` updates `start_url` to `"/admin"` so installed Staff PWAs continue opening CRM; neutral footer link `"Вхід для персоналу"`. |
| D2 | Promo Codes (`partners` vs `shop_promotions`) | Separate `shop_promotions` ignoring `partners.promo_code` | `partners` stays source of truth for partner codes (`status = 'active'`). `shop_promotions` stores public promo codes with normalized `UPPER(BTRIM(code))` and DB trigger + dual-action uniqueness check against `partners.promo_code`. |
| D3 | `usage_limit` & Bot Exhaustion | Increment `used_count` during unconfirmed public order creation | Do NOT burn `usage_limit` on unconfirmed bookings (`create_public_storefront_order`). Increment `shop_promotions.used_count` atomically inside POS/confirmed sale (`process_pos_sale` / order completion) guarded against double-counting. |
| D4 | Order → POS Discount Inheritance | Storefront discounts dropped when cashier converts order | Extend `client_orders` (`partner_id`, `subtotal_amount`, `bundle_discount_amount`, `discount_amount`), `getOrderForCheckout`, `POSClient`, `createMultiSaleAction`, and `process_pos_sale` to inherit fixed/bundle UAH discounts and `partner_id` cleanly. |
| D5 | Discount Stacking & `old_price` | Unbounded stacking across services & devices | Only `devices` and `accessories` allow `old_price CHECK (old_price IS NULL OR old_price > price)` (never `services`). Admin price bumps auto-clear `old_price` if `price >= old_price`. Stacking order: Catalog `price` → Bundle (`max 1` discounted matching accessory per device) → Promo code on eligible remainder, clamped `agreed_price >= 0`. |
| D6 | Trade-In Storage | Overload `client_orders` with `order_type = 'trade_in'` | Dedicated `trade_in_requests` table (`new → reviewed → completed | rejected`, `estimated_price`, `manager_note`) — zero pollution of `client_orders`, `client_order_items`, `/track`, or POS. |
| D7 | Durable Rate Limit & No DB Click Writes | In-memory `Map` + anonymous `shop_banners.clicks_count` updates | Drop `clicks_count`/`views_count` DB writes (use UTM/client analytics). Replace `Map` with Postgres `public_rate_limits` + `check_public_rate_limit` RPC. `verifyPromoCodeAction` returns normalized generic errors without leaking partner PII. |
| D8 | Next.js 16 Caching & Schedules | Uncached `force-dynamic` or SQL-filtered `starts_at`/`ends_at` | `unstable_cache` (TTL 60s) + `revalidateTag(tag, { expire: 0 })` across all mutations; `starts_at`/`ends_at` filtered in JS at render time so scheduled promos activate/expire on time. |
| D9 | Mobile 360px Ergonomics & Search | 2-row sticky header + dual search inputs + 1300px banner tunnel | Non-sticky dismissible `AnnouncementBar`, 1-row 4-slot mobile `ShopHeader`, single `/api/shop/search` instant search, auto-collapse of Hero/Shelves/In-Feed Banner whenever filters/search are active on `/shop`, horizontal scroll-snap shelves on `< sm`, max 1 badge on mobile product photo, unified `CartProvider` state & `hasActiveOverlay` for `MobileCartBar`. |
| D10 | Banner Image Upload Size Limit | Uploading 2 raw images via Server Action (`4mb` ceiling) | Direct client upload from authenticated `owner`/`manager` to Supabase Storage `crm_media` (with client-side size/ratio guidance) + admin cleanup via `createAdminClient()` on replace/delete. |

---

## Phase 0: Database Schema, Security RLS, Rate Limiting & POS Integration

### Task 1: Storefront Promo, Banners, Bundles, Trade-In & Rate-Limit Migration

**Files:**
- Create: `supabase/migrations/20261115180000_nextgen_storefront_promo_engine.sql`

**Step 1: Author the idempotent migration**

Include in `supabase/migrations/20261115180000_nextgen_storefront_promo_engine.sql`:

1. **`devices` & `accessories` merchandising columns:**
   - `ALTER TABLE public.devices ADD COLUMN IF NOT EXISTS old_price integer;`
   - `ALTER TABLE public.devices ADD COLUMN IF NOT EXISTS promo_badge text;`
   - `ALTER TABLE public.devices ADD COLUMN IF NOT EXISTS is_featured boolean NOT NULL DEFAULT false;`
   - `ALTER TABLE public.devices DROP CONSTRAINT IF EXISTS devices_old_price_gt_price;`
   - `ALTER TABLE public.devices ADD CONSTRAINT devices_old_price_gt_price CHECK (old_price IS NULL OR old_price > price);`
   - Same columns + `accessories_old_price_gt_price` constraint on `public.accessories`.
   - Partial index `idx_devices_featured_shop ON public.devices(created_at DESC) WHERE is_visible = true AND status = 'in_stock' AND is_featured = true;` and `idx_accessories_featured_shop` on `accessories`.
2. **`client_orders` promo & breakdown columns:**
   - `ALTER TABLE public.client_orders ADD COLUMN IF NOT EXISTS partner_id uuid REFERENCES public.partners(id) ON DELETE SET NULL;`
   - `ALTER TABLE public.client_orders ADD COLUMN IF NOT EXISTS subtotal_amount integer NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0);`
   - `ALTER TABLE public.client_orders ADD COLUMN IF NOT EXISTS bundle_discount_amount integer NOT NULL DEFAULT 0 CHECK (bundle_discount_amount >= 0);`
   - `ALTER TABLE public.client_orders ADD COLUMN IF NOT EXISTS discount_amount integer NOT NULL DEFAULT 0 CHECK (discount_amount >= 0);`
   - `ALTER TABLE public.client_orders ADD COLUMN IF NOT EXISTS promo_applied_at_sale boolean NOT NULL DEFAULT false;` (prevents double increment of `used_count` if POS sale is retried/edited).
3. **New Tables (all with RLS enabled, 0 `anon` policies, `authenticated` restricted to `owner`/`manager` via `profiles` lookup):**
   - `public.shop_banners`:
     - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
     - `slot text NOT NULL CHECK (slot IN ('top_bar', 'hero', 'catalog_inline', 'cart_nudge'))`
     - `title text NOT NULL`, `subtitle text`, `badge_text text`
     - `cta_label text`, `cta_href text`, `secondary_cta_label text`, `secondary_cta_href text`
     - `image_url text`, `mobile_image_url text`
     - `theme text NOT NULL DEFAULT 'inverse' CHECK (theme IN ('inverse', 'accent', 'surface', 'warning'))`
     - `promo_code text`
     - `target_category text NOT NULL DEFAULT 'all' CHECK (target_category IN ('all', 'devices', 'accessories', 'services'))`
     - `priority integer NOT NULL DEFAULT 100`
     - `is_active boolean NOT NULL DEFAULT true`
     - `starts_at timestamptz`, `ends_at timestamptz`
     - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
     - `CONSTRAINT shop_banners_dates_valid CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)`
   - `public.shop_promotions`:
     - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
     - `code text NOT NULL` (normalized uppercase via trigger `UPPER(BTRIM(NEW.code))`, unique index on `UPPER(BTRIM(code))`)
     - `title text NOT NULL`, `description text`
     - `discount_type text NOT NULL CHECK (discount_type IN ('percent', 'fixed'))`
     - `discount_value integer NOT NULL CHECK (discount_value > 0)`
     - `min_order_amount integer NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0)`
     - `max_discount_amount integer CHECK (max_discount_amount IS NULL OR max_discount_amount > 0)`
     - `applies_to text NOT NULL DEFAULT 'all' CHECK (applies_to IN ('all', 'devices', 'accessories'))`
     - `usage_limit integer CHECK (usage_limit IS NULL OR usage_limit > 0)`
     - `used_count integer NOT NULL DEFAULT 0 CHECK (used_count >= 0)`
     - `is_public boolean NOT NULL DEFAULT false`
     - `is_active boolean NOT NULL DEFAULT true`
     - `starts_at timestamptz`, `ends_at timestamptz`
     - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
     - `CONSTRAINT shop_promotions_percent_cap CHECK (discount_type <> 'percent' OR discount_value <= 100)`
     - `CONSTRAINT shop_promotions_dates_valid CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)`
   - Cross-table promo uniqueness triggers on `shop_promotions` (`BEFORE INSERT OR UPDATE`) AND `partners` (`BEFORE INSERT OR UPDATE`) checking `UPPER(BTRIM(code))` does not collide with the other table.
   - `public.shop_bundles`:
     - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
     - `title text NOT NULL`
     - `trigger_item_type text NOT NULL DEFAULT 'device' CHECK (trigger_item_type IN ('device'))`
     - `trigger_device_type text` (`NULL` = any device, `'phone'`/`'laptop'` etc.)
     - `target_accessory_type text NOT NULL` (e.g. `'glass'`, `'case'`, `'charger'`, `'cable'`)
     - `discount_type text NOT NULL CHECK (discount_type IN ('percent', 'fixed'))`
     - `discount_value integer NOT NULL CHECK (discount_value > 0)`
     - `priority integer NOT NULL DEFAULT 100`
     - `is_active boolean NOT NULL DEFAULT true`
     - `starts_at timestamptz`, `ends_at timestamptz`
     - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
     - `CONSTRAINT shop_bundles_percent_cap CHECK (discount_type <> 'percent' OR discount_value <= 100)`
   - `public.trade_in_requests`:
     - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
     - `customer_name text NOT NULL`, `customer_phone text NOT NULL`, `phone_key text NOT NULL`
     - `device_model text NOT NULL`, `storage text`, `condition_note text`
     - `battery_health integer CHECK (battery_health IS NULL OR (battery_health >= 1 AND battery_health <= 100))`
     - `desired_device_id uuid REFERENCES public.devices(id) ON DELETE SET NULL`
     - `preferred_messenger text CHECK (preferred_messenger IS NULL OR preferred_messenger IN ('telegram', 'viber', 'whatsapp', 'call'))`
     - `messenger_contact text`
     - `status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'completed', 'rejected'))`
     - `estimated_price integer CHECK (estimated_price IS NULL OR estimated_price >= 0)`
     - `manager_note text`
     - `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`
   - `public.public_rate_limits`:
     - `rate_key text PRIMARY KEY`, `window_started_at timestamptz NOT NULL DEFAULT now()`, `hit_count integer NOT NULL DEFAULT 1`
     - RLS enabled, zero policies (only `SECURITY DEFINER` / `service_role`).
4. **Durable Rate-Limit RPC `public.check_public_rate_limit(p_key text, p_window_seconds integer, p_max_hits integer) RETURNS boolean`** (`SECURITY DEFINER`, `GRANT EXECUTE` only to `service_role`).
5. **Storage `crm_media` check:** Ensure authenticated `owner` / `manager` can insert/update/delete inside `banners/` prefix in `crm_media` (complementing existing `20260613000000_storage_buckets.sql`), plus public read preserved.
6. **Note on `sales` & `process_pos_sale`:** Check existing `process_pos_sale` signature in `20260829162400_financial_system_bugfixes.sql` and ensure `sales` supports `fixed_discount` or exact `discount` amount alongside `partner_id` & `promo_code_used` (Task 3).

**Step 2: Apply migration & verify via Supabase CLI / MCP per `docs/MIGRATIONS.md`**

Run: inspect existing migration push workflow in `docs/MIGRATIONS.md` or apply via `supabase_mcp` `apply_migration`.
Expected: Migration applies cleanly with zero errors; RLS verified enabled on all 5 new tables.

**Step 3: Commit**

```bash
git add supabase/migrations/20261115180000_nextgen_storefront_promo_engine.sql
git commit -m "feat(db): add storefront banners, promotions, bundles, trade-in requests, and rate-limit schema"
```

---

### Task 2: Strict Types, Constraint Error Mapping & Pure Pricing Engine Tests (TDD)

**Files:**
- Create: `src/lib/shop-pricing.ts`
- Create: `src/lib/__tests__/shop-pricing.test.ts`
- Modify: `src/types/shop.ts`
- Modify: `src/types/orders.ts`
- Modify: `src/types/database.ts` (sync `client_orders`, `client_order_items`, `process_pos_sale`, `shop_banners`, `shop_promotions`, `shop_bundles`, `trade_in_requests`, `devices`/`accessories` new columns — eliminate `as any`)
- Modify: `src/lib/utils/errors.ts:27-43` (map `shop_promotions_code_unique`, `partners_promo_code_unique`, `devices_old_price_gt_price`, `accessories_old_price_gt_price`, cross-table promo collision trigger errors)

**Step 1: Write failing pricing engine unit tests (`src/lib/__tests__/shop-pricing.test.ts`)**

Test deterministic pricing rules shared between client preview & server validation:
- `calculateBundleDiscounts`:
  - 1 `device` (`phone`) + 1 matching `accessory` (`glass` @ 500 UAH) with 15% bundle → `bundleDiscount = 75`, accessory discounted to `425`.
  - 1 `device` + 3 matching `glass` accessories → **max 1 discounted unit per device in cart** (only 1 unit gets `-75`, other 2 at full price).
  - 2 `devices` + 2 matching accessories → 2 discounted units (1 per device).
  - Best matching bundle rule wins when multiple rules target same `accessory_type`.
- `calculatePromoDiscount`:
  - `percent` promo with `max_discount_amount` cap.
  - `fixed` promo larger than eligible total → clamped so `finalTotal >= 0`.
  - `min_order_amount` evaluated against subtotal after `old_price` (catalog price) and before/after bundle consistently (explicit rule: evaluated on `subtotalAfterBundle` or `subtotal` — standardize on `subtotal` before promo, documented in code + UI).
  - `applies_to = 'accessories'` only discounts accessory net total (after bundle discount), never devices.
- `calculateFreeShippingProgress`:
  - Threshold `0` or `null` → disabled (`enabled: false`).
  - Threshold `3000`, current `2200` → `remaining: 800`, `unlocked: false`, `percent: 73`.
  - Threshold `3000`, current `3500` → `remaining: 0`, `unlocked: true`, `percent: 100`.

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/shop-pricing.test.ts`
Expected: FAIL with missing module `@/lib/shop-pricing`

**Step 3: Implement `src/lib/shop-pricing.ts`, update `src/types/shop.ts`, `src/types/orders.ts`, `src/types/database.ts`, and `src/lib/utils/errors.ts`**

- Export pure TypeScript functions (zero `any`): `computeCartPricingBreakdown(...)`, `computeFreeShippingProgress(...)`, `computeDiscountPercent(price, oldPrice)`.
- Update `PublicShopDevice` and `PublicShopAccessory` with `old_price: number | null`, `promo_badge: string | null`, `is_featured: boolean`.
- Add `PublicShopBanner`, `PublicShopBundleRule`, `ValidatedPromoOffer`, `CartPricingBreakdown`, `TradeInRequestInput` to `src/types/shop.ts`.
- Map new Postgres constraint names in `src/lib/utils/errors.ts` (`handleCheckAndTriggerError` + `handleUniqueError`).

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/shop-pricing.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/shop-pricing.ts src/lib/__tests__/shop-pricing.test.ts src/types/shop.ts src/types/orders.ts src/types/database.ts src/lib/utils/errors.ts
git commit -m "feat(shop): add deterministic bundle/promo pricing engine, strict types, and DB error mappings"
```

---

### Task 3: Atomic Order RPC Pricing & Full POS Discount/Partner Inheritance

**Files:**
- Create: `supabase/migrations/20261115181000_atomic_order_promo_and_pos_sync.sql`
- Modify: `src/lib/data-orders.ts:1-60` (`getOrderForCheckout` selects `partner_id`, `promo_code`, `subtotal_amount`, `bundle_discount_amount`, `discount_amount`, `agreed_price`)
- Modify: `src/types/orders.ts` (update `ClientOrder` / `ClientOrderWithCustomer`)
- Modify: `src/app/admin/sales/pos/page.tsx` & POS client component (pre-fill `partner_id`, `promo_code`, and fixed/bundle discount from linked `order_id`, showing badge `"Знижка з онлайн-замовлення"`)
- Modify: `src/lib/actions/sales.ts:275-420` (`createMultiSaleAction` accepts exact `fixed_discount` or inherits from `order_id`, updates `loadOrderDeposit` against `finalTotal`)
- Test: `src/lib/__tests__/order-pos-discount.test.ts`

**Step 1: Write failing unit tests for POS discount & deposit alignment (`order-pos-discount.test.ts`)**

Verify:
- When an order has `subtotal_amount = 10000`, `bundle_discount_amount = 150`, `discount_amount = 500`, `agreed_price = 9350`, POS sale total equals `9350` (not `10000` and no `deposit > saleTotal` drift).
- When `promo_code` came from `shop_promotions`, `used_count` increments exactly once when `process_pos_sale` completes (`promo_applied_at_sale` flips `false -> true`).

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/order-pos-discount.test.ts`
Expected: FAIL

**Step 3: Implement SQL RPC updates & POS integration**

- In `20261115181000_atomic_order_promo_and_pos_sync.sql`:
  - Update `public.create_public_storefront_order(...)` to:
    1. Fetch active `shop_bundles` (`is_active = true` AND within `starts_at`/`ends_at`) and compute `v_bundle_discount` strictly capped at 1 matching accessory unit per device in `p_items`.
    2. If `p_promo_code` is provided: normalize `v_code := UPPER(BTRIM(p_promo_code))`. First check `public.partners` (`UPPER(BTRIM(promo_code)) = v_code AND status = 'active'`). If found, set `v_partner_id := partner.id`, compute `v_promo_discount` on eligible remainder. Else check `public.shop_promotions` (`UPPER(BTRIM(code)) = v_code AND is_active = true`, within `starts_at`/`ends_at`, checking `usage_limit IS NULL OR used_count < usage_limit`, `min_order_amount`, `max_discount_amount`, `applies_to`). If invalid/expired, **raise explicit error or ignore cleanly? Raise explicit error `'Промокод недійсний або не застосовується до замовлення'`** so customer never accidentally submits at full price expecting a discount!
    3. Compute `v_agreed_price := GREATEST(0, v_subtotal - v_bundle_discount - v_promo_discount)`.
    4. Insert `client_orders` with `partner_id`, `promo_code`, `subtotal_amount`, `bundle_discount_amount`, `discount_amount`, `agreed_price`.
    5. **Do NOT increment `shop_promotions.used_count` here** (prevents bot exhaustion).
  - Update `public.process_pos_sale(...)` (verify existing signature in `20260829162400_financial_system_bugfixes.sql` first!) to accept optional `p_fixed_discount integer DEFAULT 0` / `p_order_id uuid DEFAULT NULL`, and if `p_order_id` is linked (or `p_promo_code_used` matches `shop_promotions`), atomically set `client_orders.promo_applied_at_sale = true` and `UPDATE public.shop_promotions SET used_count = used_count + 1 WHERE UPPER(BTRIM(code)) = UPPER(BTRIM(v_code))` (only once per order!).
- Update `src/lib/data-orders.ts`, `POSClient`, and `src/lib/actions/sales.ts` to pass `partner_id`, `promo_code`, and fixed/bundle discount amounts.

**Step 4: Run tests & verify type-check**

Run: `npx vitest run src/lib/__tests__/order-pos-discount.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add supabase/migrations/20261115181000_atomic_order_promo_and_pos_sync.sql src/lib/data-orders.ts src/lib/actions/sales.ts src/app/admin/sales/pos/ src/types/orders.ts src/lib/__tests__/order-pos-discount.test.ts
git commit -m "feat(orders,pos): compute atomic promo/bundle discounts in RPC and inherit into POS checkout"
```

---

## Phase 1: Cached Data Layer, Validation, Rate-Limited Actions & API

### Task 4: Next.js 16 Tagged Cache & Invalidation Wiring (`@nextjs-best-practices`)

**Files:**
- Create: `src/lib/shop-cache.ts`
- Modify: `src/lib/data-shop.ts`
- Modify: `src/lib/actions/devices.ts`
- Modify: `src/lib/actions/accessories.ts`
- Modify: `src/lib/actions/services.ts`
- Modify: `src/lib/actions/sales.ts`
- Modify: `src/lib/actions/settings.ts`
- Modify: `src/lib/actions/partners.ts`

**Step 1: Verify exact `revalidateTag` signature in `node_modules/next`**

Per `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/revalidateTag.md`, `revalidateTag(tag: string, profile: string | { expire?: number }): void`. Single-arg `revalidateTag(tag)` is deprecated and fails strict TS.

**Step 2: Create `src/lib/shop-cache.ts`**

Define tag constants (`SHOP_CACHE_TAGS = { catalog: "shop-catalog", promo: "shop-promo", settings: "shop-settings" }`) and helper `invalidateShopCache(tags: Array<keyof typeof SHOP_CACHE_TAGS>)` calling `revalidateTag(SHOP_CACHE_TAGS[t], { expire: 0 })` + `revalidatePath("/shop")`.

**Step 3: Refactor `src/lib/data-shop.ts` with `unstable_cache` & render-time window filtering**

- Add `getPublicShopBanners()`, `getPublicShopBundles()`, `getPublicStorefrontSettings()` (includes `free_shipping_threshold`), and `getPublicNavigationCategories(catalog)` (computes real device types, top brands, accessory types, and counts directly from active catalog — **never hardcoded**, per `@storefront-best-practices`).
- Wrap DB reads in `unstable_cache(..., { revalidate: 60, tags: [...] })`.
- **CRITICAL:** Do NOT filter `starts_at`/`ends_at` inside the cached DB query; filter `starts_at <= now && (!ends_at || ends_at > now)` in TypeScript *after* reading from cache so scheduled promos turn on/off accurately at render time!
- Wire `invalidateShopCache(...)` into `devices.ts`, `accessories.ts`, `services.ts`, `sales.ts`, `settings.ts`, `partners.ts`.

**Step 4: Verify TypeScript & Build**

Run: `npm run build`
Expected: PASS with zero Next.js 16 `revalidateTag` signature errors.

**Step 5: Commit**

```bash
git add src/lib/shop-cache.ts src/lib/data-shop.ts src/lib/actions/devices.ts src/lib/actions/accessories.ts src/lib/actions/services.ts src/lib/actions/sales.ts src/lib/actions/settings.ts src/lib/actions/partners.ts
git commit -m "perf(shop): add tagged unstable_cache reads, render-time promo windowing, and mutation invalidation"
```

---

### Task 5: Promo Verification, Trade-In Validation & Durable Rate-Limited Actions

**Files:**
- Create: `src/lib/validation/storefront-promo.ts`
- Create: `src/lib/validation/trade-in.ts`
- Create: `src/lib/__tests__/shop-promo-validation.test.ts`
- Create: `src/lib/__tests__/trade-in-validation.test.ts`
- Modify: `src/lib/actions/shop.ts` (replace in-memory `Map` with Postgres `check_public_rate_limit` RPC; add `verifyPromoCodeAction` and `submitTradeInRequest`)
- Modify: `src/lib/services/telegram.ts` (add `notifyStaffNewTradeInRequest` with `escHtml` on every user string!)

**Step 1: Write failing validation tests (`shop-promo-validation.test.ts`, `trade-in-validation.test.ts`)**

Test:
- `verifyPromoCodeAction` schema rejects empty/oversized codes and normalizes uppercase/trim.
- `tradeInSchema` validates Ukrainian phone (`phoneKey().length === 9`), device model (required), optional `battery_health` (1–100 or `null`/empty), honeypot `website === ""`, messenger selection.

**Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/__tests__/shop-promo-validation.test.ts src/lib/__tests__/trade-in-validation.test.ts`
Expected: FAIL

**Step 3: Implement Zod schemas, `verifyPromoCodeAction`, `submitTradeInRequest`, durable rate limit & Telegram alert**

- In `src/lib/actions/shop.ts`:
  - Replace `ipRequestTimestamps` `Map` with `adminClient.rpc("check_public_rate_limit", { p_key, p_window_seconds, p_max_hits })` (e.g. `verify_promo`: 10 hits / 10 min per IP; `order`: 5 hits / 10 min; `trade_in`: 5 hits / 10 min).
  - `verifyPromoCodeAction({ code, items })`: returns **only** `{ valid, code, discountType, discountValue, maxDiscountAmount, minOrderAmount, appliesTo, title }` or generic error `"Промокод недійсний або не застосовується до обраних товарів"` (never leaks `partners.name`, `phone`, `reward_percent`, or distinguishes nonexistent vs expired!).
  - `submitTradeInRequest(input)`: checks honeypot, durable rate limit, inserts into `trade_in_requests`, sends Telegram alert via `notifyStaffNewTradeInRequest` using `escHtml()` on name, phone, model, condition, messenger contact, with link to `/admin/storefront?tab=trade-in`.

**Step 4: Run tests**

Run: `npx vitest run src/lib/__tests__/shop-promo-validation.test.ts src/lib/__tests__/trade-in-validation.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/validation/storefront-promo.ts src/lib/validation/trade-in.ts src/lib/actions/shop.ts src/lib/services/telegram.ts src/lib/__tests__/shop-promo-validation.test.ts src/lib/__tests__/trade-in-validation.test.ts
git commit -m "feat(shop): add durable rate-limited promo verification and Trade-In submission actions"
```

---

### Task 6: Instant Search API (`/api/shop/search`), Proxy Allowlist, Root `/` & PWA Fix

**Files:**
- Create: `src/app/api/shop/search/route.ts`
- Modify: `src/proxy.ts:8-21` (add `pathname.startsWith("/api/shop")`)
- Modify: `src/app/page.tsx:1-5` (`redirect("/shop")`)
- Modify: `src/app/manifest.ts:8` (`start_url: '/admin'`)
- Modify: `src/app/shop/page.tsx:1` & detail pages (coordinate caching / `revalidate` strategy)

**Step 1: Update `src/proxy.ts`, `src/app/manifest.ts`, and `src/app/page.tsx`**

- `src/proxy.ts`: Add `pathname.startsWith("/api/shop") ||` inside public allowlist (`lines 9-19`).
- `src/app/manifest.ts`: Change `start_url: '/'` to `start_url: '/admin'` BEFORE changing `/`!
- `src/app/page.tsx`: Change `redirect("/admin")` to `redirect("/shop")`.

**Step 2: Create `src/app/api/shop/search/route.ts`**

- `GET /api/shop/search?q=...` (min 2 chars, max 80 chars).
- Queries `getPublicShopCatalog()` (already cached via `unstable_cache` + strict whitelist DTOs, zero sensitive fields!) and returns top 8 ranked matches across `devices`, `accessories`, `services`: `{ id, kind, title, subtitle, price, old_price, photo_url, href, in_stock }`.
- Sets `Cache-Control: public, s-maxage=30, stale-while-revalidate=60` (short TTL avoids stale expired promos; `robots.ts` already disallows `/api`).

**Step 3: Verify build & curl test**

Run: `npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/app/api/shop/search/route.ts src/proxy.ts src/app/page.tsx src/app/manifest.ts
git commit -m "feat(shop): add /api/shop/search endpoint, switch root / to /shop, and fix staff PWA start_url"
```

---

## Phase 2: Next-Gen Navigation, Instant Search & Promo Banner Architecture

### Task 7: Non-Sticky Announcement Bar & Upgraded `ShopHeader` + Neutral Footer (`@navigation-patterns`, `@ux-heuristics`, `@storefront-best-practices`)

**Files:**
- Create: `src/components/shop/AnnouncementBar.tsx`
- Create: `src/components/shop/ShopSearch.tsx` (desktop inline/popover + mobile fullscreen modal at `z-[var(--z-modal)]` with `GET /api/shop/search` debounced 250ms, recent searches in `localStorage`, Enter → `/shop?q=...`)
- Modify: `src/components/shop/ShopHeader.tsx`
- Modify: `src/components/shop/ShopFooter.tsx:118-126` (neutral `"Вхід для персоналу"`)
- Modify: `src/app/shop/layout.tsx` (pass `topBarBanner`, dynamic `navCategories`, `freeShippingThreshold`, `bundles` without passing full catalog!)

**Step 1: Build `AnnouncementBar.tsx` & `ShopSearch.tsx`**

- `AnnouncementBar`:
  - Renders **above** `<header>` (NOT sticky, scrolls away cleanly).
  - Shows active `top_bar` banner (or automatic free-shipping notice if no `top_bar` banner is active and `freeShippingThreshold > 0`).
  - If `promo_code` present: 1-click button copies code AND sets it in `CartProvider` with feedback toast/pill (`"Код застосовано"`).
  - Dismissible per session (`sessionStorage`).
- `ShopSearch`:
  - Desktop (`lg+`): inline search input in header (`max-w-xs`/`sm`) with live autocomplete dropdown (shows photo, title, price, `old_price`), keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`/`Escape`), `"Показати всі результати → /shop?q=..."`.
  - Tablet (`md`) & Mobile (`< md`): crisp 44×44px search icon button opening fullscreen modal (`z-[var(--z-modal)]`), auto-focus `48px` input, recent searches (`localStorage`) + quick category chips, calls `setActiveOverlay("search")` in `CartProvider` so `MobileCartBar` hides cleanly.

**Step 2: Upgrade `ShopHeader.tsx`**

- **Mobile (`< md`, 360–430px):** Strict 1-row sticky bar with 4 balanced slots: Logo + short brand name | Search button (44×44) | Cart button with `aria-live="polite"` count badge | Hamburger button opening slide-over Navigation Drawer (`z-[var(--z-drawer)]`, accordion for dynamic Device types/brands, Accessory types, Services, Trade-In trigger, Track `/track`). **Zero** second sticky mobile row eating viewport height!
- **Desktop (`md+`):** Logo + max 5–6 top-level links (`Техніка ▾` dropdown with dynamic types & top brands from real catalog, `Аксесуари ▾` dropdown with dynamic types, `Послуги`, `Trade-In`, `Статус /track`) + Search + Cart button. Remove `"Адмінка"` button from customer header (moved to neutral `"Вхід для персоналу"` in `ShopFooter.tsx`).

**Step 3: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/components/shop/AnnouncementBar.tsx src/components/shop/ShopSearch.tsx src/components/shop/ShopHeader.tsx src/components/shop/ShopFooter.tsx src/app/shop/layout.tsx
git commit -m "feat(shop): add dynamic category navigation, instant search, announcement bar, and 4-slot mobile header"
```

---

### Task 8: Unified `CartProvider` State (Promos, Bundles, Overlay Registry) & `MobileCartBar`

**Files:**
- Modify: `src/components/shop/CartProvider.tsx`
- Modify: `src/components/shop/MobileCartBar.tsx`
- Modify: `src/lib/shop-cart.ts`
- Test: `src/lib/__tests__/shop-cart.test.ts`

**Step 1: Extend cart unit tests (`shop-cart.test.ts`)**

Test:
- Persisting `appliedPromo` alongside cart items in `localStorage` (`vv_shop_cart_v1` / `v2` backward-compatible parse).
- Applying a promo code from a banner sets `appliedPromo` and opens/updates pricing breakdown identically for `CartDrawer` and `CheckoutModal`.
- `hasActiveOverlay` handles `"search" | "menu" | "trade-in" | "cart" | "checkout" | "service"`.

**Step 2: Run test to verify it fails / passes baseline**

Run: `npx vitest run src/lib/__tests__/shop-cart.test.ts`

**Step 3: Update `CartProvider.tsx` & `MobileCartBar.tsx`**

- Pass `bundles: PublicShopBundleRule[]` and `freeShippingThreshold: number` into `CartProvider` from `ShopLayout`.
- Compute `pricingBreakdown` via `computeCartPricingBreakdown(items, bundles, appliedPromo)` inside `CartProvider` so `CartDrawer` and `CheckoutModal` render **100% identical numbers**.
- Expose `applyPromoCode(code: string)` (calls `verifyPromoCodeAction`, stores validated rule), `clearPromoCode()`, `isTradeInOpen` / `openTradeIn()`, `registerOverlay(id, open)` so `MobileCartBar` hides on ANY active overlay.

**Step 4: Run tests**

Run: `npx vitest run src/lib/__tests__/shop-cart.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/components/shop/CartProvider.tsx src/components/shop/MobileCartBar.tsx src/lib/shop-cart.ts src/lib/__tests__/shop-cart.test.ts
git commit -m "feat(shop): unify cart, promo code, bundle breakdown, and overlay state in CartProvider"
```

---

### Task 9: Dynamic Hero Banner Carousel & In-Feed Promo Banners (`@cro`, `@copywriting`, `@popups`)

**Files:**
- Create: `src/components/shop/HeroBannerCarousel.tsx`
- Create: `src/components/shop/PromoBannerCard.tsx`

**Step 1: Build `HeroBannerCarousel.tsx`**

- Renders up to 4 active `hero` slot banners sorted by `priority`; if 0 banners active, renders clean default OKLCH `inverse-surface` Hero (current value proposition + trust strip, zero broken empty space).
- Height discipline: compact `min-h-[220px] sm:min-h-[300px]` on mobile so Quick Hubs remain visible near/above fold.
- Contrast & touch UX (per User Advocate):
  - Mandatory dark scrim overlay (`bg-gradient-to-r from-inverse-surface/90 via-inverse-surface/70 to-transparent`) when `image_url` is present so text always passes WCAG AA contrast.
  - Auto-rotate every 6000ms; pause on `mouseenter`, `focusin`, AND `touchstart` (with resume delay after touch end).
  - Hide left/right arrow buttons on `< sm` (`hidden sm:flex`); support horizontal touch swipe + dot indicators below/bottom.
  - Supports banner `promo_code` pill: clicking applies code to `CartProvider` and optionally navigates to `cta_href`.

**Step 2: Build `PromoBannerCard.tsx`**

- Renders max 1 `catalog_inline` banner (or `cart_nudge` inside `CartDrawer`) in clean OKLCH themes (`surface`, `accent`, `inverse`, `warning`), supporting optional `promo_code` 1-click apply and safe `cta_href`.

**Step 3: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/components/shop/HeroBannerCarousel.tsx src/components/shop/PromoBannerCard.tsx
git commit -m "feat(shop): add HeroBannerCarousel and PromoBannerCard with contrast scrim and touch pause"
```

---

## Phase 3: Merchandising Shelves, Cards, Bundles, Checkout & Trade-In

### Task 10: Storefront Discovery, Merchandising Shelves, Trust & Auto-Collapse (`@site-architecture`, `@marketing-psychology`)

**Files:**
- Create: `src/components/shop/CategoryHubs.tsx`
- Create: `src/components/shop/MerchandisingShelf.tsx`
- Create: `src/components/shop/TrustStandards.tsx` (6-point diagnostic checklist + warranty/COD guarantees)
- Create: `src/components/shop/ShopFaq.tsx`
- Create: `src/components/shop/RecentlyViewedShelf.tsx`
- Modify: `src/app/shop/page.tsx`
- Modify: `src/app/shop/ShopContent.tsx`

**Step 1: Implement discovery & trust components**

- `CategoryHubs`: Dynamic scenario & category tiles (`Смартфони`, `Ноутбуки`, `Аксесуари`, `Знижки` → `/shop?sale=1`, `Сервіс / Ремонт` → `/shop?tab=services`, `Trade-In оцінка` → opens `TradeInModal`) with real counts (`pluralUk`).
- Compact Trust Strip directly under Hero/Hubs (`Перевірено за 6 пунктами · Гарантія магазину · Без передоплати` with anchor/drawer trigger to `TrustStandards`) so skepticism is addressed *before* browsing!
- `MerchandisingShelf`:
  - Renders `"Гарячі пропозиції"` (`old_price > price`) and `"Рекомендовані"` (`is_featured`), **strictly deduplicated** (an item shown in Hot Deals is excluded from Featured shelf) and capped at 6–8 items per shelf.
  - On mobile (`< sm`): horizontal `flex overflow-x-auto snap-x snap-mandatory` cards (~72% viewport width = 1.4 cards peeking, zero 2.5-screen vertical tunnel!). On desktop (`sm+`): 4-column grid.
- **Filter-Active Auto-Collapse (User Advocate fix):** Inside `ShopContent.tsx`, accept promotional top blocks (Hero, Hubs, Shelves, In-Feed Banner) as slots or wrapper state: whenever `hasActiveShopFilters(state) || state.tab !== "all"`, collapse the marketing top sections and render Breadcrumb (`Вітрина / <Активна категорія або Пошук>`) + `ShopFilters` + Grid immediately at the top of the page!
- Below `#catalog`: Conversion Strip (`Швидкий запис на ремонт` + `Оцінити Trade-In`) → `TrustStandards` (6 diagnostic points) → `ShopFaq` (4–5 key buyer objections: оплата НП, гарантія, перевірка АКБ/дисплея, бронь) → `RecentlyViewedShelf` (`localStorage`, renders up to 4 items if user viewed products).

**Step 2: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 3: Commit**

```bash
git add src/components/shop/CategoryHubs.tsx src/components/shop/MerchandisingShelf.tsx src/components/shop/TrustStandards.tsx src/components/shop/ShopFaq.tsx src/components/shop/RecentlyViewedShelf.tsx src/app/shop/page.tsx src/app/shop/ShopContent.tsx
git commit -m "feat(shop): add category hubs, deduplicated horizontal shelves, trust standards, FAQ, and filter auto-collapse"
```

---

### Task 11: Upgraded Cards (`old_price` + Mobile Readability), `sale=1` Filter & Detail Page Trust

**Files:**
- Modify: `src/components/shop/DeviceCard.tsx`
- Modify: `src/components/shop/AccessoryCard.tsx`
- Modify: `src/lib/shop-filters.ts`
- Modify: `src/components/shop/ShopFilters.tsx`
- Modify: `src/lib/__tests__/shop-filters.test.ts`
- Modify: `src/app/shop/device/[id]/page.tsx` (add 6-point diagnostic summary + active bundle hint `"У комплекті з аксесуаром -X% на аксесуар"` + record view for `RecentlyViewedShelf`)
- Modify: `src/app/shop/accessory/[id]/page.tsx` (support `old_price` + record view)

**Step 1: Add failing test for `onlyDiscounted` (`sale=1`) filter in `shop-filters.test.ts`**

Verify `parseShopFilterState(new URLSearchParams("sale=1"))` sets `onlyDiscounted: true`, `filterShopDevices` and `filterShopAccessories` return only items where `old_price !== null && old_price > price`, and `serializeShopFilterState` round-trips `sale=1`.

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/shop-filters.test.ts`
Expected: FAIL

**Step 3: Implement filter & card upgrades**

- `DeviceCard.tsx` & `AccessoryCard.tsx`:
  - **Mobile 161px rule:** Show **at most 1** small corner badge on the image (`-X%` if `old_price > price`, else `promo_badge`), positioned cleanly in top-left corner without obscuring device center.
  - Show `old_price` as a small `line-through text-faint tabular-nums` line **directly above** the bold current `price` (never squeezed inline with `"В наявності"`).
- `ShopFilters.tsx`: Add `"Зі знижкою"` toggle chip & active clearable chip for `onlyDiscounted`.
- `src/app/shop/device/[id]/page.tsx`: Display `old_price` + savings badge, compact 6-point diagnostic verification card near Buy CTA, and bundle savings badge on compatible accessories (`"-X% у комплекті"`).

**Step 4: Run tests & build**

Run: `npx vitest run src/lib/__tests__/shop-filters.test.ts && npm run build`
Expected: PASS

**Step 5: Commit**

```bash
git add src/components/shop/DeviceCard.tsx src/components/shop/AccessoryCard.tsx src/lib/shop-filters.ts src/components/shop/ShopFilters.tsx src/lib/__tests__/shop-filters.test.ts src/app/shop/device/[id]/page.tsx src/app/shop/accessory/[id]/page.tsx
git commit -m "feat(shop): add old_price display, sale=1 filter, mobile-safe card badges, and PDP trust block"
```

---

### Task 12: Next-Gen `CartDrawer`, Synced `CheckoutModal`, & `TradeInModal`

**Files:**
- Create: `src/components/shop/TradeInModal.tsx`
- Modify: `src/components/shop/CartDrawer.tsx`
- Modify: `src/components/shop/CheckoutModal.tsx`
- Modify: `src/app/shop/layout.tsx` (mount `<TradeInModal />`)

**Step 1: Upgrade `CartDrawer.tsx`**

- Top of scroll area: **Free Shipping Progress Bar** (when `freeShippingThreshold > 0`): shows exact UAH left (`"До безкоштовної доставки НП залишилось X ₴"`) or green unlocked banner (`"Безкоштовна доставка Новою Поштою розблокована"`).
- Cart items: show bundle-discounted accessory unit price transparently (`"425 ₴ замість 500 ₴ · Комплект −15% на аксесуар"`).
- Cross-sell section: prioritize accessories matching active `shop_bundles` when cart contains a device, with clear copy `"-15% на аксесуар у комплекті з пристроєм"`.
- Scroll area bottom: **Promo Code Input** (`Ввести промокод` + `"Застосувати"`, using `CartProvider.applyPromoCode`, showing applied chip + `"Видалити"`) and **Detailed Pricing Breakdown** (`Товари`, `Комплект на аксесуари`, `Промокод`, `Разом`).
- Sticky footer (compact for 667px viewports): Only `Разом` + optional `"Ви заощадили X ₴"` pill + `"Оформити замовлення"` CTA!

**Step 2: Sync `CheckoutModal.tsx` with `CartProvider`**

- Remove disconnected local `promoCode` state; read & update `appliedPromo` + `pricingBreakdown` directly from `CartProvider` so order header, breakdown, and submit button show the **exact** discounted `finalTotal`.
- Pass `promo_code: appliedPromo?.code ?? null` to `submitStorefrontOrder`.
- Add calm transparent note under Nova Poshta COD mode: `"Оплата при отриманні (можлива комісія Нової Пошти за переказ коштів за тарифами перевізника)"`.

**Step 3: Build `TradeInModal.tsx`**

- Accessible portal modal (`useOverlay`, `z-[var(--z-modal)]`).
- Fields: Модель пристрою (required), Пам'ять (optional), Стан пристрою (chips + note), Стан АКБ % (**optional** with helper `"Якщо знаєте — приблизно у %; для Android/ноутбуків можна пропустити"`), Бажаний пристрій на обмін (optional), Ім'я, Телефон (`validatePhone`), Зручний месенджер + контакт, прихований `HoneypotInput`.
- Clear expectation banner: `"Менеджер оцінить пристрій та надішле попередню пропозицію в месенджер протягом 15–30 хв у робочий час"`.
- Submits to `submitTradeInRequest`, shows clean confirmation screen.

**Step 4: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 5: Commit**

```bash
git add src/components/shop/CartDrawer.tsx src/components/shop/CheckoutModal.tsx src/components/shop/TradeInModal.tsx src/app/shop/layout.tsx
git commit -m "feat(shop): upgrade CartDrawer with free shipping bar/bundles, sync CheckoutModal promos, and add TradeInModal"
```

---

## Phase 4: Admin Storefront Mission Control (`/admin/storefront`)

### Task 13: Admin Storefront RBAC, Navigation & Server Actions

**Files:**
- Create: `src/lib/data-storefront-admin.ts`
- Create: `src/lib/actions/storefront.ts`
- Modify: `src/lib/nav-config.ts` (add `{ href: "/admin/storefront", label: "Вітрина і Промо", icon: IconSparkles, roles: ["owner", "manager"] }` in `sales` group or standalone)
- Modify: `src/lib/actions/partners.ts` (check cross-table promo code uniqueness against `shop_promotions` + `invalidateShopCache`)
- Modify: `src/lib/actions/devices.ts` & `src/lib/actions/accessories.ts` (support `old_price`, `promo_badge`, `is_featured` with automatic `old_price = null` guard whenever updated `price >= old_price`)

**Step 1: Implement `src/lib/data-storefront-admin.ts` and `src/lib/actions/storefront.ts`**

- Every action guards with `await requireRole(["owner", "manager"])`.
- Actions:
  - `upsertShopBannerAction`, `deleteShopBannerAction` (cleans up old `crm_media` image via `createAdminClient().storage.from("crm_media").remove(...)` when replaced/deleted), `toggleShopBannerActiveAction`.
  - `upsertShopPromotionAction` (validates no collision with `partners.promo_code` case-insensitively, maps DB errors via `parseError`), `toggleShopPromotionActiveAction` (soft-deactivation instead of hard delete!).
  - `upsertShopBundleAction`, `deleteShopBundleAction`.
  - `updateStorefrontSettingsAction` (saves `free_shipping_threshold` in `settings` key `storefront_config`).
  - `updateTradeInStatusAction` (`status`, `estimated_price`, `manager_note`).
- Every write calls `invalidateShopCache(["promo", "catalog", "settings"])` using `revalidateTag(tag, { expire: 0 })` + `revalidatePath("/shop")` + `revalidatePath("/admin/storefront")`.

**Step 2: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 3: Commit**

```bash
git add src/lib/data-storefront-admin.ts src/lib/actions/storefront.ts src/lib/nav-config.ts src/lib/actions/partners.ts src/lib/actions/devices.ts src/lib/actions/accessories.ts
git commit -m "feat(admin): add storefront promo/banner/bundle/trade-in actions and cross-table promo checks"
```

---

### Task 14: `/admin/storefront` UI & Device/Accessory Promo Controls

**Files:**
- Create: `src/app/admin/storefront/page.tsx`
- Create: `src/app/admin/storefront/StorefrontAdminClient.tsx`
- Create: `src/app/admin/storefront/components/BannersTab.tsx` (direct client upload to Supabase Storage `crm_media/banners/`, desktop & mobile aspect-ratio hints `16:5` / `16:9`, live preview card with gradient scrim)
- Create: `src/app/admin/storefront/components/PromosTab.tsx`
- Create: `src/app/admin/storefront/components/BundlesTab.tsx` (live math preview: `"Напр.: Пристрій + Скло за 500 ₴ → 425 ₴ (−75 ₴)"`)
- Create: `src/app/admin/storefront/components/TradeInTab.tsx` (status workflow pills, `estimated_price`, `manager_note`, clickable `tel:` / Telegram)
- Modify: Device & Accessory Add/Edit forms (`src/components/forms/device/` & `src/components/forms/accessory/`) to expose `old_price`, `promo_badge`, `is_featured`

**Step 1: Build `/admin/storefront` page & 4 tabs**

- `page.tsx`: `await requireRole(["owner", "manager"])`, loads banners, promos, bundles, trade-in requests, storefront config.
- Mobile-friendly tab strip (`overflow-x-auto`) compatible with `AdminLayout` mobile bottom nav.
- Top settings strip: **Поріг безкоштовної доставки НП** (`0 ₴ / вимкнено` explicit toggle + save button with clear status indicator).

**Step 2: Add merchandising fields to Device & Accessory edit forms**

- Numeric input `Стара ціна (для знижки)` with live `%` discount preview, `Промо-бейдж` (quick presets: `"Хіт"`, `"Топ АКБ"`, `"Новинка"`), and checkbox `Рекомендовано на вітрині`.

**Step 3: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/app/admin/storefront/ src/components/forms/device/ src/components/forms/accessory/
git commit -m "feat(admin): build /admin/storefront mission control and catalog promo fields"
```

---

## Phase 5: Full Verification, SEO & Mobile QA

### Task 15: End-to-End Verification Suite

**Files:**
- Verify: `src/app/shop/page.tsx`, `src/app/api/shop/search/route.ts`, `src/app/admin/storefront/page.tsx`, `src/app/sitemap.ts`

**Step 1: Run full automated test suite, linter, and production build**

Run: `npm test && npm run lint && npm run build`
Expected: ALL Vitest suites pass, 0 lint errors, clean TypeScript + Next.js 16 production build.

**Step 2: Verify SSR HTML & Agent-Friendliness (`@storefront-best-practices`)**

- Start local prod/dev server and check `curl -s http://localhost:3000/shop` and `curl -s "http://localhost:3000/api/shop/search?q=iphone"` return visible product names, UAH prices, stock status, and zero sensitive fields (`cost_price`, `imei`, `notes`).
- Check `/` redirects to `/shop` and `/manifest.webmanifest` reports `"start_url": "/admin"`.

**Step 3: Visual & Mobile Browser QA (360px & 1280px)**

- Verify via browser subagent:
  - 360px mobile header (4 clean slots, no text overlap), non-sticky Announcement Bar, horizontal scroll-snap shelves, auto-collapse on `?q=...` or `?sale=1`, `MobileCartBar` hiding behind modals, `CartDrawer` + `CheckoutModal` identical discount breakdown, `TradeInModal`, and `/admin/storefront` tabs.

**Step 4: Final Commit**

```bash
git status -s
git commit -m "chore(shop): finalize next-gen storefront verification and QA polish"
```

---

## Execution Handoff

Plan complete and saved to `docs/plans/2026-11-15-nextgen-storefront-and-promo-engine.md`. Two execution options:

1. **Subagent-Driven (this session)** - Dispatch fresh subagent per task, review between tasks, fast iteration.
2. **Parallel Session (separate)** - Open new session with `executing-plans`, batch execution with checkpoints.

Which approach?
