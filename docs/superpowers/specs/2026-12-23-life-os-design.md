# Life OS — дизайн Фази 1 (персональний Second Brain)

- Дата: 2026-12-23
- Статус: дизайн погоджено по розділах; очікує фінального перегляду специфікації
- Проєкт: персональний застосунок (один користувач), інтегрується в репозиторій `vv-crm` і поточний Supabase-проєкт

## 1. Контекст і мета

Потрібен персональний «Life OS»: планування задач і часу, фінансовий облік (рахунки, транзакції, бюджет план/факт, аналітика, регулярні платежі, прогноз, цілі накопичень, майно/net worth) та окремий трекер боргів. Доступ: веб/PWA на ПК і Android APK на телефоні, спільні дані, один акаунт.

Пріоритет — робочий, надійний інструмент для щоденного використання, а не демо. Фінансова частина має бути достатньо серйозною для планування й аналізу, але без банківських інтеграцій і бухгалтерського обліку відсотків.

## 2. Межі та фази

### Фаза 1 (у цій специфікації)

- **Фундація:** Supabase-таблиці `life_*` + RLS, авторизація, API `/api/life/*`, веб `/life` + PWA, Android APK-каркас, проєктні скіли, QA-процес.
- **Задачі:** проєкти/напрямки, задачі, підзадачі (1 рівень), пріоритет, дата/дедлайн, нотатки, тайм-блокінг, повторювані задачі, нагадування, дашборд «Сьогодні».
- **Фінанси:** рахунки, категорії, доходи/витрати/перекази, місячний план/факт, аналітика і тренди, регулярні платежі + прогноз потоку, цілі накопичень (sinking funds), майно + історія net worth.
- **Борги:** «я винен» / «мені винні», платежі й історія, графіки погашення (ануїтет/диференційований/тільки мінімум), відсотки у прогнозі, стратегії snowball/avalanche, нагадування, інтеграція платежів з бюджетом.
- **Валюта:** тільки UAH. Гроші зберігаються цілими копійками (`bigint`), без floating-point у балансах.

### Фаза 2 (беклог, не входить у цю спеку)

Цілі з віхами, Inbox/нотатки, щоденник, тижневий огляд.

### Фаза 3 (беклог)

Звички, кастомні трекери.

### Явно поза обсягом Фази 1

Банківські API/синк, імпорт виписок, мультивалютність, офлайн-запис (тільки кеш читання), сімейний/спільний доступ, серверні push-повідомлення, інвестиційні котирування, PIN-лок, експорт/імпорт бекапу, ручні снімки net worth, кастомні трекери.

## 3. Критерії успіху

- З телефона можна швидко внести витрату/дохід/задачу й одразу бачити їх на ПК.
- На ПК доступні план/факт, аналітика, прогноз, net worth, графіки й стратегії по боргах.
- Дані синхронні між пристроями; офлайн на Android читається останній кеш, запис офлайн заблокований із зрозумілим повідомленням.
- Жодна фінансова операція не втрачає копійок: округлення half-up, останній платіж закриває залишок у нуль.
- Автоматичні тести зелені; веб збирається (`npm run build`); APK збирається (`assembleRelease`), встановлюється й працює; є QA-звіт по кожній віхі.

## 4. Архітектура

### Варіант A (затверджено): у поточному репо та Supabase-проєкті

- **Веб:** Next.js 16 App Router, route group `src/app/life/**`; захищений сесією; адаптивний інтерфейс (сайдбар на ПК, нижня навігація на телефоні); PWA.
- **Домен і сервіси:** `src/lib/life/domain/*` — чисті функції без I/O; `src/lib/life/services/*` — доступ до Supabase під RLS; `src/lib/life/validation/*` — zod-схеми; `src/lib/life/api/*` — хелпери відповідей/авторизації.
- **Веб-запити:** Server Components для читання, Server Actions для мутацій; вони викликають ті самі сервіси й валідацію, що REST-роути.
- **API для Android:** `src/app/api/life/**/route.ts`, JSON. Клієнт генерує `uuid` для нових сутностей; повторний POST з тим самим `id` повертає наявний запис (ідемпотентність).
- **БД:** нові таблиці `life_*` у поточному Supabase, міграції в `supabase/migrations/`.
- **Android:** окремий Gradle-проєкт `apps/life-os` (незалежний від `apps/android-diagnostics`), пакет `com.vvcrm.lifeos`.
- **Артефакти:** задеплоєний веб + `public/downloads/life-os.apk`.

**Єдине джерело фінансової логіки — сервер (TypeScript).** Android і веб не дублюють розрахунки балансів, бюджету, прогнозу, графіків і стратегій; клієнти відображають відповіді API. На клієнтах лишається парсинг/форматування сум і дат.

## 5. Авторизація і безпека

