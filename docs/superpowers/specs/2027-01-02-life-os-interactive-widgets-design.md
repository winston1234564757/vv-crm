# Life OS Android 2.1.0 — Живі інтерактивні віджети робочого столу (Craft Edition)

- **Дата:** 02.01.2027
- **Статус:** Затверджено власником `02.01.2027` (Підхід A, суми на робочому столі відкриті одразу без примусового приховування, оновлення кожні 10 хв)
- **Платформа:** Web API (`src/app/api/life/*`) + Android (`apps/life-os`, `com.vvcrm.lifeos`, цільовий реліз `2.1.0` / `versionCode = 21`)
- **База:** Life OS V2 (`cfb4eab` / `cc19cb8`), `docs/life-os/Return-and-Widgets-Plan.md` (Q&A 23.2–27.1), `docs/life-os/design/DESIGN.md` (Rhythm 2.0 Craft Edition)

---

## 1. Намір і навіщо це потрібно

Зараз усі 7 Android-віджетів Life OS (`NextActionWidget`, `MoneyWidget`, `GoalsWidget`, `CaptureWidget`, `TodayWidget`, `StuckWidget`, `UniversalWidget`) є статичними ярликами-кнопками поверх єдиного порожнього шаблону `life_widget.xml` без фонового оновлення (`updatePeriodMillis="0"`).

**Мета:** перетворити віджети на повноцінний «нульовий екран» Life OS:
1. Показувати **живий стан дня** прямо на робочому столі (фокус дня, 5 режимів OS, вільні гроші / баланс одразу без маскування, Elastic Habits, прогрес цілей, кроки Mi Fitness, лічильник Вхідних і офлайн-черги).
2. Давати **реальні 1-тап дії на самому віджеті** без відкриття головного WebView (`✓ Готово`, `+15/+30 хв`, `Інша →`, відмітка звички `М/Н/М+`, перемикання режиму OS, `Вільно ⇄ Баланс`, `↻ Оновити`).
3. Забезпечити **миттєвий запис витрати/доходу** та **запис у Вхідні (думка / ідея / нотатка / задача)** за 2–3 секунди поверх робочого столу через легкий нативний прозорий діалог — без завантаження WebView і з повною підтримкою офлайн-черги.

### Цілі / Не-цілі / Анти-цілі
- **Цілі:**
  - Зберегти всі 7 існуючих `AppWidgetProvider`-класів без видалення/перейменування (уже розміщені віджети оновляться автоматично після апдейту APK) + додати 8-й віджет **`HabitsWidget` («Звички сьогодні»)**.
  - Нуль нових SQL-міграцій: усе працює поверх живих таблиць Supabase V2 (`life_tasks`, `life_habits`, `life_habit_logs`, `life_aims`, `life_accounts`, `life_categories`, `life_transactions`, `life_measurements`, `life_plans`).
  - Повний фінансовий паритет: усі суми в цілих копійках `Long`, формула «Вільно до платежу» береться лише з сервера (`loadReserves` + `listAccountsAndTransactionsWithRunning`), жодних локальних підрахунків балансу.
  - **Гігієна сесії (оновлено прямим рішенням власника `02.01.2027`):** власник явно відмовився від приховування сум на робочому столі (оновлює Q&A 24.3/W01) — фінансові суми показуються одразу за замовчуванням (`allowHome = true`). При `logout()` або зміні акаунта всі локальні дані віджетів очищаються, і віджети переходять у стан «Увійди в Life OS».
- **Не-цілі:**
  - Не будуємо повноцінний редактор транзакцій, історії чи проєктів у віджеті (для цього є WebView-застосунок).
  - Не вводимо `EditText` усередині віджета (системне обмеження Android OS).
- **Анти-цілі:**
  - Застарілі суми, які прикидаються свіжими в офлайні (обов’язково показувати час оновлення або статус «Немає інтернету»).
  - Повторне списання / дублікати при подвійному тапі на віджеті (обов’язкові ідемпотентні UUID для витрат/вхідних/задач та guard від повторного натискання).
  - Знищення паралельних незакомічених CRM-змін у репозиторії.

---

## 2. Архітектурний підхід (Затверджено власником: Підхід A)

