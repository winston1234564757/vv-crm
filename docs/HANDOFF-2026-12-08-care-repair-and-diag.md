# Session Handoff: MobiMarket Care (після ремонту + Продаж/Ремонт + iOS) та PIN 0211 для Diag

> **Дата:** 2026-12-08  
> **Продакшн-домен:** https://mobimarket-ua.vercel.app  
> **Останній фінальний деплой Vercel:** `dpl_7mikvMafjST7yejmAacsi7wwWRcK` (`https://vv-m0tdtqd4c-winston1234564757s-projects.vercel.app`, `readyState: READY`)  
> **Supabase проєкт:** `vv-crm` (`oihiryfvnsxdchwymbge`)

---

## 1. Мета та хронологія рішень у цьому чаті

1. **Оцінка концепту «Care для телефонів після ремонту»:**
   - Підтверджено, що в репозиторії вже існує Android-проєкт `apps/android-diagnostics/` із двома Gradle `productFlavors` (`staff` = `MobiMarket Diag`, `client` = `MobiMarket Care`), а також бекенд `device_passports`.
   - Виявлено 3 ключові розриви: `device_passports.sale_id` був `NOT NULL` (лише під продажі), не було схематичної ілюстрації заміненого модуля, а маркетинговий блок у Care був статичним.
   - Узгоджено єдину архітектуру:
     - **Android:** розвивати існуючий `MobiMarket Care` APK, додавши вибір типу турботи (`Продаж` / `Ремонт`) при запуску, анімовану схему смартфона з підсвіткою заміненого модуля та динамічний маркетинг з промокодами.
     - **iPhone / iOS:** використовувати публічний трекінг `/track` за номером ремонту, доповнений тією ж SVG-схемою заміненого модуля та персоналізованим магазинним блоком.
2. **Безпека `MobiMarket Diag` (`staff`):**
   - Додано PIN-екран `0211` при запуску діагностичної апки.
3. **Кейс із реального тестування:**
   - Коли на телефоні вже активовано гарантію після продажу, користувач одразу потрапляє на екран паспорта і не бачить екран вибору `Продаж / Ремонт`.
   - Додано кнопку/картку **«Додати ремонт»** прямо в активний паспорт Care (`POST /api/client/attach-repair`), що прив'язує ремонт за автопошуком або номером квитанції без скидання основної гарантії на покупку.

---

## 2. База даних та TypeScript-типи

### Міграція
- Файл: `supabase/migrations/20261208153500_repair_care_passports.sql`
- Застосовано на віддаленій БД через `npx supabase db query --linked -f supabase/migrations/20261208153500_repair_care_passports.sql` та перевірено через `information_schema.columns`:
  - `public.device_passports`:
    - `sale_id` переведено у `NULLABLE` (`ALTER COLUMN sale_id DROP NOT NULL`).
    - Додано `repair_id UUID NULL REFERENCES public.repairs(id) ON DELETE CASCADE`.
    - Додано `passport_type TEXT NOT NULL DEFAULT 'sale' CHECK (passport_type IN ('sale', 'repair'))`.
    - Додано `CONSTRAINT device_passports_source_check CHECK (sale_id IS NOT NULL OR repair_id IS NOT NULL)`.
    - Додано унікальний частковий індекс `idx_device_passports_repair_id ON public.device_passports(repair_id) WHERE repair_id IS NOT NULL`.
  - `public.repairs`:
    - Додано `care_installation_id TEXT NULL` + частковий індекс `idx_repairs_care_installation_id`.
  - Тригер:
    - Функція `public.sync_device_passport_on_repair_update()` (`SECURITY DEFINER`) та тригер `trg_sync_device_passport_on_repair_update` автоматично відкликають активний паспорт (`status = 'revoked'`), якщо статус ремонту переходить у `'cancelled'`.