- **Акаунт:** Supabase Auth, email + пароль. Реєстрації в UI немає. Дозволений email один — env `LIFE_OS_EMAIL`; серверна перевірка при логіні, refresh і в кожному API-запиті (`403 FORBIDDEN_EMAIL`). Якщо env не задано — доступ заборонено (fail closed).
- **Веб:** сесія Supabase SSR у cookie (`@supabase/ssr`), `/life/login` + server action; захист у `src/proxy.ts` для `/life/*` (не ламаючи наявні CRM-маршрути) і повторна перевірка на сервері.
- **Android:** `POST /api/life/auth/login` (email+пароль) → `access_token`, `refresh_token`, `expires_at`; refresh через `POST /api/life/auth/refresh`. Токени зберігаються в DataStore. Bearer access token у кожному запиті; при 401 — одна спроба refresh, далі екран логіна.
- **БД:** RLS увімкнено на всіх `life_*`; політики для `authenticated`: читання/запис лише рядків `user_id = auth.uid()`. API працює з user-scoped клієнтом (JWT користувача або cookie), service-role у запитах користувача не використовується. Сервіси додатково фільтрують за `user_id` й перевіряють ownership звʼязаних сутностей.
- **Валідація:** усі вхідні дані проходять zod на сервері; клієнтська валідація лише для UX.
- **Rate limit:** покладаємось на вбудовані ліміти Supabase Auth; додатковий кастомний лімітер у Фазі 1 не робимо.
- **Секрети:** усі ключі — тільки в env (`.env.local`/Vercel), не в коді й не в APK. В APK зашиті лише base URL і публічний API.

## 6. Модель даних

Загальні правила:

- `id uuid primary key` генерує клієнт; `user_id uuid not null references auth.users(id)`; `created_at`, `updated_at timestamptz default now()`; `deleted_at timestamptz null` для soft-delete, якщо не вказано інше.
- Гроші — `bigint` у копійках. Дати операцій — `date` (`YYYY-MM-DD` у часовому поясі профілю). Моменти часу — `timestamptz` в UTC.
- `deleted_at is not null` виключає запис з усіх вибірок, балансів, звітів і прогнозів.
- Архів (`archived_at`) ховає сутність зі списків вибору для нових записів, але лишає її в історії та звітах.

### 6.1 Налаштування

`life_settings`
- `user_id uuid pk references auth.users(id) on delete cascade`
- `timezone text not null default 'Europe/Kyiv'`
- `week_starts_on smallint not null default 1 check (1..7)`
- `created_at`, `updated_at`
- Рядок створюється сервером (`getOrCreateSettings`) при першому зверненні; тоді ж створюються системні категорії «Погашення боргів» і «Повернення боргів», якщо їх ще немає.

### 6.2 Задачі

`life_projects`
- `id`, `user_id`, `name text not null`, `color text null`, `sort_order int not null default 0`, `archived_at timestamptz null`, `created_at`, `updated_at`, `deleted_at`.

`life_tasks`
- `id`, `user_id`, `project_id uuid null references life_projects(id)`, `parent_task_id uuid null references life_tasks(id)`
- `title text not null` (1..500), `notes text null`
- `status text not null default 'todo' check in ('todo','done','cancelled')`
- `priority smallint not null default 0 check between 0 and 3` (0 — немає, 1 — низький, 2 — середній, 3 — високий)
- `due_date date null`, `remind_at timestamptz null`
- `scheduled_start timestamptz null`, `scheduled_end timestamptz null` (або обидва null, або `end > start`)
- `recurrence_rule jsonb null` — `{ "freq": "daily"|"weekly"|"monthly"|"yearly", "interval": 1..99 }`
- `recurrence_series_id uuid null`, `recurrence_anchor_date date null` (перша дата серії)
- `completed_at timestamptz null`, `sort_order int not null default 0`, `created_at`, `updated_at`, `deleted_at`.

Обмеження (сервіс + БД де можливо):
- Підзадачі лише 1 рівень: батько не може сам мати `parent_task_id`; підзадача успадковує `project_id` батька.
- `recurrence_rule != null` вимагає `due_date != null`; `recurrence_anchor_date` дорівнює першому `due_date` серії.
- Повторювана задача генерує наступний екземпляр лише при переході в `done` (якщо серію не зупинено) і лише якщо немає активного екземпляра тієї ж серії на обчислену дату.
- «Зупинити повторення» = очистити `recurrence_rule` у поточного екземпляра; наступні не створюються.

### 6.3 Фінанси

`life_accounts`
- `id`, `user_id`, `name`, `type text check in ('cash','card','bank','savings')`, `opening_balance_minor bigint not null default 0`, `color text null`, `sort_order int not null default 0`, `archived_at`, `created_at`, `updated_at`, `deleted_at`.

`life_categories`
- `id`, `user_id`, `name`, `kind text check in ('income','expense')`, `color text null`, `is_system boolean not null default false`, `sort_order int not null default 0`, `archived_at`, `created_at`, `updated_at`, `deleted_at`.
- На старті (у `getOrCreateSettings`) створюються системні категорії: «Погашення боргів» (`expense`) і «Повернення боргів» (`income`), `is_system = true`. Їх не можна видаляти/архівувати/змінювати назву чи тип.

`life_budgets`
- `id`, `user_id`, `category_id uuid not null references life_categories(id)`, `month date not null` (перше число місяця), `planned_minor bigint not null check >= 0`, `created_at`, `updated_at`.
- `unique (user_id, category_id, month)`. Без soft-delete (видалення рядка). Бюджетувати можна лише `expense`-категорії.

