# Client Storefront (`/shop`) Redesign & Full E-Commerce Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Перетворити поточну read-only заглушку `/shop` на безпечну, конверсійну, мобільно-адаптивну онлайн-вітрину техніки, аксесуарів та послуг із кошиком, швидким замовленням, записом на ремонт, перехресними продажами та єдиним трекінгом статусу замовлень і ремонтів.

**Architecture:**
- **Data Pipeline First:** Усі публічні читання йдуть через сувору whitelist-проєкцію DTO (жодного `select("*")`, нуль витоків `cost_price` / `imei` / `notes` у RSC payload). Усі публічні замовлення йдуть через валідований Server Action → `SECURITY DEFINER` RPC `create_public_order` із серверною перевіркою цін, нормалізацією клієнта через `phoneKey()`, захистом від спаму (honeypot + rate limit) та миттєвим сповіщенням у Telegram.
- **UI & Conversion:** Модульна структура `src/components/shop/` на існуючих OKLCH дизайн-токенах (`globals.css`), URL-синхронізація фільтрів, slide-over кошик (`AnimatePresence mode="popLayout"`), сторінка/модалка товару з повними характеристиками й крос-селом сумісних аксесуарів.
- **Unified Tracking:** Розширення `/track/[token]` підтримкою токенів замовлень (`o...` з `client_orders`) поряд із токенами ремонтів.

**Tech Stack:** Next.js 16.2.7 (App Router, `next/image`, Server Actions), React 19, TypeScript (strict, no `any`), Tailwind CSS v4, Framer Motion 12, Zod 4, Supabase (PostgreSQL + RLS + RPC + Storage `crm_media`), Vitest.

---

## Pre-Flight Audit Summary (Verified Facts)

1. **Критичний витік даних (P0):** `src/app/shop/page.tsx` використовує `createAdminClient()` + `.select("*")` і передає повні рядки `devices` та `accessories` у клієнтський компонент `ShopContent.tsx`. У RSC payload серіалізуються `cost_price`, `imei`, `serial_number`, `purchased_from`, `supplier_id`, `notes`, `repair_cost`, `warehouse_location`.
2. **Нуль механізмів конверсії:** Немає кошика, кнопки «Купити / Замовити», запису на послугу, детальної картки товару чи контактів магазину.
3. **Баги та технічний борг:**
   - `ShopContent.tsx:90` містить нерелевантний рядок `"Ми зв'яжемося з вами найближчим часом для підтвердження"` під заголовком «Аксесуари».
   - `src/app/layout.tsx` підключає Google Fonts лише з `subsets: ["latin"]` без `cyrillic`.
   - Відсутній `revalidatePath("/shop")` у мутаціях `devices`, `accessories`, `services`, `sales`, `settings`.
   - Дублювання публічного трекера: `/track` та `/tracker` мають різний дизайн і не підтримують трекінг онлайн-замовлень (`client_orders.public_token`).
   - `src/app/page.tsx` жорстко редіректить `/` → `/admin`, хоча `SYSTEM_MAP.md` описує `/` як публічний showcase.

---

## Phase 0: Security Hardening & Public Data Layer (P0)

### Task 1: Safe Public DTO Types & Whitelist Queries

**Files:**
- Create: `src/types/shop.ts`
- Create: `src/lib/data-shop.ts`
- Test: `src/lib/__tests__/shop-projection.test.ts`

**Step 1: Write the failing test**

