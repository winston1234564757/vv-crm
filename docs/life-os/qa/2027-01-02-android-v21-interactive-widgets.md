# Life OS — QA релізу Android 2.1.0 (8 живих інтерактивних Craft-віджетів + QuickWidgetSheet)

- **Дата:** 02.01.2027
- **Віха:** Life OS Android `2.1.0` (`versionCode = 21`) — живі інтерактивні віджети робочого столу (Підхід A: Craft `RemoteViews` + 10-хв `WidgetSyncWorker` + `WidgetActionReceiver` + прозорий Compose-оверлей `QuickWidgetSheetActivity` + V2 Widget APIs)
- **Специфікація й план:** [2027-01-02-life-os-interactive-widgets-design.md](../../superpowers/specs/2027-01-02-life-os-interactive-widgets-design.md) · [2027-01-02-life-os-interactive-widgets.md](../../superpowers/plans/2027-01-02-life-os-interactive-widgets.md)
- **APK:** `public/downloads/life-os.apk`
  - **Версія:** `versionName = 2.1.0`, `versionCode = 21`
  - **Розмір:** `2 759 048` байт (~2.63 МБ)
  - **SHA-256:** `ce9fd74a431a054c75e4bdde83291e9a73b679217355add3abea185929559eb2`
  - **Підпис:** той самий debug keystore для безшовного оновлення поверх `2.0.0` без втрати даних
- **Коміт (код + APK):** `d09afae` (`origin/life-os-m1`)
- **Веб-URL / Прод-деплой:** `https://mobimarket-ua.vercel.app` (`dpl_FgizHJu3n3pQXAmb5LEvdKzjRVCU`, `READY`, попередній прод `dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA`)
- **Стан релізу:** Опубліковано на продакшні `https://mobimarket-ua.vercel.app` (зібрано з чистого detached worktree `WORKTREE_DIRTY_COUNT=0`, 0 CRM-файлів; завантажений із прода APK збігається байт-у-байт: `2 759 048` байт, `SHA_MATCH=True`; `vercel logs --level error --since 15m` → 0 помилок).
- **Скіли, застосовані в сесії:** `brainstorming`, `writing-plans`, `executing-plans`, `test-driven-development`, `life-os-android`, `life-os-finance`, `life-os-qa`, `verification-before-completion` (зовнішній пошук `npx skills find "android widget"` виконано, додаткова інсталяція не знадобилася — обрано Підхід A без Jetpack Glance).

---

## Автотести й збірки

| Перевірка | Команда | Результат |
|---|---|---|
| Web Vitest (усі Life OS тести) | `npx.cmd vitest run src/lib/__tests__/life-` | **PASS** — 55/55 файлів, 331/331 тестів (`VITEST_ALL_EXIT=0`) |
| TypeScript | `npx.cmd tsc --noEmit` | **PASS** — 0 помилок (`TSC_ALL_EXIT=0`) |
| ESLint (8 веб-файлів) | `npx.cmd eslint <8 web files>` | **PASS** — 0 помилок (`ESLINT_ALL_EXIT=0`) |
| Impeccable (`/life-app`) | `IMPECCABLE_CONTEXT_DIR=docs/life-os/design npx.cmd --yes impeccable --json src/app/life-app/page.tsx` | **PASS** — `[]` (`IMPECCABLE_EXIT=0`) |
| Next.js production build | `npm.cmd run build` (`next build --webpack`) | **PASS** — 69/69 сторінок + 4 нові `/api/life/*` маршрути (`NEXT_BUILD_EXIT=0`) |
| Android unit tests | `.\gradlew.bat :app:testDebugUnitTest` | **PASS** — 28/28 сьютів, 80/80 тестів, 0 failures/errors |
| Android release APK (R8) | `.\gradlew.bat :app:assembleRelease` | **PASS** — `BUILD SUCCESSFUL` (`GRADLE_FULL_EXIT=0`), `2 759 048` байт |

---

## Перевірено автоматично

1. **Нові V2 Widget API (`life-widget-api.test.ts` — 6/6 PASS):**
   - `GET /api/life/widget-summary`: 401 без авторизації; повертає повний V2-зріз (`selectDayFocus`, 5 режимів OS, `loadReserves` вільні гроші, баланс, витрати сьогодні, Elastic Habits, топ-3 цілі `life_aims`, кроки/сон, лічильник Вхідних, топ-категорії за частотою використання) із заголовком `Cache-Control: private, no-store`.
   - `POST /api/life/habits/[id]/log`: валідація UUID (`400`) і логування `tier_level: 0..3` за локальним днем профілю.
   - `POST /api/life/day-mode`: оновлення режиму дня OS (`steady / shop / deep / heavy_shift / rest`) із автоматичним 1 retry при `409 STALE_PLAN`.
   - `POST /api/life/tasks/[id]/log-minutes`: CAS-захищене логування хвилин (`1..240`), відхилення `<= 0` із `400`.
   - `POST /api/life/inbox`: адитивна підтримка `text` (нотатка до 1000 симв.) і `area` (з нормалізацією `finance → money`) та retry при `409`, 100% зворотна сумісність.