`life_transactions`
- `id`, `user_id`, `kind text check in ('income','expense','transfer')`, `amount_minor bigint not null check > 0`
- `account_id uuid not null references life_accounts(id)`
- `to_account_id uuid null references life_accounts(id)`
- `category_id uuid null references life_categories(id)`
- `occurred_on date not null`, `note text null`, `recurring_id uuid null references life_recurring(id)`
- `created_at`, `updated_at`, `deleted_at`.
- Обмеження: для `transfer` — `category_id is null`, `to_account_id is not null`, `to_account_id <> account_id`; для `income|expense` — `to_account_id is null`, `category_id is not null`, тип категорії = `kind`; рахунок і категорія не архівні й не видалені (для нових/редагованих записів).

`life_recurring`
- `id`, `user_id`, `kind check in ('income','expense')`, `amount_minor bigint check > 0`, `account_id`, `category_id`, `note text null`
- `freq text check in ('weekly','monthly','yearly')`, `interval int not null default 1 check 1..99`
- `anchor_date date not null`, `next_occurrence date not null`, `end_date date null`
- `active boolean not null default true`, `created_at`, `updated_at`, `deleted_at`.
- Категорія має відповідати `kind`; шаблон не може бути переказом.

`life_sinking_funds`
- `id`, `user_id`, `name`, `target_minor bigint not null check > 0`, `target_date date null`, `color text null`, `archived_at`, `created_at`, `updated_at`, `deleted_at`.

`life_fund_contributions`
- `id`, `user_id`, `fund_id uuid not null references life_sinking_funds(id)`, `amount_minor bigint not null check <> 0` (плюс — внесок, мінус — зняття), `occurred_on date not null`, `note text null`, `created_at`, `updated_at`, `deleted_at`.
- Це облік earmark-сум: рух коштів між рахунками не створюється.

`life_assets`
- `id`, `user_id`, `name`, `type text check in ('property','investment','vehicle','other')`, `acquired_on date not null`, `note text null`, `created_at`, `updated_at`, `deleted_at`.
- Актив без жодної оцінки не може існувати: при створенні обовʼязково створюється перша оцінка.

`life_asset_valuations`
- `id`, `user_id`, `asset_id uuid not null references life_assets(id)`, `valued_on date not null`, `value_minor bigint not null check >= 0`, `created_at`, `updated_at`, `deleted_at`.
- Поточна вартість активу = остання (за `valued_on`, потім `created_at`) невидалена оцінка.

### 6.4 Борги

`life_debts`
- `id`, `user_id`, `direction text check in ('owe','owed_to_me')` (`owe` — я винен, `owed_to_me` — мені винні)
- `counterparty text not null`, `principal_minor bigint not null check > 0`
- `interest_rate_bps int null check between 0 and 100000` (річна ставка у базисних пунктах; 1200 bps = 12%)
- `start_date date not null`, `due_date date null`
- `minimum_payment_minor bigint null check > 0`, `payment_day smallint null check between 1 and 31`
- `note text null`, `created_at`, `updated_at`, `deleted_at`.
- Статус не зберігається: обчислюється як `closed`, якщо `remaining_minor = principal_minor - SUM(платежі) = 0`, інакше `open`.
- **Облік відсотків:** це payoff-планер, не бухгалтерський accrual-облік. Платіж зменшує залишок на повну суму; ставка використовується лише для прогнозних графіків і пріоритизації. Це явно показується в UI довідкою.

`life_debt_payments`
- `id`, `user_id`, `debt_id uuid not null references life_debts(id)`, `amount_minor bigint not null check > 0`, `paid_on date not null`
- `account_id uuid null references life_accounts(id)`, `transaction_id uuid null references life_transactions(id)`, `note text null`
- `created_at`, `updated_at`, `deleted_at`.
- Сума платежу не може перевищувати поточний залишок (`422 OVERPAYMENT`).
- Якщо `account_id` задано, сервер створює повʼязану транзакцію на ту саму суму й дату: `expense` з системною категорією «Погашення боргів» для `owe`, `income` з «Повернення боргів» для `owed_to_me`; нотатка «Борг: {counterparty}». `transaction_id` зберігається.
- Редагування платежу синхронно оновлює/створює/видаляє повʼязану транзакцію; видалення платежу мʼяко видаляє транзакцію.

### 6.5 Похідні величини (не зберігаються)

- Баланс рахунку = `opening_balance_minor` + доходи на рахунок − витрати з рахунку − перекази з рахунку + перекази на рахунок (усі невидалені транзакції; архівні рахунки враховуються).
- Залишок боргу = `principal_minor` − сума невидалених платежів.
- Прогрес цілі накопичення = `SUM(amount_minor)` по внесках (може бути > 100% або < 0).

## 7. Доменні правила та формули

### 7.1 Гроші й округлення

- Суми зберігаються й передаються в API як цілі копійки (`amount_minor`).
- Введення користувача («1 234,56», «1234.56») парситься в копійки; відʼємні суми заборонені, максимум 2 знаки після коми/крапки. Форматування для UI — з розділювачем тисяч і комою.
- Відсотки в розрахунках округлюються half-up до копійки. Остаточний платіж у графіку завжди дорівнює `залишок + відсотки` і закриває борг у нуль; сумарні розбіжності округлення не накопичуються.
- Місячна ставка `r = interest_rate_bps / 10000 / 12`.

### 7.2 Місяць і часовий пояс

