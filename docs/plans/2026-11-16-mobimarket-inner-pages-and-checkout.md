# MobiMarket Inner Pages, Checkout & Tracker Redesign Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Перевести решту клієнтських маршрутів (`/shop/device/[id]`, `/shop/accessory/[id]`, `/track`, `/track/[token]`) та транзакційних оверлеїв (`CartDrawer`, `CheckoutModal`, `MobileStickyBuyBar`) на єдину бренд-систему **«МобіМаркет»** (`.mm-storefront`, `Unbounded` + `Onest`, Cobalt `#1338BE` + Electric Lime `#93C901`, Double-Bezel) із бездоганною мобільною ергономікою (`>= 44px` touch targets, `16px` inputs, `100dvh`).

**Architecture:**
- Усі публічні сторінки за межами `/shop/*` (`/track`, `/track/[token]`) обгортаються у `.mm-storefront`, щоб ізолювати бренд-токени від `/admin/*`.
- Картки товарів отримують *Signature Price Box* з автоматичним розрахунком `monobank · 6 платежів` та оновлений thumb-zone `MobileStickyBuyBar`.
- Існуюча бізнес-логіка (`CartProvider`, `createPublicOrder`, `data-shop.ts`, `shop-pricing.ts`) залишається недоторканою.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Framer Motion 12 (`AnimatePresence mode="popLayout"`), Vitest.

---

### Task 1: Єдиний брендований трекер `/track` та `/track/[token]`

**Files:**
- Modify: `src/app/track/page.tsx`
- Modify: `src/app/track/[token]/page.tsx`

**Steps:**
1. Загорнути `/track` та `/track/[token]` у `.mm-storefront bg-[#F6F8FC] text-[#0B1220]`.
2. Замінити стару шапку з `IconLogo` + `"VV CRM"` на `MobiMarketLogo` + кнопку `До вітрини` (`44px` touch target).
3. Оформити форму пошуку в Double-Bezel (`.mm-bezel` / `.mm-bezel-core`), підняти інпут до `text-base` (`16px`, без iOS авто-зуму) та кнопку пошуку до `mm-btn-pill` або `#1338BE` з `min-h-[48px]`.
4. На `/track/[token]` стилізувати статус-таймлайн ремонту/замовлення у палітрі `#1338BE` / `#93C901` / `#16A34A`.
5. Run `npx tsc --noEmit` — Expected: exit code 0.

---

### Task 2: Сторінки товарів `/shop/device/[id]`, `/shop/accessory/[id]` та `MobileStickyBuyBar`

**Files:**
- Modify: `src/app/shop/device/[id]/page.tsx`
- Modify: `src/app/shop/accessory/[id]/page.tsx`
- Modify: `src/components/shop/DeviceGallery.tsx`
- Modify: `src/components/shop/DeviceBuyActions.tsx`
- Modify: `src/components/shop/AccessoryBuyActions.tsx`
- Modify: `src/components/shop/MobileStickyBuyBar.tsx`

**Steps:**
1. Перевести галерею та таблицю характеристик у Double-Bezel контейнери (`.mm-bezel` + `.mm-bezel-core`), додати брендовий градієнтний плейсхолдер, якщо фото відсутні.
2. Створити *Signature Price Box*: велика ціна `Unbounded` (`text-3xl`), лаймовий бейдж знижки (`#93C901` + `#0B1220`), плашка `monobank · 6 платежів по ${uah(Math.ceil(price / 6))}/міс` та кнопка `Купити` (`min-h-[48px]`).
3. Оновити `MobileStickyBuyBar.tsx` у стилістиці МобіМаркет (`#0B1D6B` + `#93C901`, `safe-area-inset-bottom`, `44px+` кнопки).
4. Run `npx tsc --noEmit` — Expected: exit code 0.

---

### Task 3: Транзакційні оверлеї (`CartDrawer.tsx` + `CheckoutModal.tsx`)

**Files:**
- Modify: `src/components/shop/CartDrawer.tsx`
- Modify: `src/components/shop/CheckoutModal.tsx`

**Steps:**
1. У `CartDrawer.tsx`:
   - Оновити шапку кошика (`Unbounded`), лаймовий прогрес-бар безкоштовної доставки НП (`#93C901`), кнопки кількості `-`/`+` (`44×44px` на мобайлі) та контрастну кнопку `Оформити замовлення` (`#1338BE`).
   - Використовувати `h-[100dvh]` замість `h-screen`.
2. У `CheckoutModal.tsx`:
   - Перевірити `text-base` (`16px`) для всіх інпутів на мобайлі, чіткі `:focus-visible` контури та контрастні кнопки підтвердження.
3. Run `npx tsc --noEmit` — Expected: exit code 0.

---

### Task 4: Фінальна верифікація (TypeScript, Tests, Live Browser QA)

**Steps:**
1. Run `npx tsc --noEmit` — Expected: 0 errors.
2. Run `npx vitest run src/lib/__tests__/shop-projection.test.ts` — Expected: 10/10 passed.
3. Відкрити у браузері (`/browser`) маршрути `/shop`, `/shop/catalog`, `/shop/device/[id]`, `/track` на Desktop (`1440×900`) та Mobile (`375×812`) і перевірити відсутність консольних помилок та горизонтального скролу.
4. Підготувати чистий commit/push для деплою на Vercel.