2. **Android Widget Logic & Settings (`WidgetLogicTest.kt` + `FinancialWidgetSettingsTest.kt` — 80/80 PASS):**
   - Детермінований цикл 5 режимів OS, перемикання Elastic (`0→1→2→3→0`) vs boolean/limit (`0↔2`) звичок, wrap-around по альтернативах задач, крок `+30 хв` для Tier-3 монолітів і `+15 хв` для решти, цілочисельне форматування копійок без `Double`, десеріалізація `WidgetSummaryData`, відкриті суми за замовчуванням (`allowHome = true`, `Forecast`) за прямим рішенням власника `02.01.2027` та ізоляція налаштувань між акаунтами.
3. **Саморев’ю за `Review Focus`:**
   - Усі фонові оновлення (`WidgetSyncWorker`, `WidgetActionReceiver`, `QuickWidgetSheetActivity`) серіалізують ротацію refresh-токенів через `SessionCoordinator.ensureFresh` із 401 retry.
   - У `WidgetUpdater.refreshAll` прибрано рефлексію (`getDeclaredConstructor().newInstance()`) на користь явних фабрик для 100% безпеки під R8.
   - Кожен інтерактивний `PendingIntent` у `LifeWidgetProvider` має унікальний `requestCode` (жодного перезатирання кліків між рядками звичок або кількома віджетами).
   - У `QuickWidgetSheetActivity` кожна чернетка має стабільний UUID і fallback у Keystore-черги (`WalletJournal` / `INBOX_QUEUE`) при обриві мережі.

---

## Перевірено на пристрої / в браузері

- **Не перевірено на фізичному Android-пристрої:** у середовищі агента немає підключеного телефона по `adb` та реального лаунчера. Живі віджети й прозорий оверлей потребують перевірки на телефоні власника після викатки `2.1.0`.

---

## Потребує перевірки користувачем (після встановлення APK 2.1.0)

1. **Безшовне оновлення поверх `2.0.0`:**
   - Встановити `2.1.0` з `https://mobimarket-ua.vercel.app/life-app` (після прод-деплою) → переконатися, що вже винесені віджети не зникли й автоматично перемалювалися з живими даними.
2. **Миттєва витрата і Вхідні з робочого столу (must-have):**
   - Натисни **`− Витрата`** на «Швидкий запис» / «Гроші сьогодні» / «Мій день» → перевір швидкість відкриття прозорої шторки поверх робочого столу, автофокус на сумі, чіпси рахунку й категорій → збережи витрату → перевір, що сума на віджеті оновилась одразу.
   - Натисни **`+ Вхідні`** → перевір вкладку **`+ Думка`** (заголовок + нотатка + сфера → з’являється в `/life/inbox`) і **`+ Задача`** (дата/час/пріоритет → з’являється в `/life/tasks` і на віджеті).
   - Увімкни режим польоту → додай витрату та думку з віджета → перевір, що з’явився лічильник `Черга: 2` → увімкни інтернет → переконайся, що обидва записи синхронізувались без дублікатів.
3. **1-тап дії на самих віджетах (без відкриття апки):**
   - «Наступна дія»: **`✓ Готово`**, **`+15 / +30 хв`**, **`Інша →`**.
   - «Мій день»: клік по пілюлі режиму **`[На зміні ▾]`** (має перемикати режим OS на сервері й оновлювати задачу) + **`✓`**.
   - «Гроші сьогодні»: **`⇄ Баланс / Вільно`** + одразу відкриті суми без маскування.
   - Новий віджет **«Звички сьогодні»** (додати з галереї віджетів Android): тап по звичці має піднімати рівень (`— / М / Н / М+` або `✓`) і зберігатися в Supabase.
   - Вихід з акаунта (`logout`) → переконатися, що всі 8 віджетів миттєво очистили дані й показують «Увійди в Life OS».

---

## Баги та відкладені мінори

- **Відкритих Critical / Important немає.**
- **Deferred minor:** `QuickWidgetSheetActivity.kt:95` викликає `SOFT_INPUT_ADJUST_RESIZE` (deprecation warning на API 30+, працює на API 26–36 у парі з Compose `imePadding()`).

---

## Рішення

**GO — опубліковано на проді (`2.1.0 (21)`)** — усі 55 веб-сьютів (331 тест), 28 Android-сьютів (80 тестів), `tsc`, `eslint`, `impeccable`, `next build` (69/69), R8 `:app:assembleRelease` та живий прод-деплой `dpl_FgizHJu3n3pQXAmb5LEvdKzjRVCU` пройшли без єдиної помилки (`SHA_MATCH=True`, runtime logs clean). Очікує ручного приймання на фізичному телефоні власника.