### Розглянуті альтернативи
1. **Підхід A — Нативні Craft `RemoteViews` XML + `BroadcastReceiver` (`goAsync`) + `WorkManager` + прозора Compose-активність `QuickWidgetSheetActivity` (Обрано):**
   - Нуль нових важких бібліотек (APK залишається ~2.7–2.9 МБ), 100% стабільність із R8, Kotlin `2.1.21` і MIUI/HyperOS/Samsung лаунчерами, точний контроль контрасту й відступів Craft Edition.
2. **Підхід B — `Jetpack Glance` + `WorkManager` + `QuickWidgetSheetActivity` (Відхилено):**
   - Додає ~500 КБ залежностей та додаткові R8-ризики, усе одно транслюється в `RemoteViews` і вимагає того самого `QuickWidgetSheetActivity` для клавіатурного вводу, але менш передбачуваний на Xiaomi/MIUI лаунчерах.
3. **Лише ярлики в `MainActivity` WebView (Відхилено):**
   - Повільно й прямо суперечить запиту власника.

---

## 3. Серверний API-контракт (Next.js App Router, 0 нових SQL-міграцій)

Усі маршрути: `export const dynamic = 'force-dynamic'`, авторизація через `requireLifeApiUser(request)` (Bearer JWT + `LIFE_OS_EMAIL` allowlist), відповіді `{ data }` / `{ error: { code, message, fieldErrors } }`, заголовок `Cache-Control: private, no-store`.

### 3.1. `GET /api/life/widget-summary` (новий)
Єдиний легкий V2-зріз для всіх 8 віджетів за 1 запит (100% спільна доменна логіка з `src/app/life/(app)/page.tsx`):

```ts
type WidgetSummaryResponse = {
  generated_at: string;            // ISO UTC timestamp
  today: string;                   // YYYY-MM-DD у timezone профілю
  timezone: string;                // e.g. "Europe/Kyiv"
  mode: 'steady' | 'shop' | 'deep' | 'heavy_shift' | 'rest';
  focus: {
    primary: WidgetTaskItem | null;
    alternatives: WidgetTaskItem[]; // до 3 альтернатив із selectDayFocus
    stuck_easy: WidgetTaskItem | null; // найшвидша задача ≤20 хв для «Я застряг»
    reason: string;
    open_today_count: number;
    done_today_count: number;
    overdue_count: number;
  };
  money: {
    balance_minor: number | null;        // сума всіх рахунків станом на today (як на /life)
    free_until_next_minor: number | null; // з loadReserves (null якщо план не налаштований)
    next_payment_date: string | null;
    spent_today_minor: number;           // витрати за today
    overdue_payments_count: number;
    has_accounts: boolean;
  };
  habits: {
    done_count: number;
    total_count: number;
    items: Array<{
      id: string;
      title: string;
      area: string;
      kind: 'boolean' | 'count' | 'duration' | 'limit';
      complexity_tier: 1 | 2 | 3;
      tier_level: 0 | 1 | 2 | 3;   // поточний рівень за today
      streak: number;
    }>; // до 4 активних неархівних звичок
  };
  goals: Array<{
    id: string;
    title: string;
    area: string;
    progress_pct: number;          // 0..100 з computeAimProgressMap
  }>; // до 3 активних цілей року (kind === 'goal')
  health: {
    steps_today: number | null;
    sleep_minutes: number | null;
  };
  inbox_count: number;             // відкриті неархівні thought-записи у Вхідних
  quick_capture: {
    accounts: Array<{ id: string; name: string }>; // активні рахунки
    expense_categories: Array<{ id: string; name: string }>; // топ-8 активних несистемних витрат
    income_categories: Array<{ id: string; name: string }>;  // топ-5 активних несистемних доходів
  };
};

type WidgetTaskItem = {
  id: string;
  title: string;
  priority: number;
  due_date: string | null;
  estimated_minutes: number | null;
  logged_minutes: number;
  complexity_tier: 1 | 2 | 3;
  area: string | null;
};
```

### 3.2. `POST /api/life/habits/[id]/log` (новий)
- **Тіло:** `{ day?: string (YYYY-MM-DD), tier_level: 0 | 1 | 2 | 3 }`. Якщо `day` не передано — сервер бере `today` у `settings.timezone`.
- **Логіка:** викликає існуючий `toggleHabitLog(supabase, user.id, { habit_id: id, day, tier_level })` (перевіряє належність звички власнику).
- **Відповідь:** `{ data: { habit_id, day, tier_level } }`.

