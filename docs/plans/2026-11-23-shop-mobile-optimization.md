# Мобільна оптимізація вітрини `/shop` — Multi-Agent Brainstorming & Implementation Plan

> **For Claude / Antigravity:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task.

**Goal:** Довести мобільний UX/UI вітрини `/shop` (каталог, картки товарів, пошук, меню, фільтри, PDP, кошик і чекаут) до преміального e-commerce стандарту рівня "WOW" без горизонтальних здавлювань, мертвих посилань, конфліктів sticky-барів та порушень ергономіки великого пальця (Thumb Zone / 44×44px).

**Architecture:** Mobile-First оптимізація в межах існуючої дизайн-системи MobiMarket (`.mm-storefront`), синхронізація URL-маршрутизації між головною вітриною та каталогами (`/shop/catalog`, `/shop/accessories`, `/shop/repair`), уніфікація стану оверлеїв у `CartProvider` (`hasActiveOverlay`), адаптивна перебудова 2-колонкової сітки карток `DeviceCard` / `AccessoryCard` для вузьких екранів (`320px–390px`), свайп-жести та collapsible-summary у мобільному чекауті.

**Tech Stack:** Next.js 16 (App Router), React 19, TypeScript (Strict, zero `any`), Tailwind CSS v4, Framer Motion (`AnimatePresence mode="popLayout"`), Vitest (Unit TDD).

---

## 🧠 ЧАСТИНА 1: Підібрані найкращі скіли з арсеналу проєкту

Для цієї задачі було проаналізовано каталог скілів проєкту та застосовано 6 найкращих профільних скілів:

1. **`@mobile-layout-design`** (`c:\Users\Vitossik\vv-crm\.agents\skills\mobile-layout-design\SKILL.md`)
   - *Що беремо:* Правила Thumb Zone (нижні 40% екрана), мінімальні touch-targets `44×44px` (`48×48px` для головних CTA), `100dvh` для модалок, захист від iOS Safari auto-zoom (`font-size >= 16px`), блокування фонового скролу.
2. **`@storefront-best-practices`** (`c:\Users\Vitossik\vv-crm\.agents\skills\storefront-best-practices\SKILL.md` + `reference/mobile-responsiveness.md`)
   - *Що беремо:* Sticky "Add to Cart" з `env(safe-area-inset-bottom)` після прокрутки основної кнопки, Collapsible Order Summary у мобільному чекауті, обов'язковий `aria-live="polite"` на лічильнику кошика, свайп-галереї, уникнення hover-only патернів.
3. **`@responsive-design`** (`c:\Users\Vitossik\vv-crm\.agents\skills\responsive-design\SKILL.md`)
   - *Що беремо:* Content-driven breakpoints, захист від переповнення у 2-колонкових сітках на `360px–390px`, `clamp()` типографіка.
4. **`@ux-audit`** (`c:\Users\Vitossik\vv-crm\.agents\skills\ux-audit\SKILL.md`)
   - *Що беремо:* Евристичний аудит за Нільсеном (Visibility of System Status, User Control & Freedom, Error Prevention, Recognition Rather Than Recall).
5. **`@multi-agent-brainstorming`** (`c:\Users\Vitossik\vv-crm\.agents\skills\multi-agent-brainstorming\SKILL.md`)
   - *Що беремо:* Формальний 5-рольовий дизайн-рев'ю (Primary Designer, Skeptic, Constraint Guardian, User Advocate, Arbiter) з обов'язковим Decision Log.
6. **`@writing-plans`** (`c:\Users\Vitossik\vv-crm\.agents\skills\writing-plans\SKILL.md`)
   - *Що беремо:* Декомпозиція на атомарні TDD-задачі з точними шляхами до файлів, тестами, кодом та комітами.

---

## 🔍 ЧАСТИНА 2: Повний реєстр знайдених мобільних багів та UX-нюансів `/shop`

### 🔴 P0 — Критичні блокери навігації та верстки на мобільному
1. **Мертві посилання навігації та пошуку після редизайну `/shop`**:
   - Головна сторінка `src/app/shop/page.tsx` більше не рендерить `ShopContent` і не читає query-параметри (`?tab=...`, `?q=...`, `?sale=1`).
   - Проте `buildShopFilterHref` у `src/lib/data-shop.ts:458-467` досі генерує `/shop?tab=devices&deviceType=...` та `/shop?tab=accessories&accType=...`.
   - `ShopSearch.tsx:331-343, 412` веде швидкі чіпси та кнопку «Показати всі результати» на `/shop?q=...` та `/shop?sale=1`. Натискання в мобільному пошуку просто кидає на головну сторінку без результатів!
   - `AnnouncementBar.tsx:206` веде дефолтний CTA «До каталогу» на `/shop#catalog` (якого на `/shop` немає).
   - `ShopFooter.tsx:116, 124, 132` використовує `?accessoryType=charger|cable|case`, тоді як `parseShopFilterState` у `src/lib/shop-filters.ts:121` очікує `?accType=...`.
   - `ShopHeader.tsx:501` використовує `/shop/catalog?promo=1`, тоді як `parseShopFilterState` очікує `?sale=1`.
   - PDP сторінки (`src/app/shop/device/[id]/page.tsx:421` та `src/app/shop/accessory/[id]/page.tsx:49, 55, 390, 426`) ведуть «Усі аксесуари» та «Уся техніка» на `/shop?tab=accessories` та `/shop?tab=devices` замість `/shop/accessories` та `/shop/catalog`.

