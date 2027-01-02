---
name: life-os-android
description: Life OS Android APK (apps/life-os, com.vvcrm.lifeos) — use for ANY work on the Android client of Life OS (Kotlin, Compose, Craft WebView bridge, Health Connect sync, WorkManager, DataStore/Keystore offline queue, session refresh, release build/APK copy).
---
# Life OS Android (v2.1.1 · Craft Edition + Interactive Bento Widgets)

Проєкт: `apps/life-os` (незалежний Gradle-проєкт, НЕ чіпати `apps/android-diagnostics`).
Пакет / `applicationId`: `com.vvcrm.lifeos`. `minSdk = 26`, `compileSdk = 36`, `targetSdk = 35`, JVM 17.
Поточний реліз: **`versionName = "2.1.1"`, `versionCode = 22`**.
Стек: Kotlin 2.0.21, Compose BOM Material3 (`Rhythm.kt` / `Theme.kt` у токенах Craft Edition), Lifecycle ViewModel Compose, `kotlinx.serialization` JSON, DataStore Preferences, `HttpURLConnection`, Health Connect SDK, `WorkManager`, BiometricPrompt, JUnit 4. Без Room/Ktor/Hilt.

## Архітектура 2.0.0 (Craft Edition Hybrid Shell)
- **Онлайн-інтерфейс (`CraftWebAppScreen.kt` + `WebRouteMapper.kt`):** 100% ідентичний **Rhythm 2.0 Craft Edition V2** у захищеному WebView поверх HttpOnly cookie-мосту **`POST /api/life/auth/web-session`** (нуль подвійного логіну).
  - Безпека WebView: `allowFileAccess = false`, `allowContentAccess = false`, `MIXED_CONTENT_NEVER_ALLOW`, `setAcceptThirdPartyCookies(false)`, безпечні зовнішні схеми (`https|http|tel|mailto|sms|geo`), `onRelease` cleanup + `onRenderProcessGone` recovery, перехоплення logout.
  - JS-міст `window.LifeOsAndroid` (`syncHealthNow`, `openNativeControls`, `logout`, `versionName`) дозволений **суворо** на `/life` та `/life/...` (`WebRouteMapper.isLifeBridgeAllowedUrl`).
- **Автосинхронізація Mi Fitness → Health Connect → Supabase (`POST /api/life/health/sync`):**
  - `HealthConnectSyncManager.kt`: перевірка `getSdkStatus`, пагіноване читання сесій сну `[startDay − 18h, endDay]` з атрибуцією крос-північного сну на дату пробудження, злиттям перетинів і відніманням стадій неспання (`HealthSyncModels.kt`), fail-closed при помилках читання.
  - `HealthSyncWorker.kt`: фоновий `WorkManager` кожні 6 год (`READ_HEALTH_DATA_IN_BACKGROUND`) + 7-денний foreground sync і 1-клік кнопка з WebView (`HealthAreaModule.tsx`, `SettingsWorkspace.tsx`) та шторки `NativeControlsSheet.kt`.
- **Мережа та сесія:**
  - Базовий URL: `BuildConfig.DEFAULT_LIFE_URL` з `local.properties` (`LIFE_OS_URL` → fallback `CRM_SERVER_URL` → дефолт). Тільки HTTPS (`usesCleartextTraffic=false`). `local.properties` не комітити.
  - `HttpURLConnection`, заголовки `Authorization: Bearer <token>`, `Content-Type: application/json; charset=utf-8`; єдиний формат `{data}` / `{error:{code,message,fieldErrors}}`.
  - Авторизація: `POST /api/life/auth/login`, `POST /api/life/auth/refresh`, `POST /api/life/auth/web-session`. Ротація refresh-токенів між UI та фоновим `HealthSyncWorker` координується через process-wide `Mutex` (`SessionCoordinator.kt`). Логаут очищає нативну сесію, WebView-куки, кеш і нагадування.
