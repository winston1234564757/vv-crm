# Life OS — QA віхи F7 (Android 2.0.0 Craft Edition + Mi Fitness Health Connect Auto-Sync)

- **Дата:** 02.01.2027
- **Віха:** Phase F7 — Android 2.0.0 (`com.vvcrm.lifeos`, Craft Edition WebView Shell + Mi Fitness Health Connect Sync + Native Companion)
- **Коміт (код + APK):** `cfb4eab` (гілка `origin/life-os-m1`)
- **Веб-URL / Прод-деплой:** `https://mobimarket-ua.vercel.app` (`dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA`, `READY`)
- **Сторінка встановлення:** `https://mobimarket-ua.vercel.app/life-app`
- **APK:** `public/downloads/life-os.apk`
  - **Версія:** `versionName = 2.0.0`, `versionCode = 20`
  - **Розмір:** `2 675 267` байт (~2.55 МБ)
  - **SHA-256:** `44c4c163acebbcf7816ea600dcc2251b72cdc19a74bbe9caac3ae477e8c00d36`
- **Скіли, застосовані в сесії:** `life-os-android`, `android-health-connect`, `android-material3-compose`, `mobile-android-design`, `test-driven-development`, `impeccable`, `deployments-cicd`, `vercel-cli`, `verification-before-completion`, `life-os-qa`

---

## Автотести й збірки

| Перевірка | Команда | Результат |
|---|---|---|
| Web Vitest (усі Life OS тести) | `npx.cmd vitest run src/lib/__tests__/life-` | **PASS** — 54/54 файлів, 325/325 тестів (`VITEST_EXIT=0`) |
| TypeScript | `npx.cmd tsc --noEmit` | **PASS** — 0 помилок (`TSC_EXIT=0`) |
| ESLint (9 файлів F7) | `npx.cmd eslint <9 F7 web files>` | **PASS** — 0 помилок, 0 попереджень (`ESLINT_EXIT=0`) |
| Impeccable (anti-slop) | `IMPECCABLE_CONTEXT_DIR=docs/life-os/design npx.cmd --yes impeccable --json ...` | **PASS** — `[]` (`IMPECCABLE_EXIT=0`) |
| Next.js production build | `npm.cmd run build` (`next build --webpack`) | **PASS** — 70/70 сторінок (`BUILD_EXIT=0`) |
| Android unit tests | `.\gradlew.bat :app:testDebugUnitTest` | **PASS** — 27/27 тест-сьютів, 73/73 тести, 0 failed |
| Android release APK (R8) | `.\gradlew.bat :app:assembleRelease` | **PASS** — `BUILD SUCCESSFUL` (`GRADLE_RELEASE_EXIT=0`) |
| Vercel Production Deploy | `vercel deploy --prod --yes --non-interactive` (чистий detached worktree `cfb4eab`) | **READY** — `dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA` (`DEPLOY_EXIT=0`) |
| Prod Runtime Error Logs | `vercel logs --deployment ... --level error --since 15m --no-follow` | **CLEAN** — 0 runtime-помилок |

---

## Перевірено автоматично

1. **HttpOnly WebView Session Bridge (`POST /api/life/auth/web-session`):**
   - `life-web-session-bridge.test.ts` (3 тести): відхилення без токена (`401`), відхилення чужого `refresh_token` (`403` + локальний `signOut`), примусовий `HttpOnly`, `Secure`, `SameSite=Lax` поверх дефолту `@supabase/ssr` (`httpOnly: false`), та `Cache-Control: private, no-store`.
   - SSR-куки в `src/lib/life/supabase/server.ts` та `/life`-блоці `src/proxy.ts` жорстко захищені `httpOnly: true, sameSite: 'lax', secure`.
2. **Android Health Connect + Cross-Midnight Sleep (`HealthSyncPayloadTest.kt`):**
   - Коректна атрибуція нічного сну через північ на дату пробудження, злиття перекритих сесій із різних джерел, віднімання стадій неспання, реальна ISO `LocalDate.parse`-валідація та обмеження батчу до 31 найновішого дня.
3. **Android WebView URL & Bridge Hardening (`WebRouteMapperTest.kt`):**
   - Нормалізація `:443`, блокування `http://`, іншого хоста, `@` userinfo, зворотних слешів і пробілів; обмеження JS-мосту `LifeOsAndroid` суворо до `/life` та `/life/...`; безпечні зовнішні схеми (`https|http|tel|mailto|sms|geo`); UUID-валідація маршруту задачі.