- «Сьогодні» й межі місяця визначаються в `life_settings.timezone` на сервері; відповідь `/api/life/today` і `/api/life/bootstrap` містить `today` (YYYY-MM-DD). Клієнти використовують це значення для типових дат.
- Факт бюджету за місяць = сума `expense`-транзакцій категорії з `occurred_on` у `[month, month + 1 місяць)`. Перекази й доходи у факт витрат не входять.
- План місяця = сума `planned_minor` по всіх `expense`-категоріях за місяць.
- Залишок по категорії = `planned − spent`; `percent = spent / planned * 100`, якщо `planned > 0`; перевитрата не блокує створення транзакцій.

### 7.3 Повторення

- Задачі (`daily|weekly|monthly|yearly`, `interval`): наступна дата від поточної `due_date`; для `monthly`/`yearly` день місяця (і місяць для `yearly`) береться з `recurrence_anchor_date` і затискається до останнього дня цільового місяця. Приклад: anchor 31 січня → 28 лютого (невисокосний) → 31 березня.
- Фінансові шаблони (`weekly|monthly|yearly`): наступне входження обчислюється від `next_occurrence` з привʼязкою до `anchor_date` так само (день місяця/місяць із `anchor_date`, затиск до дня місяця). Для `weekly` додається `7 * interval` днів.
- Підтвердження платежу: `POST /recurring/[id]/confirm` з `{ occurrence_date, transaction_id }`; `occurrence_date` має дорівнювати поточному `next_occurrence`. Створюється транзакція з переданим `id` на `occurrence_date`, `next_occurrence` зсувається на один крок; якщо новий `next_occurrence > end_date`, шаблон стає `active = false`. Повтор із тим самим `transaction_id` повертає вже створену транзакцію і не зсуває дату вдруге.
- Прострочені входження (`next_occurrence < today`) не пропускаються: кожне підтвердження створює транзакцію на свою дату і зсуває на крок далі.

### 7.4 Прогноз потоку (cash-based)

- `GET /api/life/finance/forecast?month=YYYY-MM`:
  - стартовий ліквідний баланс = сума балансів усіх рахунків (не видалених; архівні теж) на кінець дня перед початком місяця;
  - доходи/витрати = симуляція входжень активних шаблонів, починаючи з `next_occurrence`, до `кінця місяця` включно. Якщо `next_occurrence` раніше початку місяця, усі пропущені входження до початку місяця враховуються в цьому місяці як прострочені (щоб обовʼязковий платіж не зникав з прогнозу);
  - шаблони з `end_date` не генерують входжень пізніше `end_date`;
  - `forecast_end_balance = старт + доходи − витрати`; окремо повертаються списки входжень із датами й сумами.
- Бюджетні ліміти в прогноз не підставляються: прогноз базується лише на реальних регулярних шаблонах.

### 7.5 Net worth (історія по місяцях)

Розраховується на сервері на кожне кінець місяця (для `GET /api/life/net-worth?months=N`, включно з поточним):

- `liquid_minor` = сума балансів рахунків з урахуванням транзакцій з `occurred_on <= кінець місяця`.
- `assets_minor` = для кожного активу з `acquired_on <= кінець місяця` і `deleted_at is null` — остання оцінка з `valued_on <= кінець місяця` (інакше 0).
- `debts_minor` = сума `max(0, principal_minor − платежі з paid_on <= кінець місяця)` по боргах `direction = 'owe'` зі `start_date <= кінець місяця` (не видалених).
- `receivables_minor` = те саме для `owed_to_me`.
- `net_minor = liquid_minor + assets_minor + receivables_minor − debts_minor`.
- Поле `current` у відповіді — це ті самі величини, але станом на `today` профілю (транзакції/платежі з датою `<= today`, остання оцінка активу з `valued_on <= today`), а не на кінець місяця.

### 7.6 Графік погашення боргу

`GET /api/life/debts/[id]/schedule?mode=annuity|differentiated|minimum&term_months=&extra_minor=`

- База: `B` — поточний залишок, `r` — місячна ставка, `extra` — додатковий щомісячний платіж у копійках.
- Дата першого платежу: якщо в боргу задано `payment_day`, береться найближча дата з цим числом (сьогодні або пізніше; якщо в місяці менше днів — останній день місяця), інакше — та сама дата через 1 місяць від `today` (затиск дня). Кожен наступний платіж — +1 місяць із затиском дня до останнього дня місяця за днем першого платежу.
- Термін `n`: `term_months` з параметра (1..600); інакше з `due_date` — кількість місячних платежів від першого платежу до `due_date` включно (мінімум 1); інакше для `mode=minimum` — симуляція без фіксованого `n`; якщо `n` досі невідомий — `422 TERM_REQUIRED`.
- `mode=annuity`: базовий платіж `P = B * r * (1+r)^n / ((1+r)^n − 1)`, при `r = 0` — `P = B / n`; `P` округлюється half-up. Симуляція по місяцях: `interest = round(B_prev * r)`, `payment = min(B_prev + interest, P + extra)`, `principal = payment − interest`, `B_new = B_prev − principal`. Якщо `principal <= 0` — `422 PAYMENT_TOO_SMALL` («платіж не покриває відсотки»).
- `mode=differentiated`: `basePrincipal = round(B / n)`; щомісяця `interest = round(B_prev * r)`, `principal = min(B_prev, basePrincipal + extra)`, `payment = interest + principal`.
- `mode=minimum`: потрібен `minimum_payment_minor` (`422 MIN_PAYMENT_REQUIRED`); `planned = min_payment + extra`, `payment = min(B_prev + interest, planned)`, `principal = payment − interest`; якщо `principal <= 0` — `422 PAYMENT_TOO_SMALL`; симуляція до нуля.
- Симуляція триває до `B <= 0`, максимум 600 місяців (`422 SCHEDULE_TOO_LONG`). Останній рядок завжди має `payment = B_prev + interest` і `B = 0`.
- Кожен рядок: `{ date, payment_minor, interest_minor, principal_minor, remaining_minor }`; підсумок: `total_payment_minor`, `total_interest_minor`, `months`.