### 3.3. `POST /api/life/day-mode` (новий)
- **Тіло:** `{ mode: 'steady' | 'shop' | 'deep' | 'heavy_shift' | 'rest', day?: string }`.
- **Логіка:** використовує спільний `buildDayModePlanPatch` + `savePlan` із 1 автоматичним retry при `409 STALE_PLAN` (так само, як у F6 `settings/actions.ts`).
- **Відповідь:** `{ data: { mode, day } }`.

### 3.4. `POST /api/life/tasks/[id]/log-minutes` (новий)
- **Тіло:** `{ add_minutes: number }` (ціле число `1..240`, для віджета `+15` або `+30`).
- **Логіка:** викликає існуючий CAS-захищений `logTaskMinutes(supabase, user.id, id, add_minutes)` — безпечно при швидких повторних тапах.
- **Відповідь:** `{ data: { task_id, logged_minutes, applied_delta } }`.

### 3.5. `POST /api/life/inbox` (адитивне розширення існуючого)
- Додаємо опціональні поля `text?: string (max 1000)` і `area?: LifeArea` (дефолт `'personal'`), зберігаючи 100% зворотну сумісність для наявних клієнтів (`id`, `day`, `title`, `owner`).

---

## 4. Архітектура Android 2.1.0 (`apps/life-os`)

### 4.1. Сховище, синхронізація та оновлення
- **`WidgetSnapshotStore.kt`:** зберігає останній `WidgetSummarySnapshot` (прив’язаний до `ownerEmail`, `fetchedAtMillis`), локальний стан UI віджетів (`altTaskIndex`, `moneyMetric`, `pendingActionLabel`, `lastError`) у `SharedPreferences("life_os_widget_snapshot")`. При `logout()` або зміні акаунта — повне `.clear()` + миттєве перемальовування всіх 8 віджетів у стан «Увійди в Life OS».
- **`WidgetSyncWorker.kt` (`WorkManager`):**
  - Фонове оновлення кожні **10 хв** через самопереплановуваний `OneTimeWorkRequest` (`initialDelay = 10 хв`, `ExistingWorkPolicy.REPLACE`, `NetworkType.CONNECTED`) + резервна `PeriodicWorkRequest` страховка кожні **15 хв** (мінімально дозволений інтервал Android WorkManager) + негайне оновлення (`enqueueImmediate`) після логіну, `onResume`, зміни налаштувань, будь-якої дії у віджеті чи в `QuickWidgetSheetActivity`.
  - Використовує **`SessionCoordinator.withValidAccessToken(...)`** (process-wide `Mutex`) — жодних конфліктів ротації refresh-токенів із `HealthSyncWorker` чи WebView.
  - Переносить кешовані рахунки й категорії також у snapshot, щоб форма витрати на віджеті мала свіжі рахунки й категорії навіть у першу секунду.
- **`WidgetActionReceiver.kt` (`BroadcastReceiver`, `exported="false"`):**
  - Обробляє 1-тап дії на віджетах через `goAsync()` + coroutine (`Dispatchers.IO`) із guard від подвійних кліків:
    - `ACTION_REFRESH` — підтягнути свіжий `/api/life/widget-summary`.
    - `ACTION_COMPLETE_TASK` — `PATCH /api/life/tasks/{id}` (`status = "done"`) → перезавантажити summary → оновити всі віджети.
    - `ACTION_ADD_MINUTES` — `POST /api/life/tasks/{id}/log-minutes` (`+15`, `+30` або `+10` хв) → оновити віджети.
    - `ACTION_NEXT_ALT` — миттєво локально перемкнути `altTaskIndex` по списку `[primary, ...alternatives]` без мережі.
    - `ACTION_CYCLE_MODE` — циклічно перемкнути режим `steady → shop → deep → heavy_shift → rest → steady` (`POST /api/life/day-mode`) → оновити summary і всі віджети.
    - `ACTION_CYCLE_HABIT` — циклічно змінити `tier_level` звички (для `complexity_tier == 1` або `kind == 'limit'`: `0 ↔ 2`; для Elastic Tier 2–3: `0 → 1 → 2 → 3 → 0`) через `POST /api/life/habits/{id}/log` → оновити віджети.
    - `ACTION_TOGGLE_MONEY_METRIC` — миттєво перемкнути `Forecast (Вільно) ↔ Balance (Баланс)` у `FinancialWidgetPreferences` і перемалювати віджети.

