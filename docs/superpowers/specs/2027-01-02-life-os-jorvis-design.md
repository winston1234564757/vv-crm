# Life OS · Джорвіс (Персональний ШІ-наставник, Аналітик і Автоматизатор)

- **Дата:** 02.01.2027
- **Статус:** ЗАТВЕРДЖЕНО ВЛАСНИКОМ (`02.01.2027`, у реалізації)
- **Гілка:** `life-os-m1` (0 змін у CRM-файлах, `src/types/database.ts` та `src/lib/utils/gemini.ts` недоторкані)
- **Затверджений підхід:** Підхід 1 («Повноцінний Джорвіс OS»: 2-рівневий 100% доступ + Gemini Function Calling + Пам’ять + Постійна аналітика + Craft Edition UI) · Варіант 1 виконання дій («1-тап картка-пакет» із чекбоксами та обов’язковим підтвердженням)

---

## 1. Навіщо і хто такий «Джорвіс»

**Джорвіс** — вбудований персональний ШІ-наставник, аналітик і контент-диспетчер усередині Life OS, який доповнює (але ніколи не ламає) детерміноване ядро V2. Якщо ключ відсутній або API тимчасово недоступний — увесь Life OS продовжує працювати на 100%.

### Три головні задачі Джорвіса
1. **Повний рентген 100% Life OS:** бачить усі дані власника (профіль «Я», фінанси, борги, пульс MobiMarket, 6-рівневу ієрархію від Мрій до Звичок, лічильники перенесень задач, сон/кроки/енергію з Mi Fitness, Вхідні, нотатки, щоденник, 9 сфер і правила дня) через комбінацію миттєвого гарячого зрізу + серверних Read-інструментів для глибокого копання за 30–365 днів.
2. **Автоматизація створення контенту й цілих структур:** за однією текстовою чи надиктованою фразою збирає зв’язаний пакет дій (напр. *Мрія → Ціль 12 тиж. → Проєкт → 6 Задач ≤20 хв → Звичка*, або *Витрата + Задача + Подія в Людях/Авто*), який власник застосовує в **1 тап** із можливістю зняти галочку з окремих пунктів.
3. **Постійна глибока аналітика, жорстка правда й пам’ять «старшого брата»:**
   - Знаходить розриви між задекларованими пріоритетами (`/life/me`) і фактичними діями, хронічні перенесення, витоки грошей перед боргами, застряглі проєкти та зв’язки між сном/режимом і зривами.
   - Запам’ятовує повторювані патерни, відмазки, сильні тригери й попередні обіцянки власника у прозорій редагованій таблиці пам’яті (`life_ai_memory`).

### Особистість і 3 режими тону
- **`brother` — «Старший брат» (за замовчуванням):** говорить живою українською на «ти», по-свійськи, як старший брат, який уже пройшов борги, власну справу й боротьбу з прокрастинацією. **Підйобує і ріже правду по реальних цифрах із БД**, але завжди на твоєму боці: без приниження, без моралі й без шаблонної ШІ-підлесливості («Чудове питання!», «Ти молодець!»). Коли ти реально вжарив (закрив Моноліт, тримаєш серію, зменшив борг) — по-чоловічому фіксує результат і підтримує темп.
- **`coach` — «Прямий стратег»:** максимальна концентрація на фактах, цифрах і кроках без жартів і підйобів.
- **`calm` — «Спокійний»:** бережний режим без тиску на дні виснаження.
- **Авто-захист важкої зміни (`heavy_shift`, Q&A 27.5):** коли активний режим OS `heavy_shift`, Джорвіс автоматично не наїжджає за невиконані стратегічні задачі й фокусується на збереженні ресурсу та критичних зобов’язаннях.
- **Заборона на вигадування фактів (Q&A 18.5):** у системному промпті суворо зафіксовано правило — жодних вигаданих чисел, дат чи мотивів; якщо даних за якийсь період немає, Джорвіс прямо каже, чого бракує.

---

## 2. Технічний стек Gemini API та безпека

- **SDK:** офіційний **`@google/genai` (`^3.12.0`)** (не застарілий `@google/generative-ai`).
- **Модель:** керується змінною оточення **`LIFE_OS_GEMINI_MODEL`**:
  - За офіційним скілом `gemini-api-dev`, лінійка `gemini-2.5-*` уже deprecated; стандартна швидка модель для щоденного чату та agentic tool calling — **`gemini-helium`** (1M контекст, оптимізована під інструменти та швидкі відповіді), альтернатива ультра-легкого Flash-класу — **`gemini-3.5-flash-lite`**.
  - Під час живого smoke-тесту на `GEMINI_API_KEY` перевіряємо фактичну доступність моделі й за потреби фіксуємо точний working ID у `LIFE_OS_GEMINI_MODEL` (у коді — єдина константа дефолту + env override).
