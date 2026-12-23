# Life OS M0 — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Закласти фундацію Life OS (віха M0): проєктні скіли, міграція `life_*` з RLS, авторизація з allowlist, каркас `/api/life`, веб-логін + захищена оболонка `/life` + PWA, Android-проєкт `apps/life-os` з логіном/сесією/DataStore/навігацією/кешем, перший APK і QA-звіт M0.

**Architecture:** Next.js 16 App Router у поточному репозиторії (`src/lib/life/*` — домен, сервіси, валідація, API-хелпери; `src/app/api/life/**` — REST для Android; `src/app/life/**` — веб/PWA) + Supabase із RLS на кожній `life_*`. Android — окремий Gradle-проєкт `apps/life-os` (Kotlin + Compose + DataStore + HttpURLConnection), який ходить у `/api/life/*` із Bearer-токеном, кешує останні успішні відповіді й читає їх офлайн. Фінансові розрахунки Фази 1 у M0 ще не реалізуються — лише фундація, плюс спільні утиліти грошей/дат, які знадобляться далі.

**Tech Stack:** Next.js 16.2.7, React 19.2.4, TypeScript 5, Supabase (`@supabase/ssr`, `@supabase/supabase-js`), zod 4.4, Vitest 4; Android: Kotlin 2.0.21, Compose BOM 2024.10.01, Material3, Navigation Compose 2.8.4, kotlinx.serialization 1.7.3, DataStore Preferences 1.1.1, HttpURLConnection, JUnit 4, Gradle wrapper 9.7.1 (як у `apps/android-diagnostics`).

**Spec:** `docs/superpowers/specs/2026-12-23-life-os-design.md` — джерело істини. Якщо план і спека розійшлися — правити план/скіл, а не спеку.

## Global Constraints

- Гроші — цілі копійки (`bigint` / `Long`, поля `*_minor`), валюта тільки UAH. Ніяких floating-point у балансах.
- «Сьогодні» й межі місяця — у `life_settings.timezone` (дефолт `Europe/Kyiv`); єдине джерело `today` для клієнтів — сервер.
- Авторизація: Supabase Auth email+пароль; дозволений один email із `LIFE_OS_EMAIL` (порівняння case-insensitive). Якщо env не задано — fail closed (`403 FORBIDDEN_EMAIL` / редірект на логін). Service-role не використовується в запитах користувача.
- Усі таблиці `life_*`: RLS увімкнено, політики `user_id = auth.uid()` для `authenticated`; `anon` доступу не має. Сервіси додатково фільтрують за `user_id` і перевіряють ownership звʼязаних сутностей.
- Усі вхідні дані API валідуються zod на сервері. Відповіді API: успіх `{ "data": ... }`, помилка `{ "error": { "code", "message", "fieldErrors?" } }` (українською).
- Android: `applicationId = "com.vvcrm.lifeos"`, `namespace = "com.vvcrm.lifeos"`, `versionCode = 1`, `versionName = "1.0.0"`, `compileSdk = 35`, `targetSdk = 35`, `minSdk = 26`, JVM 17. `local.properties` не комітиться. Без Room/Ktor/Hilt у Фазі 1.
- Android-кеш — лише читання. Офлайн-запис заборонений: кнопки створення/редагування вимкнені з поясненням; після успішного запису кеш оновлюється/інвалідується.
- Next.js 16: перед написанням коду прочитати релевантні гайди в `node_modules/next/dist/docs/` (вимога `AGENTS.md`; зокрема async `params`/`searchParams`/`cookies()`, route handlers, server actions, metadata).
- У репозиторії багато сторонніх незакомічених змін. Комітити ТІЛЬКИ файли Life OS точковим `git add -- <paths>` (ніколи `git add -A`/`git add .`), перевіряти `git status --short` перед кожним комітом.
- Секрети — лише в env / `local.properties`; не комітити `.env*` і `local.properties`, не вставляти ключі в APK чи код.

## M0 Scope (і що НЕ входить)

Входить:
1. Проєктні скіли `life-os-android`, `life-os-finance`, `life-os-qa` + перевірка зовнішніх Android-скілів через `find-skills`.
2. Міграція `life_*` (14 таблиць, обмеження, індекси, тригери `updated_at`, RLS, гранти) + застосування до Supabase.
3. TS-фундація: `parseMoneyToMinor`/`formatMinor` + спільні фікстури `tests/fixtures/life-os/money-cases.json`, `dateInTimeZone`/`isValidIsoDate`, zod-схеми, хелпери відповідей API, allowlist-перевірка.
4. Supabase-хелпери для Life OS (cookie-клієнт, Bearer-клієнт, anon-клієнт), `getOrCreateSettings` із системними категоріями, `GET /api/life/bootstrap`, `GET /api/life/today`, `POST /api/life/auth/login|refresh|logout`.
5. Веб: `/life/login` (server action), захист у `src/proxy.ts`, захищений layout `/life` із сайдбаром/нижньою навігацією, сторінка «Сьогодні», сторінки-заглушки `tasks/finance/debts/settings`, PWA-маніфест + іконки + мінімальний `sw.js` + реєстрація.
6. Android: `apps/life-os` (Gradle, Compose, логін, сесія в DataStore, авто-refresh, кеш `today`/`bootstrap`, офлайн-банер, нижня навігація «Сьогодні/Задачі/Фінанси/Борги» + Settings, заглушки модулів), JUnit-тести (спільні фікстури грошей, парсинг моделей), release-збірка й копія APK у `public/downloads/life-os.apk`.
7. Документація `docs/life-os/setup.md` та QA-звіт `docs/life-os/qa/2026-12-23-m0-qa.md`.

Не входить (M1–M5): CRUD задач/проєктів/рахунків/категорій/транзакцій/боргів, фінансові формули, нагадування (AlarmManager) — лише дозвіл `POST_NOTIFICATIONS` і заготовка; деплой-автоматизація; push; офлайн-запис.

## Передумови середовища