2. **Критичне здавлювання карток `DeviceCard` та `AccessoryCard` у 2-колонковій мобільній сітці (`320px–390px`)**:
   - У `ShopContent.tsx:428, 462` та на PDP cross-sell використовується `grid-cols-2 gap-2.5`.
   - На екрані `375px` ширина картки — `168px`, а після `.mm-bezel` (`p-1.5`) та `.mm-bezel-core` (`p-3`) внутрішня ширина контенту становить лише **`138px`**.
   - У футері картки (`DeviceCard.tsx:181`, `AccessoryCard.tsx:144`) стоїть `flex items-end justify-between gap-2`: ліворуч ціна `text-xl` (`42 999 ₴`) + `monobank · від 7 167 ₴/міс`, а праворуч кнопка `Купити` / `У кошику (1)` (`px-4`, ширина ~105–120px). У 138px вони не влазять в один рядок!
   - На `DeviceCard.tsx:136-157` точки перемикання фото мають розмір `w-2 h-2` (`8×8px`) поверх `<Link>`. На мобільному попасти в них пальцем неможливо.

3. **Конфлікти нижніх sticky-барів (`MobileStickyBuyBar` та `MobileCartBar`) з оверлеями**:
   - `MobileStickyBuyBar.tsx:25-26` перевіряє лише `isCartOpen || isCheckoutOpen || bookingService !== null` замість `hasActiveOverlay`. Коли на PDP відкрито мобільне Меню, Пошук, Обране, Trade-In або Lightbox фото — `MobileStickyBuyBar` залишається поверх або під оверлеєм.
   - `ShopFilters.tsx` не викликає `setOverlayOpen("filters", isMobileSheetOpen)`.
   - `WishlistDrawer.tsx` не викликає `setOverlayOpen("wishlist", isDrawerOpen)`.
   - `DeviceGallery.tsx` не викликає `setOverlayOpen("lightbox", lightboxOpen)`.
   - На PDP `MobileStickyBuyBar` висить з першої секунди, дублюючи основну кнопку «Оформити замовлення», навіть коли вона видима у viewport.

### 🟠 P1 — Ергономіка тач-таргетів (< 44px), Thumb Zone та форми чекауту
4. **Перевантажений перший екран мобільного `CheckoutModal.tsx`**:
   - Блок «Ваш кошик» (`CheckoutModal.tsx:297-353`) завжди повністю розгорнутий над формою. Якщо в кошику 2–4 товари, форма доставки й контактів опиняється нижче першого екрана (а з відкритою клавіатурою вимагає постійного скролу).
   - У футері `CheckoutModal.tsx:209-228`, `ServiceBookingModal.tsx:174-193` та `TradeInModal.tsx:254-273` на мобільному в один рядок стоять дві кнопки `size="lg"`: «Назад»/«Скасувати» та довгий текст «Підтвердити замовлення» / «Надіслати на оцінку», що на `360px` стискає головний CTA.

5. **Порушення стандарту `44×44px` (WCAG / Apple HIG) та `aria-live`**:
   - `ShopHeader.tsx`: лічильник кошика не має `aria-live="polite"`; кнопка закриття мобільного меню `h-9 w-9` (`36px`); кнопка «Обране» в меню `py-1.5` (`~28px`); посилання категорій у меню `py-1` (`~28px`).
   - `AnnouncementBar.tsx`: кнопка промокоду `h-6` (`24px`), кнопка закриття `h-7 w-7` (`28px`).
   - `ShopSearch.tsx`: чіпси нещодавніх пошуків та категорій `h-9` (`36px`), кнопка очищення `h-8 w-8` (`32px`).
   - `ShopFilters.tsx`: чіпси активних фільтрів на мобільному `h-8` (`32px`).
   - `CartDrawer.tsx`: кнопки `+`, `-`, `Видалити` мають `h-9 w-9` (`36px`), кнопка `Додати` у Cross-Sell `h-9` (`36px`).
   - `WishlistDrawer.tsx`: немає швидкої кнопки переходу/додавання або зручного CTA на картці обраного.

### 🟡 P2 — Вертикальна втома (Scroll Fatigue) на головній `/shop`
6. **Надмірна висота `HeroBannerCarousel` та `BentoEcosystem` на мобільному**:
   - У `HeroBannerCarousel.tsx:468-501` навігаційні таби слайдів (`1. Флагмани в наявності`, `2. Власна майстерня`, `3. Вигідний Trade-In`) мають `py-1.5` і на `375px` переносяться у 2 рядки.
   - У `BentoEcosystem.tsx` 4 великі картки з картинками `h-[185px]–h-[220px]` розтягуються на ~2100px вертикального скролу (3.5 екрани телефона), хоча прямо над ними вже є 4 міні-картки тих самих розділів у Hero.
   - У `EditorialCuratedShelf.tsx:93` таби фільтрації мають `flex-wrap rounded-full`, що при переносі на `320px–360px` ламає капсулу.

---

## 🤝 ЧАСТИНА 3: Multi-Agent Brainstorming (Structured Design Review)

За протоколом `@multi-agent-brainstorming` проводимо послідовний дизайн-рев'ю з чітким розподілом ролей.

### 1️⃣ Phase 1 — Primary Designer (Lead Agent)

**Understanding Lock & Початковий дизайн:**
1. **Маршрутизація (`data-shop.ts`, `ShopSearch`, `AnnouncementBar`, `ShopFooter`, `ShopHeader`, PDP):**
   - `buildShopFilterHref` у `data-shop.ts` оновлюємо так, щоб:
     - `tab === "devices"` вів на `/shop/catalog?...`
     - `tab === "accessories"` вів на `/shop/accessories?...`
     - `tab === "services"` вів на `/shop/repair?...` (або `/shop/catalog?tab=services`, але краще підтримати фільтрацію або вести на `/shop/catalog?tab=services` чи `/shop/repair`). Перевіримо: `/shop/catalog` рендерить `ShopContent` з усіма переданими `devices`, `accessories`, `services` і `defaultTab="devices"`, тому `/shop/catalog?q=...` або `/shop/catalog?sale=1` або `/shop/catalog?tab=services` повноцінно працює! А для чистої техніки `/shop/catalog?deviceType=...` і для аксесуарів `/shop/accessories?accType=...`.