- **Приватність даних:**
  - Усі виклики Gemini API працюють **суворо на сервері** (`src/app/api/life/jorvis/*`), авторизовані через `requireLifeApiUser()` (cookie або Bearer).
  - Передаємо **`store: false`** (де підтримується Interactions API) або stateless `generateContent` із власною історією з Supabase, щоб особисті фінанси, борги й нотатки не кешувалися 55 днів на серверах Google.
  - Ізольований клієнт `src/lib/life/ai/gemini-client.ts` (CRM-ний `src/lib/utils/gemini.ts` не чіпаємо): таймаут, до 2 retry на `429`/`503`, ліміт токенів і дружнє мапування помилок через `LifeApiError`.
  - У промпт НЕ передаються персональні дані клієнтів CRM (телефони, ПІБ покупців) — лише агрегований пульс магазину й підтверджені особисті виплати, як на `/life`.

---

## 3. Повний 2-рівневий доступ до Life OS

### Рівень 1: Гарячий контекст (`src/lib/life/ai/context-builder.ts`)
Збирається паралельно з чинних V2-сервісів за ~150–250 мс (~2.5–3.5К токенів у компактному структурованому вигляді) і завжди доступний Джорвісу при старті відповіді:
1. **Час і режим:** дата/година в `life_settings.timezone` (`Europe/Kyiv`), режим OS (`steady | shop | deep | heavy_shift | rest`), тижневий ритм (виконані/планові блоки), поточний екран, із якого відкрито Джорвіса (`context_route`).
2. **Профіль «Я» (`life_profile`):** орієнтир, цінності, сильні сторони, що дає/забирає енергію, топ-3 пріоритетні сфери, принципи, останні спостереження.
3. **Гроші, Борги та MobiMarket:**
   - Усі рахунки з поточними балансами (`formatMinor`), загальний ліквідний баланс, **вільні гроші до найближчого платежу**, дата найближчого платежу, кількість прострочених платежів.
   - Витрати сьогодні, за 7 днів, за поточний місяць (топ-8 категорій у ₴ і %) та доходи місяця.
   - Усі активні борги (назва, залишок тіла, ставка %, мін. платіж, найближча дата) + сумарний борг.
   - Пульс MobiMarket (кількість продажів сьогодні / за 7 днів, оборот 7д — із чіткою позначкою, що оборот ≠ особистий дохід!).
4. **Ієрархія цілей і справ:**
   - Активні **Мрії** (горизонт, сфера, прогрес %, бюджет, WOOP) і **Цілі** (спринт 4/12/52 тиж., прогрес %, сфера).
   - Активні **Проєкти** (сфера, tier, відкриті/виконані задачі, днів без оновлення).
   - Поточний фокус дня з `selectDayFocus`, топ-25 відкритих задач (на сьогодні + усі прострочені + топ за пріоритетом, обов’язково з `postpone_count`, `postpone_reason`, `estimated_minutes`, `logged_minutes`, `complexity_tier`, `area`), виконано за сьогодні/7д, та список **Шаблонів між клієнтами**.
   - Усі активні **Звички Elastic** (статус сьогодні `0..3`, поточна серія, тижнева ціль, економія для `limit`-звичок).
5. **Здоров’я, 9 Сфер і Вхідні:**
   - Останні 7 днів вимірювань (`life_measurements`: сон, кроки, енергія, вага, тренування — з позначкою джерела `health_connect` / `manual`) + підсумок КБЖВ за сьогодні (`life_meals`).
   - Кількість і топ-10 нерозібраних **Вхідних** (`journal`).
   - Короткий зріз 9 сфер: найближчі ДН (30 днів) та відкриті обіцянки в **Людях**, активні дефекти/ТО в **Авто**, відкриті події **Дому / Магазину / Розвитку / Особистого**, активні правила дня (`life_day_rules`).
6. **Пам’ять Джорвіса (`life_ai_memory`):** до 30 активних записів (пріоритет: закріплені → найважливіші → найсвіжіші).