- Node 20+, залежності встановлені (`npm install` уже виконано; інакше — виконати).
- JDK 17 (`JAVA_HOME` або `C:\Program Files\Microsoft\jdk-17.0.21.102-hotspot`), Android SDK `C:\Users\Vitossik\AppData\Local\Android\Sdk` з platform 35.
- Supabase проєкт `oihiryfvnsxdchwymbge` підключений (`supabase/.temp/project-ref`), `.env.local` містить `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Потрібні env: `LIFE_OS_EMAIL` (єдиний дозволений email) у `.env.local`; для продакшену — у Vercel. Якщо `LIFE_OS_EMAIL` не задано або немає Supabase Auth-користувача з цим email — **зупинитись і запитати користувача** (не вигадувати email/пароль). Створення користувача: Supabase Dashboard → Authentication → Users → Add user (email+password, email confirmed) або `POST /auth/v1/admin/users` із service-role ключем одноразовим скриптом.
- Встановлено `adb` (за наявності пристрою): `C:\Users\Vitossik\AppData\Local\Android\Sdk\platform-tools\adb.exe`.

## Файлова мапа M0

```
.claude/skills/life-os-android/SKILL.md
.claude/skills/life-os-finance/SKILL.md
.claude/skills/life-os-qa/SKILL.md
.agents/skills/life-os-android/SKILL.md      (копія)
.agents/skills/life-os-finance/SKILL.md      (копія)
.agents/skills/life-os-qa/SKILL.md           (копія)
supabase/migrations/20261223200000_life_os_foundation.sql
tests/fixtures/life-os/money-cases.json
src/lib/life/domain/money.ts
src/lib/life/domain/dates.ts
src/lib/life/validation/auth.ts
src/lib/life/config.ts
src/lib/life/api/response.ts
src/lib/life/supabase/server.ts
src/lib/life/auth.ts
src/lib/life/services/settings.ts
src/lib/__tests__/life-money.test.ts
src/lib/__tests__/life-dates.test.ts
src/lib/__tests__/life-validation.test.ts
src/lib/__tests__/life-auth-access.test.ts
src/lib/__tests__/life-api-response.test.ts
src/app/api/life/auth/login/route.ts
src/app/api/life/auth/refresh/route.ts
src/app/api/life/auth/logout/route.ts
src/app/api/life/bootstrap/route.ts
src/app/api/life/today/route.ts
src/proxy.ts                                   (точкове розширення)
src/app/life/layout.tsx
src/app/life/actions.ts
src/app/life/login/page.tsx
src/app/life/login/actions.ts
src/app/life/login/LifeLoginForm.tsx
src/app/life/(app)/layout.tsx
src/app/life/(app)/page.tsx
src/app/life/(app)/tasks/page.tsx
src/app/life/(app)/finance/page.tsx
src/app/life/(app)/debts/page.tsx
src/app/life/(app)/settings/page.tsx
src/components/life/LifeShell.tsx
src/components/life/LifePwaRegister.tsx
public/life/manifest.webmanifest
public/life/sw.js
public/life/icons/icon-192.png
public/life/icons/icon-512.png
public/life/icons/icon-maskable-512.png
scripts/generate-life-icons.mjs
docs/life-os/setup.md
.env.example                                   (додати LIFE_OS_EMAIL)
apps/life-os/.gitignore
apps/life-os/settings.gradle.kts
apps/life-os/build.gradle.kts
apps/life-os/gradle.properties
apps/life-os/gradle/libs.versions.toml
apps/life-os/gradlew, gradlew.bat, gradle/wrapper/*
apps/life-os/app/build.gradle.kts
apps/life-os/app/proguard-rules.pro
apps/life-os/app/src/main/AndroidManifest.xml
apps/life-os/app/src/main/java/com/vvcrm/lifeos/MainActivity.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/LifeViewModel.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/LifeModels.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/LifeStorage.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/network/LifeApiClient.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/util/Money.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/LifeOsApp.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/LoginScreen.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/TodayScreen.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/SettingsScreen.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/theme/Theme.kt
apps/life-os/app/src/main/res/values/strings.xml
apps/life-os/app/src/main/res/values/themes.xml
apps/life-os/app/src/main/res/drawable/ic_launcher_background.xml
apps/life-os/app/src/main/res/drawable/ic_launcher_foreground.xml
apps/life-os/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml
apps/life-os/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml
apps/life-os/app/src/test/java/com/vvcrm/lifeos/util/MoneyTest.kt
apps/life-os/app/src/test/java/com/vvcrm/lifeos/data/LifeModelsTest.kt
public/downloads/life-os.apk
docs/life-os/qa/2026-12-23-m0-qa.md
```

---

## Task 1: Проєктні скіли + перевірка зовнішніх Android-скілів

**Files:**
- Create: `.claude/skills/life-os-android/SKILL.md`, `.claude/skills/life-os-finance/SKILL.md`, `.claude/skills/life-os-qa/SKILL.md`
- Create (mirror): `.agents/skills/life-os-android/SKILL.md`, `.agents/skills/life-os-finance/SKILL.md`, `.agents/skills/life-os-qa/SKILL.md`

- [ ] **Step 1: Перевірити наявність зовнішніх Android/Kotlin скілів через скіл `find-skills`.**

Завантажити скіл `find-skills` і виконати пошук за запитами: "Jetpack Compose", "Android Kotlin", "Android AlarmManager notifications", "Android DataStore". Для кожного знайденого кандидата оцінити: чи він актуальний (Compose/Kotlin, не Java/XML), чи не дублює вже встановлені global-скіли. Встановлювати лише якщо якісний і релевантний; встановлені скіли не перевстановлювати. Результат пошуку (що знайдено / встановлено / відхилено і чому) коротко зафіксувати в QA-звіті M0 (Task 10). Якщо нічого не встановлено — спираємось на `life-os-android`.

- [ ] **Step 2: Створити `.claude/skills/life-os-android/SKILL.md`.**

```markdown
---
name: life-os-android
description: Life OS Android APK (apps/life-os, com.vvcrm.lifeos) — use for ANY work on the Android client of Life OS (Kotlin, Compose, networking, DataStore cache, session refresh, navigation, release build/APK copy).
---
# Life OS Android

Проєкт: `apps/life-os` (незалежний Gradle-проєкт, НЕ чіпати `apps/android-diagnostics`).
Пакет: `com.vvcrm.lifeos`. applicationId `com.vvcrm.lifeos`. minSdk 26, compile/target 35, JVM 17.
Стек Фази 1: Kotlin 2.0.21, Compose BOM 2024.10.01 Material3, Material Icons Extended, Navigation Compose, Lifecycle ViewModel Compose, kotlinx.serialization JSON, DataStore Preferences, HttpURLConnection, JUnit 4. Без Room/Ktor/Hilt.

## Правила
- Базовий URL: `BuildConfig.DEFAULT_LIFE_URL` з `local.properties` (`LIFE_OS_URL` → fallback `CRM_SERVER_URL` → дефолт). Тільки HTTPS (`usesCleartextTraffic=false`). `local.properties` не комітити.
- Мережа: `HttpURLConnection`, connect timeout 12 с, read timeout 15 с; заголовки `Authorization: Bearer <token>`, `Content-Type: application/json; charset=utf-8`; єдиний формат `{data}` / `{error:{code,message,fieldErrors}}`.
- Авторизація: `POST /api/life/auth/login` → `access_token`, `refresh_token`, `expires_at` (секунти); refresh за 60 с до `expires_at` через `POST /api/life/auth/refresh`; на 401 з даними — одна спроба refresh, потім вихід на логін. Токени й кеш — у DataStore (`life_os_prefs`). Логаут чистить сесію й кеш.
- Кеш лише для читання: останні успішні `today` і `bootstrap` зберігаються разом із `cached_at` (epoch millis). Офлайн: показувати кеш + банер «Офлайн · дані станом на …»; кнопки створення/редагування вимкнені з поясненням. Офлайн-запис заборонений. Після успішного запиту кеш оновлюється.
- Уся фінансова логіка — на сервері; клієнт лише парсить/форматує суми (`Money.parseToMinor`/`formatMinor`, спільні фікстури `tests/fixtures/life-os/money-cases.json`) і показує дані API. Гроші — копійки (`Long`), ніяких Double.
- Нижня навігація: Сьогодні, Задачі, Фінанси, Борги; Settings — іконка у top bar. Українські підписи, touch targets ≥ 48dp, contentDescription для іконок, підтримка світлої/темної теми.
- Нагадування (M1/M4+): локальні AlarmManager + BroadcastReceiver + BOOT_COMPLETED; дозвіл POST_NOTIFICATIONS запитується після логіна. У M0 планування ще не реалізоване.

## Команди (з `apps/life-os`, Windows PowerShell)
- Тести + release APK: `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease`
- Копія APK: `Copy-Item app\build\outputs\apk\release\app-release.apk ..\..\public\downloads\life-os.apk -Force`
- sha256: `(Get-FileHash ..\..\public\downloads\life-os.apk -Algorithm SHA256).Hash.ToLower()`
- Інкремент версії перед релізом: `versionCode + 1`, `versionName` у `app/build.gradle.kts` (M0 = 1 / 1.0.0).

## Перевірка перед готовністю
- `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease` зелений; APK скопійовано; `sha256` і версія записані в QA-звіт.
- Зміни в Android не ламають `npm run build` веб-частини (спільний репозиторій).
```

- [ ] **Step 3: Створити `.claude/skills/life-os-finance/SKILL.md`.**

```markdown
---
name: life-os-finance
description: Life OS finance invariants — use for ANY Life OS money/date/budget/debt/net-worth logic, migrations, API calculations or tests (money in minor units, halves, timezone, debt schedules, strategies).
---
# Life OS Finance

Джерело істини: `docs/superpowers/specs/2026-12-23-life-os-design.md` (§6 модель, §7 формули, §11 час, §12 тести). Перед зміною фінансової логіки перечитати релевантний підрозділ.

## Інваріанти
- Усі гроші — цілі копійки (`bigint` у БД, `number` ціле в TS, `Long` у Kotlin), поля `*_minor`. Валюта лише UAH. Заборонено floating-point для сум/балансів.
- `parseMoneyToMinor`: вхід «1 234,56»/«1234.56», максимум 2 знаки, відʼємні заборонені → `null`. `formatMinor` → `1 234,56 ₴`. Спільні кейси: `tests/fixtures/life-os/money-cases.json` (читають Vitest і JUnit).
- Округлення відсотків half-up до копійки: `roundHalfUp(x)` (не `Math.round` для відʼємних; тут суми невідʼємні). Місячна ставка `r = interest_rate_bps / 10000 / 12`.
- `today` і межі місяця — у `life_settings.timezone` (дефолт `Europe/Kyiv`), єдине джерело — сервер (`dateInTimeZone`). `timestamptz` — UTC. Тести обовʼязково на перехід дня/місяця Europe/Kyiv (літній/зимовий час).
- Баланс рахунку = `opening_balance_minor` + доходи − витрати − перекази з + перекази на (невидалені транзакції; архівні рахунки враховуються).
- План/факт: тільки `expense`-категорії; факт — сума `expense`-транзакцій у `[month, month+1)`; перекази й доходи не входять. План місяця — сума `planned_minor` по всіх `expense`-категоріях. Перевитрата не блокує транзакції.
- Регулярні: пропущені входження не пропускаються; підтвердження приймає `occurrence_date` + клієнтський `transaction_id` (ідемпотентно: існуючий `transaction_id` повертається без повторного зсуву дати); затиск днів місяця — через `anchor_date`.
- Борги: платіж зменшує залишок на повну суму; ставка лише для графіків/стратегій. Статус не зберігається (обчислюється із залишку). Платіж з `account_id` створює повʼязану транзакцію (системні категорії «Погашення боргів»/«Повернення боргів»), `transaction_id` зберігається; переплата → `OVERPAYMENT`.
- Net worth: історія рахується на вимогу з леджерів + `life_asset_valuations`; `current` — станом на `today`; `series` — на кінець місяців. Без таблиці снімків.
- Системні категорії створюються в `getOrCreateSettings`; їх не можна видаляти/архівувати/перейменовувати/змінювати тип.
- Усі розрахунки — тільки сервер (TS). Клієнти не дублюють формули балансів/бюджету/прогнозу/графіків/стратегій.

## Обовʼязково
- Кожна формула §7 покрита Vitest-тестами (0%, ануїтет, диференційований, мінімум, extra, останній платіж, замалий платіж, `TERM_REQUIRED`, ліміт 600, стратегії snowball/avalanche, rollover, feasible).
- Після змін: `npm test` і `npm run build`; фінансові міграції — лише новим файлом у `supabase/migrations/`.
```

- [ ] **Step 4: Створити `.claude/skills/life-os-qa/SKILL.md`.**

```markdown
---
name: life-os-qa
description: Life OS QA session — use when closing any Life OS milestone (M0–M5) or after a critical Life OS bug fix; produces docs/life-os/qa/YYYY-MM-DD-mN-qa.md with evidence, checklist, bugs and go/no-go.
---
# Life OS QA

## Порядок сесії
1. Зафіксувати: дату, віху, коміт (`git rev-parse --short HEAD`), веб-URL, шлях до APK + `sha256` + `versionName`/`versionCode`.
2. Зібрати докази автоматики: `npm test`, `npm run build`, `apps/life-os/gradlew.bat :app:testDebugUnitTest :app:assembleRelease` (усі повинні бути зелені; вставити фактичний результат/лічильники).
3. Перевірити веб-частину (логін під `LIFE_OS_EMAIL`, снапшот сторінок, консоль/мережа, якщо доступно) та API (`/api/life/bootstrap`, `/api/life/today`, auth login/refresh/logout, помилкові кейси 401/403).
4. Перевірити APK: якщо доступний `adb`/пристрій/емулятор — встановити й пройти сценарії; інакше чесно позначити пункти «потребує перевірки користувачем» з інструкцією.
5. Оформити звіт і закомітити лише його.

## Шаблон звіту (`docs/life-os/qa/YYYY-MM-DD-mN-qa.md`)
```markdown
# Life OS — QA віхи M<N>
- Дата:
- Віха:
- Коміт:
- Веб-URL:
- APK: `public/downloads/life-os.apk`, sha256: `…`, versionName … (versionCode …)
- Скіли, застосовані в сесії:

## Автотести й збірки
| Перевірка | Команда | Результат |
|---|---|---|
| Vitest | `npm test` | |
| Next build | `npm run build` | |
| Android unit | `gradlew :app:testDebugUnitTest` | |
| Android release | `gradlew :app:assembleRelease` | |

## Перевірено автоматично
(що саме підтверджено тестами/збірками/скриптами, з фактами)

## Перевірено на пристрої / в браузері
(кроки, очікування, фактичний результат; або «недоступно — див. нижче»)

## Потребує перевірки користувачем
(пронумеровані кроки для ручної перевірки на телефоні/ПК, якщо я не мав доступу)

## Ручний чекліст мінімуму (за спекою §12.2)
Логін/сесія/refresh; «Сьогодні»; швидке створення задачі й витрати; план/факт; переказ; прогноз; борг + платіж + повʼязана транзакція; net worth; офлайн-режим APK (кеш читається, запис заблокований); межа дня/місяця; подвійний submit; архівні сутності; нагадування.
(у M0 пункти поза обсягом M0 позначаються N/A з причиною)

## Баги
| ID | Severity (P0–P3) | Опис | Статус |
|---|---|---|---|

## Рішення
go / no-go + обґрунтування. Віха не закривається з відкритими P0/P1; P2+ — у беклог.
```

## Go/no-go
- GO лише якщо: автотести й обидві збірки зелені, APK існує й має sha256, немає відкритих P0/P1, усі відхилення чесно внесені в звіт.
- Якщо щось перевірити неможливо (немає доступу до пристрою, Vercel, Supabase-пароля) — НЕ вигадувати результат; писати «не перевірено» з причиною і просити користувача.
```

- [ ] **Step 5: Скопіювати три скіли в `.agents/skills/` і перевірити наявність.**

```powershell
foreach ($s in 'life-os-android','life-os-finance','life-os-qa') {
  New-Item -ItemType Directory -Force ".agents\skills\$s" | Out-Null
  Copy-Item ".claude\skills\$s\SKILL.md" ".agents\skills\$s\SKILL.md" -Force
}
Get-ChildItem .claude\skills\life-os-*, .agents\skills\life-os-* | Select-Object FullName
```

- [ ] **Step 6: Закомітити скіли (тільки вони).**

```powershell
git add -- .claude/skills/life-os-android/SKILL.md .claude/skills/life-os-finance/SKILL.md .claude/skills/life-os-qa/SKILL.md .agents/skills/life-os-android/SKILL.md .agents/skills/life-os-finance/SKILL.md .agents/skills/life-os-qa/SKILL.md
git commit --only .claude/skills/life-os-android/SKILL.md .claude/skills/life-os-finance/SKILL.md .claude/skills/life-os-qa/SKILL.md .agents/skills/life-os-android/SKILL.md .agents/skills/life-os-finance/SKILL.md .agents/skills/life-os-qa/SKILL.md -m "chore(life-os): add project skills for android, finance and qa"
```

---

## Task 2: Міграція `life_*` + RLS + застосування в Supabase

**Files:**
- Create: `supabase/migrations/20261223200000_life_os_foundation.sql`

- [ ] **Step 1: Створити файл міграції з повним SQL нижче.**

```sql
-- Life OS Phase 1 foundation: 14 life_* tables, constraints, indexes,
-- updated_at triggers, RLS (user_id = auth.uid()) and grants.
-- Spec: docs/superpowers/specs/2026-12-23-life-os-design.md §6

create table if not exists public.life_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  timezone text not null default 'Europe/Kyiv',
  week_starts_on smallint not null default 1 check (week_starts_on between 1 and 7),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.life_accounts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  type text not null check (type in ('cash','card','bank','savings')),
  opening_balance_minor bigint not null default 0,
  color text,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_categories (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  kind text not null check (kind in ('income','expense')),
  color text,
  is_system boolean not null default false,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index if not exists life_categories_one_system_per_kind
  on public.life_categories (user_id, kind) where is_system = true;

create table if not exists public.life_projects (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  color text,
  sort_order integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_tasks (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.life_projects(id),
  parent_task_id uuid references public.life_tasks(id),
  title text not null check (char_length(title) between 1 and 500),
  notes text,
  status text not null default 'todo' check (status in ('todo','done','cancelled')),
  priority smallint not null default 0 check (priority between 0 and 3),
  due_date date,
  remind_at timestamptz,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  recurrence_rule jsonb,
  recurrence_series_id uuid,
  recurrence_anchor_date date,
  completed_at timestamptz,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_tasks_no_self_parent check (parent_task_id is null or parent_task_id <> id),
  constraint life_tasks_time_block_check check (
    (scheduled_start is null) = (scheduled_end is null)
    and (scheduled_start is null or scheduled_end > scheduled_start)
  ),
  constraint life_tasks_recurrence_check check (
    (recurrence_rule is null and recurrence_anchor_date is null)
    or (
      recurrence_rule is not null
      and jsonb_typeof(recurrence_rule) = 'object'
      and due_date is not null
      and recurrence_anchor_date is not null
    )
  )
);

create table if not exists public.life_budgets (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id uuid not null references public.life_categories(id),
  month date not null check (date_trunc('month', month)::date = month),
  planned_minor bigint not null check (planned_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category_id, month)
);

create table if not exists public.life_recurring (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','expense')),
  amount_minor bigint not null check (amount_minor > 0),
  account_id uuid not null references public.life_accounts(id),
  category_id uuid not null references public.life_categories(id),
  note text,
  freq text not null check (freq in ('weekly','monthly','yearly')),
  "interval" integer not null default 1 check ("interval" between 1 and 99),
  anchor_date date not null,
  next_occurrence date not null,
  end_date date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_recurring_end_date_check check (end_date is null or end_date >= anchor_date)
);

create table if not exists public.life_transactions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('income','expense','transfer')),
  amount_minor bigint not null check (amount_minor > 0),
  account_id uuid not null references public.life_accounts(id),
  to_account_id uuid references public.life_accounts(id),
  category_id uuid references public.life_categories(id),
  occurred_on date not null,
  note text,
  recurring_id uuid references public.life_recurring(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_transactions_shape_check check (
    (kind = 'transfer' and category_id is null and to_account_id is not null and to_account_id <> account_id)
    or (kind in ('income','expense') and to_account_id is null and category_id is not null)
  )
);

create table if not exists public.life_sinking_funds (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  target_minor bigint not null check (target_minor > 0),
  target_date date,
  color text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_fund_contributions (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  fund_id uuid not null references public.life_sinking_funds(id),
  amount_minor bigint not null check (amount_minor <> 0),
  occurred_on date not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_assets (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  type text not null check (type in ('property','investment','vehicle','other')),
  acquired_on date not null,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_asset_valuations (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_id uuid not null references public.life_assets(id),
  valued_on date not null,
  value_minor bigint not null check (value_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.life_debts (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  direction text not null check (direction in ('owe','owed_to_me')),
  counterparty text not null check (char_length(counterparty) between 1 and 200),
  principal_minor bigint not null check (principal_minor > 0),
  interest_rate_bps integer check (interest_rate_bps between 0 and 100000),
  start_date date not null,
  due_date date,
  minimum_payment_minor bigint check (minimum_payment_minor > 0),
  payment_day smallint check (payment_day between 1 and 31),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint life_debts_due_after_start check (due_date is null or due_date >= start_date)
);

create table if not exists public.life_debt_payments (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  debt_id uuid not null references public.life_debts(id),
  amount_minor bigint not null check (amount_minor > 0),
  paid_on date not null,
  account_id uuid references public.life_accounts(id),
  transaction_id uuid references public.life_transactions(id),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Indexes -------------------------------------------------------------------
create index if not exists life_accounts_user_idx on public.life_accounts (user_id) where deleted_at is null;
create index if not exists life_categories_user_idx on public.life_categories (user_id) where deleted_at is null;
create index if not exists life_projects_user_idx on public.life_projects (user_id) where deleted_at is null;
create index if not exists life_tasks_user_due_idx on public.life_tasks (user_id, due_date) where deleted_at is null;
create index if not exists life_tasks_user_parent_idx on public.life_tasks (user_id, parent_task_id) where deleted_at is null;
create index if not exists life_tasks_user_project_idx on public.life_tasks (user_id, project_id) where deleted_at is null;
create index if not exists life_tasks_series_idx on public.life_tasks (user_id, recurrence_series_id) where deleted_at is null and recurrence_series_id is not null;
create index if not exists life_transactions_user_date_idx on public.life_transactions (user_id, occurred_on desc) where deleted_at is null;
create index if not exists life_transactions_user_account_idx on public.life_transactions (user_id, account_id) where deleted_at is null;
create index if not exists life_transactions_user_category_idx on public.life_transactions (user_id, category_id) where deleted_at is null;
create index if not exists life_transactions_user_recurring_idx on public.life_transactions (user_id, recurring_id) where deleted_at is null;
create index if not exists life_recurring_user_due_idx on public.life_recurring (user_id, active, next_occurrence) where deleted_at is null;
create index if not exists life_sinking_funds_user_idx on public.life_sinking_funds (user_id) where deleted_at is null;
create index if not exists life_fund_contributions_user_fund_idx on public.life_fund_contributions (user_id, fund_id) where deleted_at is null;
create index if not exists life_assets_user_idx on public.life_assets (user_id) where deleted_at is null;
create index if not exists life_asset_valuations_user_asset_idx on public.life_asset_valuations (user_id, asset_id, valued_on desc, created_at desc) where deleted_at is null;
create index if not exists life_debts_user_direction_idx on public.life_debts (user_id, direction) where deleted_at is null;
create index if not exists life_debt_payments_user_debt_idx on public.life_debt_payments (user_id, debt_id, paid_on) where deleted_at is null;
create index if not exists life_debt_payments_transaction_idx on public.life_debt_payments (transaction_id);

-- updated_at triggers (reuse public.trigger_set_updated_at from initial schema)
do $$
declare
  t text;
begin
  foreach t in array array[
    'life_settings','life_accounts','life_categories','life_projects','life_tasks',
    'life_budgets','life_recurring','life_transactions','life_sinking_funds',
    'life_fund_contributions','life_assets','life_asset_valuations','life_debts','life_debt_payments'
  ] loop
    execute format('drop trigger if exists set_updated_at_%1$s on public.%1$I', t);
    execute format('create trigger set_updated_at_%1$s before update on public.%1$I for each row execute function public.trigger_set_updated_at()', t);
  end loop;
end $$;

-- RLS: authenticated user sees/writes only own rows; anon has no access
do $$
declare
  t text;
begin
  foreach t in array array[
    'life_settings','life_accounts','life_categories','life_projects','life_tasks',
    'life_budgets','life_recurring','life_transactions','life_sinking_funds',
    'life_fund_contributions','life_assets','life_asset_valuations','life_debts','life_debt_payments'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('revoke all on table public.%I from public', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);

    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (user_id = auth.uid())', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = auth.uid())', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = auth.uid())', t || '_delete_own', t);
  end loop;
end $$;
```

- [ ] **Step 2: Застосувати міграцію до повʼязаного Supabase.**

```powershell
npx supabase migration list
npx supabase db push
```

Очікування: CLI показує нову міграцію локально й застосовує її до `oihiryfvnsxdchwymbge`. Якщо CLI питає пароль БД, якого немає в середовищі, або падає з авторизацією — **зупинитись і попросити користувача** застосувати SQL через Supabase Dashboard → SQL Editor або надати пароль/токен. Не намагатись обходити це service-role ключем через REST (SQL Editor недоступний через REST).

- [ ] **Step 3: Перевірити, що таблиці створено.**

```powershell
npx supabase migration list
```

Додатково (якщо є доступ до SQL): `select count(*) from pg_tables where schemaname='public' and tablename like 'life_%';` має дати `14`. Перевірка RLS: у SQL Editor `select tablename, rowsecurity from pg_tables where tablename like 'life_%';` — усі `true`. Якщо `db push` недоступний, перевірку виконує користувач і фіксує в QA M0.

- [ ] **Step 4: Закомітити міграцію.**

```powershell
git add -- supabase/migrations/20261223200000_life_os_foundation.sql
git commit --only supabase/migrations/20261223200000_life_os_foundation.sql -m "feat(life-os): add life_* schema with RLS"
```

---

## Task 3: TS-фундація домену — гроші, дати, валідація (+ спільні фікстури)

**Files:**
- Create: `tests/fixtures/life-os/money-cases.json`
- Create: `src/lib/life/domain/money.ts`, `src/lib/life/domain/dates.ts`, `src/lib/life/validation/auth.ts`
- Test: `src/lib/__tests__/life-money.test.ts`, `src/lib/__tests__/life-dates.test.ts`, `src/lib/__tests__/life-validation.test.ts`

- [ ] **Step 1: Створити спільні фікстури грошей `tests/fixtures/life-os/money-cases.json`.**

```json
{
  "parse": [
    { "input": "0", "minor": 0 },
    { "input": "1", "minor": 100 },
    { "input": "1,5", "minor": 150 },
    { "input": "1.5", "minor": 150 },
    { "input": "1234.56", "minor": 123456 },
    { "input": "1 234,56", "minor": 123456 },
    { "input": "1\u00a0234,56", "minor": 123456 },
    { "input": " 12 345,60 ", "minor": 1234560 },
    { "input": "1 234,5", "minor": 123450 },
    { "input": "1234,567", "minor": null },
    { "input": "-5", "minor": null },
    { "input": "1,2,3", "minor": null },
    { "input": "", "minor": null },
    { "input": "abc", "minor": null }
  ],
  "format": [
    { "minor": 0, "formatted": "0,00 ₴" },
    { "minor": 5, "formatted": "0,05 ₴" },
    { "minor": 150, "formatted": "1,50 ₴" },
    { "minor": 123456, "formatted": "1 234,56 ₴" },
    { "minor": 123456789, "formatted": "1 234 567,89 ₴" },
    { "minor": -123456, "formatted": "-1 234,56 ₴" }
  ]
}
```

- [ ] **Step 2: Написати тести, що падають (TDD), для грошей, дат, валідації.**

`src/lib/__tests__/life-money.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import moneyCases from '../../../tests/fixtures/life-os/money-cases.json';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';

describe('life money helpers', () => {
  it.each(moneyCases.parse)('parses "$input" -> $minor', ({ input, minor }) => {
    expect(parseMoneyToMinor(input)).toBe(minor);
  });

  it.each(moneyCases.format)('formats $minor -> "$formatted"', ({ minor, formatted }) => {
    expect(formatMinor(minor)).toBe(formatted);
  });

  it('rejects amounts beyond safe integers', () => {
    expect(parseMoneyToMinor('999999999999999999')).toBeNull();
  });

  it('throws when formatting non-integer minor units', () => {
    expect(() => formatMinor(1.5)).toThrow();
  });
});
```

`src/lib/__tests__/life-dates.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { dateInTimeZone, isValidIsoDate } from '@/lib/life/domain/dates';

describe('life date helpers', () => {
  it('computes today in Europe/Kyiv across winter/summer boundaries', () => {
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-12-23T21:59:59Z'))).toBe('2026-12-23');
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-12-23T22:00:00Z'))).toBe('2026-12-24');
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-07-01T20:59:59Z'))).toBe('2026-07-01');
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-07-01T21:00:00Z'))).toBe('2026-07-02');
  });

  it('handles month/year boundary in Europe/Kyiv', () => {
    expect(dateInTimeZone('Europe/Kyiv', new Date('2026-12-31T22:00:00Z'))).toBe('2027-01-01');
  });

  it('validates calendar ISO dates strictly', () => {
    expect(isValidIsoDate('2026-12-23')).toBe(true);
    expect(isValidIsoDate('2024-02-29')).toBe(true);
    expect(isValidIsoDate('2026-02-29')).toBe(false);
    expect(isValidIsoDate('23.12.2026')).toBe(false);
    expect(isValidIsoDate('2026-12-23T00:00:00Z')).toBe(false);
  });
});
```

`src/lib/__tests__/life-validation.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { loginSchema, logoutSchema, refreshSchema, todayQuerySchema } from '@/lib/life/validation/auth';

describe('life validation schemas', () => {
  it('parses login payload and trims email', () => {
    const parsed = loginSchema.parse({ email: '  Me@Example.com ', password: 'secret' });
    expect(parsed.email).toBe('Me@Example.com');
  });

  it('rejects invalid login payloads', () => {
    expect(loginSchema.safeParse({ email: 'not-an-email', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'me@example.com', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({}).success).toBe(false);
  });

  it('validates refresh/logout/today query', () => {
    expect(refreshSchema.safeParse({ refresh_token: 'r' }).success).toBe(true);
    expect(refreshSchema.safeParse({}).success).toBe(false);
    expect(logoutSchema.safeParse({}).success).toBe(true);
    expect(logoutSchema.safeParse({ refresh_token: 'r' }).success).toBe(true);
    expect(todayQuerySchema.safeParse({}).success).toBe(true);
    expect(todayQuerySchema.safeParse({ date: '2026-12-23' }).success).toBe(true);
    expect(todayQuerySchema.safeParse({ date: '2026-02-30' }).success).toBe(false);
  });
});
```

Запустити й переконатися, що падає (модулів ще немає):
```powershell
npx vitest run src/lib/__tests__/life-money.test.ts src/lib/__tests__/life-dates.test.ts src/lib/__tests__/life-validation.test.ts
```

- [ ] **Step 3: Реалізувати `src/lib/life/domain/money.ts`.**

```ts
const GROUP_SEPARATORS = /[\s\u00A0\u202F]/g;
const MONEY_INPUT = /^\d+(?:[.,]\d{1,2})?$/;

/** Parses a user money string ("1 234,56", "1234.56") to integer kopecks; invalid/negative -> null. */
export function parseMoneyToMinor(raw: string): number | null {
  const cleaned = raw.trim().replace(GROUP_SEPARATORS, '');
  if (!MONEY_INPUT.test(cleaned)) return null;
  const [whole, frac = ''] = cleaned.split(/[.,]/);
  const minor = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return Number.isSafeInteger(minor) ? minor : null;
}