2. **Мобільна сітка карток (`DeviceCard`, `AccessoryCard`):**
   - У 2-колонковій сітці на мобільному (`< sm`) перебудовуємо нижній блок картки у вертикальний стек (`flex-col items-stretch gap-2.5 sm:flex-row sm:items-end sm:justify-between`): спочатку ціна + monobank на всю ширину картки (`~142px`), а під нею — повноширинна кнопка `w-full h-10 sm:w-auto` («Купити» / «У кошику»). Це дає чисту типографіку ціни без обрізання і великий thumb-friendly таргет на всю ширину картки!
   - Дрібні `8×8px` точки фото в `DeviceCard` на мобільному замінюємо на компактний бейдж кількості фото (`1/3`) або свайп, залишаючи клікабельні точки для `sm+`.
3. **Уніфікація оверлеїв та `MobileStickyBuyBar`:**
   - Розширюємо `ShopOverlayId` у `src/lib/shop-cart.ts` значенням `"lightbox"`.
   - Підключаємо `setOverlayOpen` у `ShopFilters` (`"filters"`), `WishlistDrawer` (`"wishlist"`), `DeviceGallery` (`"lightbox"`).
   - У `MobileStickyBuyBar` використовуємо `hasActiveOverlay` з `useCart()` + `IntersectionObserver` на основний блок кнопок покупки (`DeviceBuyActions` / `AccessoryBuyActions`), щоб нижній sticky-бар з'являвся плавно лише тоді, коли основна кнопка покупки вийшла з зони видимості (або користувач проскролив нижче неї).
4. **Мобільний `CheckoutModal`:**
   - Робимо блок «Ваш кошик» у `CheckoutModal` згортаним (`<details>` або `useState(false)` на мобільному) з компактним заголовком: «Ваш кошик (N товарів) · Сума ₴ [Детальніше ▾]». Це піднімає радіокнопки доставки та інпути імені/телефону в перший екран.
5. **Touch Targets (`>= 44px`) & Home Page Compactness:**
   - Доводимо всі інтерактивні елементи в `ShopHeader`, `ShopSearch`, `ShopFilters`, `CartDrawer`, `AnnouncementBar` до мінімуму `44×44px` (або візуально компактні з розширеною hit-area).
   - У `HeroBannerCarousel` робимо навігацію слайдів на мобільному горизонтально скрольною в один рядок (`overflow-x-auto whitespace-nowrap`).
   - У `BentoEcosystem` зменшуємо висоту декоративних 3D-зображень на мобільному з `210px–220px` до `130px–150px` та ущільнюємо паддінги (`p-5`), зберігаючи преміальний вигляд і скорочуючи висоту скролу на ~35%.

---

### 2️⃣ Phase 2 — Structured Review Loop

#### 🕵️ Reviewer 1: Skeptic / Challenger Agent
> *"Припустимо, цей дизайн впаде в продакшені. Чому?"*

1. **Заперечення S-1 (Ламання існуючих unit-тестів при зміні `buildShopFilterHref`):**
   - Якщо змінити `buildShopFilterHref` у `src/lib/data-shop.ts`, чи є в `src/lib/__tests__/` тести, які перевіряють старі URL виду `/shop?tab=devices`? Якщо так — тести впадуть.
2. **Заперечення S-2 (`IntersectionObserver` на `MobileStickyBuyBar` у SSR / початковому рендері):**
   - На маленькому екрані iPhone SE (`375×667`) галерея фото займає висоту `280px` + хедер `56px` + бейджі та ціна `220px`. Основна кнопка «Оформити замовлення» в `DeviceBuyActions` знаходиться вже **нижче першого екрана (below the fold)** при завантаженні сторінки! Якщо `MobileStickyBuyBar` за замовчуванням схований до першого скролу, то на першому екрані PDP користувач взагалі не побачить жодної кнопки «Купити»!
3. **Заперечення S-3 (`WishlistDrawer` залежність від `CartProvider`):**
   - Якщо `WishlistDrawer` почне викликати `useCart().setOverlayOpen("wishlist", isDrawerOpen)`, чи завжди `WishlistDrawer` рендериться всередині `CartProvider`? У `src/app/shop/layout.tsx` `WishlistProvider` і `WishlistDrawer` знаходяться всередині `CartProvider`, але в ізольованих тестах це треба врахувати.

**Відповідь Primary Designer на заперечення Skeptic:**
- **По S-1:** Перевіримо `src/lib/__tests__/` перед зміною `data-shop.ts` і оновимо/доповнимо тести синхронно за принципом TDD.
- **По S-2 (Прийнято! Критичне зауваження!):** На мобільному екрані (`375×667` або `375×812`) фото пристрою + заголовок + ціна дійсно виштовхують `DeviceBuyActions` за межі першого екрана! Якщо ми використаємо `IntersectionObserver`, то коли `DeviceBuyActions` знаходиться поза viewport (і на старті сторінки, і після прокрутки вниз), `isMainCtaVisible` буде `false`, а коли користувач доскролить безпосередньо до `DeviceBuyActions` — `isMainCtaVisible` стане `true` і `MobileStickyBuyBar` плавно сховається, щоб не було двох кнопок «Купити» одночасно! Це вирішує обидві проблеми: кнопка є на першому екрані, зникає коли видно основну кнопку, і знову з'являється нижче на характеристиках та крос-селі.
- **По S-3:** У `layout.tsx` `CartProvider` обгортає все дерево `/shop`, тому `useCart()` у `WishlistDrawer` абсолютно безпечний.

---

#### 🛡️ Reviewer 2: Constraint Guardian Agent
> *"Перевірка нефункціональних обмежень: швидкодія, CLS, типізація, доступність."*

