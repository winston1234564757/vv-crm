# Архітектура · факт і напрям розвитку

## 02.01.2027 · Актуальний архітектурний знімок V2 (Web F0–F8 + Android 2.1.1 (22) на проді)

- **Прод і код:** `https://mobimarket-ua.vercel.app` (`dpl_HhK3EqyVfJ62Auvh14FiR5ErFpqR`, `READY`), гілка `origin/life-os-m1`, релізні коміти **`d17aed9`** (Android `2.1.1`) + **`14dcae1`** (F8 Craft `/life/inbox`, `/life/notes`, `/life/search`).
- **API (`/api/life/*`):** **43** маршрути `route.ts`, включно з V2 та Widget API:
  - `POST /api/life/auth/web-session` — криптографічний HttpOnly cookie-міст для Android WebView (валідація Bearer JWT + allowlist `requireLifeApiUser`, перевірка `refresh_token` через `refreshSession`, примусові `httpOnly: true, sameSite: 'lax', secure` на всіх `/life` SSR-куках у `src/lib/life/supabase/server.ts` і `src/proxy.ts`, `Cache-Control: private, no-store`).
  - `GET /api/life/widget-summary` (`src/lib/life/services/widget-summary.ts`) — єдиний швидкий V2-зріз для 8 віджетів Android (фокус `selectDayFocus`, 5 режимів OS, `loadReserves` вільні гроші, баланс, витрати сьогодні, `total_debt_minor`, Elastic Habits, топ-3 цілі `life_aims`, кроки/сон, Вхідні, повний 20+/5 каталог категорій `expenseOptions`/`incomeOptions`, `Cache-Control: private, no-store`).
  - `POST /api/life/habits/[id]/log`, `POST /api/life/day-mode`, `POST /api/life/tasks/[id]/log-minutes` та розширений `POST /api/life/inbox` (`text` + `area`, нормалізація `finance → money`, retry на `409`) — 1-тап дії прямо з віджетів.
  - `GET/POST /api/life/health/sync` — ідемпотентний запис щоденних агрегатів **Mi Fitness → Health Connect → Supabase** (`life_measurements`, `source: 'health_connect'`, захист ручних записів від затирання `null`).
  - `GET /api/life/weather` — кешований (30 хв, ліміт 50 міст) адаптер Open-Meteo, винесений із SSR `loadPlan()`.
- **БД Supabase (`oihiryfvnsxdchwymbge`):** **16** міграцій `life*` (`20261223200000_life_os_foundation.sql` → `20270102000000_life_v2_hierarchy_tiers.sql`), усі застосовані на живому проді (0 нових міграцій для `2.1.x` і F8). Нові V2-таблиці з RLS: `life_aims`, `life_aim_projects`, `life_project_events`, `life_task_collections`, `life_habits`, `life_habit_logs`, `life_area_entities`, `life_area_events`, `life_measurements`, `life_meals`, `life_day_rules`, `life_profile`, `life_task_templates` + приватний bucket `life-media`. `life_plans` збережено для зворотної сумісності й журналу нотаток/вхідних.
- **Веб V2 (`src/app/life`, `src/components/life`, `src/lib/life`):**
  - **100% маршрутів у дизайн-каноні Rhythm 2.0 Craft Edition** (`life-theme.module.css` + `src/components/life/ui/` + `AREA_BENTO_THEMES`).
  - Єдиний детермінований рушій дня `selectDayFocus` (`src/lib/life/domain/day-focus.ts`), глобальний `LifeModeContext` (5 режимів OS), 6-рівнева ієрархія × 3 рівні складності (`hierarchy.ts`), `GlobalFocusTimer` на `useSyncExternalStore`, `QuickCaptureSheet`, `LifeToastHost`, JS-міст `src/lib/life/android-bridge.ts`.
  - 9 самостійних AAA-сфер (`/life/areas`), 54 бюджетні рецепти (`recipes-catalog.ts`), Monobank-фінанси з пагінацією `>1000` tx та running balance, `/life/progress`, `/life/analytics`, `/life/me`, `/life/settings` (`Коли → Якщо → Тоді`), **F8** (`/life/inbox` `InboxWorkspace`, `/life/notes` `NotesWorkspace`, `/life/search` `SearchWorkspace`, `JournalEntryDrawer` + `inbox/actions.ts` із записом у `life_tasks` і V2 `life_aims`), `/life-app` (Craft Edition інсталятор `v2.1.1`).