### Рівень 2: Серверні Read-інструменти (Gemini Function Calling, до 5 кроків за запит)
Коли гарячого зрізу недостатньо для глибокого аналізу або конкретної відповіді, Джорвіс сам викликає read-only інструменти (кожний суворо обмежений `userId` власника):
1. `inspect_finance_deep` — історія транзакцій за 30–365 днів (`listAllTransactionsRaw`), порівняння місяців, бюджети/ліміти по категоріях, регулярні платежі, симуляція екстра-платежу по боргах (`−N днів / −M ₴ переплати` через `debts.ts`), чистий капітал.
2. `inspect_tasks_and_stalls` — усі задачі (включно з виконаними за 30–90 днів), анти-рейтинг перенесень (`postpone_count >= 2` із причинами), застряглі проєкти (>7 днів без руху), інкубатор ідей із `life_plans.body.incubator`.
3. `inspect_habits_and_health` — 30–90 днів історії `life_habit_logs`, `life_measurements` (сон, кроки, вага, енергія, тренування) та `life_meals` для пошуку реальних кореляцій.
4. `inspect_areas_deep` — усі картки (`life_area_entities`) та події (`life_area_events`) вибраної сфери або всіх сфер + доступ до каталогу 54 рецептів Кухні.
5. `search_journal_and_notes` — пошук по всьому журналу (нотатки, щоденник, перемоги, експерименти, Вхідні) за текстом, типом або сферою.
6. `inspect_priority_mirror` — 14/30/90-денне дзеркало «декларовані пріоритети в `/life/me` vs реальні виконані задачі, звички, витрати та події по 9 сферах».

---

## 4. Контент-двигун: 1-тап Картка-пакет дій (`propose_actions`)

Коли власник просить створити, декомпозувати, оновити чи спланувати будь-що — Джорвіс викликає інструмент **`propose_actions`** (декларативний, не пише в БД під час генерації). Сервер валідує пакет через сувору Zod-схему і зберігає його в `life_ai_messages.action_proposal` зі статусом `'pending'`.

### Підтримувані дії в одному зв’язаному пакеті (із `ref_id` зв’язками!)
Однією карткою Джорвіс може створити ціле дерево (наприклад, `ref_id: "dream-1"` → `parent_ref_id: "dream-1"` → `aim_ref_id: "goal-1"` → `project_ref_id: "proj-1"`), а сервер при застосуванні резолвить `ref_id` у реальні UUID у топологічному порядку:

| Тип дії (`type`) | Цільовий V2-сервіс / таблиця | Ключові поля |
|---|---|---|
| `create_dream` | `createAim` (`life_aims`, `kind='dream'`) | `ref_id?`, `title`, `area`, `horizon_years (1\|3\|5\|10)`, `complexity_tier`, `description`, `motivation`, `estimated_cost_minor?`, `obstacle?`, `if_then_plan?` |
| `create_goal` | `createAim` (`life_aims`, `kind='goal'`) | `ref_id?`, `parent_ref_id?` / `parent_id?`, `title`, `area`, `sprint_weeks (4\|12\|52)`, `complexity_tier`, `target_date?`, `target_value?`, `unit?`, `obstacle?`, `if_then_plan?` |
| `create_project` | `createProject` + `linkAimProject` | `ref_id?`, `aim_ref_id?` / `aim_id?`, `name`, `area`, `complexity_tier`, `description?`, `expected_result?` |
| `create_task` | `createTask` (`life_tasks`) | `ref_id?`, `project_ref_id?` / `project_id?`, `aim_ref_id?` / `aim_id?`, `title`, `area?`, `priority (0..3)`, `due_date?`, `estimated_minutes?`, `complexity_tier (1\|2\|3)`, `interruptible?`, `notes?`, `subtasks?: string[]` |
| `update_task` | `updateTask` / `logTaskMinutes` | `task_id`, `due_date?`, `priority?`, `status?`, `estimated_minutes?`, `add_minutes?` |
| `create_task_template` | `createTaskTemplate` (`life_task_templates`) | `title`, `area`, `estimated_minutes (<=20)`, `priority?`, `notes?` |
| `create_habit` | `createHabit` (`life_habits`) | `title`, `area`, `kind ('boolean'\|'count'\|'duration'\|'limit')`, `complexity_tier`, `weekly_target (1..7)`, `mini_label?`, `plus_label?`, `elite_label?`, `cost_per_unit_minor?`, `linked_aim_ref_id?` / `linked_aim_id?` |
| `create_area_entity` | `createAreaEntity` (`life_area_entities`) | `ref_id?`, `area`, `kind ('person'\|'vehicle'\|'household'\|'recipe'\|'skill')`, `title`, `notes?`, `metadata?` |
| `create_area_event` | `createAreaEvent` (`life_area_events`) | `area`, `kind`, `entity_ref_id?` / `entity_id?`, `project_ref_id?`, `title`, `body?`, `occurred_on`, `due_date?`, `estimate_minor?` |
| `create_journal_entry` | `savePlan` (`journal`) | `kind ('thought'\|'note'\|'diary'\|'win'\|'experiment')`, `title`, `text`, `area?`, `hypothesis?` |
| `create_day_rule` | `createDayRule` (`life_day_rules`) | `title`, `conditions`, `action` |
| `create_transaction` | `createTransaction` (`life_transactions`) | `kind ('expense'\|'income')`, `amount_minor (>0 int)`, `account_id`, `category_name` (авто-резолв як у `2.1.1`), `occurred_on`, `note?` — **окремий візуальний бейдж «Гроші»** |
| `save_memory` | `upsertAiMemory` (`life_ai_memory`) | `category`, `fact`, `evidence`, `importance (1..5)` |