1. **Заперечення C-1 (CLS — Cumulative Layout Shift у `DeviceCard` / `AccessoryCard`):**
   - Зміна верстки нижнього блоку картки на мобільному (`flex-col sm:flex-row`) не повинна спричиняти стрибків висоти карток у сусідніх колонках, якщо в одного товару є `old_price` (перекреслена ціна), а в іншого — немає.
2. **Заперечення C-2 (Антипатерн `AnimatePresence mode="wait"` з глобальної Конституції):**
   - У `GEMINI.md` суворо заборонено `AnimatePresence mode="wait"` для елементів змінної висоти (тільки `mode="popLayout"`). При реалізації Collapsible Order Summary у `CheckoutModal` та анімації `MobileStickyBuyBar` заборонено використовувати `mode="wait"`.
3. **Заперечення C-3 (Безпека `env(safe-area-inset-bottom)` та `100dvh`):**
   - Мобільне меню в `ShopHeader.tsx:324` має `max-h-[calc(100dvh-1.5rem)]`, але внутрішній контейнер `p-5` не враховує `env(safe-area-inset-bottom)`. На iOS у повноекранному списку меню нижній телефонний номер може перекриватися смугою Home Indicator.

**Відповідь Primary Designer на заперечення Constraint Guardian:**
- **По C-1:** У `DeviceCard` та `AccessoryCard` використовується `flex h-full flex-col` із `mt-auto` на ціновому блоці, тому обидві картки в рядку `grid-cols-2` завжди вирівнюють кнопки «Купити» по одній горизонтальній лінії внизу картки!
- **По C-2:** Дотримуємось `GEMINI.md` — жодного `mode="wait"`, тільки `mode="popLayout"` або нативний CSS grid-row transition.
- **По C-3:** Додамо `pb-[max(1.25rem,env(safe-area-inset-bottom))]` у мобільне меню `ShopHeader.tsx` та `WishlistDrawer.tsx`.

---

#### 👤 Reviewer 3: User Advocate Agent
> *"Оцінка з точки зору кінцевого покупця з телефоном в одній руці."*

1. **Заперечення U-1 (Пошук у `ShopFilters` vs Глобальний пошук у `ShopHeader`):**
   - Коли користувач натискає іконку лупи в шапці (`ShopSearch.tsx`), вводить запит (наприклад, «iPhone») і тисне Enter або «Показати всі результати», він очікує потрапити в каталог із відфільтрованими результатами та автоматичним скролом до результатів, а не бачити шапку банера.
2. **Заперечення U-2 (`WishlistDrawer` — тупиковий шлях для покупця):**
   - Користувач додав 3 смартфони в «Обране» (`WishlistDrawer.tsx`), відкриває дровер на мобільному — і бачить лише назву, ціну та іконку смітника (`Видалити`). Щоб перейти до товару, не очевидно, що треба клікати на дрібний заголовок `line-clamp-1`. Варто зробити всю картку/область клікабельною або додати явний індикатор переходу `→`, а також додати кнопку «Обране» безпосередньо в мобільний хедер або залишити в меню з великим бейджем.
3. **Заперечення U-3 (Кнопки футера в мобільних модалках `CheckoutModal`, `ServiceBookingModal`, `TradeInModal`):**
   - На мобільному в `CheckoutModal` головна дія — «Підтвердити замовлення». Кнопка «Назад» (яка дублює хрестик закриття у верхньому правому куті) займає третину ширини ряду на `360px`. На мобільному головний CTA має бути максимально широким і зручним для натискання великим пальцем.

**Відповідь Primary Designer на заперечення User Advocate:**
- **По U-1:** `allResultsHref` у `ShopSearch.tsx` змінюємо з `/shop?q=...` на `/shop/catalog?tab=all&q=${encodeURIComponent(trimmedQuery)}#catalog`! Оскільки `ShopContent` на `/shop/catalog` підтримує `?tab=all&q=...` і має `<section id="catalog">`, користувач миттєво побачить усі знайдені пристрої, аксесуари та послуги в одному місці!
- **По U-2:** У `WishlistDrawer.tsx` зробимо клікабельною всю основну зону рядка товару з чітким pill-переходом «Переглянути →» та збільшимо кнопку відкриття обраного в мобільному меню до `min-h-[44px]`.
- **По U-3:** У мобільних футерах `CheckoutModal`, `ServiceBookingModal`, `TradeInModal` зробимо кнопку «Назад» / «Скасувати» компактною (`px-3.5`) або `sm:inline-flex`, щоб головний CTA («Підтвердити замовлення») мав достатньо місця і ніколи не переносився у 2 рядки на `360px`.

---

### 3️⃣ Phase 3 — Integration & Arbitration (Integrator / Arbiter Agent)

#### 📋 Decision Log (Mandatory Artifact)