- **Android `2.1.1` (`apps/life-os`, `com.vvcrm.lifeos`, `versionCode = 22`):**
  - Нативна оболонка Compose Material 3 (`Rhythm.kt`/`Theme.kt` у токенах Craft Edition) із захищеним WebView (`CraftWebAppScreen.kt`, `WebRouteMapper.kt`, обмеження JS-мосту суворо до `/life`, `onRenderProcessGone`, перехоплення logout).
  - **8 живих інтерактивних Craft Bento віджетів:** `LifeWidgetProvider.kt` (`CaptureWidget`, `NextActionWidget`, `TodayWidget` із 3 кольоровими bento-плитками та 1-тап звичками, `MoneyWidget` із dark-glass `↻` та 2 темними bento-плитками фінансів/боргів, `HabitsWidget`, `GoalsWidget`, `StuckWidget`, `UniversalWidget`), `WidgetSnapshotStore.kt`, `WidgetSyncWorker.kt` (10-хв `OneTimeWorkRequest` + 15-хв `PeriodicWorkRequest` через `SessionCoordinator`), `WidgetActionReceiver.kt` (`goAsync` + double-tap guard), та прозорий Compose-оверлей `QuickWidgetSheetActivity.kt` (20+ витрат / 5 доходів + `+ Своя`, думки/задачі, авто-створення категорій онлайн і Keystore-офлайн-черга).
  - Автоматична синхронізація здоров’я: `HealthConnectSyncManager.kt` (`getSdkStatus`, пагінація, крос-північний сон у `HealthSyncModels.kt`, fail-closed) + `HealthSyncWorker.kt` (WorkManager кожні 6 год, `READ_HEALTH_DATA_IN_BACKGROUND`) + process-wide `SessionCoordinator.kt` (`Mutex`).
  - Нативні фічі: `DeviceAppLock` (біометрія/PIN), `AlarmManager` + `BootReceiver`, Quick Settings Tile, Share intent, `NativeControlsSheet.kt`, `OfflineCraftScreen.kt`.
- **Відкриті межі й відомі компроміси:** `apps/life-os/app/build.gradle.kts` свідомо залишає debug keystore для `release`, щоб оновлювати APK без `INSTALL_FAILED_UPDATE_INCOMPATIBLE` (для Google Play потрібен окремий upload keystore); `SESSION` у DataStore поки без додаткового Keystore-шифрування (фінансова офлайн-черга шифрується через `AndroidKeyStore`); приймання `2.1.1 (22)` + F8 на фізичному телефоні власника — наступний крок.

## 30.12.2026 · Випущено Life OS 1.7.1 (14)