### 4.2. Прозорий нативний міні-оверлей `QuickWidgetSheetActivity.kt`
- `ComponentActivity` / `FragmentActivity` із темою `Theme.LifeOS.QuickSheet` (`windowIsTranslucent = true`, затемнення фону, `excludeFromRecents = true`, `taskAffinity = ""`, `exported = false`).
- Відкривається поверх робочого столу за ~100 мс без запуску `WebView`.
- **Режими запуску (через Intent extra `sheet_mode`):**
  1. **`expense` / `income` (Витрата / Дохід):**
     - Фокус одразу на полі **«Сума, ₴»** (цифрова клавіатура + кнопка голосового диктування `LocalDictation`).
     - 1-тап чіпси **Рахунок** (за замовчуванням — обраний у `QuickCapturePreferences` або перший активний) і **Категорія** (топ-6 категорій із snapshot / wallet кешу).
     - Опціональне поле **«Коментар»** (1 рядок).
     - Кнопка **«Зберегти витрату»** (явне підтвердження для грошей, ідемпотентний UUID):
       - **Онлайн:** `POST /api/life/transactions` → оновлює всі віджети (`WidgetSyncWorker.enqueueImmediate`) → тост «Витрату записано» → автоматично закриває оверлей назад на робочий стіл.
       - **Офлайн (або обрив мережі):** кладе запис у Keystore-шифровану чергу `WalletJournal` (з тим самим UUID і без зміни підтвердженого балансу!) → оновлює лічильник черги на віджеті → закриває оверлей.
  2. **`inbox` (Вхідні: Думка / Ідея / Нотатка / Задача):**
     - Сегментний перемикач вгорі: **`Думка / Ідея`** ↔ **`Задача`**.
     - Поле заголовка з автофокусом + кнопка мікрофона `LocalDictation`.
     - Для **`Думка / Ідея`**: опціональне поле нотатки (`text`) + швидкий вибір сфери (`Особисте`, `Магазин`, `Фінанси`, `Здоров’я`, `Дім`, `Розвиток`) → `POST /api/life/inbox` (онлайн) або Keystore-черга `INBOX_QUEUE` (офлайн).
     - Для **`Задача`**: швидкі чіпси дати (`Сьогодні` / `Завтра` / `Без дати`), тривалості (`10 хв` / `20 хв` / `1 год`) та пріоритету (`Звичайна` / `Важлива`) → `POST /api/life/tasks` (онлайн; при офлайні — чесне повідомлення або пропозиція зберегти як думку в офлайн-чергу, щоб не втратити текст!).
- **Сумісність із `DeviceAppLock`:**
  - Якщо `DeviceAppLock` вимкнено — шторка відкривається одразу.
  - Якщо `DeviceAppLock` увімкнено — для `expense/income` не показуємо баланси рахунків (лише назви з пресету/кешу, або запитуємо швидку біометрію перед доступом до списку всіх рахунків). Якщо сесії немає — показуємо кнопку «Увійти в Life OS».

### 4.3. Усі 8 Craft-віджетів (матриця даних і дій)

Усі 8 віджетів мають єдину візуальну мову **Rhythm 2.0 Craft Edition** (`#F5F5F3` світла картка або `#141518` Obsidian-акцент, скруглення `22dp`, безрамкові пілюлі з палітри `DESIGN.md`, високий контраст тексту, коректний empty/offline/logged-out стан):