```typescript
import { describe, it, expect } from "vitest";
import { sanitizeShopDevice, sanitizeShopAccessory, sanitizeShopService } from "@/lib/data-shop";

describe("Shop public DTO projection", () => {
  it("strips sensitive internal fields from device row", () => {
    const raw = {
      id: "d1",
      type: "phone",
      brand: "Apple",
      model: "iPhone 15 Pro",
      storage: "256GB",
      ram: "8GB",
      cpu: null,
      gpu: null,
      screen_size: "6.1\"",
      color: "Natural Titanium",
      battery_health: 96,
      condition_grade: "perfect",
      condition_description: "Без подряпин",
      original_box: true,
      accessories_included: "Кабель",
      warranty_months: 3,
      price: 38500,
      description: "Ідеальний стан",
      photo_urls: ["https://example.com/1.jpg"],
      status: "in_stock",
      is_visible: true,
      // Sensitive fields that MUST NOT survive:
      cost_price: 29000,
      imei: "350000000000001",
      serial_number: "SN12345",
      purchased_from: "Олег",
      notes: "Маржа 9500",
      repair_cost: 1200,
      supplier_id: "sup-1",
    };

    const dto = sanitizeShopDevice(raw as never);
    expect(dto).not.toHaveProperty("cost_price");
    expect(dto).not.toHaveProperty("imei");
    expect(dto).not.toHaveProperty("serial_number");
    expect(dto).not.toHaveProperty("purchased_from");
    expect(dto).not.toHaveProperty("notes");
    expect(dto).not.toHaveProperty("repair_cost");
    expect(dto).not.toHaveProperty("supplier_id");
    expect(dto.price).toBe(38500);
    expect(dto.battery_health).toBe(96);
  });

  it("strips cost_price and supplier fields from accessory row", () => {
    const raw = {
      id: "a1",
      type: "charger",
      name: "Anker 30W",
      price: 799,
      stock: 5,
      description: "GaN",
      photo_urls: [],
      compatible_model: "iPhone 15",
      connector_in: "220V (МЗП)",
      connector_out: "Type-C",
      ports_count: 1,
      power_watts: 30,
      warranty_months: 6,
      cost_price: 350,
      supplier_sku: "ANK-30",
      warehouse_location: "A1",
      min_stock: 2,
    };

    const dto = sanitizeShopAccessory(raw as never);
    expect(dto).not.toHaveProperty("cost_price");
    expect(dto).not.toHaveProperty("supplier_sku");
    expect(dto).not.toHaveProperty("warehouse_location");
    expect(dto.power_watts).toBe(30);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/shop-projection.test.ts`
Expected: FAIL with module not found `@/lib/data-shop`

**Step 3: Create `src/types/shop.ts` and `src/lib/data-shop.ts`**