### 7.7 Стратегії погашення

`GET /api/life/debts/strategy?strategy=snowball|avalanche&extra_minor=`

- Працює лише з відкритими боргами `direction = 'owe'` (залишок > 0, не видалені).
- Порядок: `snowball` — за зростанням залишку; `avalanche` — за спаданням `interest_rate_bps` (при рівності — за зростанням залишку).
- Симуляція по місяцях, максимум 600: на кожен борг нараховується `interest = round(B * r)`. Обовʼязковий платіж = `minimum_payment_minor`, якщо заданий, інакше `interest` (при `rate = 0` — 0). Загальний платіж по боргу = обовʼязковий + отриманий `extra` (не більше `B + interest`); `principal_reduction = max(0, payment − interest)`. Якщо платіж менший за відсотки, різниця не капіталізується (залишок не зростає) — такий борг просто не зменшується. Додатковий бюджет `extra_minor` повністю йде в борг з найвищим пріоритетом; після його закриття — в наступний. Звільнені обовʼязкові платежі закритих боргів додаються до доступного бюджету (rollover).
- Відповідь: список боргів у порядку пріоритету, `payoff_month` кожного, загальні `months`, `total_interest_minor`, `total_paid_minor`, `feasible` (false, якщо за 600 місяців не всі закрились). Борги з `rate > 0` без мінімального платежу й без отримання extra можуть лишатись у `feasible = false` — UI підказує заповнити мінімальний платіж.

## 8. API

### 8.1 Формат

- Успіх: `200`/`201`, тіло `{ "data": ... }`.
- Помилка: `{ "error": { "code": "...", "message": "українською", "fieldErrors": { "поле": "текст" } } }`.
- Коди помилок: `VALIDATION_ERROR` (400), `UNAUTHENTICATED` (401), `FORBIDDEN_EMAIL` (403), `NOT_FOUND` (404), `CONFLICT` (409), `ARCHIVE_REQUIRED` (409), `OVERPAYMENT` (422), `PAYMENT_TOO_SMALL` (422), `TERM_REQUIRED` (422), `MIN_PAYMENT_REQUIRED` (422), `SCHEDULE_TOO_LONG` (422), `INTERNAL` (500).
- Авторизація: `Authorization: Bearer <access_token>` (Android) або cookie (веб). Відсутність/прострочений токен → `401`.
- Мутації: `POST` створює (клієнтський `id`); `PATCH /[id]` частково оновлює; `DELETE /[id]` — soft-delete або архів за правилами сутності.
- `GET /api/life/bootstrap` → `{ settings: { timezone, week_starts_on, today }, accounts, categories, projects, system_categories }` (активні, не архівні).
- `GET /api/life/today?date=` → `{ date, tasks_due, tasks_overdue, tasks_no_date, time_blocks, finance_summary, recurring_due, debts_upcoming, net_worth_summary }`.

### 8.2 Ресурси