### TypeScript-типи
- Оновлено `src/types/database.ts`:
  - `repairs` (`Row`, `Insert`, `Update`): додано `care_installation_id: string | null`.
  - `device_passports` (`Row`, `Insert`, `Update`): `sale_id` зроблено nullable, додано `repair_id` та `passport_type`.

---

## 3. Бекенд та спільна бізнес-логіка (Next.js)

### Спільні модулі
- **`src/lib/repair-modules.ts`** (новий файл, використовується одночасно в Care API і в `/track/[token]`):
  - Тип `PhoneModuleNode`: `"display" | "battery" | "charging_port" | "camera" | "back_glass" | "speaker" | "board" | "other"`.
  - `normalizeModuleNode(...)`: мапить назви й типи запчастин/вузлів (українською та англійською) до нормалізованого вузла.
  - `extractReplacedModules(...)`: витягує замінені деталі з `repair_parts` → `parts(name, type, origin_type)` (без цін закупівлі `cost_price`/`unit_cost`) з fallback на `issue_nodes` та `issue`.
  - `buildMarketingOffers(...)`: формує блок `MarketingBlock` (заголовок, опис, промокод `CARE10` для ремонтів або `MOBI5` для продажів, посилання в `/shop/accessories`, `/shop/trade-in`, `/shop/catalog`) залежно від заміненого модуля та моделі смартфона.
- **`src/lib/client-passport.ts`**:
  - Додано `matchesPhoneName(...)`, `splitDeviceTitle(...)`, `READY_REPAIR_STATUSES` (`ready`, `handed_over`, `completed`).
  - Додано `issueOrLoadRepairPassport(...)`: створює або оновлює сесію ремонтного паспорта (`passport_type: "repair"`, гарантія від `completed_at` на `warranty_months`, підтягування останньої `device_diagnostics` по `repair_id`).
  - Оновлено `buildClientPassportPayload(...)`: повертає `passport_type`, `repair_summary` (`replaced_modules`, `tracking_token`, `diagnosis_result`, `warranty_months`), `marketing`, підтягує `diagnostic_certificate` по `repair_id` та клієнта з `repairs` якщо `sale_id` відсутній. При наявності `repairSummary` маркетинг перемикається на ремонтні пропозиції навіть на паспорті продажу.
- **`src/lib/repair-intake.ts`**:
  - Оновлено `createCareRepairFromRequest(...)`: `saleId` тепер `string | null`, додано опціональний `repairId?: string | null` (для звернень із ремонтного паспорта бере `customer_id` з `repairs` і записує `warranty_for_repair_id`).

### Клієнтські API-роути (`src/app/api/client/`)
- **`POST /api/client/auto-bind`** (`src/app/api/client/auto-bind/route.ts`):
  - Підтримує `care_mode: "sale" | "repair"`, `repair_id`, `repair_number`, `imei`.
  - У режимі `"repair"` знаходить ремонти за ID, номером квитанції (`tracking_token` / `public_token`), IMEI або назвою моделі (`device_name`), прив'язує `repairs.care_installation_id` та повертає `repair_ready` (з `session_token` і `passport`), `repair_in_progress`, `multiple_repairs` або `not_found`.
- **`POST /api/client/device-status`** (`src/app/api/client/device-status/route.ts`):
  - Підтримує опціональний `care_mode` та перевірку прив'язаних ремонтів по `repairs.care_installation_id` (`repair_in_progress` / `repair_ready`).
- **`POST /api/client/activate`** (`src/app/api/client/activate/route.ts`):
  - Приймає `care_mode: "sale" | "repair"`. У режимі `"repair"` дозволяє активацію також за коротким номером квитанції (наприклад, `0146`) або `public_token`.
- **`POST /api/client/attach-repair`** (`src/app/api/client/attach-repair/route.ts`, новий):
  - Авторизується через поточний `Bearer` `session_token` активної сесії Care, має rate-limit (`20 / 60s`).
  - Приймає `{ repair_id?, repair_number? }` або виконує автопошук по `passport.device_id`, `imei` чи моделі.
  - Прив'язує `repair_id` до поточного `device_passports` (якщо існувала незалежна ремонтна заглушка без `sale_id`, видаляє її, щоб не порушити `idx_device_passports_repair_id`), зберігаючи оригінальну гарантію продажу.
