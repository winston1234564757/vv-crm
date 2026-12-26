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