| № | Віджет (клас) | Розмір | Живі дані на віджеті | 1-тап дії прямо з віджета |
|---|---|---|---|---|
| 1 | **Швидкий запис** (`CaptureWidget`) | 4×2 | Витрачено сьогодні (`−420 ₴`), Вхідні (`N`), Офлайн-черга (`M`), час оновлення | **`− Витрата`** (оверлей), **`+ Вхідні`** (оверлей Думка/Задача), **`+ Дохід`** (оверлей), **`↻`** |
| 2 | **Наступна дія** (`NextActionWidget`) | 4×2 | Режим дня, назва головної задачі з `selectDayFocus`, оцінка/прогрес (`15 хв` або `1.5/4г`), скільки ще сьогодні | **`✓ Готово`**, **`+15 хв`** (або **`+30 хв`** для Tier 3), **`Інша →`**, **`↻`** |
| 3 | **Мій день** (`TodayWidget`) | 4×2 / 4×3 | Пілюля режиму OS, `Задач X/Y`, `Звички A/B`, головна задача, вільні гроші + кроки Mi Fitness | **`[Режим ▾]`** (перемкнути режим OS), **`✓`** (закрити головну), **`− Витрата`**, **`+ Вхідні`**, **`↻`** |
| 4 | **Гроші сьогодні** (`MoneyWidget`) | 4×2 | `Вільно до ДД.ММ` або `Загальний баланс` (одразу відкрито), витрачено сьогодні, прострочені платежі, час оновлення | **`⇄ Баланс/Вільно`**, **`− Витрата`**, **`+ Дохід`**, **`↻`** |
| 5 | **Звички сьогодні** (`HabitsWidget`, новий) | 4×2 / 4×3 | Лічильник `X/Y`, до 3 активних звичок із серією `🔥` та поточним рівнем (`— / М / Н / М+`) | Тап по рядку/пілюлі звички циклічно логує рівень у `life_habit_logs`, **`↻`** |
| 6 | **Мої цілі** (`GoalsWidget`) | 4×2 | До 3 активних цілей року з `life_aims` із точним `%` та прогрес-баром | **`↻`**, тап по картці відкриває `/life/plans` |
| 7 | **Я застряг** (`StuckWidget`) | 4×2 | Поточна фокусна/застрягла задача + швидка альтернатива `≤20 хв` | **`+10 хв старт`** (логує 10 хв у задачу), **`Легша →`** (перемикає на швидку), **`+ Думка`** (оверлей Вхідні) |
| 8 | **Life OS** (`UniversalWidget`) | 4×2 | Живий статус-рядок: режим OS · `Задач X/Y` · вільні гроші | 3 налаштовувані кнопки з `DeviceActions` (`Витрата`/`Дохід`/`Задача`/`Вхідні` → швидкий оверлей; решта → WebView), **`↻`** |

---

## 5. Межі реалізації та Builder Check (самоперевірка проти коду)

Проведено звірку з реальною кодовою базою:
1. **`SessionCoordinator` у фоні:** уже існує (`health/SessionCoordinator.kt`) і використовує process-wide `Mutex`; треба лише перевикористати його для `WidgetSyncWorker` та `WidgetActionReceiver`, щоб не створювати другий механізм refresh.
2. **Атомарність `+15/+30 хв`:** на сервері `services/tasks.ts` вже має CAS-функцію `logTaskMinutes` — загортаємо її в `POST /api/life/tasks/[id]/log-minutes`.
3. **Захист `life_plans` від конфлікту ревізій:** `POST /api/life/day-mode` має виконувати `loadSanitizedPlanForWrite` + `savePlan` із 1 retry на `409 STALE_PLAN`.
4. **R8 / ProGuard (`apps/life-os/app/proguard-rules.pro`):** додати keep-правила для `WidgetSyncWorker` (як і для `HealthSyncWorker`) та `@Serializable` моделей віджета (`com.vvcrm.lifeos.data.**` уже покрито правилом `-keep class com.vvcrm.lifeos.data.** { *; }`).
5. **Синхронізація `NativeControlsSheet.kt` і `LifeViewModel.kt`:** при зміні `FinancialWidgetPreferences`, при успішному `login`/`refreshData` та при `logout()` — обов’язково тригерити оновлення/очищення всіх 8 віджетів.
6. **Затверджені власником рішення (`02.01.2027`):**
   - **Фонове автооновлення:** кожні **10 хв** (`OneTimeWorkRequest` із 10-хв затримкою + 15-хв `PeriodicWorkRequest` страховка, бо Android WorkManager має системну підлогу 15 хв для periodic) + негайне оновлення після кожної дії на віджеті або в апці.
   - **Без приховування сум:** `allowHome = true` за замовчуванням, суми відкриті на всіх фінансових блоках віджетів одразу; при `logout()` усе очищається.
   - **Версія релізу після завершення:** **`2.1.0` (`versionCode = 21`)**, debug keystore зберігаємо для безшовного оновлення поверх `2.0.0`.