- **`POST /api/client/service-request`** (`src/app/api/client/service-request/route.ts`):
  - Додано fallback отримання імені й телефону клієнта з `repairs` (`customers(name, phone)`) при `sale_id = null`, а також передачу `repairId` у `createCareRepairFromRequest`.

---

## 4. Android-додатки (`apps/android-diagnostics/`)

### `staff` flavor — `MobiMarket Diag` (`com.vvcrm.diagnostics`)
- **`apps/android-diagnostics/app/src/staff/java/com/vvcrm/diagnostics/ui/screens/StaffPinLockScreen.kt`** (новий):
  - Екран блокування з логотипом `MM`, 4 індикаторами-крапками, цифровою клавіатурою `0–9`, кнопками «Стерти» і Backspace.
  - Перевіряє PIN **`0211`**, при помилці показує `"Невірний PIN-код"` і скидає ввід через 450 мс.
- **`apps/android-diagnostics/app/src/staff/java/com/vvcrm/diagnostics/MainActivity.kt`**:
  - Додано `isUnlocked` (`rememberSaveable`, початково `false`). Системні дозволи та `NavHost` діагностики запускаються лише після розблокування.

### `client` flavor — `MobiMarket Care` (`com.mobimarket.care`)
- **`ClientModels.kt`**: додано `ReplacedModuleDto`, `RepairSummaryDto`, `MarketingOfferItemDto`, `MarketingBlockDto`, `RepairCandidateDto`, `AttachRepairResponse`, розширено `ClientPassportPayload`, `AutoBindResponse`, `DeviceStatusResponse`.
- **`ClientStorage.kt`**: зберігання обраного `care_mode` (`"sale" | "repair"`) у DataStore.
- **`ClientApiClient.kt`**: передача `care_mode`, `repair_id`, `repair_number` у `activate`, `autoBind`, `checkDeviceStatus`, плюс метод `attachRepair(...)`.
- **`ClientViewModel.kt`**:
  - Управління `careMode` (`selectCareMode`), полінг статусу як для продажу (`in_stock` → `sold`), так і для ремонту (`repair_in_progress` → `repair_ready`).
  - Метод `attachRepair(...)` з оновленням закешованого паспорта в `Active`-стані або поверненням списку кандидатів (`AttachRepairResult.Multiple`).
- **`ClientActivationScreen.kt`**:
  - Перемикач **«Оберіть тип турботи»** (`Продаж` / `Ремонт`) на старті.
  - Картка очікування ремонту в роботі, вибір із кількох знайдених ремонтів моделі, сканер QR квитанції та ручне введення номера ремонту (`0146`).
- **`PhoneModuleIllustration.kt`** (новий):
  - Blueprint-схема смартфона на Jetpack Compose `Canvas` (корпус, екран, камера, плата, АКБ, порт зарядки, динамік) із пульсуючою підсвіткою (`#93C901`) заміненого модуля, бейджем якості (`Оригінал`, `Service Pack` тощо) та перемикачем, якщо модулів кілька.
- **`ClientPassportTab.kt`** та **`ClientMainActivity.kt`**:
  - Адаптовані заголовки/лейбли для ремонтного паспорта (`СЕРВІСНА ГАРАНТІЯ`, `РЕМОНТ ВИКОНАНО`, `Дата ремонту`, `Вартість ремонту`).
  - Відображення `PhoneModuleIllustrationCard` при наявності `repairSummary`, або запрошення **«Телефон був у ремонті? → Додати»**, плюс постійна кнопка **«Додати ремонт до паспорта» / «Додати інший ремонт»** внизу та `AttachRepairDialog` (автопошук / вибір зі списку / номер квитанції).
  - Динамічний маркетинговий банер із кнопкою копіювання промокоду й клікабельними плитками категорій (`onClick` відкриває цільовий розділ `/shop/...`).