/** Formats integer kopecks for UI: 123456 -> "1 234,56 ₴". */
export function formatMinor(minor: number): string {
  if (!Number.isSafeInteger(minor)) {
    throw new Error('formatMinor expects safe integer minor units');
  }
  const sign = minor < 0 ? '-' : '';
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${grouped},${frac} ₴`;
}
```

- [ ] **Step 4: Реалізувати `src/lib/life/domain/dates.ts`.**

```ts
/** Returns YYYY-MM-DD for the given instant in an IANA time zone. */
export function dateInTimeZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

/** Strict YYYY-MM-DD calendar date check (rejects 2026-02-30, timestamps, etc.). */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
```

- [ ] **Step 5: Реалізувати `src/lib/life/validation/auth.ts`.**

```ts
import { z } from 'zod';
import { isValidIsoDate } from '@/lib/life/domain/dates';

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const loginSchema = z.object({
  email: z
    .string({ error: 'Вкажіть email' })
    .trim()
    .min(3, 'Вкажіть коректний email')
    .max(320, 'Email задовгий')
    .refine((value) => emailPattern.test(value), 'Вкажіть коректний email'),
  password: z
    .string({ error: 'Вкажіть пароль' })
    .min(1, 'Вкажіть пароль')
    .max(200, 'Пароль задовгий'),
});

export const refreshSchema = z.object({
  refresh_token: z.string({ error: 'Немає refresh-токена' }).min(1, 'Немає refresh-токена'),
});

export const logoutSchema = z.object({
  refresh_token: z.string().min(1).optional(),
});

export const todayQuerySchema = z.object({
  date: z
    .string()
    .refine(isValidIsoDate, 'Очікується дата у форматі YYYY-MM-DD')
    .optional(),
});
```

- [ ] **Step 6: Запустити тести — мають бути зелені.**

```powershell
npx vitest run src/lib/__tests__/life-money.test.ts src/lib/__tests__/life-dates.test.ts src/lib/__tests__/life-validation.test.ts
```

- [ ] **Step 7: Закомітити домен і фікстури.**

```powershell
git add -- tests/fixtures/life-os/money-cases.json src/lib/life/domain/money.ts src/lib/life/domain/dates.ts src/lib/life/validation/auth.ts src/lib/__tests__/life-money.test.ts src/lib/__tests__/life-dates.test.ts src/lib/__tests__/life-validation.test.ts
git commit --only tests/fixtures/life-os/money-cases.json src/lib/life/domain/money.ts src/lib/life/domain/dates.ts src/lib/life/validation/auth.ts src/lib/__tests__/life-money.test.ts src/lib/__tests__/life-dates.test.ts src/lib/__tests__/life-validation.test.ts -m "feat(life-os): add money, date and validation foundation"
```

---

## Task 4: Auth-хелпери, API-відповіді, `getOrCreateSettings` і каркас `/api/life` (TDD)

**Files:**
- Create: `src/lib/life/config.ts`, `src/lib/life/api/response.ts`, `src/lib/life/supabase/server.ts`, `src/lib/life/auth.ts`, `src/lib/life/services/settings.ts`
- Create: `src/app/api/life/auth/login/route.ts`, `refresh/route.ts`, `logout/route.ts`, `src/app/api/life/bootstrap/route.ts`, `src/app/api/life/today/route.ts`
- Test: `src/lib/__tests__/life-auth-access.test.ts`, `src/lib/__tests__/life-api-response.test.ts`, `src/lib/__tests__/life-auth-routes.test.ts`

- [ ] **Step 1: Написати тести, що падають, для allowlist, відповідей API і guard-ів роутів.**

`src/lib/__tests__/life-auth-access.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLifeEmailAllowed, normalizeEmail } from '@/lib/life/config';

describe('life email allowlist', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('fails closed when LIFE_OS_EMAIL is missing or blank', () => {
    vi.stubEnv('LIFE_OS_EMAIL', '');
    expect(isLifeEmailAllowed('me@example.com')).toBe(false);
    vi.stubEnv('LIFE_OS_EMAIL', '   ');
    expect(isLifeEmailAllowed('me@example.com')).toBe(false);
  });

  it('allows only the configured email case-insensitively', () => {
    vi.stubEnv('LIFE_OS_EMAIL', '  Owner@Example.com ');
    expect(isLifeEmailAllowed('owner@example.COM')).toBe(true);
    expect(isLifeEmailAllowed('  OWNER@example.com')).toBe(true);
    expect(isLifeEmailAllowed('other@example.com')).toBe(false);
    expect(isLifeEmailAllowed(null)).toBe(false);
    expect(isLifeEmailAllowed(undefined)).toBe(false);
    expect(normalizeEmail(null)).toBe('');
  });
});
```

`src/lib/__tests__/life-api-response.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z, ZodError } from 'zod';
import { errorResponse, fail, LifeApiError, ok } from '@/lib/life/api/response';

describe('life api responses', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('wraps success payload in data', async () => {
    const res = ok({ today: '2026-12-23' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { today: '2026-12-23' } });
  });

  it('formats LifeApiError with field errors', async () => {
    const res = errorResponse(
      new LifeApiError('OVERPAYMENT', 'Сума перевищує залишок', 422, { amount_minor: 'Завелика сума' })
    );
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({
      error: {
        code: 'OVERPAYMENT',
        message: 'Сума перевищує залишок',
        fieldErrors: { amount_minor: 'Завелика сума' },
      },
    });
  });

  it('maps ZodError to 400 VALIDATION_ERROR', async () => {
    const schema = z.object({ email: z.string().min(1, 'Вкажіть email') });
    let caught: unknown = null;
    try {
      schema.parse({ email: '' });
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(ZodError);
    const res = errorResponse(caught);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Перевірте заповнені поля',
        fieldErrors: { email: 'Вкажіть email' },
      },
    });
  });

  it('hides internal errors and logs them', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = errorResponse(new Error('boom'));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: { code: 'INTERNAL', message: 'Внутрішня помилка сервера' },
    });
    expect(spy).toHaveBeenCalled();
    expect(fail('NOT_FOUND', 'Не знайдено', 404).status).toBe(404);
  });
});
```

`src/lib/__tests__/life-auth-routes.test.ts`:
```ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST as loginPOST } from '@/app/api/life/auth/login/route';
import { GET as bootstrapGET } from '@/app/api/life/bootstrap/route';

function jsonRequest(url: string, body: unknown): Request {
  return new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('life api auth guards', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns 401 on protected endpoints without bearer token', async () => {
    const res = await bootstrapGET(new Request('http://localhost/api/life/bootstrap'));
    expect(res.status).toBe(401);
    expect((await res.json()).error.code).toBe('UNAUTHENTICATED');
  });

  it('returns 400 with fieldErrors for invalid login payload', async () => {
    const res = await loginPOST(
      jsonRequest('http://localhost/api/life/auth/login', { email: 'bad', password: '' })
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fieldErrors.email).toBeTruthy();
    expect(body.error.fieldErrors.password).toBeTruthy();
  });

  it('rejects non-allowlisted email and fails closed without LIFE_OS_EMAIL', async () => {
    vi.stubEnv('LIFE_OS_EMAIL', 'owner@example.com');
    const forbidden = await loginPOST(
      jsonRequest('http://localhost/api/life/auth/login', { email: 'other@example.com', password: 'secret' })
    );
    expect(forbidden.status).toBe(403);
    expect((await forbidden.json()).error.code).toBe('FORBIDDEN_EMAIL');

    vi.stubEnv('LIFE_OS_EMAIL', '');
    const closed = await loginPOST(
      jsonRequest('http://localhost/api/life/auth/login', { email: 'owner@example.com', password: 'secret' })
    );
    expect(closed.status).toBe(403);
    expect((await closed.json()).error.code).toBe('FORBIDDEN_EMAIL');
  });
});
```

Запустити (має впасти — файлів немає):
```powershell
npx vitest run src/lib/__tests__/life-auth-access.test.ts src/lib/__tests__/life-api-response.test.ts src/lib/__tests__/life-auth-routes.test.ts
```

- [ ] **Step 2: Реалізувати `src/lib/life/config.ts`.**

```ts
export function getLifeAllowedEmail(): string | null {
  const value = process.env.LIFE_OS_EMAIL?.trim().toLowerCase();
  return value ? value : null;
}

export function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

/** Fail closed: without LIFE_OS_EMAIL nobody is allowed. */
export function isLifeEmailAllowed(email: string | null | undefined): boolean {
  const allowed = getLifeAllowedEmail();
  if (!allowed) return false;
  return normalizeEmail(email) === allowed;
}
```

- [ ] **Step 3: Реалізувати `src/lib/life/api/response.ts`.**

```ts
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

export class LifeApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = 'LifeApiError';
  }
}

export function ok<T>(data: T, status: number = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export function fail(
  code: string,
  message: string,
  status: number,
  fieldErrors?: Record<string, string>
): NextResponse {
  const error: { code: string; message: string; fieldErrors?: Record<string, string> } = { code, message };
  if (fieldErrors) error.fieldErrors = fieldErrors;
  return NextResponse.json({ error }, { status });
}

export function zodFieldErrors(error: ZodError): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_form';
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof LifeApiError) {
    return fail(error.code, error.message, error.status, error.fieldErrors);
  }
  if (error instanceof ZodError) {
    return fail('VALIDATION_ERROR', 'Перевірте заповнені поля', 400, zodFieldErrors(error));
  }
  console.error('[life-api] unexpected error', error);
  return fail('INTERNAL', 'Внутрішня помилка сервера', 500);
}
```

- [ ] **Step 4: Реалізувати Supabase-хелпери `src/lib/life/supabase/server.ts`.**

Окремі, нетипізовані `Database`-клієнти для Life OS, щоб не чіпати CRM-типи й не використовувати service-role.

```ts
import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { cookies } from 'next/headers';

export type LifeSupabase = SupabaseClient;

export function getLifeSupabaseEnv(): { url: string; anonKey: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY for Life OS');
  }
  return { url, anonKey };
}

/** Cookie-based SSR client for /life pages and server actions. RLS uses the user's JWT. */
export async function createLifeServerClient(): Promise<LifeSupabase> {
  const { url, anonKey } = getLifeSupabaseEnv();
  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Component call: safe to ignore, proxy refreshes the session cookie.
        }
      },
    },
  });
}

/** User-scoped client for Android Bearer requests; RLS applies with the access token. */
export function createLifeBearerClient(accessToken: string): LifeSupabase {
  const { url, anonKey } = getLifeSupabaseEnv();
  return createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Anonymous client for login/refresh/logout endpoints only. */
export function createLifeAnonClient(): LifeSupabase {
  const { url, anonKey } = getLifeSupabaseEnv();
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
```

- [ ] **Step 5: Реалізувати `src/lib/life/auth.ts`.**

```ts
import { redirect } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { LifeApiError } from '@/lib/life/api/response';
import { createLifeBearerClient, createLifeServerClient, type LifeSupabase } from '@/lib/life/supabase/server';

export type LifePageAuth = { user: User; supabase: LifeSupabase };
export type LifeApiAuth = { user: User; supabase: LifeSupabase; accessToken: string };

export async function getLifePageAuth(): Promise<LifePageAuth | null> {
  const supabase = await createLifeServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  if (!isLifeEmailAllowed(data.user.email)) return null;
  return { user: data.user, supabase };
}

export async function requireLifePageUser(): Promise<LifePageAuth> {
  const auth = await getLifePageAuth();
  if (!auth) redirect('/life/login');
  return auth;
}

export async function requireLifeApiUser(request: Request): Promise<LifeApiAuth> {
  const header = request.headers.get('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  const accessToken = match?.[1]?.trim();
  if (!accessToken) {
    throw new LifeApiError('UNAUTHENTICATED', 'Потрібна авторизація', 401);
  }
  const supabase = createLifeBearerClient(accessToken);
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data.user) {
    throw new LifeApiError('UNAUTHENTICATED', 'Сесія недійсна, увійдіть ще раз', 401);
  }
  if (!isLifeEmailAllowed(data.user.email)) {
    throw new LifeApiError('FORBIDDEN_EMAIL', 'Цей акаунт не має доступу до Life OS', 403);
  }
  return { user: data.user, supabase, accessToken };
}
```

- [ ] **Step 6: Реалізувати `src/lib/life/services/settings.ts`.**

```ts
import type { LifeSupabase } from '@/lib/life/supabase/server';

export const SYSTEM_CATEGORY_DEBT_PAYMENT = 'Погашення боргів';
export const SYSTEM_CATEGORY_DEBT_RETURN = 'Повернення боргів';

export type LifeSettingsRow = {
  user_id: string;
  timezone: string;
  week_starts_on: number;
};

export type LifeSystemCategories = {
  debt_payment_category_id: string;
  debt_return_category_id: string;
};

export type LifeSettingsBundle = {
  settings: LifeSettingsRow;
  systemCategories: LifeSystemCategories;
};

type SystemCategoryRow = {
  id: string;
  name: string;
  kind: 'income' | 'expense';
  color: string | null;
  is_system: boolean;
  sort_order: number;
};

const SETTINGS_COLUMNS = 'user_id, timezone, week_starts_on';
const CATEGORY_COLUMNS = 'id, name, kind, color, is_system, sort_order';

async function ensureSettings(supabase: LifeSupabase, userId: string): Promise<LifeSettingsRow> {
  const { data, error } = await supabase
    .from('life_settings')
    .select(SETTINGS_COLUMNS)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  if (data) return data as LifeSettingsRow;

  const { data: created, error: insertError } = await supabase
    .from('life_settings')
    .upsert({ user_id: userId }, { onConflict: 'user_id' })
    .select(SETTINGS_COLUMNS)
    .single();
  if (insertError) throw insertError;
  return created as LifeSettingsRow;
}

async function ensureSystemCategories(supabase: LifeSupabase, userId: string): Promise<SystemCategoryRow[]> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await supabase
      .from('life_categories')
      .select(CATEGORY_COLUMNS)
      .eq('user_id', userId)
      .eq('is_system', true)
      .is('deleted_at', null);
    if (error) throw error;

    const existing = (data ?? []) as SystemCategoryRow[];
    const hasExpense = existing.some((row) => row.kind === 'expense');
    const hasIncome = existing.some((row) => row.kind === 'income');
    if (hasExpense && hasIncome) return existing;

    const now = new Date().toISOString();
    const missing: Array<Record<string, unknown>> = [];
    if (!hasExpense) {
      missing.push({
        id: crypto.randomUUID(),
        user_id: userId,
        name: SYSTEM_CATEGORY_DEBT_PAYMENT,
        kind: 'expense',
        is_system: true,
        sort_order: 1000,
        created_at: now,
        updated_at: now,
      });
    }
    if (!hasIncome) {
      missing.push({
        id: crypto.randomUUID(),
        user_id: userId,
        name: SYSTEM_CATEGORY_DEBT_RETURN,
        kind: 'income',
        is_system: true,
        sort_order: 1000,
        created_at: now,
        updated_at: now,
      });
    }

    const { error: insertError } = await supabase.from('life_categories').insert(missing);
    if (insertError && insertError.code !== '23505') throw insertError;
  }
  throw new Error('Не вдалося створити системні категорії');
}

/** Creates settings row + the two system categories on first access. */
export async function getOrCreateSettings(
  supabase: LifeSupabase,
  userId: string
): Promise<LifeSettingsBundle> {
  const [settings, systemRows] = await Promise.all([
    ensureSettings(supabase, userId),
    ensureSystemCategories(supabase, userId),
  ]);
  const debtPayment = systemRows.find((row) => row.kind === 'expense');
  const debtReturn = systemRows.find((row) => row.kind === 'income');
  if (!debtPayment || !debtReturn) {
    throw new Error('Відсутні системні категорії боргів');
  }
  return {
    settings,
    systemCategories: {
      debt_payment_category_id: debtPayment.id,
      debt_return_category_id: debtReturn.id,
    },
  };
}
```

- [ ] **Step 7: Реалізувати роути `/api/life/auth/*`.**

`src/app/api/life/auth/login/route.ts`:
```ts
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { createLifeAnonClient } from '@/lib/life/supabase/server';
import { loginSchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await request.json().catch(() => ({})));
    const email = body.email.trim().toLowerCase();
    if (!isLifeEmailAllowed(email)) {
      throw new LifeApiError('FORBIDDEN_EMAIL', 'Цей акаунт не має доступу до Life OS', 403);
    }
    const supabase = createLifeAnonClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: body.password });
    if (error || !data.session || !data.user) {
      throw new LifeApiError('UNAUTHENTICATED', 'Неправильний email або пароль', 401);
    }
    if (!isLifeEmailAllowed(data.user.email)) {
      await supabase.auth.signOut();
      throw new LifeApiError('FORBIDDEN_EMAIL', 'Цей акаунт не має доступу до Life OS', 403);
    }
    const expiresAt = data.session.expires_at ?? Math.floor(Date.now() / 1000) + data.session.expires_in;
    return ok({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: expiresAt,
      email: data.user.email ?? email,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
```

`src/app/api/life/auth/refresh/route.ts`:
```ts
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { createLifeAnonClient } from '@/lib/life/supabase/server';
import { refreshSchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const body = refreshSchema.parse(await request.json().catch(() => ({})));
    const supabase = createLifeAnonClient();
    const { data, error } = await supabase.auth.refreshSession({ refresh_token: body.refresh_token });
    if (error || !data.session || !data.user) {
      throw new LifeApiError('UNAUTHENTICATED', 'Сесія прострочена, увійдіть ще раз', 401);
    }
    if (!isLifeEmailAllowed(data.user.email)) {
      await supabase.auth.signOut({ scope: 'local' });
      throw new LifeApiError('FORBIDDEN_EMAIL', 'Цей акаунт не має доступу до Life OS', 403);
    }
    const expiresAt = data.session.expires_at ?? Math.floor(Date.now() / 1000) + data.session.expires_in;
    return ok({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
      expires_at: expiresAt,
      email: data.user.email ?? '',
    });
  } catch (error) {
    return errorResponse(error);
  }
}
```

`src/app/api/life/auth/logout/route.ts`:
```ts
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { createLifeAnonClient } from '@/lib/life/supabase/server';
import { logoutSchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  try {
    const { accessToken } = await requireLifeApiUser(request);
    const body = logoutSchema.parse(await request.json().catch(() => ({})));
    if (body.refresh_token) {
      const supabase = createLifeAnonClient();
      const { data } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: body.refresh_token,
      });
      if (data.session) {
        await supabase.auth.signOut({ scope: 'global' }).catch(() => undefined);
      }
    }
    return ok({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
```

- [ ] **Step 8: Реалізувати `GET /api/life/bootstrap` і `GET /api/life/today`.**

`src/app/api/life/bootstrap/route.ts`:
```ts
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const { settings, systemCategories } = await getOrCreateSettings(supabase, user.id);
    const [accountsResult, categoriesResult, projectsResult] = await Promise.all([
      supabase
        .from('life_accounts')
        .select('id, name, type, opening_balance_minor, color, sort_order')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
      supabase
        .from('life_categories')
        .select('id, name, kind, color, is_system, sort_order')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
      supabase
        .from('life_projects')
        .select('id, name, color, sort_order')
        .eq('user_id', user.id)
        .is('deleted_at', null)
        .is('archived_at', null)
        .order('sort_order', { ascending: true }),
    ]);
    if (accountsResult.error) throw accountsResult.error;
    if (categoriesResult.error) throw categoriesResult.error;
    if (projectsResult.error) throw projectsResult.error;
    return ok({
      settings: {
        timezone: settings.timezone,
        week_starts_on: settings.week_starts_on,
        today: dateInTimeZone(settings.timezone),
      },
      accounts: accountsResult.data ?? [],
      categories: categoriesResult.data ?? [],
      projects: projectsResult.data ?? [],
      system_categories: systemCategories,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
```

`src/app/api/life/today/route.ts`:
```ts
import { errorResponse, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { todayQuerySchema } from '@/lib/life/validation/auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    const url = new URL(request.url);
    const query = todayQuerySchema.parse({
      date: url.searchParams.get('date') ?? undefined,
    });
    const { settings } = await getOrCreateSettings(supabase, user.id);
    const date = query.date ?? dateInTimeZone(settings.timezone);
    // Task domains (tasks_due, finance_summary, ...) are filled in M1–M4.
    return ok({
      date,
      tasks_due: [],
      tasks_overdue: [],
      tasks_no_date: [],
      time_blocks: [],
      finance_summary: null,
      recurring_due: [],
      debts_upcoming: [],
      net_worth_summary: null,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
```

- [ ] **Step 9: Запустити тести — зелені.**

```powershell
npx vitest run src/lib/__tests__/life-auth-access.test.ts src/lib/__tests__/life-api-response.test.ts src/lib/__tests__/life-auth-routes.test.ts
```

- [ ] **Step 10: Закомітити API-фундацію.**

```powershell
$paths = @(
  'src/lib/life/config.ts','src/lib/life/api/response.ts','src/lib/life/supabase/server.ts',
  'src/lib/life/auth.ts','src/lib/life/services/settings.ts',
  'src/app/api/life/auth/login/route.ts','src/app/api/life/auth/refresh/route.ts',
  'src/app/api/life/auth/logout/route.ts','src/app/api/life/bootstrap/route.ts',
  'src/app/api/life/today/route.ts',
  'src/lib/__tests__/life-auth-access.test.ts','src/lib/__tests__/life-api-response.test.ts',
  'src/lib/__tests__/life-auth-routes.test.ts'
)
git add -- $paths
git commit --only @paths -m "feat(life-os): add auth, bootstrap and today API foundation"
```

---

## Task 5: Веб — `/life/login`, захист у `proxy.ts`, shell, PWA, setup-документація

**Files:**
- Edit: `src/proxy.ts`
- Create: `src/app/life/layout.tsx`, `src/app/life/actions.ts`
- Create: `src/app/life/login/{page.tsx,actions.ts,LifeLoginForm.tsx}`
- Create: `src/app/life/(app)/{layout.tsx,page.tsx,tasks/page.tsx,finance/page.tsx,debts/page.tsx,settings/page.tsx}`
- Create: `src/components/life/{LifeShell.tsx,LifePwaRegister.tsx}`
- Create: `public/life/{manifest.webmanifest,sw.js}`, `public/life/icons/*`, `scripts/generate-life-icons.mjs`
- Edit: `.env.example`; Create: `docs/life-os/setup.md`

> **Перед кодом:** переглянути в `node_modules/next/dist/docs/` гайди про metadata/manifest, server actions (`useActionState`), route groups і async `searchParams` (Next.js 16). Не покладатись на памʼять.

- [ ] **Step 1: Акуратно розширити `src/proxy.ts` (не ламаючи CRM-маршрути).**

1. Умова `// Allow public routes`: додати `pathname.startsWith("/life/login") ||` до списку (поряд із `/login`). Файли PWA (`/life/manifest.webmanifest`, `/life/sw.js`, `/life/icons/*`) уже проходять через `pathname.includes(".")`.
2. Перед блоком `// Allow public routes` додати:
```ts
  // Life OS auth API enforces its own allowlist and returns JSON errors (401/403).
  if (pathname.startsWith("/api/life/auth/")) {
    return NextResponse.next();
  }
```
3. Після блоку `if (pathname.startsWith("/admin")) { ... }` (перед фінальним `return NextResponse.next();`) додати:
```ts
  // Protect Life OS web routes with Supabase Auth + LIFE_OS_EMAIL allowlist.
  if (pathname === "/life" || pathname.startsWith("/life/")) {
    let supabaseResponse = NextResponse.next({ request });
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!supabaseUrl || !supabaseAnonKey) {
      return NextResponse.redirect(new URL("/life/login?error=config", request.url));
    }
    const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    });
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.redirect(new URL("/life/login", request.url));
    }
    const allowedEmail = process.env.LIFE_OS_EMAIL?.trim().toLowerCase();
    if (!allowedEmail || (user.email ?? "").trim().toLowerCase() !== allowedEmail) {
      return NextResponse.redirect(new URL("/life/login?error=forbidden", request.url));
    }
    return supabaseResponse;
  }
```
`/api/life/*` (крім auth) проксі не редіректить — вони самі повертають JSON `401 UNAUTHENTICATED` через `requireLifeApiUser`.

- [ ] **Step 2: Створити `src/app/life/layout.tsx` і `src/app/life/actions.ts`.**

`src/app/life/layout.tsx`:
```tsx
import type { Metadata } from 'next';
import { LifePwaRegister } from '@/components/life/LifePwaRegister';

export const metadata: Metadata = {
  title: { default: 'Life OS', template: '%s · Life OS' },
  description: 'Персональний планер задач, фінансів і боргів',
  manifest: '/life/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Life OS' },
  robots: { index: false, follow: false },
};

export default function LifeRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F6F8FC] text-[#0B1220] antialiased">
      <LifePwaRegister />
      {children}
    </div>
  );
}
```

`src/app/life/actions.ts`:
```ts
'use server';

import { redirect } from 'next/navigation';
import { createLifeServerClient } from '@/lib/life/supabase/server';

export async function logoutLifeAction() {
  const supabase = await createLifeServerClient();
  await supabase.auth.signOut();
  redirect('/life/login');
}
```

- [ ] **Step 3: Створити логін — `actions.ts`, `page.tsx`, `LifeLoginForm.tsx`.**

`src/app/life/login/actions.ts`:
```ts
'use server';

import { redirect } from 'next/navigation';
import { isLifeEmailAllowed } from '@/lib/life/config';
import { createLifeServerClient, type LifeSupabase } from '@/lib/life/supabase/server';
import { loginSchema } from '@/lib/life/validation/auth';

export type LoginState = { error?: string };

export async function loginLifeAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email') ?? '',
    password: formData.get('password') ?? '',
  });
  if (!parsed.success) return { error: 'Вкажіть коректний email і пароль' };

  const email = parsed.data.email.trim().toLowerCase();
  if (!isLifeEmailAllowed(email)) return { error: 'Цей акаунт не має доступу до Life OS' };

  let supabase: LifeSupabase;
  try {
    supabase = await createLifeServerClient();
  } catch {
    return { error: 'Сервер не налаштований: відсутні ключі Supabase' };
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password: parsed.data.password,
  });
  if (error || !data.user) return { error: 'Неправильний email або пароль' };
  if (!isLifeEmailAllowed(data.user.email)) {
    await supabase.auth.signOut();
    return { error: 'Цей акаунт не має доступу до Life OS' };
  }
  redirect('/life');
}
```

`src/app/life/login/page.tsx`:
```tsx
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getLifePageAuth } from '@/lib/life/auth';
import { LifeLoginForm } from './LifeLoginForm';

export const metadata: Metadata = { title: 'Вхід' };

const ERROR_MESSAGES: Record<string, string> = {
  forbidden: 'Цей акаунт не має доступу до Life OS',
  config: 'Доступ не налаштовано: перевірте LIFE_OS_EMAIL і ключі Supabase',
};

export default async function LifeLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const auth = await getLifePageAuth().catch(() => null);
  if (auth) redirect('/life');
  const { error } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-[#DDE4F0] bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-semibold tracking-tight">Life OS</h1>
        <p className="mt-1 text-sm text-[#475569]">Особистий планер задач, фінансів і боргів</p>
        <LifeLoginForm initialError={error ? ERROR_MESSAGES[error] ?? 'Не вдалося увійти' : undefined} />
      </div>
    </main>
  );
}
```

`src/app/life/login/LifeLoginForm.tsx`:
```tsx
'use client';

import { useActionState } from 'react';
import { loginLifeAction, type LoginState } from './actions';

export function LifeLoginForm({ initialError }: { initialError?: string }) {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(loginLifeAction, {
    error: initialError,
  });
  return (
    <form action={formAction} className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          className="mt-1 w-full rounded-xl border border-[#DDE4F0] px-3 py-2.5 text-base outline-none focus:border-[#1338BE] focus:ring-2 focus:ring-[#1338BE]/20"
        />
      </label>
      <label className="block text-sm font-medium">
        Пароль
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="mt-1 w-full rounded-xl border border-[#DDE4F0] px-3 py-2.5 text-base outline-none focus:border-[#1338BE] focus:ring-2 focus:ring-[#1338BE]/20"
        />
      </label>
      {state.error ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center rounded-xl bg-[#1338BE] px-4 py-2.5 text-base font-medium text-white disabled:opacity-60"
      >
        {pending ? 'Входимо…' : 'Увійти'}
      </button>
      <p className="text-xs text-[#64748B]">Реєстрація відсутня: доступ лише для налаштованого акаунта.</p>
    </form>
  );
}
```

- [ ] **Step 4: Створити захищений layout і shell.**

`src/app/life/(app)/layout.tsx`:
```tsx
import { requireLifePageUser } from '@/lib/life/auth';
import { getOrCreateSettings } from '@/lib/life/services/settings';
import { LifeShell } from '@/components/life/LifeShell';

export default async function LifeAppLayout({ children }: { children: React.ReactNode }) {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  return (
    <LifeShell email={user.email ?? ''} timezone={settings.timezone}>
      {children}
    </LifeShell>
  );
}
```

`src/components/life/LifeShell.tsx`:
```tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CircleDollarSign, House, ListTodo, Settings, Wallet } from 'lucide-react';
import { logoutLifeAction } from '@/app/life/actions';

const NAV = [
  { href: '/life', label: 'Сьогодні', icon: House },
  { href: '/life/tasks', label: 'Задачі', icon: ListTodo },
  { href: '/life/finance', label: 'Фінанси', icon: Wallet },
  { href: '/life/debts', label: 'Борги', icon: CircleDollarSign },
];

type Props = { email: string; timezone: string; children: React.ReactNode };

export function LifeShell({ email, timezone, children }: Props) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === '/life' ? pathname === '/life' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#DDE4F0] bg-white px-4 py-6 md:flex">
        <div className="px-2">
          <div className="text-lg font-semibold tracking-tight">Life OS</div>
          <div className="mt-0.5 text-xs text-[#64748B]">Планер · фінанси · борги</div>
        </div>
        <nav className="mt-8 flex flex-1 flex-col gap-1" aria-label="Основна навігація">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  active ? 'bg-[#EEF3FF] text-[#1338BE]' : 'text-[#475569] hover:bg-[#F6F8FC]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 space-y-1 border-t border-[#DDE4F0] pt-4">
          <Link
            href="/life/settings"
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${
              isActive('/life/settings') ? 'bg-[#EEF3FF] text-[#1338BE]' : 'text-[#475569] hover:bg-[#F6F8FC]'
            }`}
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
            Налаштування
          </Link>
          <form action={logoutLifeAction}>
            <button
              type="submit"
              className="w-full rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#475569] hover:bg-[#F6F8FC]"
            >
              Вийти
            </button>
          </form>
          <div className="px-3 pt-2 text-xs text-[#64748B]">
            <div className="truncate" title={email}>{email}</div>
            <div>Часовий пояс: {timezone}</div>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[#DDE4F0] bg-white px-4 py-3 md:hidden">
          <Link href="/life" className="text-base font-semibold">Life OS</Link>
          <Link
            href="/life/settings"
            aria-label="Налаштування"
            className="rounded-lg p-2 text-[#475569] hover:bg-[#F6F8FC]"
          >
            <Settings className="h-5 w-5" aria-hidden="true" />
          </Link>
        </header>
        <main className="flex-1 px-4 py-6 pb-24 md:px-8 md:pb-8">{children}</main>
        <nav
          className="fixed inset-x-0 bottom-0 grid grid-cols-4 border-t border-[#DDE4F0] bg-white md:hidden"
          aria-label="Нижня навігація"
        >
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] font-medium ${
                  active ? 'text-[#1338BE]' : 'text-[#64748B]'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Створити сторінки `/life` (Сьогодні) і заглушки розділів.**

`src/app/life/(app)/page.tsx`:
```tsx
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export default async function LifeTodayPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  const today = dateInTimeZone(settings.timezone);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <p className="text-sm text-[#64748B]">Сьогодні</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight md:text-3xl">{today}</h1>
        <p className="mt-2 text-sm text-[#475569]">Часовий пояс профілю: {settings.timezone}</p>
      </header>
      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-[#DDE4F0] bg-white p-5 md:col-span-2">
          <h2 className="text-base font-semibold">Фундацію готово (M0)</h2>
          <p className="mt-2 text-sm leading-6 text-[#475569]">
            Каркас веб- і Android-застосунку працює. Наступні віхи додадуть сюди задачі (M1), фінанси (M2–M3) та борги (M4).
          </p>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#475569]">
            <span className="rounded-full bg-[#EEF3FF] px-2.5 py-1 text-[#1338BE]">Задачі — M1</span>
            <span className="rounded-full bg-[#EEF3FF] px-2.5 py-1 text-[#1338BE]">Фінанси — M2–M3</span>
            <span className="rounded-full bg-[#EEF3FF] px-2.5 py-1 text-[#1338BE]">Борги — M4</span>
          </div>
        </div>
        <div className="rounded-2xl border border-[#DDE4F0] bg-white p-5">
          <h2 className="text-base font-semibold">Акаунт</h2>
          <p className="mt-2 truncate text-sm text-[#475569]" title={user.email ?? ''}>{user.email}</p>
        </div>
      </section>
    </div>
  );
}
```

`src/app/life/(app)/tasks/page.tsx`:
```tsx
export default function LifeTasksPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-semibold tracking-tight">Задачі</h1>
      <p className="mt-2 text-sm text-[#475569]">
        Проєкти, задачі, підзадачі, тайм-блоки й повторення зʼявляться у віхі M1.
      </p>
    </div>
  );
}
```
`src/app/life/(app)/finance/page.tsx` — те саме з заголовком «Фінанси» і текстом «Рахунки, транзакції, план/факт, аналітика, цілі та майно зʼявляться у віхах M2–M3.»
`src/app/life/(app)/debts/page.tsx` — «Борги» / «Платіжні плани, графіки й стратегії зʼявляться у віхі M4.»

`src/app/life/(app)/settings/page.tsx`:
```tsx
import { requireLifePageUser } from '@/lib/life/auth';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export default async function LifeSettingsPage() {
  const { user, supabase } = await requireLifePageUser();
  const { settings } = await getOrCreateSettings(supabase, user.id);
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Налаштування</h1>
      <dl className="divide-y divide-[#DDE4F0] rounded-2xl border border-[#DDE4F0] bg-white px-5 text-sm">
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Email</dt>
          <dd className="truncate">{user.email}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Часовий пояс</dt>
          <dd>{settings.timezone}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Сьогодні</dt>
          <dd>{dateInTimeZone(settings.timezone)}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-[#64748B]">Тиждень починається</dt>
          <dd>{settings.week_starts_on}</dd>
        </div>
      </dl>
      <p className="text-xs text-[#64748B]">
        Редагування налаштувань, експорт і зміна пароля — поза Фазою 1 (див. спеку).
      </p>
    </div>
  );
}
```

- [ ] **Step 6: PWA — реєстратор, маніфест, service worker, іконки.**

`src/components/life/LifePwaRegister.tsx`:
```tsx
'use client';

import { useEffect } from 'react';

export function LifePwaRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      // The SW script lives at /life/sw.js, so its max allowed scope is /life/ (not /life).
      .register('/life/sw.js', { scope: '/life/' })
      .catch((error) => console.error('[life-pwa] service worker registration failed', error));
  }, []);
  return null;
}
```

`public/life/manifest.webmanifest`:
```json
{
  "name": "Life OS",
  "short_name": "Life OS",
  "description": "Персональний планер задач, фінансів і боргів",
  "lang": "uk",
  "start_url": "/life",
  "scope": "/life",
  "display": "standalone",
  "background_color": "#F6F8FC",
  "theme_color": "#1338BE",
  "icons": [
    { "src": "/life/icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/life/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/life/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

`public/life/sw.js` (кешує лише оболонку/статику; API і RSC-запити не кешуються):
```js
const CACHE = 'life-os-shell-v1';
const SHELL = [
  '/life/manifest.webmanifest',
  '/life/icons/icon-192.png',
  '/life/icons/icon-512.png',
  '/life/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('life-os-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
          return res;
        })
        .catch(async () => (await caches.match(req)) || (await caches.match('/life')) || new Response('Офлайн', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))
    );
    return;
  }

  const isStatic =
    url.pathname.startsWith('/_next/static/') ||
    url.pathname.startsWith('/life/icons/') ||
    url.pathname === '/life/manifest.webmanifest';
  if (!isStatic) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
        return res;
      });
    })
  );
});
```

`scripts/generate-life-icons.mjs`:
```js
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const outDir = 'public/life/icons';
await mkdir(outDir, { recursive: true });