| ID | Рішення (Decision Made) | Розглянуті альтернативи (Alternatives) | Підняті заперечення (Objections) | Резолюція та обґрунтування (Resolution & Rationale) |
|---|---|---|---|---|
| **DL-01** | Перенаправити маршрутизацію категорій та пошуку з `/shop?...` на `/shop/catalog`, `/shop/accessories`, `/shop/repair`. Пошук «Показати всі результати» веде на `/shop/catalog?tab=all&q=...#catalog`. | Додати `ShopContent` назад на головну `/shop` при наявності query-параметрів. | **S-1, U-1**: На головній `/shop` вже реалізований чистий Editorial Landing; дублювання `ShopContent` на `/shop` ускладнить SSR і SEO. | **Прийнято.** Канонічні сторінки каталогів (`/shop/catalog`, `/shop/accessories`, `/shop/repair`) вже існують. Виправлення `buildShopFilterHref`, `ShopSearch`, `AnnouncementBar`, `ShopFooter`, `ShopHeader` та PDP усуває всі мертві посилання. |
| **DL-02** | На мобільному (`< sm`) у `DeviceCard` та `AccessoryCard` розташувати ціну та кнопку «Купити» вертикально (`flex-col items-stretch gap-2.5 sm:flex-row`), зробивши кнопку `w-full min-h-[42px]`, а `8px` точки фото замінити на бейдж кількості фото `1/N` на `< sm`. | Зробити 1 колонку карток (`grid-cols-1`) на мобільному замість `grid-cols-2`. | **C-1**: `grid-cols-1` збільшить довжину скролу каталогу вдвічі. `grid-cols-2` — стандарт e-commerce, якщо кнопка і ціна не конфліктують по ширині. | **Прийнято.** Вертикальний стек ціни та кнопки всередині 2-колонкової картки дає `100%` ширини (`~142px`) і для ціни з monobank, і для кнопки «Купити», повністю усуваючи горизонтальне здавлювання. |
| **DL-03** | Підключити `hasActiveOverlay` у `MobileStickyBuyBar`, зареєструвати `"filters"`, `"wishlist"`, `"lightbox"` у `setOverlayOpen`, та ховати `MobileStickyBuyBar`, коли основний блок `DeviceBuyActions` / `AccessoryBuyActions` видимий на екрані (`IntersectionObserver`). | Показувати `MobileStickyBuyBar` лише після `window.scrollY > 400`. | **S-2**: На екрані `375×667` при `scrollY = 0` основна кнопка покупки знаходиться нижче першого екрана. `IntersectionObserver` автоматично покаже sticky-бар на старті, сховає його біля основної кнопки і покаже знову нижче. | **Прийнято.** `IntersectionObserver` працює точно відносно реальної видимості основних кнопок покупки на будь-якій висоті екрана. |
| **DL-04** | Зробити блок «Ваш кошик» у `CheckoutModal` згортаним (collapsible) за замовчуванням на мобільному, з відображенням кількості товарів, знижки та фінальної суми в шапці акордеона. | Перенести список товарів у самий низ форми чекауту. | **C-2, U-3**: Покупець хоче бачити підсумкову суму зверху, але не хоче скролити повз 5 позицій до полів імені й телефону. | **Прийнято.** Collapsible summary зверху відповідає `@storefront-best-practices` (`reference/mobile-responsiveness.md`) і звільняє перший екран для форми. |
| **DL-05** | Привести всі інтерактивні тач-таргети на мобільному до стандарту `>= 44px` (`h-11`), додати `aria-live="polite"` на лічильник кошика в `ShopHeader`, та оптимізувати висоту `BentoEcosystem` і табів `HeroBannerCarousel` / `EditorialCuratedShelf` на мобільному. | Залишити `28px–36px` кнопки як є. | **C-3, U-2**: Порушення WCAG 2.1 AA та `@mobile-layout-design` призводить до міскліків на телефонах. | **Прийнято.** Усі тач-таргети розширюються до комфортної зони натискання без порушення візуальної естетики MobiMarket. |

#### ⚖️ Фінальний вердикт Арбітра (Final Disposition)
- **Disposition:** **`APPROVED`**
- **Rationale:** Усі 5 критеріїв виходу з `@multi-agent-brainstorming` виконані. Приховані припущення (як-от видимість кнопки покупки на `375×667` при `scrollY=0` та розсинхрон query-параметрів між `/shop` і `/shop/catalog`) виявлені та закриті архітектурно чистими рішеннями.

---

## 🛠️ ЧАСТИНА 4: Детальний покроковий план реалізації (`/writing-plans`)

### Task 1: Виправлення маршрутизації категорій, пошуку, банера, футера та PDP-посилань

**Files:**
- Modify: `src/lib/data-shop.ts:458-492, 543-555`
- Modify: `src/lib/__tests__/shop-projection.test.ts`
- Modify: `src/components/shop/ShopSearch.tsx:320-345, 412`
- Modify: `src/components/shop/AnnouncementBar.tsx:204-210, 248-323`
- Modify: `src/components/shop/ShopFooter.tsx:114-137`
- Modify: `src/components/shop/ShopHeader.tsx:500-510`
- Modify: `src/app/shop/device/[id]/page.tsx:420-427`
- Modify: `src/app/shop/accessory/[id]/page.tsx:33-57, 389-396, 425-432`

**Step 1: Write/update the failing test in `src/lib/__tests__/shop-projection.test.ts`**

Перевірити та оновити очікувані `href` у тестах `getPublicNavigationCategories`, щоб:
- пристрої вели на `/shop/catalog?deviceType=...` та `/shop/catalog?brand=...`
- аксесуари вели на `/shop/accessories?accType=...`
- послуги вели на `/shop/repair?svcCategory=...`

```typescript
// У src/lib/__tests__/shop-projection.test.ts:
expect(nav.deviceTypes[0]?.href).toBe("/shop/catalog?deviceType=phone");
expect(nav.accessoryTypes[0]?.href).toBe("/shop/accessories?accType=charger");
expect(nav.topBrands[0]?.href).toBe("/shop/catalog?brand=Apple");
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/__tests__/shop-projection.test.ts`
Expected: FAIL (оскільки зараз `buildShopFilterHref` повертає `/shop?tab=devices&...`).

**Step 3: Implement canonical routing in `src/lib/data-shop.ts` and storefront links**

У `src/lib/data-shop.ts`:
```typescript
function buildShopFilterHref(
  tab: "devices" | "accessories" | "services",
  paramKey: string,
  value: string,
): string {
  const params = new URLSearchParams();
  params.set(paramKey, value);
  if (tab === "devices") {
    return `/shop/catalog?${params.toString()}`;
  }
  if (tab === "accessories") {
    return `/shop/accessories?${params.toString()}`;
  }
  return `/shop/repair?${params.toString()}`;
}
```
Також оновити:
- `ShopSearch.tsx`:
  - `allResultsHref = "/shop/catalog?tab=all&q=" + encodeURIComponent(trimmedQuery) + "#catalog"`
  - `buildQuickChips`: знижки вести на `"/shop/catalog?sale=1#catalog"`, fallback-чіпси вести на `"/shop/catalog"`, `"/shop/accessories"`, `"/shop/repair"`, `"/shop/catalog?sale=1"`.