- **Задачі:** `GET/POST /api/life/tasks` (фільтри `project_id`, `status`, `from`, `to`, `parent_task_id`), `GET/PATCH/DELETE /api/life/tasks/[id]`. `PATCH` зі `status: "done"` ставить `completed_at` і може повернути `next_task`.
- **Проєкти:** `GET/POST /api/life/projects`, `PATCH /api/life/projects/[id]` (архів через `archived_at`), `DELETE` — `409 ARCHIVE_REQUIRED`, якщо є невидалені задачі, інакше soft-delete.
- **Рахунки:** `GET/POST /api/life/accounts`, `PATCH /api/life/accounts/[id]`. `DELETE` → `409 ARCHIVE_REQUIRED`, якщо рахунок згадується в транзакціях/платежах/шаблонах, інакше soft-delete.
- **Категорії:** `GET/POST /api/life/categories`, `PATCH /api/life/categories/[id]` (системні — заборонено змінювати назву/тип/архівувати). `DELETE` аналогічно рахункам (`409 ARCHIVE_REQUIRED` при використанні).
- **Транзакції:** `GET /api/life/transactions?from=&to=&account_id=&category_id=&kind=&search=&limit=&offset=` (limit за замовчуванням 50, макс 200), `POST /api/life/transactions`, `GET/PATCH/DELETE /api/life/transactions/[id]`.
- **Бюджети:** `GET /api/life/budgets?month=YYYY-MM` (по категоріях: `planned`, `spent`, `remaining`, `percent`), `PUT /api/life/budgets` (`{ category_id, month, planned_minor }`, upsert), `DELETE /api/life/budgets?category_id=&month=`.
- **Фінанси:** `GET /api/life/finance/summary?month=`, `GET /api/life/finance/analytics?from=&to=&group_by=category|month`, `GET /api/life/finance/forecast?month=`.
- **Регулярні:** `GET/POST /api/life/recurring`, `PATCH/DELETE /api/life/recurring/[id]`, `POST /api/life/recurring/[id]/confirm`.
- **Цілі накопичень:** `GET/POST /api/life/sinking-funds`, `PATCH/DELETE /api/life/sinking-funds/[id]`, `POST /api/life/sinking-funds/[id]/contributions`, `PATCH/DELETE /api/life/sinking-funds/[id]/contributions/[contributionId]`.
- **Майно:** `GET/POST /api/life/assets` (створення разом з першою оцінкою), `PATCH/DELETE /api/life/assets/[id]`, `POST /api/life/assets/[id]/valuations`, `PATCH/DELETE /api/life/assets/[id]/valuations/[valuationId]`.
- **Net worth:** `GET /api/life/net-worth?months=12` (1..60) → `{ series: [{ month, liquid_minor, assets_minor, receivables_minor, debts_minor, net_minor }], current: {...} }`.
- **Борги:** `GET/POST /api/life/debts` (фільтри `direction`, `status=open|closed`), `GET/PATCH/DELETE /api/life/debts/[id]`, `POST /api/life/debts/[id]/payments`, `PATCH/DELETE /api/life/debt-payments/[id]`, `GET /api/life/debts/[id]/schedule`, `GET /api/life/debts/strategy`.
- **Авторизація для Android:** `POST /api/life/auth/login`, `POST /api/life/auth/refresh`, `POST /api/life/auth/logout`.
- **Веб-логін:** server action на `/life/login`, cookie-сесія Supabase SSR.

## 9. Веб (ПК)

- Маршрути: `/life/login`, `/life` (Сьогодні), `/life/tasks` (+ `/life/tasks/[id]`), `/life/finance` (огляд), `/life/finance/transactions`, `/life/finance/budgets`, `/life/finance/analytics`, `/life/finance/recurring`, `/life/finance/funds`, `/life/finance/assets`, `/life/finance/net-worth`, `/life/debts`, `/life/debts/[id]`, `/life/settings`.
- Layout `/life`: сайдбар на ПК, нижня навігація на вузьких екранах; перемикач місяця на фінансових екранах; порожні стани з підказками; українські підписи, суми у форматі `1 234,56 ₴`.
- Форми: валідація zod на сервері + inline-помилки; кнопки зі станом завантаження; захист від подвійного submit (ідемпотентний UUID); підтвердження видалення для грошових записів.
- PWA: `public/life/manifest.webmanifest` (`start_url: /life`, `scope: /life`, `display: standalone`, іконки `public/life/icons/*`), метадані в `src/app/life/layout.tsx`, мінімальний service worker `public/life/sw.js` (кеш оболонки та статики; API-запити не кешуються), реєстрація лише для `/life` (не конфліктує зі скопом магазину).
- Next.js 16: перед написанням коду читати релевантні гайди в `node_modules/next/dist/docs/` (вимога `AGENTS.md`).

## 10. Android APK

- Проєкт `apps/life-os`: власні `settings.gradle.kts`, `build.gradle.kts`, `gradle/libs.versions.toml`, `gradlew.bat`, модуль `app`.
- `applicationId = "com.vvcrm.lifeos"`, `namespace = "com.vvcrm.lifeos"`, `versionCode = 1`, `versionName = "1.0.0"`, `compileSdk = 35`, `targetSdk = 35`, `minSdk = 26`, JVM 17.
- Стек: Kotlin 2.0.21, Compose BOM (як у сусідньому застосунку), Material3, Material Icons Extended, Navigation Compose, Lifecycle ViewModel Compose, kotlinx.serialization JSON, DataStore Preferences, HttpURLConnection, JUnit. Без Room/Ktor/Hilt у Фазі 1.
- Мережа: базовий URL з `local.properties` (`LIFE_OS_URL`, fallback на наявний `CRM_SERVER_URL`/дефолт CRM), тільки HTTPS; заголовки `Authorization: Bearer`, `Content-Type: application/json`; таймаути як у `ClientApiClient` (12 с connect, 15 с read); парсинг єдиного формату `{data}`/`{error}`.
- Екрани: Login, Today (Сьогодні), Tasks (список/фільтри/проєкти), Task details (підзадачі, повтор, тайм-блок, нагадування), Finance (огляд, транзакції, план/факт, аналітика, регулярні, цілі, майно, net worth), Debts (список, деталі, графік, стратегії), Settings (вихід, час кешу, версія). Нижня навігація: Сьогодні, Задачі, Фінанси, Борги; FAB — швидке створення (задача/витрата/дохід/платіж боргу).
- Кеш читання: останні успішні відповіді `/today`, `/bootstrap`, списків задач, поточного місяця фінансів, боргів зберігаються в DataStore разом із `cached_at`. Без мережі екран показує кеш і банер «Офлайн · дані станом на …»; кнопки створення/редагування вимкнені з поясненням. Після успішного запису кеш інвалідується/оновлюється.
- Сесія: DataStore зберігає `access_token`, `refresh_token`, `expires_at`, email; авто-refresh за 60 с до прострочення; 401 → одна спроба refresh → інакше вихід на логін. При офлайн-старті з валідним токеном відкривається кеш; після появи мережі — синк.
- Нагадування: локальні через `AlarmManager` + `BroadcastReceiver` + `BOOT_COMPLETED`; дозвіл `POST_NOTIFICATIONS` (Android 13+) запитується після логіна. Правила: задачі — за `remind_at`; регулярні платежі — у день `next_occurrence` о 10:00; борги — у найближчу дату платежу (`payment_day` або `due_date`) о 10:00. Повідомлення українською, тап відкриває відповідний екран. Розклад оновлюється після кожного успішного завантаження даних. Часовий пояс: нагадування плануються в системному поясі пристрою; якщо він відрізняється від `timezone` профілю, Settings показує попередження.
- Збірка: `apps/life-os/gradlew.bat :app:assembleRelease` (release підписується debug-ключем, як у наявному APK, для особистого сайдлоуду; minify як у сусідньому проєкті). Після успішної збірки APK копіюється в `public/downloads/life-os.apk`; у QA-звіт пишеться `sha256`.
- Стрінги українською; темна/світла тема за системою; touch targets ≥ 48dp; контраст і content descriptions для іконок.