const svg = (rounded) => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#1338BE"/><stop offset="1" stop-color="#0B1D6B"/>
  </linearGradient></defs>
  <rect width="512" height="512" rx="${rounded ? 112 : 0}" fill="url(#g)"/>
  <circle cx="256" cy="256" r="150" fill="none" stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="20"/>
  <path d="M190 150v212h150" fill="none" stroke="#FFFFFF" stroke-width="44" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="352" cy="176" r="24" fill="#8AE234"/>
</svg>`;

const base = Buffer.from(svg(true));
await sharp(base).resize(512, 512).png().toFile(`${outDir}/icon-512.png`);
await sharp(base).resize(192, 192).png().toFile(`${outDir}/icon-192.png`);
await sharp(Buffer.from(svg(false))).png().toFile(`${outDir}/icon-maskable-512.png`);
console.log('Life OS icons generated in', outDir);
```

Виконати: `node scripts/generate-life-icons.mjs` і перевірити, що три PNG створено (`Get-ChildItem public\life\icons`).

- [ ] **Step 7: Оновити `.env.example` і створити `docs/life-os/setup.md`.**

Додати в кінець `.env.example`:
```
# Life OS (single allowed account; missing value = access denied / fail closed)
LIFE_OS_EMAIL=your-email@example.com
```