- Define `PublicShopDevice`, `PublicShopAccessory`, `PublicShopService`, `PublicShopContacts` in `src/types/shop.ts` (strict TypeScript, zero `any`).
- In `src/lib/data-shop.ts`, query **explicit column lists** in `.select(...)` (NOT `select("*")`) AND pass through `sanitizeShopDevice`, `sanitizeShopAccessory`, `sanitizeShopService` as defense-in-depth.
- Export `getPublicShopCatalog()` and `getPublicShopContacts()` (reads only `shop_name` and `receipt_settings` fields `company_name`, `company_subtitle`, `address`, `phone` — never `finance_*` or `sales_targets`).
- Export `getPublicShopDeviceById(id: string)` and `getRelatedAccessories(modelQuery: string | null)`.

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/shop-projection.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/types/shop.ts src/lib/data-shop.ts src/lib/__tests__/shop-projection.test.ts
git commit -m "feat(shop): add strict public DTOs and field-whitelisted catalog queries"
```

---

### Task 2: Cache Revalidation, Image Domain Config & Cyrillic Font Support

**Files:**
- Modify: `next.config.ts`
- Modify: `src/app/layout.tsx:1-36`
- Modify: `src/lib/actions/devices.ts`
- Modify: `src/lib/actions/accessories.ts`
- Modify: `src/lib/actions/services.ts`
- Modify: `src/lib/actions/sales.ts`
- Modify: `src/lib/actions/settings.ts`

**Step 1: Add `images.remotePatterns` in `next.config.ts`**

Configure `images: { remotePatterns: [{ protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" }] }` so `next/image` optimizes photos from `crm_media`.

**Step 2: Update font subsets in `src/app/layout.tsx`**

Check `Space_Grotesk` / `Hanken_Grotesk` Cyrillic support or add `subsets: ["latin", "cyrillic"]` / fallback `Inter` or `Plus_Jakarta_Sans` where Cyrillic is supported (note: `Hanken_Grotesk` and `Space_Grotesk` only support `latin`/`vietnamese` in Google Fonts — verify with `npm run build` and add `Inter` or `Manrope` with `cyrillic` subset as `--font-sans` fallback so Ukrainian text never falls back to raw `system-ui` mismatch!).

**Step 3: Add `revalidatePath("/shop")` to all inventory & settings mutations**

Add `revalidatePath("/shop")` after every create/update/delete/sale in `devices.ts`, `accessories.ts`, `services.ts`, `sales.ts`, `settings.ts`.

**Step 4: Verify build**

Run: `npm run build`
Expected: PASS with zero TypeScript or Next.js font errors.

**Step 5: Commit**

```bash
git add next.config.ts src/app/layout.tsx src/lib/actions/devices.ts src/lib/actions/accessories.ts src/lib/actions/services.ts src/lib/actions/sales.ts src/lib/actions/settings.ts
git commit -m "chore(shop): configure next/image remotePatterns, cyrillic font fallback, and /shop revalidation"
```

---

## Phase 1: Database Pipeline for Public Orders & Reservations

### Task 3: Database Migration for Storefront Orders & Item Links

**Files:**
- Create: `supabase/migrations/20261115120000_public_storefront_orders.sql`
- Modify: `src/types/orders.ts`
- Modify: `src/types/database.ts`

**Step 1: Write migration `20261115120000_public_storefront_orders.sql`**

- `ALTER TABLE public.client_orders`:
  - `ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'admin' CHECK (source = ANY (ARRAY['admin','storefront']))`
  - `ADD COLUMN IF NOT EXISTS delivery_method text NOT NULL DEFAULT 'pickup' CHECK (delivery_method = ANY (ARRAY['pickup','nova_poshta']))`
  - `ADD COLUMN IF NOT EXISTS delivery_address text`
  - `ADD COLUMN IF NOT EXISTS payment_note text` (напр., `'cod'` = накладений платіж для Нової Пошти, `'in_store'` для броні)
  - `ADD COLUMN IF NOT EXISTS preferred_messenger text CHECK (preferred_messenger IS NULL OR preferred_messenger = ANY (ARRAY['telegram','viber','whatsapp','call']))`
  - `ADD COLUMN IF NOT EXISTS messenger_contact text` (опціональний `@username` або уточнення для зв'язку)
  - `ADD COLUMN IF NOT EXISTS promo_code text`
- `ALTER TABLE public.client_order_items`:
  - `ADD COLUMN IF NOT EXISTS device_id uuid REFERENCES public.devices(id) ON DELETE SET NULL`
  - `ADD COLUMN IF NOT EXISTS accessory_id uuid REFERENCES public.accessories(id) ON DELETE SET NULL`
  - `ADD COLUMN IF NOT EXISTS service_id uuid REFERENCES public.services(id) ON DELETE SET NULL`
- Partial index for quick active storefront orders lookup:
  - `CREATE INDEX IF NOT EXISTS idx_client_orders_storefront_new ON public.client_orders(created_at DESC) WHERE source = 'storefront' AND status = 'new';`
- Create `SECURITY DEFINER` RPC `public.create_public_storefront_order(...)`:
  1. Accepts `p_customer_name text`, `p_customer_phone text`, `p_phone_key text`, `p_delivery_method text`, `p_delivery_address text`, `p_promo_code text`, `p_notes text`, `p_items jsonb`.
  2. Finds existing customer by matching right-9-digits (`regexp_replace(phone, '\D', '', 'g') LIKE '%' || p_phone_key`) OR inserts a new `customers` row (`source = 'online'`).
  3. Loops over `p_items` and **re-reads authoritative `price` and availability directly from `devices` (`is_visible = true AND status = 'in_stock'`), `accessories` (`is_visible = true AND status = 'active' AND stock >= qty`), and `services` (`is_visible = true AND status = 'active'`)** — raises explicit exception if any requested item is unavailable or out of stock!
  4. Inserts `client_orders` (`source = 'storefront'`, `status = 'new'`, `agreed_price = v_computed_total`, `deposit = 0`) and `client_order_items` with FK links (`device_id` / `accessory_id` / `service_id`).
  5. Returns `jsonb_build_object('id', v_id, 'order_no', v_no, 'public_token', v_token, 'total', v_computed_total)`.
  6. Note on access: `REVOKE ALL ON FUNCTION public.create_public_storefront_order(...) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.create_public_storefront_order(...) TO service_role;` (called ONLY from Next.js Server Action via `createAdminClient()`, never directly from browser anon key!).

**Step 2: Update `src/types/orders.ts` and `src/types/database.ts`**

Add `source`, `delivery_method`, `delivery_address`, `promo_code` to `ClientOrder` and `device_id`, `accessory_id`, `service_id` to `ClientOrderItem`.

**Step 3: Apply migration & verify**

Run local migration check / Supabase push per `docs/MIGRATIONS.md`.

**Step 4: Commit**

```bash
git add supabase/migrations/20261115120000_public_storefront_orders.sql src/types/orders.ts src/types/database.ts
git commit -m "feat(db): add storefront columns, catalog FKs, and create_public_storefront_order RPC"
```

---

### Task 4: Public Storefront Order Validation, Server Action & Telegram Alert

**Files:**
- Create: `src/lib/validation/shop-order.ts`
- Create: `src/lib/actions/shop.ts`
- Modify: `src/lib/services/telegram.ts` (add `notifyStaffNewStorefrontOrder` with `escHtml`)
- Test: `src/lib/__tests__/shop-order-validation.test.ts`

**Step 1: Write failing validation tests (`shop-order-validation.test.ts`)**

Test:
- Valid order with Ukrainian phone (`0991234567`, `+380991234567`), pickup or Nova Poshta (requires non-empty `delivery_address` when `delivery_method === 'nova_poshta'`), optional `promo_code` (`VVC-XXXX`), non-empty `items` array.
- Rejects honeypot field when filled (`website !== ""`).
- Rejects invalid phone via `validatePhone`.
- Rejects `nova_poshta` without city/branch address.

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/shop-order-validation.test.ts`
Expected: FAIL

**Step 3: Implement `shop-order.ts`, `notifyStaffNewStorefrontOrder`, and `submitStorefrontOrder` in `src/lib/actions/shop.ts`**

- Rate-limiting protection (in-memory sliding window per IP header `x-forwarded-for` + honeypot check).
- Calls `createAdminClient().rpc("create_public_storefront_order", ...)` — all errors mapped via `parseError(err)`.
- Fires `notifyStaffNewStorefrontOrder(...)` using `escHtml()` on customer name, phone, delivery details, and item titles, with an inline link to `${NEXT_PUBLIC_APP_URL}/admin/orders`.
- Calls `revalidatePath("/admin/orders")`, `revalidatePath("/admin")`, `revalidatePath("/shop")`.

**Step 4: Run tests**

Run: `npx vitest run src/lib/__tests__/shop-order-validation.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/validation/shop-order.ts src/lib/actions/shop.ts src/lib/services/telegram.ts src/lib/__tests__/shop-order-validation.test.ts
git commit -m "feat(shop): add validated public order submission action and Telegram staff notification"
```

---

## Phase 2: Storefront Shell, Discovery & Rich Filtering

### Task 5: Storefront Layout, Header, Contacts Footer & SEO Metadata

**Files:**
- Create: `src/app/shop/layout.tsx`
- Create: `src/components/shop/ShopHeader.tsx`
- Create: `src/components/shop/ShopFooter.tsx`
- Modify: `src/app/shop/page.tsx`

**Step 1: Build `ShopHeader.tsx` & `ShopFooter.tsx`**

- `ShopHeader`: Sticky header with `company_name` (from `settings`), quick category anchor/tab links, link to `/track` («Статус ремонту / замовлення»), Cart Drawer toggle button with item counter badge, and discreet staff link (`/login`).
- `ShopFooter`: Store address, clickable phone (`tel:...`), working hours, warranty statement, and links to `/shop` + `/track`.
- `src/app/shop/layout.tsx`: Wraps storefront in `CartProvider` + `ShopHeader` + `ShopFooter`, exports storefront `Metadata` (title, description, OpenGraph).

**Step 2: Update `src/app/shop/page.tsx`**

- Replace `createAdminClient()` + `select("*")` with `getPublicShopCatalog()` and `getPublicShopContacts()`.
- Render hero value-proposition strip (перевірена техніка з гарантією, швидкий ремонт, доставка Новою Поштою або самовивіз).

**Step 3: Verify build**

Run: `npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/app/shop/layout.tsx src/app/shop/page.tsx src/components/shop/ShopHeader.tsx src/components/shop/ShopFooter.tsx
git commit -m "feat(shop): add storefront layout, dynamic contacts header/footer, and safe catalog fetching"
```

---

### Task 6: Category Tabs, Multi-Entity Filtering, Sorting & URL Sync

**Files:**
- Create: `src/lib/shop-filters.ts`
- Create: `src/components/shop/ShopFilters.tsx`
- Modify: `src/app/shop/ShopContent.tsx`
- Test: `src/lib/__tests__/shop-filters.test.ts`

**Step 1: Write failing unit tests for pure filter/sort functions (`shop-filters.test.ts`)**

Test:
- Tab filtering (`all` | `devices` | `accessories` | `services`).
- Devices filtering by search (brand/model/storage/color), brand, type, condition grade, price range, and sorting (`price_asc`, `price_desc`, `newest`).
- Accessories filtering by search, type, `compatible_model`, `in_stock_only`, `power_watts` min.
- Services filtering by search and `category`.

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/shop-filters.test.ts`
Expected: FAIL

**Step 3: Implement `src/lib/shop-filters.ts`, `ShopFilters.tsx`, and refactor `ShopContent.tsx`**

- Sync active tab, search query, and filters with URL query params (`useSearchParams` + `router.replace(..., { scroll: false })`) so filtered views can be shared.
- Use `deviceType`, `deviceCondition`, `accessoryType` from `src/lib/domain-labels.ts` for human-readable Ukrainian labels in dropdowns!
- Add "Скинути фільтри" button and empty-filter state (`EmptyState` when filters match 0 items, distinct from empty catalog).

**Step 4: Run tests**

Run: `npx vitest run src/lib/__tests__/shop-filters.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/shop-filters.ts src/components/shop/ShopFilters.tsx src/app/shop/ShopContent.tsx src/lib/__tests__/shop-filters.test.ts
git commit -m "feat(shop): add multi-category tabs, rich filtering, sorting, and URL query sync"
```

---

## Phase 3: Product Cards, Detail View & Cross-Sell

### Task 7: Premium Cards for Devices, Accessories & Services

**Files:**
- Create: `src/components/shop/DeviceCard.tsx`
- Create: `src/components/shop/AccessoryCard.tsx`
- Create: `src/components/shop/ServiceCard.tsx`
- Modify: `src/app/shop/ShopContent.tsx`

**Step 1: Implement `DeviceCard.tsx`, `AccessoryCard.tsx`, `ServiceCard.tsx`**

- Remove the leftover copy-paste error (`"Ми зв'яжемося з вами найближчим часом..."`) under Accessories in `ShopContent.tsx`.
- `DeviceCard`: `next/image` with clean placeholder, Condition Grade badge (`deviceCondition`), Battery Health pill (`battery_health !== null`), Storage + Color chips, Warranty badge (`pluralUk(warranty_months, 'місяць', 'місяці', 'місяців')`), Price (`tabular-nums`), and two CTAs: «Детальніше» (opens modal or `/shop/device/[id]`) and «В кошик».
- `AccessoryCard`: `next/image`, `accessoryType` label, compatibility pill (`compatible_model`), power/connector specs (`30W · Type-C`), stock indicator (`pluralUk(stock, 'шт', 'шт', 'шт')`), disabled state with `aria-describedby` explanation when `stock <= 0`, and «В кошик» button.
- `ServiceCard`: category badge, `duration_minutes` (`~30 хв`), `warranty_days` badge, price (`від X грн` or exact), and «Записатися» CTA.

**Step 2: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 3: Commit**

```bash
git add src/components/shop/DeviceCard.tsx src/components/shop/AccessoryCard.tsx src/components/shop/ServiceCard.tsx src/app/shop/ShopContent.tsx
git commit -m "feat(shop): build dedicated device, accessory, and service storefront cards"
```

---

### Task 8: Product Detail Page (`/shop/device/[id]`) + Gallery + Cross-Sell

**Files:**
- Create: `src/app/shop/device/[id]/page.tsx`
- Create: `src/components/shop/DeviceGallery.tsx`
- Create: `src/components/shop/DeviceSpecsTable.tsx`

**Step 1: Build `DeviceGallery.tsx` & `DeviceSpecsTable.tsx`**

- Interactive thumbnail switcher + keyboard navigation for `photo_urls`.
- Full technical specs table (Brand, Model, Storage, RAM, CPU, GPU, Screen, Color, Battery Health, Condition Grade + `condition_description`, Original Box, Included Accessories, Warranty).

**Step 2: Build `/shop/device/[id]/page.tsx`**

- Server Component with `generateMetadata` (dynamic OpenGraph title/image/price for sharing in Telegram/Instagram!) and JSON-LD `Product` schema.
- Renders `DeviceGallery`, `DeviceSpecsTable`, primary CTA («Купити зараз» / «Додати в кошик»), and **Cross-Sell section** («Сумісні аксесуари» fetched via `getRelatedAccessories(device.model)`).

**Step 3: Verify build**

Run: `npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/app/shop/device/[id]/page.tsx src/components/shop/DeviceGallery.tsx src/components/shop/DeviceSpecsTable.tsx
git commit -m "feat(shop): add device detail page with gallery, specs, SEO metadata, and accessory cross-sell"
```

---

## Phase 4: Cart, Checkout, Service Booking & Unified Order Tracking

### Task 9: Persistent Cart Context & Slide-Over Cart Drawer

**Files:**
- Create: `src/components/shop/CartProvider.tsx`
- Create: `src/components/shop/CartDrawer.tsx`
- Test: `src/lib/__tests__/shop-cart.test.ts`

**Step 1: Write unit tests for cart reducer/operations (`shop-cart.test.ts`)**

Test:
- Adding unique `device` is capped at `quantity = 1` (cannot add 2 units of the same 1-of-1 serialized device!).
- Adding `accessory` respects `maxStock` ceiling.
- Increment/decrement/remove and total calculation.

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/shop-cart.test.ts`
Expected: FAIL

**Step 3: Implement `CartProvider.tsx` and `CartDrawer.tsx`**

- Persist cart items in `localStorage` (`vv_shop_cart_v1`) with safe hydration (`useEffect`).
- Slide-over drawer animated with Framer Motion `AnimatePresence mode="popLayout"`.
- Shows item list, quantity controls (disabled + tooltip/note for unique devices), subtotal, and «Оформити замовлення» CTA.

**Step 4: Run tests**

Run: `npx vitest run src/lib/__tests__/shop-cart.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/components/shop/CartProvider.tsx src/components/shop/CartDrawer.tsx src/lib/__tests__/shop-cart.test.ts
git commit -m "feat(shop): add persistent cart state and slide-over CartDrawer"
```

---

### Task 10: Checkout Flow & Service Booking Modal

**Files:**
- Create: `src/components/shop/CheckoutModal.tsx`
- Create: `src/components/shop/ServiceBookingModal.tsx`

**Step 1: Implement `CheckoutModal.tsx` (Two-Mode Order Flow — No Online Prepayment)**

- **Mode 1 (`nova_poshta` — Замовлення з відправкою):**
  - Показує чіткий бейдж оплати: **«Оплата: накладений платіж (післяплата при отриманні на Новій Пошті)»**.
  - Обов'язкові поля: Ім'я, Телефон (`validatePhone`), Місто та відділення/поштомат Нової Пошти (`delivery_address`), опціональний промокод (`VVC-...`), коментар.
- **Mode 2 (`pickup` — Бронь у магазині):**
  - Показує бейдж: **«Бронь без передоплати — менеджер підтвердить наявність у месенджері»**.
  - Обов'язкові поля: Ім'я, Телефон (`validatePhone`), **Зручний спосіб зв'язку** (`Telegram` / `Viber` / `WhatsApp` / `Дзвінок`) + опціональне поле `@username` (якщо обрано Telegram).
- Загальне: прихований honeypot, inline-помилки через `aria-invalid="true"` і `aria-describedby`.
- On success: clears cart, displays confirmation card with `order_no` (`#00XX`), QR code or direct button to `/track/${public_token}`!

**Step 2: Implement `ServiceBookingModal.tsx`**

- Triggered from `ServiceCard` («Записатися») or global CTA («Записатися на діагностику / ремонт»).
- Pre-fills selected service, asks for device model, issue description, name, phone, preferred date/channel.
- Submits via `submitStorefrontOrder` (`item_type = 'service'`) -> notifies staff in Telegram immediately.

**Step 3: Verify lint & build**

Run: `npm run lint && npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/components/shop/CheckoutModal.tsx src/components/shop/ServiceBookingModal.tsx
git commit -m "feat(shop): add checkout and service booking modals with order tracking confirmation"
```

---

### Task 11: Unified Order + Repair Tracking (`/track/[token]`)

**Files:**
- Create: `src/lib/data-tracker.ts`
- Modify: `src/app/track/[token]/page.tsx`
- Modify: `src/app/track/page.tsx`
- Modify: `src/app/tracker/page.tsx` (unify or redirect to `/track`)

**Step 1: Implement `getPublicTrackingEntity(tokenOrPhone: string)` in `src/lib/data-tracker.ts`**

- If token starts with `o` (or matches `client_orders.public_token`), fetch order header (safe fields only: `order_no`, `status`, `agreed_price`, `delivery_method`, `created_at`), `client_order_items`, and `client_order_status_log` (`is_customer_visible = true`).
- Otherwise fall back to existing repair tracking lookup by `public_token` or `phoneKey`!

**Step 2: Update `/track/[token]/page.tsx` and `/track/page.tsx`**

- Render order status timeline (`new` → `ordered` → `arrived` → `ready` → `completed`) alongside repair tracking.
- Update `/track/page.tsx` placeholder to `"Номер телефону або код замовлення/ремонту"` and redirect `/tracker` → `/track` to eliminate duplicate public UIs.

**Step 3: Verify build**

Run: `npm run build`
Expected: PASS

**Step 4: Commit**

```bash
git add src/lib/data-tracker.ts src/app/track/[token]/page.tsx src/app/track/page.tsx src/app/tracker/page.tsx
git commit -m "feat(track): unify public tracker for both repairs and storefront orders"
```

---

## Phase 5: Admin Operations Integration & SEO

### Task 12: Admin Storefront Controls & SEO (`sitemap.ts`, `robots.ts`)

**Files:**
- Modify: `src/app/admin/orders/table.tsx` (highlight `source === 'storefront'` badge & delivery method)
- Modify: `src/app/admin/devices/device-columns.tsx` (show/toggle `is_visible` badge clearly)
- Modify: `src/app/admin/accessories/table.tsx` (show `is_visible` badge)
- Create: `src/app/sitemap.ts`
- Create: `src/app/robots.ts`

**Step 1: Add `storefront` badge in `/admin/orders` and visibility indicator in catalog tables**

- Managers immediately distinguish incoming online storefront orders from manual custom orders and see Nova Poshta vs Pickup delivery info.

**Step 2: Add `sitemap.ts`, `robots.ts` & Root Entry Route (`src/app/page.tsx`)**

- `src/app/page.tsx`: Коли нова вітрина буде готова (після Phase 4), замінити `redirect("/admin")` на `redirect("/shop")` — корінь публічного домену веде клієнтів у магазин, а адмінка відкривається за `/admin` (і з кнопки «Вітрина ↗» у сайдбарі адмінки).
- `robots.ts`: Allow `/shop`, `/shop/device/`, `/track`; Disallow `/admin`, `/api`, `/login`.
- `sitemap.ts`: Dynamic URLs for `/shop`, `/track`, and all `is_visible = true AND status = 'in_stock'` devices (`/shop/device/[id]`).

**Step 3: Full verification suite**

Run: `npm test && npm run lint && npm run build`
Expected: ALL tests pass, 0 lint errors, clean production build.

**Step 4: Commit**

```bash
git add src/app/admin/orders/table.tsx src/app/admin/devices/device-columns.tsx src/app/admin/accessories/table.tsx src/app/sitemap.ts src/app/robots.ts
git commit -m "feat(admin,seo): surface storefront orders in CRM and add dynamic sitemap/robots"
```