## 11. Помилки, офлайн, час

- Українські повідомлення про помилки; для форм — `fieldErrors`.
- Грошові мутації без оптимістичного UI: чекаємо відповідь сервера, потім оновлюємо екран.
- Подвійний submit захищений клієнтським UUID + upsert-семантикою.
- Архівні/видалені сутності не приймаються в нових записах; в історії лишаються.
- Веб без мережі показує помилку з кнопкою повтору; офлайн-дані у вебі не кешуються.
- Час на сервері: дати операцій і межі місяця — у `timezone` профілю; `timestamptz` — UTC. У тестах явно покриваються межі дня/місяця Europe/Kyiv.

## 12. Тестування і QA-сесії

### 12.1 Автотести

- **Vitest (TS):** доменні функції в `src/lib/__tests__/life-*.test.ts`: баланси (дохід/витрата/переказ, архів/видалення), план/факт і межі місяця, парсинг/форматування грошей, повторення й затиск днів (31 січня → 28 лютого → 31 березня, високосний рік), прогноз (прострочені входження, `end_date`), sinking funds, історія net worth, графіки боргів (0%, ануїтет, диференційований, тільки мінімум, extra, останній платіж, замалий платіж, TERM_REQUIRED, ліміт 600), стратегії (порядок, rollover, feasible), переплата, валідація zod, allowlist/ownership.
- **API-роути:** тести обробки помилок/конвертації відповідей на замоканих сервісах; ручна перевірка на реальному Supabase у QA.
- **JUnit (Kotlin):** парсинг/форматування сум, серіалізація кешу, розрахунок найближчих дат нагадувань.
- **Спільні фікстури:** таблиця кейсів парсингу/форматування сум у `tests/fixtures/life-os/money-cases.json`, яку читають і Vitest, і Gradle-тест (через копіювання в test resources або відносний шлях).
- Кожна віха: `npm test` (або цільові тести), `npm run build`, `gradlew :app:testDebugUnitTest :app:assembleRelease` — усе зелене.

### 12.2 QA-сесії

- Після кожної віхи M0–M5 і перед кожним релізом APK.
- Звіт: `docs/life-os/qa/YYYY-MM-DD-mN-qa.md` (за шаблоном скіла `life-os-qa`): дата, віха, коміт, веб-URL, шлях до APK + `sha256` + `versionName/versionCode`; результати автотестів і збірок; ручний чекліст із pass/fail; баги з severity; рішення go/no-go.
- Мінімальний ручний чекліст: логін/сесія/refresh; «Сьогодні»; швидке створення задачі й витрати; план/факт; переказ; прогноз; борг + платіж + повʼязана транзакція; net worth; офлайн-режим APK (кеш читається, запис заблокований); межа дня/місяця; подвійний submit; архівні сутності; нагадування.
- Розділення у звіті: «перевірено автоматично» / «перевірено на пристрої» / «потребує перевірки користувачем». Я не можу фізично тапати по телефону: якщо доступний `adb`/емулятор — перевіряю там, інакше пункти для ручної перевірки на твоєму пристрої лишаються відкритими до твого підтвердження.
- Go/no-go: віха не закривається з відкритими P0/P1; P2+ — у беклог.

## 13. Скіли та процес

### 13.1 Проєктні скіли (створюються у Фазі 0)

У `.claude/skills/<name>/SKILL.md` (за потреби дублюються в `.agents/skills/`):
- `life-os-android` — структура `apps/life-os`, конвенції Compose/навігації/мережі/кешу/нагадувань, команди збірки й копіювання APK, version bump, перевірка збірки. Тригер: будь-яка робота з Android-кодом.
- `life-os-finance` — інваріанти грошей, таблиці, формули 7.1–7.7, округлення, timezone, правила звʼязків борг↔бюджет. Тригер: фінансова логіка, міграції, розрахунки.
- `life-os-qa` — шаблон QA-звіту, чекліст по віхах, критерії go/no-go, порядок фіксації доказів. Тригер: завершення віхи або баг-фікс.