`docs/life-os/setup.md` (повний зміст):
```markdown
# Life OS — налаштування та запуск (Фаза 1)

## Env
- `LIFE_OS_EMAIL` — єдиний дозволений email (обовʼязково; без нього вхід заборонено).
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` — уже в `.env.local`.
- Продакшен: ті самі змінні + `LIFE_OS_EMAIL` у Vercel (Production). Після зміни env — redeploy.

## Акаунт
- Реєстрації в UI немає. Користувача створюють у Supabase Dashboard → Authentication → Users → Add user
  (email = `LIFE_OS_EMAIL`, пароль, email confirmed), або Admin API `POST /auth/v1/admin/users` із service-role ключем.
- У Supabase Auth → Settings бажано вимкнути публічну реєстрацію (Signups), щоб ніхто не створював зайвих auth-користувачів
  (навіть створений користувач не отримає доступу до даних без allowlist і RLS).

## Міграція БД
- `npx supabase migration list`
- `npx supabase db push`
- Або вставити `supabase/migrations/20261223200000_life_os_foundation.sql` у Supabase Dashboard → SQL Editor.
- Перевірка: `select tablename, rowsecurity from pg_tables where tablename like 'life_%'` — 14 рядків, усі `true`.
- Системні категорії «Погашення боргів» / «Повернення боргів» створюються сервером при першому `getOrCreateSettings`, не міграцією.

## Веб
- Локально: `npm run dev` (webpack) → `http://localhost:3000/life` → редірект на `/life/login`.
- Білд: `npm run build`; тести: `npm test`.
- PWA: `/life/manifest.webmanifest`, `/life/sw.js` (scope `/life`); service worker реєструється лише в production-білді.
  API і RSC-запити не кешуються; офлайн-запис у вебі не підтримується.

## Android
- Проєкт: `apps/life-os`; `local.properties` (не комітити):
  ```
  sdk.dir=C:\\Users\\Vitossik\\AppData\\Local\\Android\\Sdk
  LIFE_OS_URL=https://mobimarket-ua.vercel.app
  ```
- Збірка з `apps/life-os`: `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease`
- Копія APK: `..\..\public\downloads\life-os.apk` (з `app\build\outputs\apk\release\app-release.apk`).
- APK підписано debug-ключем (особистий сайдлоад). Публічний URL: `/downloads/life-os.apk`.
- Кеш читання (DataStore): `today`, `bootstrap`; офлайн показується останній кеш із банером «Офлайн · дані станом на …»; запис офлайн вимкнено.