- **Офлайн-компаньйон та кеш (`OfflineCraftScreen.kt`):**
  - Читання кешу `today`/`bootstrap`/`tasks` (`DataEnvelope`) із часом даних.
  - Офлайн-черга витрат/доходів (`WalletJournal`, `AES/GCM/NoPadding` через `AndroidKeyStore`) і думок у Вхідні. Повторний запит із тим самим ідемпотентним UUID; підтверджені баланси оновлюються лише сервером. Після виходу фінансова черга відновлюється тільки для того самого акаунта.
  - Уся фінансова логіка — на сервері; клієнт лише парсить/форматує суми (`Money.parseToMinor`/`formatMinor`, цілі копійки `Long`, спільні фікстури `tests/fixtures/life-os/money-cases.json`).
- **Живі інтерактивні віджети (v2.1.1, 8 віджетів) та прозорий оверлей:** `LifeWidgetProvider.kt` (`CaptureWidget`, `NextActionWidget`, `TodayWidget` у Craft Bento 3-плитковому макеті з 1-тап звичками, `MoneyWidget` з 2 темними bento-плитками та dark-glass `↻`, `HabitsWidget`, `GoalsWidget`, `StuckWidget`, `UniversalWidget`), `WidgetSnapshotStore.kt`, `WidgetSyncWorker.kt` (10-хв `OneTimeWorkRequest` + 15-хв `PeriodicWorkRequest` через `SessionCoordinator`), `WidgetActionReceiver.kt` (1-тап дії на віджетах через `GET /api/life/widget-summary`, `POST /api/life/habits/[id]/log`, `POST /api/life/day-mode`, `POST /api/life/tasks/[id]/log-minutes`), та `QuickWidgetSheetActivity.kt` (прозора шторка поверх робочого столу для миттєвих витрат/доходів з повним 20+/5 каталогом категорій + `+ Своя` і авто-створенням через `POST /api/life/categories`, та Вхідних з Keystore-офлайн-чергою). Суми на робочому столі відкриті за замовчуванням (`allowHome = true`, рішення власника `02.01.2027`); при `logout()` стан віджетів очищається повністю.
- **Нативні можливості пристрою:** `NativeControlsSheet.kt` («Пристрій»), біометрія/PIN (`DeviceAppLock`), `AlarmManager` + `ReminderReceiver` + `BootReceiver` (`RECEIVE_BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`), Quick Settings Tile, Share-to-Life-OS intent.
- **R8 / ProGuard (`app/proguard-rules.pro`):** обов’язково зберігати keep-правила для `kotlinx.serialization`, `@android.webkit.JavascriptInterface` та конструкторів `HealthSyncWorker` і `WidgetSyncWorker`.
- **Підпис `release` і сторінка встановлення:** `src/app/life-app/page.tsx` (QR + `/downloads/life-os.apk`, дозволена у `src/proxy.ts`). `buildTypes.release` свідомо використовує debug keystore для безшовного оновлення на телефоні власника без `INSTALL_FAILED_UPDATE_INCOMPATIBLE` (для Google Play потрібен окремий upload keystore).

## Команди (з `apps/life-os`, Windows PowerShell)
- Тести + release APK: `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease`
- Копія APK: `Copy-Item app\build\outputs\apk\release\app-release.apk ..\..\public\downloads\life-os.apk -Force`
- SHA-256: `(Get-FileHash ..\..\public\downloads\life-os.apk -Algorithm SHA256).Hash.ToLower()`
- Інкремент версії перед релізом: `versionCode + 1` і `versionName` у `app/build.gradle.kts` (поточно `22` / `"2.1.1"`).

## Перевірка перед готовністю
- `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease` зелений; APK скопійовано у `public/downloads/life-os.apk`; `sha256`, розмір і версія записані в QA-звіт.
- Зміни в Android не ламають `npm run build` веб-частини (спільний репозиторій).