### 13.2 Наявні скіли у роботі

`brainstorming`, `writing-plans`, `executing-plans`, `test-driven-development`, `verification-before-completion`, `systematic-debugging`, `requesting-code-review`, `code-review-skill`, `nextjs-best-practices`, `nextjs-app-router-patterns`, `supabase`, `supabase-postgres-best-practices`, `database-schema-design`, `ui-ux-pro-max`/`frontend-design`/`impeccable-design-polish`.

На старті Фази 0 через `find-skills` перевіряю наявність якісних зовнішніх скілів по Jetpack Compose/Kotlin/Android; якщо знайдено — встановлюю, якщо ні — спираюсь на `life-os-android`. Уже встановлені скіли не перевстановлюються.

### 13.3 Цикл віхи

План (`writing-plans`, файл `docs/superpowers/plans/YYYY-MM-DD-life-os-mN-*.md`) → виконання (`executing-plans` + TDD) → перевірка (`verification-before-completion`) → ревʼю (`requesting-code-review`/self-review) → QA-сесія (`life-os-qa`) → звіт користувачу. У звіті вказуються використані скіли. Якщо скіл суперечить реальності проєкту — оновлюється скіл, а не ігнорується.

## 14. Віхи Фази 1

- **M0 — Фундація:** проєктні скіли; пошук зовнішніх Android-скілів; міграції `life_*` з RLS і системними категоріями; auth + allowlist; каркас `/api/life`; `/life/login` + захищений layout + PWA-маніфест/SW; Android-проєкт `apps/life-os` з логіном, сесією, DataStore, базовою навігацією; перша збірка APK; QA-сесія M0.
- **M1 — Задачі:** проєкти, задачі, підзадачі, пріоритети, дати, тайм-блоки, повторювані задачі, нагадування, екран «Сьогодні» (без фінансових карток), веб + Android; QA M1.
- **M2 — Фінанси-ядро:** рахунки, категорії, транзакції, перекази, баланси, місячний план/факт, швидкий ввід на «Сьогодні»; QA M2.
- **M3 — Фінанси-аналітика:** аналітика/тренди, регулярні платежі, прогноз, цілі накопичень, майно, історія net worth; QA M3.
- **M4 — Борги:** обидва напрямки, платежі, звʼязок з бюджетом, графіки, стратегії, нагадування, UI веб + Android; QA M4.
- **M5 — Полірування й реліз:** наскрізна QA, UX-полірування, фінальний APK у `public/downloads/life-os.apk`, деплой веб, документація; QA M5.

Кожна віха має власний план і завершується зеленими тестами, збірками й QA-звітом.

## 15. Ризики та помʼякшення

- **Розповзання обсягу:** усе нове — лише в беклог; обсяг Фази 1 зафіксований у розділі 2.
- **Доступи до Supabase/Vercel:** міграції й деплой потребують робочих env/клієнта; якщо чогось не вистачає — зупиняюсь і питаю, не вигадую.
- **Next.js 16 breaking changes:** читати `node_modules/next/dist/docs/` перед кодом (вимога `AGENTS.md`).
- **Округлення копійок:** усі формули покриті тестами; останній платіж закриває залишок точно.
- **Нотифікації на Android:** різні прошивки вбивають будильники; перевірка на реальному пристрої, інструкція в Settings/README.
- **Час і межі місяця:** єдине джерело `today` — сервер; тести на Europe/Kyiv і перехід місяця.
- **Змішування з CRM:** нові таблиці з префіксом `life_`, окремі маршрути `/life`, `/api/life`; наявні CRM-маршрути й тести не змінюються, крім акуратного розширення `src/proxy.ts`.
- **Безпека даних:** RLS на всіх таблицях, allowlist email, fail closed без env, Bearer/cookie перевірка в кожному сервісі.

## 16. Відхилення від попередніх розділів обговорення (свідомі уточнення)

1. **Net worth без окремих снімків:** замість `life_net_worth_snapshots` і кнопки «Зафіксувати місяць» історія net worth розраховується на вимогу з леджерів (транзакції, платежі, оцінки активів). Причина: снімки можуть розійтися з реальними даними й не працюють, якщо місяць пропущено. Для історії вартості активів додано `life_asset_valuations`.
2. **Статус боргу не зберігається:** `open|closed` обчислюється з залишку, щоб уникнути дрейфу даних.
3. **Повторювані задачі генеруються при завершенні:** пропущена задача лишається простроченою, дублі не створюються; для коректного затиску днів зберігається `recurrence_anchor_date` (і `anchor_date` у фінансових шаблонів).
4. **Інтеграція платежу з бюджетом** створює повʼязану транзакцію лише коли вказано рахунок; без рахунку платіж лишається обліковим записом боргу.

## 17. Визначення готовності Фази 1

- Усі віхи M0–M5 закриті з QA-звітами; відкритих P0/P1 немає.
- `npm test` і `npm run build` проходять; `gradlew :app:testDebugUnitTest :app:assembleRelease` проходить.
- Веб `/life` задеплоєно й доступний під `LIFE_OS_EMAIL`; APK `public/downloads/life-os.apk` встановлюється на пристрій.
- Сценарії критеріїв успіху (розділ 3) підтверджені в QA M5.