### Інваріанти виконання (`POST /api/life/jorvis/actions/apply`)
- **Явне підтвердження:** нічого з пакету не записується до натискання «Застосувати вибране».
- **Вибіркове застосування:** клієнт передає масив вибраних `action_ids[]` (можна зняти галочку з будь-якої дії перед запуском).
- **Ідемпотентність:** повторний клік по вже застосованому `message_id` / `insight_id` повертає збережений `applied_result` без дублювання сутностей і без повторного списання грошей (транзакції отримують стабільний детермінований UUID із `proposal_id + action_id`).
- **Фінансовий контракт (`02-MONEY.md`):** суми виключно в цілих копійках `amount_minor`, перевірка належності `account_id`, без автоматичного погашення боргів (для боргу Джорвіс може лише порахувати сценарій і дати пряму кнопку-перехід у `/life/debts`).

---

## 5. Постійна аналітика, «Прожарка» та Пам’ять

### 3 типи аналітичних артефактів (`life_ai_insights`)
1. **`daily_pulse` (Пульс Джорвіса на головній `/life`):**
   - Короткий влучний заголовок + 2–3 речення жорсткого або мотивуючого інсайту по поточному дню + 1 конкретна дія + кнопка «Розібрати в чаті».
   - **0 мс затримки SSR `/life`:** сервер читає лише кеш із `life_ai_insights` за сьогодні; якщо свіжого запису немає (або минуло >8 год), клієнтський компонент тихо викликає `POST /api/life/jorvis/insights` (`kind: 'daily_pulse'`) у фоні (з rate-limit захистом не частіше 1 разу на 2 години, крім ручної кнопки «Оновити»).
2. **`roast` («Жорстка прожарка»):**
   - Глибокий аналіз останніх 14–30 днів у структурованому форматі:
     - **Де ти себе дуриш** (розриви між `/life/me` і фактом, топ-перенесення, застій проєктів).
     - **Гроші й борги без рожевих окулярів** (витоки по категоріях vs найближчі платежі).
     - **Де ти реально красавчик** (підтверджені цифрами перемоги й серії).
     - **План на 72 години** + готова 1-тап картка дій (`propose_actions`)!
3. **`weekly_audit` (Тижневий розбір):**
   - Чесний тижневий зріз по всіх сферах із динамікою до попереднього тижня, збережений в історії інсайтів.

### Пам’ять Джорвіса (`life_ai_memory`)
- Джорвіс може пропонувати або фіксувати короткі спостереження про тебе (патерни, повторювані відмазки, що тебе реально вмикає, обіцянки з діалогів) із посиланням на докази.
- Ти маєш **100% контроль** на вкладці «Пам’ять» у `/life/jorvis`: додати власний факт/правило («ніколи не плануй складні задачі після 20:00»), закріпити важливе або видалити/архівувати хибний висновок.

---

## 6. Схема БД Supabase (1 чиста міграція)

Новий файл: `supabase/migrations/20270102180000_life_jorvis_ai.sql` (суворо адитивна, 0 змін у таблицях CRM, RLS з оптимізованим `(select auth.uid()) = user_id` за `security-rls-performance.md`):