---

## 5. Веб та iOS-сценарій (`/track` та `/care-app`)

- **`src/components/track/RepairDeviceIllustration.tsx`** (новий):
  - Клієнтський SVG-компонент у палітрі Deep Cobalt (`#0B1D6B`) + Electric Lime (`#93C901`) з підсвіткою заміненого модуля, висновком майстра та перемикачем при кількох деталях.
- **`src/components/track/TrackShopCta.tsx`**:
  - Додано опціональний проп `marketing?: MarketingBlock` для відображення персоналізованого заголовка, промокоду та релевантних категорій у варіанті `showcase`.
- **`src/app/track/[token]/page.tsx`**:
  - Розширено запит даних ремонту (`issue_nodes`, `diagnosis_result` та `repair_parts` join `parts(name, type, origin_type)`).
  - На сторінці ремонту (окрім `cancelled`) рендериться `RepairDeviceIllustration` і персоналізований `TrackShopCta`.
- **`src/app/care-app/page.tsx`**:
  - Оновлено крок інструкції (згадано вибір «Продаж» / «Ремонт»), додано плашку переходу на `/track` для власників iPhone / iOS, прибрано ESLint-помилку `react-hooks/set-state-in-effect` (замінено на `useSyncExternalStore`).

---

## 6. Перевірки, збірки APK та деплої

| Перевірка / Артефакт | Результат | Деталі |
|---|---|---|
| `npx tsc --noEmit` | Пройдено (код `0`) | Запускалося після фінальних змін |
| `npx eslint` (змінені TS/TSX файли) | Пройдено (код `0`) | Запускалося на всіх змінених і нових файлах |
| `npm run build` (`next build --webpack`) | Пройдено (код `0`) | Локально та на Vercel |
| `./gradlew.bat assembleStaffRelease assembleClientRelease --no-daemon` | `BUILD SUCCESSFUL` | Зібрано обидва R8 Release APK |
| `./gradlew.bat assembleClientRelease --no-daemon` (після `attach-repair`) | `BUILD SUCCESSFUL` | Фінальна перезбірка Care APK |
| `public/downloads/mobimarket-care.apk` | `2 471 959` байт | Доступний на `/downloads/mobimarket-care.apk` і `/care-app` |
| `public/downloads/mobimarket-diag.apk` | `2 647 502` байт | Доступний на `/downloads/mobimarket-diag.apk` і `/diagnostics-app` |
| `npx vercel --prod` (перший деплой) | `READY` | `dpl_FspeY5DDR9twHFm1AYo2jbiJc1CD` |
| `npx vercel --prod` (фінальний деплой) | `READY` | `dpl_7mikvMafjST7yejmAacsi7wwWRcK`, аліас `https://mobimarket-ua.vercel.app`, у роутах підтверджено `/api/client/attach-repair` |

---

## 7. Наступні кроки (ручне тестування та Git)

1. **MobiMarket Diag (`/diagnostics-app`):** встановити свіжий APK, переконатися, що при запуску запитується PIN `0211` і відкривається діагностика після введення.
2. **MobiMarket Care (`/care-app`):**
   - На телефоні з **вже активованим** гарантійним талоном: перевстановити APK — стара гарантія залишиться, з'явиться плашка **«Телефон був у ремонті? → Додати»** (та кнопка внизу), перевірити автопошук і прив'язку по номеру квитанції.
   - На **новому / скинутому** телефоні: перевірити перемикач **«Продаж» / «Ремонт»** при старті, ілюстрацію заміненого модуля та копіювання промокоду `CARE10`.
3. **iPhone / iOS (`/track`):** ввести номер ремонту (напр. `0146`) і перевірити картку відновлення та блок магазину.
4. **Git:** не забути закомітити міграцію `supabase/migrations/20261208153500_repair_care_passports.sql`, нові/змінені файли та оновлені APK у `public/downloads/`.