## Особливості Фази 1
- Тільки UAH, суми в копійках; «сьогодні» визначає сервер у `life_settings.timezone` (дефолт `Europe/Kyiv`).
- Усі фінансові розрахунки — на сервері (TypeScript); Android/веб не дублюють формули.
```

- [ ] **Step 8: Перевірити білд і тести веб-частини.**

```powershell
npm test
npm run build
```
Очікування: тести зелені, `next build` проходить. Якщо `next build` лається на типи/metadata — виправити згідно з гайдами Next 16 у `node_modules/next/dist/docs/`, не глушити помилки.

- [ ] **Step 9: Закомітити веб-частину й PWA.**

```powershell
$paths = @(
  'src/proxy.ts','src/app/life','src/components/life','public/life','scripts/generate-life-icons.mjs',
  '.env.example','docs/life-os/setup.md'
)
git add -- $paths
git commit --only $paths -m "feat(life-os): add web auth, protected shell and PWA"
```

---

## Task 6: Android-проєкт `apps/life-os` — Gradle, маніфест, ресурси

**Files (усі нові, під `apps/life-os/`):**
- `.gitignore`, `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties`, `gradle/libs.versions.toml`
- `gradlew`, `gradlew.bat`, `gradle/wrapper/*` (копія з `apps/android-diagnostics`)
- `app/build.gradle.kts`, `app/proguard-rules.pro`, `app/src/main/AndroidManifest.xml`
- `app/src/main/res/values/{strings.xml,themes.xml}`, `res/drawable/ic_launcher_{background,foreground}.xml`, `res/mipmap-anydpi-v26/ic_launcher{,_round}.xml`
- локально (не комітити): `local.properties`

- [ ] **Step 1: Створити структуру, скопіювати Gradle wrapper і фон іконки.**

```powershell
$root = 'apps\life-os'
New-Item -ItemType Directory -Force "$root\gradle\wrapper","$root\app\src\main\java\com\vvcrm\lifeos","$root\app\src\main\res\values","$root\app\src\main\res\drawable","$root\app\src\main\res\mipmap-anydpi-v26","$root\app\src\test\java\com\vvcrm\lifeos" | Out-Null
Copy-Item apps\android-diagnostics\gradlew, apps\android-diagnostics\gradlew.bat "$root\"
Copy-Item apps\android-diagnostics\gradle\wrapper\* "$root\gradle\wrapper\" -Force
Copy-Item apps\android-diagnostics\app\src\main\res\drawable-anydpi-v26\ic_launcher_background.xml "$root\app\src\main\res\drawable\ic_launcher_background.xml"
```

`apps/life-os/local.properties` (не комітиться; якщо файл уже є — не перезаписувати без потреби):
```properties
sdk.dir=C:/Users/Vitossik/AppData/Local/Android/Sdk
LIFE_OS_URL=https://mobimarket-ua.vercel.app
```

- [ ] **Step 2: Створити `apps/life-os/.gitignore`.**

```gitignore
.gradle/
build/
app/build/
local.properties
*.iml
.idea/
captures/
.cxx/
*.apk
*.aab
```

- [ ] **Step 3: Створити Gradle-конфіги.**

`settings.gradle.kts`:
```kotlin
pluginManagement {
    repositories {
        google {
            content {
                includeGroupByRegex("com\\.android.*")
                includeGroupByRegex("com\\.google.*")
                includeGroupByRegex("androidx.*")
            }
        }
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "LifeOS"
include(":app")
```

`build.gradle.kts`:
```kotlin
plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.kotlin.android) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.kotlin.serialization) apply false
}
```

`gradle.properties`:
```properties
org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
```

`gradle/libs.versions.toml`:
```toml
[versions]
agp = "8.7.2"
kotlin = "2.0.21"
coreKtx = "1.15.0"
lifecycle = "2.8.7"
activityCompose = "1.9.3"
composeBom = "2024.10.01"
navigationCompose = "2.8.4"
kotlinxSerialization = "1.7.3"
datastore = "1.1.1"
junit = "4.13.2"

[libraries]
androidx-core-ktx = { group = "androidx.core", name = "core-ktx", version.ref = "coreKtx" }
androidx-lifecycle-runtime-ktx = { group = "androidx.lifecycle", name = "lifecycle-runtime-ktx", version.ref = "lifecycle" }
androidx-lifecycle-runtime-compose = { group = "androidx.lifecycle", name = "lifecycle-runtime-compose", version.ref = "lifecycle" }
androidx-lifecycle-viewmodel-compose = { group = "androidx.lifecycle", name = "lifecycle-viewmodel-compose", version.ref = "lifecycle" }
androidx-activity-compose = { group = "androidx.activity", name = "activity-compose", version.ref = "activityCompose" }
androidx-compose-bom = { group = "androidx.compose", name = "compose-bom", version.ref = "composeBom" }
androidx-ui = { group = "androidx.compose.ui", name = "ui" }
androidx-ui-graphics = { group = "androidx.compose.ui", name = "ui-graphics" }
androidx-ui-tooling-preview = { group = "androidx.compose.ui", name = "ui-tooling-preview" }
androidx-material3 = { group = "androidx.compose.material3", name = "material3" }
androidx-material-icons-extended = { group = "androidx.compose.material", name = "material-icons-extended" }
androidx-navigation-compose = { group = "androidx.navigation", name = "navigation-compose", version.ref = "navigationCompose" }
kotlinx-serialization-json = { group = "org.jetbrains.kotlinx", name = "kotlinx-serialization-json", version.ref = "kotlinxSerialization" }
androidx-datastore-preferences = { group = "androidx.datastore", name = "datastore-preferences", version.ref = "datastore" }
junit = { group = "junit", name = "junit", version.ref = "junit" }

[plugins]
android-application = { id = "com.android.application", version.ref = "agp" }
kotlin-android = { id = "org.jetbrains.kotlin.android", version.ref = "kotlin" }
kotlin-compose = { id = "org.jetbrains.kotlin.plugin.compose", version.ref = "kotlin" }
kotlin-serialization = { id = "org.jetbrains.kotlin.plugin.serialization", version.ref = "kotlin" }
```

`app/build.gradle.kts`:
```kotlin
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
}

val localProps = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}
val defaultLifeUrl = localProps.getProperty("LIFE_OS_URL")
    ?: localProps.getProperty("CRM_SERVER_URL")
    ?: "https://mobimarket-ua.vercel.app"

android {
    namespace = "com.vvcrm.lifeos"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.vvcrm.lifeos"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "DEFAULT_LIFE_URL", "\"$defaultLifeUrl\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            signingConfig = signingConfigs.getByName("debug")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.androidx.datastore.preferences)
    testImplementation(libs.junit)
}
```

`app/proguard-rules.pro`:
```proguard
# R8 / ProGuard rules for Life OS
-keepattributes Signature, InnerClasses, EnclosingMethod
-keepattributes RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations

-keepclassmembers class kotlinx.serialization.json.** { *** Companion; }
-keepclasseswithmembers class * {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.vvcrm.lifeos.data.**$$serializer { *; }
-keep class com.vvcrm.lifeos.data.** { *; }
```

- [ ] **Step 4: Створити маніфест і ресурси.**

`app/src/main/AndroidManifest.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="false"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.LifeOS"
        android:usesCleartextTraffic="false">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:launchMode="singleTop"
            android:screenOrientation="portrait"
            android:theme="@style/Theme.LifeOS">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>

</manifest>
```

`app/src/main/res/values/strings.xml`:
```xml
<resources>
    <string name="app_name">Life OS</string>
</resources>
```

`app/src/main/res/values/themes.xml`:
```xml
<resources>
    <style name="Theme.LifeOS" parent="android:Theme.Material.NoActionBar" />
</resources>
```

`app/src/main/res/drawable/ic_launcher_foreground.xml`:
```xml
<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:pathData="M40,32 L40,76 L70,76"
        android:fillColor="#00000000"
        android:strokeColor="#FFFFFFFF"
        android:strokeWidth="9"
        android:strokeLineCap="round"
        android:strokeLineJoin="round" />
    <path
        android:pathData="M70,32 m-6,0 a6,6 0 1,0 12,0 a6,6 0 1,0 -12,0"
        android:fillColor="#FF8AE234" />
</vector>
```

`app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` (і такий самий `ic_launcher_round.xml`):
```xml
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
```

- [ ] **Step 5: Перевірити Gradle wrapper і закомітити каркас.**

```powershell
cd apps\life-os
.\gradlew.bat --version
cd ..\..
git check-ignore -v apps/life-os/local.properties
```
Очікування: Gradle 9.7.1, JVM 17; `local.properties` ігнорується. Далі:
```powershell
git add -- apps/life-os/.gitignore apps/life-os/settings.gradle.kts apps/life-os/build.gradle.kts apps/life-os/gradle.properties apps/life-os/gradle/libs.versions.toml apps/life-os/gradlew apps/life-os/gradlew.bat apps/life-os/gradle/wrapper apps/life-os/app/build.gradle.kts apps/life-os/app/proguard-rules.pro apps/life-os/app/src/main/AndroidManifest.xml apps/life-os/app/src/main/res
git commit --only apps/life-os -m "feat(life-os): scaffold Android project apps/life-os"
```

---

## Task 7: Android — data-шар (моделі, DataStore, гроші, HTTP-клієнт) + тести

**Files (під `apps/life-os/app/src/`):**
- Create: `main/java/com/vvcrm/lifeos/data/LifeModels.kt`, `main/java/com/vvcrm/lifeos/data/LifeStorage.kt`, `main/java/com/vvcrm/lifeos/util/Money.kt`, `main/java/com/vvcrm/lifeos/network/LifeApiClient.kt`
- Create tests: `test/java/com/vvcrm/lifeos/util/MoneyTest.kt`, `test/java/com/vvcrm/lifeos/data/LifeModelsTest.kt`

- [ ] **Step 1: Написати JUnit-тести (спершу — що падають через відсутність класів).**

`app/src/test/java/com/vvcrm/lifeos/util/MoneyTest.kt`:
```kotlin
package com.vvcrm.lifeos.util

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class MoneyTest {
    @Serializable
    data class ParseCase(val input: String, val minor: Long? = null)

    @Serializable
    data class FormatCase(val minor: Long, val formatted: String)

    @Serializable
    data class MoneyCases(val parse: List<ParseCase>, val format: List<FormatCase>)

    private val cases: MoneyCases by lazy {
        val candidates = listOf(
            File("../../../tests/fixtures/life-os/money-cases.json"),
            File("../../tests/fixtures/life-os/money-cases.json"),
            File("tests/fixtures/life-os/money-cases.json"),
        )
        val file = candidates.first { it.exists() }
        Json { ignoreUnknownKeys = true }.decodeFromString<MoneyCases>(file.readText())
    }

    @Test
    fun `parses money strings from shared fixture`() {
        for (case in cases.parse) {
            assertEquals("input=${case.input}", case.minor, Money.parseToMinor(case.input))
        }
    }

    @Test
    fun `formats minor amounts from shared fixture`() {
        for (case in cases.format) {
            assertEquals(case.minor.toString(), case.formatted, Money.formatMinor(case.minor))
        }
    }
}
```

`app/src/test/java/com/vvcrm/lifeos/data/LifeModelsTest.kt`:
```kotlin
package com.vvcrm.lifeos.data

import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Test

class LifeModelsTest {
    private val json = Json { ignoreUnknownKeys = true; explicitNulls = false }

    @Test
    fun `parses login session payload with snake case keys`() {
        val raw = """{"data":{"access_token":"a","refresh_token":"r","expires_at":1234567890,"email":"me@example.com"}}"""
        val session = json.decodeFromString<DataEnvelope<LifeSession>>(raw).data
        assertEquals("a", session.accessToken)
        assertEquals("r", session.refreshToken)
        assertEquals(1234567890L, session.expiresAtSeconds)
        assertEquals("me@example.com", session.email)
    }

    @Test
    fun `parses today and bootstrap payloads with defaults`() {
        val today = json.decodeFromString<DataEnvelope<LifeTodayResponse>>(
            """{"data":{"date":"2026-12-23","tasks_due":[],"finance_summary":null}}"""
        ).data
        assertEquals("2026-12-23", today.date)
        assertEquals(0, today.tasksDue.size)

        val bootstrap = json.decodeFromString<DataEnvelope<LifeBootstrapResponse>>(
            """{"data":{"settings":{"timezone":"Europe/Kyiv","week_starts_on":1,"today":"2026-12-23"},"accounts":[],"categories":[],"projects":[]}}"""
        ).data
        assertEquals("Europe/Kyiv", bootstrap.settings.timezone)
        assertEquals(1, bootstrap.settings.weekStartsOn)
    }

    @Test
    fun `parses api error envelope`() {
        val raw = """{"error":{"code":"FORBIDDEN_EMAIL","message":"Немає доступу"}}"""
        val error = json.decodeFromString<ApiErrorEnvelope>(raw).error
        assertEquals("FORBIDDEN_EMAIL", error.code)
        assertEquals("Немає доступу", error.message)
    }
}
```

- [ ] **Step 2: Реалізувати `data/LifeModels.kt`.**

```kotlin
package com.vvcrm.lifeos.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class LifeSession(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String,
    @SerialName("expires_at") val expiresAtSeconds: Long,
    val email: String = "",
)

@Serializable
data class DataEnvelope<T>(val data: T)

@Serializable
data class ApiErrorEnvelope(val error: ApiErrorBody)

@Serializable
data class ApiErrorBody(
    val code: String = "INTERNAL",
    val message: String = "Помилка сервера",
)

@Serializable
data class LifeSettings(
    val timezone: String = "Europe/Kyiv",
    @SerialName("week_starts_on") val weekStartsOn: Int = 1,
    val today: String = "",
)

@Serializable
data class LifeBootstrapResponse(
    val settings: LifeSettings,
    val accounts: List<JsonElement> = emptyList(),
    val categories: List<JsonElement> = emptyList(),
    val projects: List<JsonElement> = emptyList(),
    @SerialName("system_categories") val systemCategories: JsonElement? = null,
)

@Serializable
data class LifeTodayResponse(
    val date: String,
    @SerialName("tasks_due") val tasksDue: List<JsonElement> = emptyList(),
    @SerialName("tasks_overdue") val tasksOverdue: List<JsonElement> = emptyList(),
    @SerialName("tasks_no_date") val tasksNoDate: List<JsonElement> = emptyList(),
    @SerialName("time_blocks") val timeBlocks: List<JsonElement> = emptyList(),
    @SerialName("finance_summary") val financeSummary: JsonElement? = null,
    @SerialName("recurring_due") val recurringDue: List<JsonElement> = emptyList(),
    @SerialName("debts_upcoming") val debtsUpcoming: List<JsonElement> = emptyList(),
    @SerialName("net_worth_summary") val netWorthSummary: JsonElement? = null,
)
```

- [ ] **Step 3: Реалізувати `data/LifeStorage.kt` (DataStore `life_os_prefs`).**

```kotlin
package com.vvcrm.lifeos.data

import android.content.Context
import androidx.datastore.core.CorruptionException
import androidx.datastore.core.handlers.ReplaceFileCorruptionHandler
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.emptyPreferences
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json

private val Context.lifeDataStore by preferencesDataStore(
    name = "life_os_prefs",
    corruptionHandler = ReplaceFileCorruptionHandler<Preferences> { _: CorruptionException -> emptyPreferences() }
)

data class CachedJson(val raw: String, val cachedAtMillis: Long)

class LifeStorage(private val context: Context) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    private object Keys {
        val SESSION = stringPreferencesKey("session_json")
        val TODAY = stringPreferencesKey("cached_today_json")
        val TODAY_AT = longPreferencesKey("cached_today_at")
        val BOOTSTRAP = stringPreferencesKey("cached_bootstrap_json")
        val BOOTSTRAP_AT = longPreferencesKey("cached_bootstrap_at")
    }

    suspend fun loadSession(): LifeSession? {
        val prefs = context.lifeDataStore.data.first()
        val raw = prefs[Keys.SESSION] ?: return null
        return runCatching { json.decodeFromString<LifeSession>(raw) }.getOrNull()
    }

    suspend fun saveSession(session: LifeSession) {
        context.lifeDataStore.edit { prefs -> prefs[Keys.SESSION] = json.encodeToString(session) }
    }

    suspend fun clearSession() {
        context.lifeDataStore.edit { prefs -> prefs.remove(Keys.SESSION) }
    }

    suspend fun saveToday(raw: String) {
        context.lifeDataStore.edit { prefs ->
            prefs[Keys.TODAY] = raw
            prefs[Keys.TODAY_AT] = System.currentTimeMillis()
        }
    }

    suspend fun loadToday(): CachedJson? {
        val prefs = context.lifeDataStore.data.first()
        val raw = prefs[Keys.TODAY] ?: return null
        return CachedJson(raw, prefs[Keys.TODAY_AT] ?: 0L)
    }

    suspend fun saveBootstrap(raw: String) {
        context.lifeDataStore.edit { prefs ->
            prefs[Keys.BOOTSTRAP] = raw
            prefs[Keys.BOOTSTRAP_AT] = System.currentTimeMillis()
        }
    }

    suspend fun loadBootstrap(): CachedJson? {
        val prefs = context.lifeDataStore.data.first()
        val raw = prefs[Keys.BOOTSTRAP] ?: return null
        return CachedJson(raw, prefs[Keys.BOOTSTRAP_AT] ?: 0L)
    }

    suspend fun clearCache() {
        context.lifeDataStore.edit { prefs ->
            prefs.remove(Keys.TODAY)
            prefs.remove(Keys.TODAY_AT)
            prefs.remove(Keys.BOOTSTRAP)
            prefs.remove(Keys.BOOTSTRAP_AT)
        }
    }
}
```

- [ ] **Step 4: Реалізувати `util/Money.kt` (дзеркало TS-правил).**

```kotlin
package com.vvcrm.lifeos.util

object Money {
    private val groupSeparators = Regex("[\\s\\u00A0\\u202F]")
    private val moneyInput = Regex("^\\d+(?:[.,]\\d{1,2})?$")

    fun parseToMinor(raw: String): Long? {
        val cleaned = raw.trim().replace(groupSeparators, "")
        if (!moneyInput.matches(cleaned)) return null
        val parts = cleaned.split('.', ',')
        val whole = parts[0].toLongOrNull() ?: return null
        if (whole > Long.MAX_VALUE / 100) return null
        val frac = parts.getOrElse(1) { "" }.padEnd(2, '0')
        val fracValue = frac.toLongOrNull() ?: return null
        return whole * 100 + fracValue
    }

    fun formatMinor(minor: Long): String {
        val negative = minor < 0
        val abs = if (negative) -minor else minor
        val whole = abs / 100
        val frac = (abs % 100).toString().padStart(2, '0')
        val grouped = whole.toString().reversed().chunked(3).joinToString(" ").reversed()
        return "${if (negative) "-" else ""}$grouped,$frac ₴"
    }
}
```

- [ ] **Step 5: Реалізувати `network/LifeApiClient.kt`.**

```kotlin
package com.vvcrm.lifeos.network

import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.data.ApiErrorEnvelope
import com.vvcrm.lifeos.data.DataEnvelope
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeTodayResponse
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

sealed class ApiResult<out T> {
    data class Success<T>(val value: T) : ApiResult<T>()
    data class Error(val code: String, val message: String, val httpStatus: Int = 0) : ApiResult<Nothing>() {
        val isNetwork: Boolean get() = httpStatus == 0
    }
}

class LifeApiClient(
    private val baseUrl: String = BuildConfig.DEFAULT_LIFE_URL,
) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    suspend fun login(email: String, password: String): ApiResult<LifeSession> =
        requestJson("POST", "/api/life/auth/login", json.encodeToString(mapOf("email" to email, "password" to password)), null)

    suspend fun refresh(refreshToken: String): ApiResult<LifeSession> =
        requestJson("POST", "/api/life/auth/refresh", json.encodeToString(mapOf("refresh_token" to refreshToken)), null)

    suspend fun logout(accessToken: String, refreshToken: String): ApiResult<Unit> =
        when (val result = requestRaw("POST", "/api/life/auth/logout", json.encodeToString(mapOf("refresh_token" to refreshToken)), accessToken)) {
            is ApiResult.Success -> ApiResult.Success(Unit)
            is ApiResult.Error -> result
        }

    suspend fun fetchBootstrap(accessToken: String): ApiResult<Pair<LifeBootstrapResponse, String>> =
        fetchWithRaw("/api/life/bootstrap", accessToken)

    suspend fun fetchToday(accessToken: String): ApiResult<Pair<LifeTodayResponse, String>> =
        fetchWithRaw("/api/life/today", accessToken)

    private suspend inline fun <reified T> requestJson(
        method: String,
        path: String,
        body: String?,
        accessToken: String?,
    ): ApiResult<T> = when (val raw = requestRaw(method, path, body, accessToken)) {
        is ApiResult.Success -> decode<T>(raw.value)
        is ApiResult.Error -> raw
    }

    private suspend inline fun <reified T> fetchWithRaw(path: String, accessToken: String): ApiResult<Pair<T, String>> =
        when (val raw = requestRaw("GET", path, null, accessToken)) {
            is ApiResult.Success -> when (val decoded = decode<T>(raw.value)) {
                is ApiResult.Success -> ApiResult.Success(decoded.value to raw.value)
                is ApiResult.Error -> decoded
            }
            is ApiResult.Error -> raw
        }

    private inline fun <reified T> decode(raw: String): ApiResult<T> =
        runCatching { json.decodeFromString<DataEnvelope<T>>(raw).data }
            .fold(
                onSuccess = { ApiResult.Success(it) },
                onFailure = { ApiResult.Error("BAD_RESPONSE", "Некоректна відповідь сервера", 0) },
            )

    private suspend fun requestRaw(
        method: String,
        path: String,
        body: String?,
        accessToken: String?,
    ): ApiResult<String> = withContext(Dispatchers.IO) {
        var conn: HttpURLConnection? = null
        try {
            val url = URL(baseUrl.trimEnd('/') + path)
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 12_000
                readTimeout = 15_000
                setRequestProperty("Accept", "application/json")
                if (accessToken != null) setRequestProperty("Authorization", "Bearer $accessToken")
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
            }
            if (body != null) {
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() }.orEmpty()
            if (code in 200..299) {
                ApiResult.Success(text)
            } else {
                val parsed = runCatching { json.decodeFromString<ApiErrorEnvelope>(text).error }.getOrNull()
                ApiResult.Error(
                    code = parsed?.code ?: "HTTP_$code",
                    message = parsed?.message ?: "Помилка сервера ($code)",
                    httpStatus = code,
                )
            }
        } catch (e: Exception) {
            ApiResult.Error("NETWORK", "Немає зв'язку з сервером", 0)
        } finally {
            conn?.disconnect()
        }
    }
}
```

- [ ] **Step 6: Запустити JUnit-тести (з `apps/life-os`).**

```powershell
.\gradlew.bat :app:testDebugUnitTest
```
Очікування: `BUILD SUCCESSFUL`, обидва тест-класи зелені (MoneyTest читає спільну фікстуру з `tests/fixtures/life-os/money-cases.json`). Якщо проблеми з шляхом до фікстури — перевірити `user.dir` тесту й додати відповідний relative-кандидат у `MoneyTest`, не копіюючи фікстуру.

---

## Task 8: Android — ViewModel, тема, екрани, збірка APK

**Files:**
- Create: `main/java/com/vvcrm/lifeos/MainActivity.kt`, `LifeViewModel.kt`, `ui/theme/Theme.kt`, `ui/LifeOsApp.kt`, `ui/LoginScreen.kt`, `ui/TodayScreen.kt`, `ui/SettingsScreen.kt`
- Artifact: `public/downloads/life-os.apk`

- [ ] **Step 1: Створити `MainActivity.kt`.**

```kotlin
package com.vvcrm.lifeos

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import com.vvcrm.lifeos.ui.LifeOsApp
import com.vvcrm.lifeos.ui.theme.LifeOsTheme

class MainActivity : ComponentActivity() {
    private val viewModel: LifeViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            LifeOsTheme {
                val state by viewModel.state.collectAsState()
                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission()
                ) { }
                LaunchedEffect(state.session?.email) {
                    if (state.session != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                        ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) !=
                        PackageManager.PERMISSION_GRANTED
                    ) {
                        permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }
                LifeOsApp(state = state, viewModel = viewModel)
            }
        }
    }
}
```

- [ ] **Step 2: Створити `LifeViewModel.kt` (сесія, авто-refresh за 60 с, 401 → один refresh, кеш, офлайн).**

```kotlin
package com.vvcrm.lifeos

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.data.LifeTodayResponse
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json

data class LifeUiState(
    val bootstrapping: Boolean = true,
    val session: LifeSession? = null,
    val email: String = "",
    val today: LifeTodayResponse? = null,
    val bootstrap: LifeBootstrapResponse? = null,
    val cachedAtMillis: Long? = null,
    val offline: Boolean = false,
    val loading: Boolean = false,
    val error: String? = null,
)

class LifeViewModel(application: Application) : AndroidViewModel(application) {
    private val storage = LifeStorage(application)
    private val api = LifeApiClient()
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    private val _state = MutableStateFlow(LifeUiState())
    val state: StateFlow<LifeUiState> = _state.asStateFlow()

    init {
        restore()
    }

    private fun restore() {
        viewModelScope.launch {
            val session = storage.loadSession()
            if (session == null) {
                _state.value = LifeUiState(bootstrapping = false)
                return@launch
            }
            val cachedToday = storage.loadToday()
            val cachedBootstrap = storage.loadBootstrap()
            val today = cachedToday?.let { runCatching { json.decodeFromString<LifeTodayResponse>(it.raw) }.getOrNull() }
            val bootstrap = cachedBootstrap?.let { runCatching { json.decodeFromString<LifeBootstrapResponse>(it.raw) }.getOrNull() }
            val cachedAt = maxOf(cachedToday?.cachedAtMillis ?: 0L, cachedBootstrap?.cachedAtMillis ?: 0L).takeIf { it > 0L }
            _state.value = LifeUiState(
                bootstrapping = false,
                session = session,
                email = session.email,
                today = today,
                bootstrap = bootstrap,
                cachedAtMillis = cachedAt,
                offline = today != null || bootstrap != null,
            )
            refreshData()
        }
    }

    fun login(email: String, password: String) {
        if (email.isBlank() || password.isBlank()) {
            _state.value = _state.value.copy(error = "Вкажіть email і пароль")
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            when (val result = api.login(email.trim(), password)) {
                is ApiResult.Success -> {
                    storage.saveSession(result.value)
                    _state.value = _state.value.copy(
                        session = result.value,
                        email = result.value.email,
                        loading = false,
                        error = null,
                        offline = false,
                    )
                    refreshData()
                }
                is ApiResult.Error -> {
                    _state.value = _state.value.copy(loading = false, error = result.message)
                }
            }
        }
    }

    fun refreshData() {
        viewModelScope.launch {
            val current = _state.value
            val initialSession = current.session ?: return@launch
            if (current.loading) return@launch
            _state.value = current.copy(loading = true, error = null)

            var session = ensureFreshSession(initialSession) ?: return@launch
            var todayResult = api.fetchToday(session.accessToken)
            if (todayResult is ApiResult.Error && todayResult.httpStatus == 401) {
                session = refreshSession(session) ?: return@launch
                todayResult = api.fetchToday(session.accessToken)
            }

            when (val finalToday = todayResult) {
                is ApiResult.Error -> {
                    if (finalToday.httpStatus == 401) {
                        signOutLocally("Сесія завершилася, увійдіть ще раз")
                    } else {
                        handleFetchError(finalToday)
                    }
                }
                is ApiResult.Success -> {
                    storage.saveToday(finalToday.value.second)
                    var bootstrapResult = api.fetchBootstrap(session.accessToken)
                    if (bootstrapResult is ApiResult.Error && bootstrapResult.httpStatus == 401) {
                        session = refreshSession(session) ?: return@launch
                        bootstrapResult = api.fetchBootstrap(session.accessToken)
                    }
                    when (val finalBootstrap = bootstrapResult) {
                        is ApiResult.Error -> {
                            if (finalBootstrap.httpStatus == 401) {
                                signOutLocally("Сесія завершилася, увійдіть ще раз")
                            } else {
                                handleFetchError(finalBootstrap)
                            }
                        }
                        is ApiResult.Success -> {
                            storage.saveBootstrap(finalBootstrap.value.second)
                            _state.value = _state.value.copy(
                                today = finalToday.value.first,
                                bootstrap = finalBootstrap.value.first,
                                cachedAtMillis = System.currentTimeMillis(),
                                offline = false,
                                loading = false,
                                error = null,
                                session = session,
                                email = session.email,
                            )
                        }
                    }
                }
            }
        }
    }

    private suspend fun ensureFreshSession(session: LifeSession): LifeSession? {
        val nowSeconds = System.currentTimeMillis() / 1000
        if (session.expiresAtSeconds - nowSeconds > 60) return session
        return refreshSession(session)
    }

    private suspend fun refreshSession(session: LifeSession): LifeSession? =
        when (val result = api.refresh(session.refreshToken)) {
            is ApiResult.Success -> {
                val updated = result.value.copy(email = result.value.email.ifBlank { session.email })
                storage.saveSession(updated)
                _state.value = _state.value.copy(session = updated, email = updated.email)
                updated
            }
            is ApiResult.Error -> {
                if (result.isNetwork) {
                    _state.value = _state.value.copy(loading = false, offline = true)
                } else {
                    signOutLocally("Сесія завершилася, увійдіть ще раз")
                }
                null
            }
        }

    private fun handleFetchError(error: ApiResult.Error) {
        if (error.isNetwork) {
            _state.value = _state.value.copy(loading = false, offline = true, error = null)
        } else {
            _state.value = _state.value.copy(loading = false, offline = false, error = error.message)
        }
    }

    fun logout() {
        viewModelScope.launch {
            val session = _state.value.session
            if (session != null) {
                api.logout(session.accessToken, session.refreshToken)
            }
            storage.clearSession()
            storage.clearCache()
            _state.value = LifeUiState(bootstrapping = false)
        }
    }

    private suspend fun signOutLocally(message: String) {
        storage.clearSession()
        storage.clearCache()
        _state.value = LifeUiState(bootstrapping = false, error = message)
    }
}
```

- [ ] **Step 3: Створити `ui/theme/Theme.kt`.**

```kotlin
package com.vvcrm.lifeos.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

private val LightColors = lightColorScheme(
    primary = Color(0xFF1338BE),
    onPrimary = Color.White,
    secondary = Color(0xFF0B5FFF),
    background = Color(0xFFF6F8FC),
    surface = Color.White,
    onBackground = Color(0xFF0B1220),
    onSurface = Color(0xFF0B1220),
    onSurfaceVariant = Color(0xFF475569),
    error = Color(0xFFB42318),
    tertiaryContainer = Color(0xFFFFF3CD),
    onTertiaryContainer = Color(0xFF5C4400),
)

private val DarkColors = darkColorScheme(
    primary = Color(0xFF8AA4FF),
    onPrimary = Color(0xFF071238),
    secondary = Color(0xFF7DB0FF),
    background = Color(0xFF0B1220),
    surface = Color(0xFF121B2E),
    onBackground = Color(0xFFE6ECF7),
    onSurface = Color(0xFFE6ECF7),
    onSurfaceVariant = Color(0xFFAFC0DA),
    error = Color(0xFFFF8A80),
    tertiaryContainer = Color(0xFF3A2F00),
    onTertiaryContainer = Color(0xFFFFE08A),
)

@Composable
fun LifeOsTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        content = content,
    )
}
```

---

- [ ] **Step 4: Створити `ui/LifeOsApp.kt` (навігація + заглушки).**

```kotlin
package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel

private data class BottomItem(val route: String, val label: String, val icon: ImageVector)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LifeOsApp(state: LifeUiState, viewModel: LifeViewModel) {
    if (state.bootstrapping) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }
    if (state.session == null) {
        LoginScreen(state = state, onLogin = viewModel::login)
        return
    }

    val navController = rememberNavController()
    val items = listOf(
        BottomItem("today", "Сьогодні", Icons.Outlined.Today),
        BottomItem("tasks", "Задачі", Icons.Outlined.CheckCircle),
        BottomItem("finance", "Фінанси", Icons.Outlined.AccountBalanceWallet),
        BottomItem("debts", "Борги", Icons.Outlined.CreditCard),
    )
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: "today"
    val titles = mapOf(
        "today" to "Сьогодні",
        "tasks" to "Задачі",
        "finance" to "Фінанси",
        "debts" to "Борги",
        "settings" to "Налаштування",
    )

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(titles[currentRoute] ?: "Life OS") },
                actions = {
                    IconButton(onClick = { navController.navigate("settings") { launchSingleTop = true } }) {
                        Icon(Icons.Outlined.Settings, contentDescription = "Налаштування")
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                items.forEach { item ->
                    NavigationBarItem(
                        selected = currentRoute == item.route,
                        onClick = {
                            navController.navigate(item.route) {
                                popUpTo("today") { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(item.icon, contentDescription = item.label) },
                        label = { Text(item.label) },
                    )
                }
            }
        },
    ) { padding ->
        Box(modifier = Modifier.padding(padding).fillMaxSize()) {
            NavHost(navController = navController, startDestination = "today") {
                composable("today") { TodayScreen(state = state, onRetry = viewModel::refreshData) }
                composable("tasks") {
                    PlaceholderScreen("Задачі", "Проєкти, задачі, підзадачі й тайм-блоки зʼявляться у віхі M1.")
                }
                composable("finance") {
                    PlaceholderScreen("Фінанси", "Рахунки, транзакції, план/факт і аналітика зʼявляться у віхах M2–M3.")
                }
                composable("debts") {
                    PlaceholderScreen("Борги", "Платіжні плани, графіки й стратегії зʼявляться у віхі M4.")
                }
                composable("settings") { SettingsScreen(state = state, onLogout = viewModel::logout) }
            }
        }
    }
}

@Composable
private fun PlaceholderScreen(title: String, description: String) {
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, style = MaterialTheme.typography.headlineSmall)
        Text(
            description,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 8.dp),
        )
    }
}
```

- [ ] **Step 5: Створити `ui/LoginScreen.kt`.**

```kotlin
package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState

@Composable
fun LoginScreen(state: LifeUiState, onLogin: (String, String) -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .safeDrawingPadding()
            .padding(horizontal = 24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("Life OS", style = MaterialTheme.typography.headlineLarge)
        Text(
            "Особистий планер задач, фінансів і боргів",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 4.dp),
        )
        Spacer(Modifier.height(24.dp))
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email") },
            singleLine = true,
            enabled = !state.loading,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(12.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Пароль") },
            singleLine = true,
            enabled = !state.loading,
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            modifier = Modifier.fillMaxWidth(),
        )
        val error = state.error
        if (error != null) {
            Text(
                text = error,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.padding(top = 12.dp).fillMaxWidth(),
            )
        }
        Spacer(Modifier.height(16.dp))
        Button(
            onClick = { onLogin(email, password) },
            enabled = !state.loading && email.isNotBlank() && password.isNotBlank(),
            modifier = Modifier.fillMaxWidth().height(52.dp),
        ) {
            if (state.loading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(22.dp),
                    strokeWidth = 2.dp,
                    color = MaterialTheme.colorScheme.onPrimary,
                )
            } else {
                Text("Увійти")
            }
        }
        Text(
            "Реєстрація відсутня: доступ лише для налаштованого акаунта.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 16.dp),
        )
    }
}
```

- [ ] **Step 6: Створити `ui/TodayScreen.kt` і `ui/SettingsScreen.kt`.**

`ui/TodayScreen.kt`:
```kotlin
package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Composable
fun TodayScreen(state: LifeUiState, onRetry: () -> Unit) {
    val error = state.error
    val bootstrap = state.bootstrap
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (state.offline) {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(
                        "Офлайн · дані станом на ${formatCacheTime(state.cachedAtMillis)}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onTertiaryContainer,
                    )
                    Text(
                        "Створення й редагування недоступні без мережі.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onTertiaryContainer,
                    )
                }
            }
        }
        if (error != null) {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    error,
                    color = MaterialTheme.colorScheme.onErrorContainer,
                    modifier = Modifier.padding(12.dp),
                )
            }
        }
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("Сьогодні", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    text = state.today?.date ?: bootstrap?.settings?.today ?: "—",
                    style = MaterialTheme.typography.headlineMedium,
                    modifier = Modifier.padding(top = 4.dp),
                )
                Text(
                    text = "Часовий пояс: ${bootstrap?.settings?.timezone ?: "—"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 4.dp),
                )
            }
        }
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text("Фундацію готово (M0)", style = MaterialTheme.typography.titleMedium)
                Text(
                    "Каркас працює. Задачі зʼявляться у M1, фінанси — у M2–M3, борги — у M4.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 6.dp),
                )
            }
        }
        if (bootstrap != null) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    "Категорій у bootstrap: ${bootstrap.categories.size}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (state.loading) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center) {
                CircularProgressIndicator()
            }
        } else if (state.offline || error != null) {
            Button(onClick = onRetry, modifier = Modifier.fillMaxWidth()) {
                Text("Оновити")
            }
        }
    }
}

internal fun formatCacheTime(millis: Long?): String {
    if (millis == null || millis <= 0L) return "—"
    val formatter = DateTimeFormatter.ofPattern("dd.MM HH:mm")
    return Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).format(formatter)
}
```

`ui/SettingsScreen.kt`:
```kotlin
package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.LifeUiState
import java.util.TimeZone

@Composable
fun SettingsScreen(state: LifeUiState, onLogout: () -> Unit) {
    val deviceZone = TimeZone.getDefault().id
    val profileZone = state.bootstrap?.settings?.timezone
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Акаунт", style = MaterialTheme.typography.titleMedium)
                Text(state.email.ifBlank { "—" }, style = MaterialTheme.typography.bodyMedium)
                Text(
                    "Сервер: ${BuildConfig.DEFAULT_LIFE_URL}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "Версія: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "Кеш оновлено: ${formatCacheTime(state.cachedAtMillis)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "Часовий пояс профілю: ${profileZone ?: "—"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (profileZone != null && profileZone != deviceZone) {
                    Text(
                        "Часовий пояс пристрою ($deviceZone) відрізняється від профілю ($profileZone). Нагадування плануватимуться за часом пристрою.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        }
        Button(onClick = onLogout, modifier = Modifier.fillMaxWidth()) {
            Text("Вийти")
        }
    }
}
```

- [ ] **Step 7: Зібрати Android (тести + release APK).**

```powershell
cd apps\life-os
.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease
cd ..\..
```
Очікування: `BUILD SUCCESSFUL`; тести `MoneyTest` і `LifeModelsTest` зелені; APK `apps/life-os/app/build/outputs/apk/release/app-release.apk` створено. Якщо R8/ProGuard ламає серіалізацію — доправити `proguard-rules.pro`, не вимикаючи minify.

- [ ] **Step 8: Скопіювати APK у `public/downloads/life-os.apk` і зафіксувати sha256.**

```powershell
Copy-Item apps\life-os\app\build\outputs\apk\release\app-release.apk public\downloads\life-os.apk -Force
Get-Item public\downloads\life-os.apk | Select-Object FullName,Length
(Get-FileHash public\downloads\life-os.apk -Algorithm SHA256).Hash.ToLower()
git check-ignore -v public/downloads/life-os.apk
```
Якщо `git check-ignore` щось виводить — додати APK через `git add -f` (як наявні APK у `public/downloads/`). Значення sha256 зберегти для QA-звіту (Task 9).

- [ ] **Step 9: Закомітити Android-код і APK.**

```powershell
git add -- apps/life-os public/downloads/life-os.apk
git commit --only apps/life-os public/downloads/life-os.apk -m "feat(life-os): implement Android foundation with login, cache and navigation"
```

---

## Task 9: QA-сесія M0, деплой (за наявності доступу), звіт

**Files:**
- Create: `docs/life-os/qa/2026-12-23-m0-qa.md`

**Скіл:** застосувати `life-os-qa` (Task 1) і шаблон із нього. Не вигадувати результати перевірок, до яких немає доступу.

- [ ] **Step 1: Перевірити доступи й передумови (без друку секретів).**

```powershell
git status --short
Test-Path .env.local
if (Test-Path .env.local) { Select-String -Path .env.local -Pattern '^(LIFE_OS_EMAIL|NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY)=' | ForEach-Object { ($_.Line -split '=', 2)[0] } }
npx vercel whoami
adb devices
```

Якщо `LIFE_OS_EMAIL` відсутній у `.env.local` — **зупинитись і запитати користувача** (не вигадувати email). Якщо акаунт у Supabase Auth ще не створений — попросити користувача створити його (або підтвердити пароль для одноразового створення через Admin API) і не продовжувати реліз без цього. Відсутність `adb`/пристрою чи `vercel whoami` не блокує написання звіту, але фіксується як «не перевірено».

- [ ] **Step 2: Фінальний прогін автоматики.**

```powershell
npm test
npm run build
cd apps\life-os
.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease
cd ..\..
Copy-Item apps\life-os\app\build\outputs\apk\release\app-release.apk public\downloads\life-os.apk -Force
(Get-FileHash public\downloads\life-os.apk -Algorithm SHA256).Hash.ToLower()
```

Якщо щось червоне — виправити, додати/оновити тести, повторити. Не закривати віху з червоними збірками. Записати в звіт фактичні лічильники тестів і `sha256`.

- [ ] **Step 3: Перевірити, що APK вказує на правильний бойовий URL.**

`apps/life-os/local.properties` має `LIFE_OS_URL=<production URL>`. Якщо production-домен Vercel відрізняється від `https://mobimarket-ua.vercel.app` — оновити `LIFE_OS_URL`, перезібрати APK і перекопіювати в `public/downloads/life-os.apk` (інакше Android-клієнт ходитиме не туди).

- [ ] **Step 4: Деплой веб-частини (якщо є авторизований доступ Vercel і прод-env).**

```powershell
npx vercel env ls production
npx vercel --prod
```

Потрібні prod-env: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `LIFE_OS_EMAIL`. Якщо `LIFE_OS_EMAIL` чи ключів немає, або CLI не авторизований — **зупинитись і запитати користувача**; не вигадувати значення і не робити деплой на чужий/неправильний проєкт. Записати отриманий URL у звіт. Якщо деплой неможливий — у звіті «не задеплоєно» + причина, рішення по віхі — `no-go до деплою` або явне погодження користувача.

- [ ] **Step 5: Smoke-перевірка вебу й API (через `Invoke-WebRequest`/`curl` або скіл `browser`).**

Локально (`npm run dev` на 3000) або на prod URL:
```powershell
$base = 'https://<deployed-url>'   # або http://localhost:3000
# 1. Без сесії /life -> редірект на /life/login
$r = Invoke-WebRequest "$base/life" -MaximumRedirection 0 -SkipHttpErrorCheck
# 2. /life/login -> 200
# 3. /api/life/bootstrap без токена -> 401 + { "error": { "code": "UNAUTHENTICATED" } }
Invoke-WebRequest "$base/api/life/bootstrap" -SkipHttpErrorCheck
# 4. Невалідний логін -> 400 + VALIDATION_ERROR + fieldErrors
# 5. Недозволений email -> 403 + FORBIDDEN_EMAIL
# 6. Якщо є пароль власника: POST /api/life/auth/login -> 200 { data: { access_token, refresh_token, expires_at, email } };
#    GET /api/life/bootstrap з Bearer -> settings + accounts/categories/projects + system_categories (2 категорії);
#    GET /api/life/today з Bearer -> date + порожні масиви/null;
#    POST /api/life/auth/refresh з refresh_token -> нові токени;
#    POST /api/life/auth/logout з Bearer + refresh_token -> 200; повторний refresh старим refresh_token -> 401.
```
Перевірити сторінку `/life/login` у браузері (скриншот/консоль без помилок), якщо доступний браузерний інструмент. Автентифікований прохід вебу робити лише за наявності пароля власника; інакше — позначити «потребує перевірки користувачем».

- [ ] **Step 6: Перевірка APK на пристрої/емуляторі (якщо доступно).**

Якщо `adb devices` показує пристрій/емулятор і користувач не проти:
```powershell
adb install -r public\downloads\life-os.apk
```
Сценарії: холодний старт → екран входу; логін; «Сьогодні» показує дату сервера; нижня навігація «Сьогодні/Задачі/Фінанси/Борги» + налаштування; вимкнути мережу й перезапустити застосунок → показується кеш + банер «Офлайн · дані станом на …», кнопок запису немає; увімкнути мережу → «Оновити» прибирає банер; вийти → логін і кеш очищено. Якщо пристрою/пароля немає — жодних вигаданих «пройдено»; у звіті пункти в «Потребує перевірки користувачем» з інструкцією.

- [ ] **Step 7: Написати QA-звіт `docs/life-os/qa/2026-12-23-m0-qa.md`.**

Структура (за скілом `life-os-qa`):
```markdown
# Life OS — QA віхи M0

- Дата: 2026-12-23
- Віха: M0 — Foundation
- Коміт: <git rev-parse --short HEAD>
- Веб-URL: <URL або «не задеплоєно»>
- APK: `public/downloads/life-os.apk`, sha256: `<hash>`, versionName 1.0.0 (versionCode 1)
- Скіли, застосовані в сесії: brainstorming, writing-plans, executing-plans, test-driven-development, verification-before-completion, life-os-android, life-os-finance, life-os-qa, ...

## Автотести й збірки
| Перевірка | Команда | Результат |
|---|---|---|
| Vitest | `npm test` | <N passed / 0 failed> |
| Next build | `npm run build` | <ok/помилка> |
| Android unit | `gradlew :app:testDebugUnitTest` | <N tests passed> |
| Android release | `gradlew :app:assembleRelease` | <ok; шлях до APK> |
| Supabase migration | `npx supabase db push` / SQL Editor | <застосовано/не застосовано, причина> |

## Перевірено автоматично
<що підтверджено тестами: гроші/форматування на спільних фікстурах, межі дат Europe/Kyiv, zod-схеми, allowlist fail-closed, API-помилки, route guards; Android JUnit; перевірка RLS-політик у SQL — якщо застосовано>

## Скіли: пошук зовнішніх Android/Kotlin скілів
<результат `find-skills`: знайдено / встановлено / відхилено і чому>

## Перевірено на пристрої / в браузері
<фактичні кроки й результати або «недоступно — див. нижче»>

## Потребує перевірки користувачем
1. <конкретні кроки: логін у вебі /life, оновлення сторінки, вихід>
2. <встановлення APK на телефон, логін, навігація, офлайн-кеш, вихід>
3. <за потреби — створення auth-користувача, якщо його ще не було>

## Ручний чекліст мінімуму (спека §12.2)
- Логін/сесія/refresh: <M0 перевірено API-тестами / вручну — статус>
- Сторінка «Сьогодні»: <статус>
- Швидке створення задачі/витрати: N/A — M1/M2
- План/факт, переказ, прогноз: N/A — M2/M3
- Борг + платіж + повʼязана транзакція, net worth: N/A — M3/M4
- Офлайн-режим APK (кеш читається, запис заблокований): <перевірено на пристрої / очікує користувача>
- Межа дня/місяця (Europe/Kyiv): <покрито unit-тестами; веб/APK — статус>
- Подвійний submit, архівні сутності, нагадування: N/A — M1+ (нагадування лише дозвіл у M0)

## Баги
| ID | Severity (P0–P3) | Опис | Статус |
|---|---|---|---|
| — | — | <або перелік знайдених> | — |

## Рішення
<go / no-go + обґрунтування. Віха не закривається з відкритими P0/P1; P2+ — у беклог. Якщо щось не перевірено — чесно вказати, які саме пункти очікують користувача>
```

- [ ] **Step 8: Закомітити лише QA-звіт.**

```powershell
git add -- docs/life-os/qa/2026-12-23-m0-qa.md
git commit --only docs/life-os/qa/2026-12-23-m0-qa.md -m "docs(life-os): add M0 QA report"
```

---

## Definition of Done (M0)

- [ ] Три проєктні скіли створені, задубльовані в `.agents/skills/` і закомічені; пошук зовнішніх Android-скілів виконано й зафіксовано в QA-звіті.
- [ ] Міграція `20261223200000_life_os_foundation.sql` створює 14 таблиць `life_*` з RLS (`user_id = auth.uid()`), індексами, тригерами `updated_at`; застосована до Supabase (або зафіксовано блокування й запитано користувача).
- [ ] `npm test` (Vitest) зелений; `npm run build` проходить.
- [ ] `LIFE_OS_EMAIL` fail-closed; `/life` захищено; `/life/login` працює; `/api/life/auth/*`, `/bootstrap`, `/today` відповідають формату `{data}`/`{error}`.
- [ ] PWA: маніфест, іконки, `sw.js`, реєстрація лише в production; API не кешується.
- [ ] `apps/life-os`: `.\\gradlew.bat :app:testDebugUnitTest :app:assembleRelease` зелений; APK скопійовано в `public/downloads/life-os.apk`; `sha256` записано в QA-звіт.
- [ ] Веб задеплоєно (якщо є доступи/env) або явно зафіксовано блокування; QA-звіт закомічено; відкритих P0/P1 немає.
- [ ] Фізичні перевірки, які неможливо було виконати (пристрій/пароль власника/Vercel), чесно позначені як «потребує перевірки користувачем».

## Зупинки (fail-safe)

- Немає `LIFE_OS_EMAIL` у `.env.local` / Vercel → не вигадувати, запитати користувача.
- Немає auth-користувача з дозволеним email або пароля → не створювати фейкових даних/акаунтів без згоди, запитати.
- `npx supabase db push` питає пароль/падає з авторизацією → запитати користувача (SQL Editor вручну).
- `npx vercel --prod` не авторизований/немає env → зафіксувати, запитати; не деплоїти навмання.
- Будь-який P0/P1 у QA → не закривати віху, виправити й повторити.