- **`public.life_ai_settings`**: `user_id uuid primary key references auth.users(id) on delete cascade`, `tone text not null default 'brother' check (tone in ('brother','coach','calm'))`, `auto_daily_pulse boolean not null default true`, `show_home_card boolean not null default true`, `custom_instructions text not null default '' check (char_length(custom_instructions) <= 1000)`, `updated_at timestamptz not null default now()`.
- **`public.life_ai_threads`**: `id uuid primary key default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `title text not null check (char_length(title) between 1 and 140)`, `context_route text`, `pinned boolean not null default false`, `last_message_at timestamptz not null default now()`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`, `deleted_at timestamptz`.
- **`public.life_ai_messages`**: `id uuid primary key default gen_random_uuid()`, `thread_id uuid not null references public.life_ai_threads(id) on delete cascade`, `user_id uuid not null references auth.users(id) on delete cascade`, `role text not null check (role in ('user','assistant'))`, `content text not null`, `tool_trace jsonb not null default '[]'::jsonb`, `action_proposal jsonb`, `action_status text not null default 'none' check (action_status in ('none','pending','applied','partial','dismissed'))`, `applied_result jsonb`, `model text`, `usage_tokens jsonb`, `created_at timestamptz not null default now()`.
- **`public.life_ai_memory`**: `id uuid primary key default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `category text not null check (category in ('pattern','excuse','strength','commitment','preference'))`, `fact text not null check (char_length(fact) between 1 and 400)`, `evidence text not null default '' check (char_length(evidence) <= 400)`, `importance smallint not null default 3 check (importance between 1 and 5)`, `pinned boolean not null default false`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()`, `archived_at timestamptz`.
- **`public.life_ai_insights`**: `id uuid primary key default gen_random_uuid()`, `user_id uuid not null references auth.users(id) on delete cascade`, `kind text not null check (kind in ('daily_pulse','roast','weekly_audit'))`, `day date not null`, `tone text not null default 'brother'`, `headline text not null check (char_length(headline) between 1 and 180)`, `body text not null`, `metrics_snapshot jsonb not null default '{}'::jsonb`, `action_proposal jsonb`, `action_status text not null default 'none' check (action_status in ('none','pending','applied','partial','dismissed'))`, `applied_result jsonb`, `dismissed_at timestamptz`, `created_at timestamptz not null default now()`.

Індекси: по `(user_id, last_message_at desc) where deleted_at is null` на `threads`; `(thread_id, created_at asc)` та `(user_id, created_at desc)` на `messages`; `(user_id, pinned desc, importance desc) where archived_at is null` на `memory`; `(user_id, kind, day desc, created_at desc)` на `insights`.

---

## 7. API-контракти (`/api/life/jorvis/*`)

Усі маршрути захищені `requireLifeApiUser()`, повертають `Cache-Control: private, no-store`:
- `GET /api/life/jorvis/threads` · `POST /api/life/jorvis/threads` · `DELETE /api/life/jorvis/threads/[id]` — керування діалогами та читання історії.
- `POST /api/life/jorvis/chat` — приймає `{ threadId?, message, contextRoute?, toneOverride? }`, зберігає `user` повідомлення, запускає цикл Gemini (до 5 кроків Read-інструментів + опціональний `propose_actions`), **стрімить відповідь через SSE** (`status` → `tool` → `delta` → `proposal` → `done`), зберігає `assistant` повідомлення в Supabase.
- `POST /api/life/jorvis/actions/apply` — приймає `{ sourceType: 'message' | 'insight', sourceId, actionIds: string[] }`, валідує та виконує вибрані дії атомарно/послідовно з резолвом `ref_id` і захистом від дублів.
- `POST /api/life/jorvis/actions/dismiss` — позначає пакет дій як `'dismissed'`.
- `GET /api/life/jorvis/insights` · `POST /api/life/jorvis/insights` (`kind: 'daily_pulse' | 'roast' | 'weekly_audit'`, `force?: boolean`) · `PATCH /api/life/jorvis/insights/[id]` (`dismiss`).
- `GET /api/life/jorvis/memory` · `POST /api/life/jorvis/memory` · `PATCH /api/life/jorvis/memory/[id]` · `DELETE /api/life/jorvis/memory/[id]`.
- `GET /api/life/jorvis/settings` · `PATCH /api/life/jorvis/settings`.

---

## 8. Інтерфейс у каноні Rhythm 2.0 Craft Edition (`DESIGN.md`)

Дотримуємося тритонової системи матеріалів (`#F5F5F3` полотно / `#141518` Obsidian / `#FFFFFF` Studio Cards / 0% AI-слопу, без дешевих фіолетових зірочок, `impeccable --json` → `[]`):