- `AnnouncementBar.tsx`:
  - Дефолтний `safeCtaHref` змінити з `"/shop#catalog"` на `"/shop/catalog"`.
  - Збільшити тач-таргет кнопки промокоду до `min-h-[36px] px-3` та кнопки закриття до `h-10 w-10 -mr-1.5`.
- `ShopFooter.tsx`:
  - Замінити `?accessoryType=charger|cable|case` на `?accType=charger|cable|case`.
  - Додати комфортний вертикальний паддінг посиланням футера на мобільному (`inline-flex min-h-[36px] items-center`).
- `ShopHeader.tsx`:
  - Замінити `/shop/catalog?promo=1` на `/shop/catalog?sale=1`.
- `src/app/shop/device/[id]/page.tsx` та `src/app/shop/accessory/[id]/page.tsx`:
  - Замінити `/shop?tab=accessories` на `/shop/accessories` та `/shop?tab=devices` на `/shop/catalog`.

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/__tests__/shop-projection.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/data-shop.ts src/lib/__tests__/shop-projection.test.ts src/components/shop/ShopSearch.tsx src/components/shop/AnnouncementBar.tsx src/components/shop/ShopFooter.tsx src/components/shop/ShopHeader.tsx src/app/shop/device/[id]/page.tsx src/app/shop/accessory/[id]/page.tsx
git commit -m "fix(shop): align mobile navigation, search, footer, and PDP links with canonical catalog routes"
```

---

### Task 2: Уніфікація мобільних оверлеїв (`ShopOverlayId`) та розумний `MobileStickyBuyBar`

**Files:**
- Modify: `src/lib/shop-cart.ts`
- Modify: `src/lib/__tests__/shop-cart.test.ts`
- Modify: `src/components/shop/MobileStickyBuyBar.tsx`
- Modify: `src/components/shop/DeviceBuyActions.tsx`
- Modify: `src/components/shop/AccessoryBuyActions.tsx`
- Modify: `src/components/shop/ShopFilters.tsx`
- Modify: `src/components/shop/WishlistDrawer.tsx`
- Modify: `src/components/shop/DeviceGallery.tsx`

**Step 1: Write the failing test in `src/lib/__tests__/shop-cart.test.ts`**

Перевірити підтримку нових ідентифікаторів оверлеїв (`"lightbox"`, `"filters"`, `"wishlist"`) у `hasAnyActiveOverlay`:
```typescript
it("recognizes lightbox, filters, and wishlist as active overlays", () => {
  expect(hasAnyActiveOverlay(new Set<ShopOverlayId>(["lightbox"]))).toBe(true);
  expect(hasAnyActiveOverlay(new Set<ShopOverlayId>(["filters"]))).toBe(true);
  expect(hasAnyActiveOverlay(new Set<ShopOverlayId>(["wishlist"]))).toBe(true);
});
```

**Step 2: Run test to verify it passes/fails**

Run: `npx vitest run src/lib/__tests__/shop-cart.test.ts`

**Step 3: Implement overlay synchronization and IntersectionObserver visibility**

1. У `src/lib/shop-cart.ts`: додати `"lightbox"` до типу `ShopOverlayId`.
2. У `ShopFilters.tsx`:
   ```typescript
   const { setOverlayOpen } = useCart();
   useEffect(() => {
     setOverlayOpen("filters", isMobileSheetOpen);
     return () => setOverlayOpen("filters", false);
   }, [isMobileSheetOpen, setOverlayOpen]);
   ```
3. У `WishlistDrawer.tsx`:
   ```typescript
   const { setOverlayOpen } = useCart();
   useEffect(() => {
     setOverlayOpen("wishlist", isDrawerOpen);
     return () => setOverlayOpen("wishlist", false);
   }, [isDrawerOpen, setOverlayOpen]);
   ```
4. У `DeviceGallery.tsx`:
   ```typescript
   const { setOverlayOpen } = useCart();
   useEffect(() => {
     setOverlayOpen("lightbox", lightboxOpen);
     return () => setOverlayOpen("lightbox", false);
   }, [lightboxOpen, setOverlayOpen]);
   ```
5. У `MobileStickyBuyBar.tsx`:
   - Замінити `const { isCartOpen, isCheckoutOpen, bookingService } = useCart();` на `const { hasActiveOverlay } = useCart();`.
   - Додати опціональний проп `hidden?: boolean` (який стає `true`, коли основний блок кнопок покупки `DeviceBuyActions` / `AccessoryBuyActions` знаходиться у viewport через `IntersectionObserver`).

**Step 4: Run tests to verify they pass**

Run: `npx vitest run src/lib/__tests__/shop-cart.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/shop-cart.ts src/lib/__tests__/shop-cart.test.ts src/components/shop/MobileStickyBuyBar.tsx src/components/shop/DeviceBuyActions.tsx src/components/shop/AccessoryBuyActions.tsx src/components/shop/ShopFilters.tsx src/components/shop/WishlistDrawer.tsx src/components/shop/DeviceGallery.tsx
git commit -m "feat(shop): sync all mobile overlays with sticky bars and hide sticky buy bar when main CTA is visible"
```

---

### Task 3: Адаптивна мобільна верстка карток `DeviceCard` та `AccessoryCard` для 2-колонкової сітки (`320px–390px`)

**Files:**
- Modify: `src/components/shop/DeviceCard.tsx`
- Modify: `src/components/shop/AccessoryCard.tsx`

**Step 1: Inspect and refactor `DeviceCard.tsx` for mobile 2-column ergonomics**

1. Зменшити внутрішній паддінг `.mm-bezel-core` на мобільному з `p-3` до `p-2.5 sm:p-3`, щоб виграти додаткові `8px` ширини в кожній колонці на `360px` екрані.
2. На мобільному (`< sm`) замінити мікро-точки `8×8px` перемикання фото на компактний індикатор кількості фото `1/${photos.length}` у правому нижньому куті фото (а клікабельні точки залишити для `hidden sm:flex`), АБО додати `onTouchStart` / `onTouchEnd` свайп прямо по фото картки з індикатором.
3. Перебудувати ціновий блок + кнопку покупки (`DeviceCard.tsx:181-218`):
   ```tsx
   <div className="mt-auto flex flex-col items-stretch gap-2.5 pt-3 sm:flex-row sm:items-end sm:justify-between sm:gap-2 sm:pt-4">
     <div className="min-w-0">
       {hasDiscount && device.old_price !== null ? (
         <div className="text-[11px] font-medium text-[#64748B] line-through tabular-nums sm:text-xs">
           {uah(device.old_price)}
         </div>
       ) : null}
       <div className="font-display text-lg font-extrabold tracking-tight text-[#1338BE] tabular-nums sm:text-xl">
         {uah(device.price)}
       </div>
       <div className="mt-0.5 truncate text-[11px] font-medium text-[#475569] tabular-nums sm:text-xs">
         monobank · від {uah(Math.ceil(device.price / 6))}/міс
       </div>
     </div>

     {isInCart ? (
       <button
         type="button"
         onClick={openCart}
         className="inline-flex h-11 w-full sm:h-10 sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#F1F8DC] px-3.5 sm:px-4 text-[13px] font-bold text-[#0B1220] transition-all hover:bg-[#93C901] active:scale-[0.97] cursor-pointer"
       >
         <span className="text-[#16A34A]"><IconCheck size={15} /></span>
         <span>У кошику</span>
       </button>
     ) : (
       <button
         type="button"
         onClick={() => addDevice(device)}
         aria-label={`Купити ${title}`}
         className="inline-flex h-11 w-full sm:h-10 sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-full bg-[#1338BE] px-3.5 sm:px-4 text-[13px] font-semibold text-white transition-all hover:bg-[#0B5FFF] active:scale-[0.97] cursor-pointer"
       >
         <IconPurchase size={15} />
         <span>Купити</span>
       </button>
     )}
   </div>
   ```
4. Аналогічно оновити `AccessoryCard.tsx:144-191` (`flex-col items-stretch gap-2.5 pt-3 sm:flex-row sm:items-end sm:justify-between`, кнопка `h-11 w-full sm:h-10 sm:w-auto justify-center`).
5. Розширити кнопку серця (Wishlist) на картках до `h-11 w-11 sm:h-10 sm:w-10` для безпомилкового тапу великим пальцем.

**Step 2: Verify build & types**

Run: `npx tsc --noEmit`
Expected: PASS (0 errors)

**Step 3: Commit**

```bash
git add src/components/shop/DeviceCard.tsx src/components/shop/AccessoryCard.tsx
git commit -m "feat(shop): optimize DeviceCard and AccessoryCard layout for 2-column mobile grids"
```

---

### Task 4: Оптимізація Touch Targets (`>= 44px`), `aria-live` та мобільних дроверів (`ShopHeader`, `ShopSearch`, `ShopFilters`, `CartDrawer`, `WishlistDrawer`)

**Files:**
- Modify: `src/components/shop/ShopHeader.tsx`
- Modify: `src/components/shop/ShopSearch.tsx`
- Modify: `src/components/shop/ShopFilters.tsx`
- Modify: `src/components/shop/CartDrawer.tsx`
- Modify: `src/components/shop/WishlistDrawer.tsx`

**Step 1: Upgrade touch targets and accessibility in `ShopHeader.tsx`**

1. На лічильнику кошика (`ShopHeader.tsx:292`) додати `aria-live="polite"` та `aria-atomic="true"` згідно з `@storefront-best-practices`.
2. У мобільному меню (`ShopHeader.tsx:324-528`):
   - Додати `pb-[max(1.25rem,env(safe-area-inset-bottom))]`.
   - Збільшити кнопку «Обране» до `min-h-[44px] px-3.5` та кнопку закриття меню до `h-11 w-11`.
   - Збільшити вертикальну висоту посилань категорій у меню з `py-1` (`28px`) до `min-h-[40px] py-2` та кнопок швидких дій («Записатися на ремонт», «Перевірити статус /track», «Оцінити пристрій», «Акції та знижки») до `min-h-[44px]`.

**Step 2: Upgrade touch targets in `ShopSearch.tsx` and `ShopFilters.tsx`**

1. У `ShopSearch.tsx`:
   - Кнопку очищення пошуку зробити `h-10 w-10 right-1`.
   - Чіпси нещодавніх пошуків та популярних категорій на мобільному зробити `min-h-[42px] px-3.5`.
   - Додати `pt-[max(0.625rem,env(safe-area-inset-top))]` для верхньої панелі мобільного пошуку.
2. У `ShopFilters.tsx`:
   - Таби категорій на мобільному (`ShopFilters.tsx:261`) підняти з `h-10` до `h-11`.
   - Кнопку очищення інпуту пошуку підняти з `h-8 w-8` до `h-10 w-10`.
   - Чіпси активних фільтрів на мобільному (`ShopFilters.tsx:360, 371`) підняти з `h-8` до `h-10 px-3`.

**Step 3: Upgrade touch targets in `CartDrawer.tsx` and `WishlistDrawer.tsx`**

1. У `CartDrawer.tsx`:
   - Кнопку закриття дровера зробити `h-11 w-11`.
   - Кнопку видалення товару та кнопки `-` / `+` кількості зробити `h-10 w-10 sm:h-8 sm:w-8`.
   - Кнопку «Додати» у блоці `CrossSellRow` зробити `h-10 px-3.5`.
2. У `WishlistDrawer.tsx`:
   - Додати `pb-[max(1rem,env(safe-area-inset-bottom))]` до списку.
   - Кнопку закриття та кнопку видалення зробити `h-11 w-11`.
   - Додати видимий pill-лінкер «Переглянути →» у картку обраного товару для очевидного тапу на мобільному.

**Step 4: Verify TypeScript compilation**

Run: `npx tsc --noEmit`
Expected: PASS

**Step 5: Commit**

```bash
git add src/components/shop/ShopHeader.tsx src/components/shop/ShopSearch.tsx src/components/shop/ShopFilters.tsx src/components/shop/CartDrawer.tsx src/components/shop/WishlistDrawer.tsx
git commit -m "feat(shop): enforce 44px touch targets, safe-area insets, and aria-live cart announcements"
```

---

### Task 5: Мобільна оптимізація `CheckoutModal`, `ServiceBookingModal`, `TradeInModal` (Collapsible Order Summary & Footer Ergonomics)

**Files:**
- Modify: `src/components/shop/CheckoutModal.tsx`
- Modify: `src/components/shop/ServiceBookingModal.tsx`
- Modify: `src/components/shop/TradeInModal.tsx`
- Modify: `src/components/shop/OrderModalShared.tsx`

**Step 1: Make Order Summary collapsible on mobile in `CheckoutModal.tsx`**

1. Додати стейт `const [isSummaryExpanded, setIsSummaryExpanded] = useState(false);` у `CheckoutDialog`.
2. У блоці «Ваш кошик» (`CheckoutModal.tsx:297-353`):
   - Зробити клікабельну шапку-тогл (`min-h-[48px]`), яка завжди показує: `Ваш кошик (${itemsCountLabel})` ліворуч та фінальну суму `${uah(pricingBreakdown.finalTotal)}` + шеврон праворуч.
   - На мобільному список позицій та детальний `PricingBreakdownRows` показувати при `isSummaryExpanded === true` (або завжди на `sm:block`), щоб при відкритті чекауту на телефоні покупець одразу бачив вибір способу доставки («Нова Пошта» / «Самовивіз») та поля «Ім'я» і «Телефон» на першому екрані!
3. У `CheckoutModal.tsx`, `ServiceBookingModal.tsx`, `TradeInModal.tsx` та `OrderModalShared.tsx`:
   - Збільшити кнопку закриття модалки у `StorefrontModalDialog` до `h-11 w-11`.
   - У футері модалок оптимізувати ряд кнопок на мобільному: кнопка «Назад» / «Скасувати» отримує компактний `px-3.5 text-xs sm:px-5 sm:text-sm`, а головний CTA («Підтвердити замовлення», «Записатися на сервіс», «Надіслати на оцінку») — `flex-1`, щоб текст ніколи не здавлювався на `360px`.

**Step 2: Run unit tests and typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: PASS

**Step 3: Commit**

```bash
git add src/components/shop/CheckoutModal.tsx src/components/shop/ServiceBookingModal.tsx src/components/shop/TradeInModal.tsx src/components/shop/OrderModalShared.tsx
git commit -m "feat(shop): add collapsible mobile order summary and optimize modal footer CTAs"
```

---

### Task 6: Усунення Scroll Fatigue та полірування головної сторінки `/shop` (`HeroBannerCarousel`, `BentoEcosystem`, `EditorialCuratedShelf`)

**Files:**
- Modify: `src/components/shop/HeroBannerCarousel.tsx`
- Modify: `src/components/shop/BentoEcosystem.tsx`
- Modify: `src/components/shop/EditorialCuratedShelf.tsx`

**Step 1: Refine mobile rhythm on `/shop` landing components**

1. **`HeroBannerCarousel.tsx`**:
   - Навігаційну смужку слайдів (`HeroBannerCarousel.tsx:468-501`) на мобільному зробити горизонтально скрольною в один рядок (`flex items-center gap-2 overflow-x-auto whitespace-nowrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`) з висотою кнопок `min-h-[38px] px-3.5 py-2`, щоб 3–4 слайди не ламалися у 2 рядки.
   - Кнопки CTA у Hero (`mm-btn-pill` та secondary link) зробити `min-h-[46px]`.
2. **`BentoEcosystem.tsx`**:
   - На мобільному (`< sm`) зменшити висоту контейнерів зображень з `h-[210px]` / `h-[220px]` / `h-[185px]` до компактних `h-[145px] sm:h-[220px]` та паддінги карток до `p-5 sm:p-7`, а кнопки переходів підняти до `min-h-[44px]`. Це скорочує зайвий вертикальний скрол на ~35% і робить картки збалансованими на екрані телефона.
3. **`EditorialCuratedShelf.tsx`**:
   - Таби фільтрації (`Усе`, `Смартфони`, `Ноутбуки`, `Аксесуари` у рядку 93) зробити горизонтально скрольними без переносу (`flex max-w-full overflow-x-auto whitespace-nowrap rounded-full bg-[#EDF1FA] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`), а висоту табів підняти до `min-h-[40px] px-4 py-2`, щоб капсула ніколи не ламалася на `320px–360px`.

**Step 2: Run full test suite & typecheck**

Run: `npx vitest run && npx tsc --noEmit`
Expected: All unit tests and TypeScript checks PASS.

**Step 3: Commit**

```bash
git add src/components/shop/HeroBannerCarousel.tsx src/components/shop/BentoEcosystem.tsx src/components/shop/EditorialCuratedShelf.tsx
git commit -m "feat(shop): polish mobile hero tabs, bento proportions, and curated shelf tab bar"
```