Виконано команди 74–75. [Робочий застосунок](https://mobimarket-ua.vercel.app/life) та [інсталятор Android](https://mobimarket-ua.vercel.app/life-app). [GitHub cda3000](https://github.com/winston1234564757/vv-crm/commit/cda3000e7d2730228e7ff82d53b6cde04a0c5049) у life-os-m1. Перевірено на домені dpl_6ngdjfDTeyAVi4KsaPhNXcyYqtq1, дерево f0cc26b2d287425a8a5e95bb99de612616de842f. Попередній деплой dpl_G97tTP8WccfaHuPr8px74RbtVUDv. Зберегти таблицю й тригер історії навіть при відкаті коду. master не змінювався. Локальна документація приватна, поза релізним комітом.

Виправлено №70. Вебформа регулярних платежів пропонує готові та власні категорії за типом. У разі втрати відповіді зберігає введені значення та використовує ті самі ідентифікатори. За 28.9.9 дата, залишок і версії умов тепер доступні в обох клієнтах. При сплаті мінімуму в день за графіком враховано суму без комісій. При скасуванні дата повертається. Кінцева дата договору має пріоритет. Це орієнтир за записами власника. Відображення календаря не підтверджує зарахування грошей банком.

Supabase life_debt_terms (20261230104113). Перевірено перші версії чинних боргів, тригер і обмеження ролей. Перший запис старого договору відображає дату фіксації, давніших змін не реконструюємо. APK com.vvcrm.lifeos 1.7.1, код 14, SHA-256 EC3EA0D9765738C709F8228FD98AB3649101691593E1AF13856DB98C23E8A51A. Сертифікат оновлення збігається з 1.7.0.

Перевірки — 1040 Vitest, ESLint, Chrome на 5 ширинах із синтетичними даними, PGlite, Next у режимі Vercel, Gradle 48 debug та 48 release. Виправлено збій компіляції Kotlin. Перший звичайний локальний Webpack завершився ERR_INVALID_ARG_TYPE, режим Vercel і збірка на платформі пройшли. Плагін Vercel повернув 403, використано авторизований CLI. На домені перевірено форму входу, 7 перенаправлень закритих сторінок, обидва QR та 401 для 9 приватних API. Тести входу власника, фактичних платежів на проді й установлення на фізичному Android не проводились.

Залишається окремий сценарій рефінансування зі зміною кредитора або суми тіла, а також джерело особистих авансів. Наступний крок — перевірити перенесення залишку між різними договорами на синтетичній історії без подвійного обліку й без штучного списання.

[Зміст](../README.md) · оновлений фактичний знімок від **28.12.2026** (замінює застарілий опис 27.12 про 26 роутів, 2 міграції та `PlaceholderScreen`). Розрізняти коміт, локальне дерево, БД, APK та продакшен.

## 30.12.2026 · Локальна сумісність історії боргу

GET /api/life/debts/[id] додатково повертає terms за спаданням revision. Якщо таблиця ще недоступна або список обрізано, повертається null. Android читає також стару відповідь без terms. Для оновлень вебформа передає expected_updated_at. Старі клієнти можуть пропустити поле. Міграція 20261230081500_life_debt_terms виконується до релізу коду, тригер працює для обох клієнтів. Для відкату вебкоду залишити дані та тригер на місці. Локальний тест scripts/life-os/debt-terms-test.cjs.

## Актуальний знімок · 28.12.2026
- **API:** **32** `route.ts` під `src/app/api/life` (`30` викликають `requireLifeApiUser`, `2` auth-маршрути `login`/`refresh` мають власну перевірку). **Увага:** два схожі маршрути — `/api/life/budgets` (місячні категорії, `life_budgets`) і `/api/life/budget` (прогноз резервів, `life_budget_plans`), а також окремий `/api/life/debt-terms`.
- **БД:** **8** міграцій `life*` (`20261223200000` → `20261228080300`), **16** таблиць `life_*`. RLS увімкнений скрізь; у `foundation` використано `auth.uid()`, у новіших `life_plans`/`life_budget_plans` — `(select auth.uid())`. **Прогалина:** у `src/types/database.ts` присутнє лише поле `life_payout_recipient` (0 із 16 таблиць `life_*`).
- **Android (`apps/life-os`):** Kotlin 2.0.21, Compose, Material3, `androidx.biometric:1.1.0`, `fragment:1.8.5` (поза `libs.versions.toml`). Реалізовані фінанси, борги, плани, здоров’я, бюджет, 7 статичних віджетів, Quick Tile та `AppLock`. `WalletJournal` шифрується `AES/GCM/NoPadding` через `AndroidKeyStore` і зберігається після `logout()` лише для свого `owner` (23.2). **Відкриті техризики:** `SESSION` (`access_token`/`refresh_token`) і кеші `today`/`bootstrap`/`tasks` лежать у DataStore без Keystore-шифрування; `previousTaskId` (1.6.1) у RAM ViewModel (веб — `sessionStorage`); `release` підписується `debug`-ключем і має вимкнений `lint`.
- **Продуктивність / UI:** `loadPlan()` у `src/lib/life/services/plan.ts` робить 2 послідовні запити до Open-Meteo (до ~4.4 с у SSR `/life`); `Day.tsx`/`page.tsx` частково змішують старі кольори (`#DDE4F0`, `#1338BE`, `cyan-500`) із токенами «Ритм»; `src/app/life-app/page.tsx` показує `v1.5.0`. `createAdminClient()` ізольований лише в `src/lib/life/services/payouts.ts`.
- **Git / артефакти:** гілка `life-os-m1`, локальний коміт `bf5d197` (`1.6.1 (8)`), прод `1386481` (`1.6.0 (7)`). `public/downloads/life-os.apk` і `app-release.apk` — усе ще `1.6.0 (7)` (`SHA-256 F1D8329C...`). 53/58 файлів у `docs/life-os/`, `GPT.MD` і `scripts/life-os/` поки untracked. `XDEV/MAPS/SYSTEM_MAP.md` не містить Life OS.

## Де шукати реалізацію (історичний знімок 27.12 нижче)
| Шар | Код і відповідальність |
|---|---|
| Web/PWA | [src/app/life](../../../src/app/life) — логін, захищені сторінки. [Компоненти](../../../src/components/life), [proxy](../../../src/proxy.ts), [інсталятор](../../../src/app/life-app/page.tsx) |
| Сервер | [REST](../../../src/app/api/life), [авторизація](../../../src/lib/life/auth.ts), [валідація](../../../src/lib/life/validation), [сервіси](../../../src/lib/life/services), [домен](../../../src/lib/life/domain) |
| Supabase | [Фундамент](../../../supabase/migrations/20261223200000_life_os_foundation.sql) і [повторення](../../../supabase/migrations/20261226000000_life_os_tasks_recurrence_unique.sql). Окремі life_* у наявному проєкті. Доступ лише до даних власника |
| Android | [Gradle](../../../apps/life-os/app/build.gradle.kts) · [джерела](../../../apps/life-os/app/src/main/java/com/vvcrm/lifeos) · [моделі](../../../apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/LifeModels.kt) · [UI](../../../apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/LifeOsApp.kt) |
| CRM | [Дашборд](../../../src/app/admin/DashboardClient.tsx), [фінансові дані](../../../src/lib/data-dashboard.ts), [продажі](../../../src/lib/data-sales.ts), [відкриття магазину](../../../src/app/admin/store-launch/page.tsx), [вітрина](../../../src/app/admin/storefront/page.tsx) |

### Поточні межі
- Закритий один акаунт. LIFE_OS_EMAIL з allowlist, Supabase Auth. Веб із сесійними cookies, APK через Bearer, HTTPS, оновлення сесії. Ключі й env-значення не включати у docs, клієнт або діагностику. Адміністративний ключ тільки на сервері. Для нових таблиць RLS і тести відмови доступу. Вхід у CRM не дає права переглядати персональні дані.
- Сервер TypeScript відповідає за баланси, місяці, борги, прогнози. Серверні сторінки та маршрути повторно використовують сервіси. Відповіді API у data або error з code, message, fieldErrors. Гроші й дати тестувати однаково на двох клієнтах.
- Android com.vvcrm.lifeos — незалежний проєкт, Kotlin, Compose Material 3, ViewModel, DataStore Preferences, HttpURLConnection, JVM 17. Не чіпати android-diagnostics. Згідно з проєктним скілом, minSdk 26, compile/target 35. DataStore зберігає сесію і кеш, це не обіцянка окремого шифрування. Офлайн тільки читання наявних today/bootstrap/tasks, індикатор віку й вимкнений запис. Після виходу чистити сесію, кеш і нагадування. Android AlarmManager, системний дозвіл, BootReceiver, перехід до задачі. Підготовлена сторінка /life-app. Живий пристрій не перевірено.
- У дереві 26 route.ts під /api/life. auth/login, auth/refresh, auth/logout, bootstrap, today, projects і projects/[id], tasks і tasks/[id], accounts і accounts/[id], categories і categories/[id], budgets, transactions і transactions/[id], finance/{analytics,forecast,summary}, net-worth, debts, debts/[id], debts/[id]/payments, debts/[id]/schedule, debts/strategy, debt-payments/[id]. Наявність файла не підтверджує всі HTTP-методи, права чи працездатність.
- Для активів, регулярних платежів і цілей накопичень у вебшарі є частина коду. Не вважати, що вже існує повний REST-контракт для APK. У мобільній навігації фінанси й борги ще PlaceholderScreen. Повний перелік полів — у [v1, §6–8](../../superpowers/specs/2026-12-23-life-os-design.md).
- Локальний [екран задачі](../../../src/app/life/%28app%29/tasks/%5Bid%5D/page.tsx) уже є всупереч M1-WEB-1. Перевірити build, direct URL, редагування і деплой. Не позначати дефект закритим лише за наявністю файла.

## Цільова структура, пропозиція
Залишаємо модульну архітектуру в цьому репозиторії. Відокремлюємо обчислення від екранів. Не заводимо другий канонічний набір фінансових даних, універсальне сховище всіх подій або новий сервіс тільки заради макета.

1. Клієнт читає узгоджений зріз дня, звертається до команд доменів. Нові поля додаються сумісно, невідомий віджет можна пропустити в старому APK. Авторизація на кожному запиті, user_id із перевіреної сесії.
2. Day composer збирає next action, стан задач, режим, наявні метрики, доступні дані пристрою та прогноз із джерел. У кожного віджета окремо status, asOf, source, period, coverage, payload. Недоступна погода не блокує план. Найважливіші дані не чекають на повільні адаптери.
3. Доменні команди спочатку валідовують, потім змінюють стан. Події для синхронізації, хронології й правил мають ID події, тип, версію, час, локальну дату, тип/ID джерела, ID власника, причинний ID, режим, мінімальний payload. Наприклад: task.completed, task.reopened, payout.confirmed, payout.reversed, goal.reached. Не логувати повний щоденник чи контакти.
4. У межах одного домену транзакція з унікальністю ключа. На межі CRM → Life — ідемпотентна доставка й звірка, [контракт](02-MONEY.md). Правило споживає подію один раз для версії. Похідні представлення можна відтворити після корекції, вони не є другим джерелом грошей.
5. Конфігурація режимів, шаблонів, цілей, челенджів і віджетів — дані користувача. Випускати версії схем, перевіряти типи, мати безпечний дефолт та міграцію при зміні шаблону. Не запускати довільний користувацький код.
6. Локальні можливості Android повідомляють, що підтримують і коли синхронізувалися. Чутливі сирі дані залишати на пристрої, якщо для мети достатньо агрегату. Окремо погодити синхронізацію здоров’я, місць, використання застосунків і медіа. Відкликання дозволу зупиняє збір. Згода на максимальну автоматизацію не дорівнює виданим системним правам.
7. На телефоні й ПК одні бізнес-операції та однакові результати. Події датчиків надходять із підтримуваного пристрою. Веб бачить доступний результат і джерело. Ніякого моніторингу комп’ютера. Погода — окремий опціональний адаптер, ручне місто або дозвіл, кеш і резервна ілюстрація. Вибір провайдера ще відкритий.
8. ШІ та Academy не є залежностями. У майбутньому асистент може пропонувати ті самі типізовані команди з підтвердженням. Дані не передавати провайдеру до окремого рішення.

## Мінімальні нові сутності за потреби
| Напрям | Що знадобиться | Заборона |
|---|---|---|
| DAY | layout за режимом, preferences, task dependencies, sessions, task estimates, inbox | План як фактичний час |
| FIN | payout link, payment components, reservation allocations, actual-to-plan match | Подвійний облік фонду чи дубль виплати |
| GROW | areas, milestones, metric definitions, habits, observations, challenge windows | Оцінка з невідомого |
| AUTO | trigger, rule version, action receipts, cooldown, cause chain | Нескінченні каскади |
| INS | агрегати, періоди, базові значення, експерименти | Висновок без покриття |
| HIST | події, нотатки, зв’язки, приватні вкладення, капсули | Публічні вкладення за замовчуванням |
| LIFE | люди, обіцянки, транспорт, обслуговування, покупки, рецепти | Окремі копії проведених платежів |

Не створювати таблиці з цього переліку наперед. Спершу інвентаризувати наявні об’єкти, погодити контракт, написати перевірки, потім додавати міграцію.

## Перевірені межі інтеграцій
- CRM має наступний контакт у repair_followups.next_contact_at, estimated_completion у ремонті, дедлайн клієнтського замовлення без часу. Виконавець/автор запису не завжди відповідальний. Видача ремонту, оплата й дата приймання різні. CRM уже має звіти й відкриття магазину.
- [Xiaomi про сон Watch 5 Active](https://www.mi.com/uk/support/faq/details/KA-491280/) підтверджує історію сну в Mi Fitness. [Health Connect](https://developer.android.com/health-and-fitness/health-connect/experiences/sleep) підтримує сесії сну. Це не доказ, що конкретна версія Mi Fitness їх експортує. Перевірити фактичний запис на телефоні, походження, дублювання, часовий пояс і повторне оновлення.
- Доступ до використання Android, геозони, обмеження інших програм, точні фонові сигнали, Share, віджети ОС, погода та приватне медіа — окремі перевірки. Не обіцяти розрізнення Reels і робочих повідомлень лише за назвою застосунку. Без цих доступів ручні режими повноцінно працюють.


## Зміни цільового продукту після раунду 19

**Статус.** У поточному Android-коді є логін через email і пароль, відновлення сесії й кеш для читання. Підтримка PIN на вході, імпорт профілю, віджети та фінансова черга — вимоги до подальшої реалізації. На телефоні вони цим раундом не активовані.

**19.1.** Підготовлено локальний редактор персональної чернетки формату life-os.personal-setup v1. Пропозиція для майбутнього імпорту — після входу перевірити версію та поля, показати зміни, зіставити наявні рахунки, застосувати підтверджені зміни без дублів. Невідома сума не дорівнює нулю. Імпорт не створює транзакцій і не надає дозволів пристрою.

**19.4.** Робоче трактування — локальне розблокування Life OS після автентифікації власника. Код задається на пристрої. Не зберігати його в профілі, APK, логах чи документації. Узгодити охоплення вебу й Android. Перевірити звичайний вхід, відновлення з кешу та перехід через віджет або нагадування до показу даних.

**19.5.** Проєктний скіл наразі описує заборону офлайн-запису попередньої версії. Для нової вимоги запланувати стійку чергу витрат та доходів для конкретного акаунта. Кожне створення отримує стабільний ідентифікатор, повтор після втраченої відповіді сервера має той самий ключ. На сервері забезпечити унікальність у межах власника й атомарне проведення. Сервер залишається джерелом підтверджених балансів. Позначати очікування, успіх і помилку. Не губити операції при перезапуску. Не переносити їх між акаунтами. Перед виходом показати незбережені операції та узгодити їхню долю.