4. **Живий прод (`https://mobimarket-ua.vercel.app`):**
   - `GET /life-app` → `200` (`has200=True`, сторінка Craft Edition v2.0.0).
   - `HEAD /downloads/life-os.apk` → `200`, `Content-Length=2675267` (байт-у-байт відповідає локальному релізному APK).
   - `POST /api/life/auth/web-session` (unauth) → `401`.
   - `GET /api/life/health/sync` (unauth) → `401`.
   - `GET /life/login` → `200`, `GET /life` → `307`, `GET /shop` → `200`.

---

## Перевірено на пристрої / в браузері

- **Не перевірено локально на фізичному Android-пристрої:** у середовищі агента немає підключеного телефона по `adb` та реального акаунта Mi Fitness / Health Connect. Усі Android-сценарії на живому пристрої винесено нижче в ручний чекліст для власника.

---

## Потребує перевірки користувачем (на телефоні Android)

1. **Оновлення APK поверх `1.9.3`:**
   - Відкрий `https://mobimarket-ua.vercel.app/life-app` на телефоні → натисни **«Завантажити Life OS 2.0.0»** → встанови поверх наявної версії (підпис збережено для оновлення без видалення даних).
   - Перевір, що відкривається повний **Rhythm 2.0 Craft Edition V2** без повторного веб-логіну (сесія підхоплюється автоматично через `/api/life/auth/web-session`).
2. **Активація Mi Fitness → Health Connect (30 секунд):**
   - У **Mi Fitness**: `Профіль → Дані сторонніх сервісів → Health Connect` → увімкни синхронізацію (кроки, сон, тренування, вага).
   - У **Life OS 2.0.0**: перейди у **Сфери → Здоров’я** (або **Налаштування** → **«Пристрій»**) → натисни **«Синхронізувати Mi Fitness зараз»** → видай дозволи Health Connect (включно з фоновим читанням для авто-синку кожні 6 год).
   - Переконайся, що кроки, нічний сон і тренування за останні 7 днів одразу з’явилися на графіках `/life/areas?area=health` і оновилися без перезавантаження.
3. **Нативні фічі та офлайн-компаньйон:**
   - У шторці **«Пристрій»** перевір перемикач біометрії/PIN, нагадування задач, відкриття будь-якого віджета з робочого столу (має вести у відповідний екран V2).
   - Вимкни інтернет (режим польоту) → перевір перехід у **Craft Offline Companion**, додай тестову офлайн-витрату або думку → увімкни інтернет → переконайся, що черга відправилася на сервер без дублікатів.
4. **Вихід і повторний вхід:**
   - Натисни **«Вийти»** у сайдбарі/меню WebView → переконайся, що нативна сесія, куки WebView і кеш очистилися, і відкрився Craft-екран входу.

---

## Баги та знахідки незалежного рев’ю (F7 Security & Engineering Audit, модель `pro`)

| ID | Severity | Опис | Статус |
|---|---|---|---|
| C1–C5 | P0 (Critical) | `@supabase/ssr` `httpOnly:false` override; крипто-прив’язка `refresh_token`; `SessionCoordinator` mutex для паралельного refresh; R8 keep-правила для `@JavascriptInterface` і `HealthSyncWorker`; обмеження JS-мосту суворо `/life` | **Виправлено і перевірено тестами** |
| I1–I11, I13–I14 | P1 (Important) | `onRelease` + `onRenderProcessGone` + `doUpdateVisitedHistory`; `getSdkStatus` + пагінація + крос-північний сон + fail-closed sync; профільний timezone у `HealthSyncWorker` та `OfflineCraftScreen`; перехоплення logout із WebView; dark-mode контраст `Theme.kt`; UX timeout + `ON_RESUME` refresh | **Виправлено і перевірено тестами** |
| I12 | P2 (Known trade-off) | `buildTypes.release` використовує debug keystore (`signingConfigs.getByName("debug")`) | **Свідомо збережено для безшовного оновлення `1.9.3 → 2.0.0` на телефоні власника; для Google Play потрібен окремий upload keystore** |

---

## Рішення

**GO** — усі 54 веб-сьюти (325 тестів), 27 Android-сьютів (73 тести), `tsc`, `eslint`, `impeccable`, `next build` (70/70) і R8 `:app:assembleRelease` пройшли без єдиної помилки; реліз `cfb4eab` успішно задеплоєно на прод (`dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA`), APK 2.0.0 віддається з точним `Content-Length=2675267`, runtime-логи прода чисті (0 помилок), відкритих P0/P1 немає.