1. **Повна студія `/life/jorvis` (`JorvisWorkspace.tsx`):**
   - **Obsidian Hero Header:** назва **Джорвіс**, статус живого доступу («Бачить 100% Life OS · режим дня»), 3-сегментний перемикач тону (`Старший брат / Стратег / Спокійний`).
   - **Вкладки (`SegmentedControl`):**
     - **Чат:** компактна ліва колонка тредів на ПК (і випадайка/шторка на 390px), стрічка повідомлень зі стримінгом, акуратні плашки «Копнув: Фінанси · Задачі» (щоб видно було, звідки він взяв факти), інтерактивна **1-тап Картка-пакет дій** (`ActionProposalCard.tsx`) із чекбоксами, бейджами сфери й суми та 1 кнопкою «Застосувати (N)», поле вводу з мікрофоном (`Dictation`) + 4 швидкі чіпси (*«Прожар мій тиждень»*, *«Що робити прямо зараз?»*, *«Розклади ідею в проєкт»*, *«Гроші й борги: правда»*).
     - **Прожарка й Інсайти:** велика кнопка «Прожарити зараз» + «Тижневий розбір», картка останньої прожарки з візуальними секціями (де себе дуриш / гроші / де красавчик / 72 години + 1-тап пакет дій) та історія попередніх розборів.
     - **Пам’ять про мене:** згруповані картки фактів (`Патерни · Відмазки · Сильні сторони · Обіцянки · Правила`), кнопка «+ Додати правило для Джорвіса», закріплення і видалення в 1 клік, плюс поле «Особисті інструкції Джорвісу».
2. **Глобальна шторка `JorvisQuickDrawer.tsx` у `LifeShell.tsx`:**
   - Доступна з будь-якої сторінки (кнопка «Джорвіс» у сайдбарі ПК + в компактному хедері телефона + шорткат `Alt+J`).
   - Передає поточний `pathname` як `contextRoute`, щоб на `/life/debts` чи `/life/plans` Джорвіс одразу розумів, на що ти дивишся, плюс кнопка «На весь екран → `/life/jorvis`».
3. **Жива картка «Джорвіс каже» на головній `/life` (`JorvisPulseCard.tsx`):**
   - Компактна Obsidian-картка з денним інсайтом/підйобом (0 мс затримки SSR), кнопкою «Розібрати →» (відкриває діалог з цим контекстом) і «Сховати на сьогодні».

---

## 9. Межі Етапу 1 і подальший Етап 2 (Android `2.2`)

- **Етап 1 (цей дизайн-док):** БД-міграція + Повний 2-рівневий мозок на `@google/genai` + 13 типів Write-дій у 1-тап пакетах + `/life/jorvis` + Глобальна шторка + Жива картка на `/life` → **одразу працює і на ПК, і в твоєму Android `2.1.1` через WebView з голосовим диктуванням!**
- **Етап 2 (після обкатки на реальному щоденному використанні):** нативна кнопка «Сказати Джорвісу» у віджеті робочого столу Android `2.2` + фонові вечірні/ранкові пуш-підйоби за бажанням.

---

## 10. Критерії приймання (QA Gate)

1. `supabase/migrations/20270102180000_life_jorvis_ai.sql` застосована, RLS-ізоляція між двома користувачами підтверджена.
2. `npx vitest run src/lib/__tests__/life-` — 100% PASS (нові тести на контекст-білдер, Zod-валідацію `propose_actions`, резолв `ref_id` дерева Мрія→Ціль→Проєкт→Задачі, ідемпотентність застосування, фінансові копійки, адаптацію тону під `heavy_shift` і мок Gemini tool-loop).
3. `npx tsc --noEmit` = 0 помилок (0 `any`), `eslint` на всіх нових/змінених файлах = 0 помилок, `IMPECCABLE_CONTEXT_DIR=docs/life-os/design npx impeccable --json` = `[]`.
4. `npm run build` (`next build --webpack`) = exit 0.
5. Жива перевірка на реальному `GEMINI_API_KEY`: Джорвіс бачить реальні цифри, виконує Read-інструмент, генерує зв’язаний пакет дій (напр., Ціль + Проєкт + Задачі), застосування в 1 клік створює реальні записи в Supabase, повторний клік не створює дублів.
6. 0 змін у CRM-файлах; прод-деплой тільки після окремого підтвердження власника через чистий detached worktree.
