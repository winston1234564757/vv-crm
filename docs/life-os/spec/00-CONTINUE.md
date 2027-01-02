# Передача контексту · 30.12.2026

## 02.01.2027 · 120 · Продакшн-хотфікс F9 Джорвіса: `503/429` retry + Flash failover + відновлення обрізаного JSON + 1-рядкова кнопка сайдбара

За першим живим тестом власника на проді усунено два реальні інциденти Gemini API та візуальну дрібницю в `LifeShell.tsx`:

- **`f460b75` (`dpl_xSaVMunMo8Fg9D8vyh3k71SdS5dx`):**
  - Піднято `maxOutputTokens` (`8192` для Прожарки/Тижневого розбору, `2048` для Пульсу дня, `4096` для чату) + `thinkingBudget` guard для `gemini-2.5-*`, фільтр `!part.thought` у стримінгу чату та 3-рівневий `parseInsightModelOutput` із відновленням обрізаного JSON + retry без thinking при порожній відповіді (закрило `Unexpected end of JSON input`).
  - Кнопку **`Джорвіс Alt+J`** у сайдбарі `LifeShell.tsx` вирівняно в один рівний рядок (`whitespace-nowrap`).
- **`387cec7` (`dpl_3dj5RtiN5hJ12aWcvtfVHYoTg9rA`, поточний прод):**
  - Додано 1-разовий retry (`1.2 с`) + автоматичне перемикання по всьому пулу Flash-моделей (`gemini-helium` → `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-2.5-flash` → `gemini-2.5-flash-lite`) при `404`, **`503 UNAVAILABLE / high demand`** та `429` — як у чаті, так і в Прожарці/Інсайтах.
  - Сирі JSON-помилки Google замінено на чисті українські повідомлення (`mapGeminiError`).
- **Свіжа верифікація:** `life-jorvis-ai.test.ts` **10/10 PASS** (регресії на обрізаний JSON, `503 UNAVAILABLE` failover і чисті помилки), `eslint` **0**, Vercel Production build **69/69 (`DEPLOY_EXIT=0`, `WORKTREE_DIRTY_COUNT=0`)**, 0 CRM-файлів зачеплено.
- **Поточний стан прода (`02.01.2027`):** `https://mobimarket-ua.vercel.app` → **`dpl_3dj5RtiN5hJ12aWcvtfVHYoTg9rA`** (`READY`, попередній — `dpl_xSaVMunMo8Fg9D8vyh3k71SdS5dx`), релізний код F9 `2aa42c3` + `f460b75` + `387cec7`, 53 маршрути `/api/life/*`, 17 міграцій Supabase, Android APK `2.1.1 (22)` незмінний (`2 762 428` байт).
- **Наступний крок (і критерій завершення):** власник тестує на живому проді [`https://mobimarket-ua.vercel.app/life/jorvis`](https://mobimarket-ua.vercel.app/life/jorvis) (і в Android `2.1.1` WebView): «Жорстку прожарку», живий чат із 1-тап карткою дій (`Мрія → Ціль → Проєкт → Задачі` / витрата), вкладку «Пам’ять про мене» та картку Пульсу на `/life`, і дає фідбек для тюнінгу або наступного кроку (напр. Етап 2 — нативна кнопка Джорвіса у віджеті Android `2.2` або фічі з V2.5).

## 02.01.2027 · 119 · Опубліковано на проді F9 «Джорвіс» — персональний ШІ-наставник («старший брат»), 100% доступ до Life OS, 1-тап автоматизація контенту та постійна аналітика (Gemini API)

За прямим рішенням власника спроєктовано ([дизайн-специфікація](../../superpowers/specs/2027-01-02-life-os-jorvis-design.md)) і повністю реалізовано **Етап 1 Джорвіса** (Підхід 1 + Варіант 1 «1-тап картка-пакет», 0 змін у CRM-файлах, `src/types/database.ts` та `src/lib/utils/gemini.ts` недоторкані):

- **База даних Supabase (1 чиста адитивна міграція, 17-та в Life OS):**
  - `supabase/migrations/20270102180000_life_jorvis_ai.sql` застосована в `oihiryfvnsxdchwymbge`: `life_ai_settings`, `life_ai_threads`, `life_ai_messages`, `life_ai_memory`, `life_ai_insights` — на кожній підтверджено `rls_enabled = true`, оптимізована owner-only політика `(select auth.uid()) = user_id` (плюс перевірка належності `thread_id` на `life_ai_messages`), `anon_select = false`, часткові індекси та `updated_at`-тригери.
- **Ядро Джорвіса (`src/lib/life/ai/*`, офіційний `@google/genai@3.12.0`):**
  - **2-рівневий 100% доступ до Life OS:** гарячий повний зріз у кожному запиті (`context-builder.ts` — режим OS, профіль «Я», баланси/вільні гроші/борги/витрати/MobiMarket, усі Мрії/Цілі/Проєкти, топ задачі з `postponement_count` і причинами, шаблони, звички Elastic, 7д сну/кроків Mi Fitness, Вхідні, 9 сфер, правила дня, пам’ять Джорвіса) + **6 серверних Read-інструментів** (`tools.ts`: `inspect_finance_deep` із симуляцією екстра-платежу по боргах, `inspect_tasks_and_stalls`, `inspect_habits_and_health`, `inspect_areas_deep` + 54 рецепти, `search_journal_and_notes`, `inspect_priority_mirror`).
  - **Особистість і 3 режими тону (`prompts.ts`):** `Старший брат` (дефолт: живий фактовий підйоб + чесна мотивація без води й приниження), `Стратег`, `Спокійний` + авто-захист `heavy_shift` (Q&A 27.5 — без тиску за стратегічні задачі у важку зміну) та заборона вигадувати цифри.
  - **Контент-двигун `propose_actions` (`proposals.ts`, `action-executor.ts`):** 13 типів дій (Мрії, Цілі, Проєкти + `life_aim_projects`, Задачі з підзадачами, Оновлення/тайм-лог задач, Шаблони ≤20 хв, Звички Elastic, Картки й події 9 сфер, Нотатки/Вхідні, Правила дня, Витрати/Доходи у цілих копійках з авто-резолвом категорій, Пам’ять). Топологічне сортування дерева `ref_id` (`Мрія → Ціль → Проєкт → Задачі`) та детермінована ідемпотентність UUID при повторному кліку.
  - **Stateless Gemini клієнт (`gemini-client.ts`):** `@google/genai`, `LIFE_OS_GEMINI_MODEL` (дефолт `gemini-helium` із прозорим fallback `gemini-3.5-flash-lite` / `gemini-3.1-flash-lite` / `gemini-2.5-flash` при 404), SSE-стримінг із 5-кроковим tool-loop, 0 збереження особистих діалогів на серверах Google.
- **10 захищених API-маршрутів (`/api/life/jorvis/*`, тепер 53 `/api/life/*`):** `threads`, `threads/[id]`, `chat` (SSE), `actions/apply`, `actions/dismiss`, `insights`, `insights/[id]`, `memory`, `memory/[id]`, `settings` — усі на `lifeOwner(request)` (HttpOnly cookies + CSRF Origin + Bearer).
- **Craft Edition UI (`src/components/life/jorvis/*`, працює на ПК і одразу в Android `2.1.1` WebView з диктуванням):**
  - Студія **`/life/jorvis`** (`JorvisWorkspace.tsx` — Obsidian Hero + 3 тони + `Чат` / `Прожарка й Інсайти` / `Пам’ять про мене` + 1-тап `ActionProposalCard.tsx` із чекбоксами й бейджем «Гроші»).
  - Глобальна шторка **`JorvisQuickDrawer.tsx`** у `LifeShell.tsx` (доступна з будь-якої сторінки, `Alt+J` та кругла кнопка `ДЖ` у мобільному хедері).
  - Жива картка **`JorvisPulseCard.tsx`** на головній `/life` (0 мс затримки SSR із кешу `life_ai_insights`, фонове оновлення з 6-год кешем).
- **Свіжа верифікація (100% GREEN):**
  - Web Vitest (`life-`): **58/58 файлів, 345/345 тестів PASS** (вкл. 6/6 нових TDD-тестів у `src/lib/__tests__/life-jorvis-ai.test.ts`).
  - `tsc --noEmit`: **0 помилок**; `eslint` (28 файлів): **0 помилок, 0 попереджень**; `impeccable --json`: **`[]`**; `FORBIDDEN_COUNT=0`; `npm run build` (`next build --webpack`): **exit 0 (`69/69` сторінок)**.
- **Стан релізу й чесні межі:**
  - **GitHub `origin/life-os-m1`:** релізний коміт **`2aa42c3`** (`35` файлів Джорвіса) + хотфікс **`f460b75`** (`maxOutputTokens: 8192/4096/2048`, `thinkingBudget` guard, 3-рівневий `parseInsightModelOutput` із відновленням обрізаного JSON, фільтр `!part.thought` у чаті, вирівняна 1-рядкова кнопка `Джорвіс Alt+J` у `LifeShell.tsx`, 9/9 тестів у `life-jorvis-ai.test.ts` PASS). Паралельні незакомічені файли CRM недоторкані.
  - **Vercel Production (`https://mobimarket-ua.vercel.app`):** **`dpl_xSaVMunMo8Fg9D8vyh3k71SdS5dx`** (`READY`, `DEPLOY_EXIT=0`, зібрано з чистого detached worktree `WORKTREE_DIRTY_COUNT=0`, попередній прод — `dpl_HrCTDHxLzLi5frKXYpmS2zLKUFRB`). Живий прод smoke: `/life/jorvis` `307 /life/login`, `/api/life/jorvis/*` без сесії `401`/`403`, `/life-app` `200`, `/downloads/life-os.apk` `200` (`2 762 428` байт), `/shop` `200`, `vercel logs --level error --since 15m` → **0 помилок**.
  - `GEMINI_API_KEY` уже зашифрований на Vercel Production; живий діалог усередині реального авторизованого акаунта власника чекає твоєї першої перевірки (а в локальному `.env.local` ключ досі порожній — якщо знадобиться локальний тест, підтягнути з Vercel).
- **Застосовані скіли:** `product-manager`, `traceability-audit`, `brainstorming`, `ai-sdk`, `build-agents`, `gemini-api-dev` (встановлено з `google-gemini/gemini-skills` в `~\.agents\skills\gemini-api-dev`), `supabase-postgres-best-practices`, `life-os-finance`, `test-driven-development`, `impeccable` (`docs/life-os/design`), `vercel-cli`, локальна документація Next.js 16 `route.md`.
- **Наступний крок (і критерій завершення):** власник відкриває **`https://mobimarket-ua.vercel.app/life/jorvis`** (на ПК та в Android `2.1.1` WebView) і перевіряє: 1) живий чат у тоні «Старший брат» (і чи працює `gemini-helium` / fallback Flash на продовому ключі), 2) 1-тап створення дерева *Ціль → Проєкт → Задачі* через `ActionProposalCard`, 3) «Жорстку прожарку» та картку `JorvisPulseCard` на `/life`, і дає фідбек для тюнінгу промпту або Етапу 2 (нативна кнопка Джорвіса в APK `2.2`).

## 02.01.2027 · 118 · Завершено F8: Rhythm 2.0 Craft Edition для `/life/inbox`, `/life/notes` та `/life/search` (закрито останні 3 legacy-сторінки V1)

Власник помітив, що `/life/inbox` і `/life/notes` (а також `/life/search`) ще залишалися на старому легасі `JournalPage` / `Journal.tsx` із битими V1-посиланнями (`/life/areas?view=...`) і записом цілей у старий `body.items`. Усі три маршрути повністю переведено на **Rhythm 2.0 Craft Edition V2** (0 нових SQL-міграцій, 100% сумісність із журналом і Android-віджетами `2.1.1`):

- **Домен і серверні екшени:**
  - `src/lib/life/domain/inbox-notes.ts` — симетрична нормалізація сфер `finance ↔ money`, фільтрація активних/архівних Вхідних, розділення активних думок від Нотаток (при цьому вже розібрані думки лишаються видимими в Нотатках, щоб нічого не губилося), спогади «Цього дня раніше», та оцінюваний глобальний пошук `buildGlobalSearchResults` по реальних V2-таблицях.
  - `src/app/life/(app)/inbox/actions.ts` — `saveJournalEntryAction`, `convertThoughtToNoteAction`, `toggleJournalArchiveAction`, `deleteJournalEntryAction` (усі з автоматичним retry на `409 STALE_PLAN`), `convertInboxToTaskAction` (пише в V2 `life_tasks` із нормалізованою сферою та ставить `completed = today`, щоб миттєво синхронізувати лічильник на Android-віджетах), та **`promoteInboxToAimAction`** (пише в реальну V2-таблицю **`life_aims`** замість старого `body.items` і конвертує думку в пов’язану нотатку).
- **Craft Edition UI (`src/components/life/inbox/`):**
  - **`/life/inbox` (`InboxWorkspace.tsx`):** Obsidian `HeroBanner`, миттєвий 1-рядковий інлайн-запис зверху (текст + `+ Деталі` + кольорові сфери + `Dictation` + `Enter`), 1-тап GTD-тріаж прямо на картці (**`В задачу`** із розкривною мікропанеллю дати/тривалості/проєкту, **`У нотатки`** з Undo, **`У ціль`** у `life_aims`, **`Архів`** з Undo).
  - **`/life/notes` (`NotesWorkspace.tsx`):** Obsidian `HeroBanner` із лічильниками й пілюлею переходу у Вхідні, блок спогадів «Цього дня раніше» («Що змінилося?»), `SegmentedControl` (`Усі / Нотатки / Щоденник / Перемоги / Експерименти`), фільтр по 9 сферах у `AREA_BENTO_THEMES`, 2-колонкова Craft-сітка та спільний редактор **`JournalEntryDrawer.tsx`** (`DrawerSheet` + диктування + `JournalMedia` фото/PDF/голос + посилання + гіпотеза/висновок для експериментів + 2-крокове видалення).
  - **`/life/search` (`SearchWorkspace.tsx`):** Craft Obsidian Spotlight із миттєвим пошуком по реальних V2-таблицях (`life_tasks`, `life_aims`, `life_projects`, `life_habits`, `life_area_entities`, `life_area_events`, `journal`, 9 сфер), сегментованими фільтрами й швидким переходом на порожньому запиті.
- **Свіжа верифікація (100% GREEN):**
  - Web Vitest (`life-`): **57/57 файлів, 339/339 тестів PASS** (додано 7/7 тестів у `src/lib/__tests__/life-inbox-notes.test.ts`).
  - `tsc --noEmit`: 0 помилок; `eslint` (10 файлів F8): 0 помилок, 0 попереджень; `impeccable --json` (усі 7 UI-файлів F8): `[]`; `FORBIDDEN_COUNT=0`; `npm run build` (`next build --webpack`): **exit 0 (`69/69` сторінок)**.
- **Стан релізу й гілки:** запушено в `origin/life-os-m1` (**`d17aed9`** Android `2.1.1 (22)` + **`14dcae1`** F8 Craft `/life/inbox`, `/life/notes`, `/life/search`, 0 CRM-файлів, паралельні CRM-зміни недоторкані) та викачено на продакшн **`https://mobimarket-ua.vercel.app`** (**`dpl_HhK3EqyVfJ62Auvh14FiR5ErFpqR`**, `READY`, `WORKTREE_DIRTY_COUNT=0`, попередній прод — `dpl_FgizHJu3n3pQXAmb5LEvdKzjRVCU`). Живий smoke-тест прода: `/downloads/life-os.apk` збігається байт-у-байт (`2 762 428` байт, `SHA_MATCH=True`), `/life-app` `200` (`v2.1.1`), `/life/inbox`, `/life/notes`, `/life/search` захищені (`307`), усі `/api/life/*` без сесії `401`/`403`, `vercel logs --level error --since 15m` → **0 помилок**.
- **Наступний крок (і критерій завершення):** власник встановлює **`Life OS 2.1.1 (22)`** з `https://mobimarket-ua.vercel.app/life-app` поверх `2.1.0`, перевіряє на телефоні 20+ категорій (`+ Своя`), новий Craft Bento візуал `MoneyWidget` і `TodayWidget`, а також оновлені `/life/inbox`, `/life/notes` та `/life/search` (у вебі й усередині WebView APK), і відкриває **новий свіжий чат** із Чекпоінта 118.

## 02.01.2027 · 117 · Зібрано Life OS Android 2.1.1 (22): повний каталог категорій (20+ витрат / 5 доходів + «+ Своя») та Craft Bento редизайн віджетів

За результатами тестування `2.1.0` на реальному телефоні власника (скріншот HyperOS) знайдено й усунено обидва зауваження в патч-релізі **`2.1.1` (`versionCode = 22`)** (0 нових SQL-міграцій):

- **Причина й фікс «тільки Продукти» при внесенні витрат:**
  - *Причина:* таблиця `life_categories` зберігає лише ті категорії, якими вже користувались у транзакціях; повний каталог 20 українських витрат і 5 доходів живе в `src/lib/life/domain/expense-options.ts`.
  - *Сервер (`src/lib/life/services/widget-summary.ts`):* переведено на `listCategories(supabase, userId, true)` + `expenseOptions` (20 стандартних + кастомні, без архівних/системних, із пріоритетом за частотою використання) та `incomeOptions` (5 стандартних + кастомні), формат `{ id: string | null, name: string }`, а також додано `money.total_debt_minor` через `listDebts` + `computeDebtsTodaySummary`.
  - *Android (`WidgetModels.kt`, `QuickWidgetSheetActivity.kt`):* додано вбудований fallback-каталог 20 витрат / 5 доходів і `WidgetLogic.mergeCategoriesWithCatalog(...)` (тому повний каталог доступний миттєво навіть до першого оновлення сервера або в офлайні); у формі витрат/доходів — зручна 2-рядна палітра категорій + кнопка **`+ Своя`** для миттєвого створення власної категорії; якщо вибрана категорія-пресет ще не має UUID (`id == null`), клієнт автоматично створює її через `POST /api/life/categories` перед `POST /api/life/transactions` онлайн або кладе `category` payload у Keystore-чергу `QueuedWalletRecord` для офлайн-синку.
- **Craft Bento візуальний апгрейд віджетів (прибрано порожні вертикальні прогалини на HyperOS):**
  - *Нові drawable-токени:* `life_widget_pill_dark_glass.xml`, `life_widget_card_dark_tile.xml`, `life_widget_bento_blue.xml`, `life_widget_bento_green.xml`, `life_widget_bento_amber.xml`.
  - **`MoneyWidget` (`life_widget_money_layout.xml`):** 28sp hero-сума, стримана темна скляна кнопка `↻` замість яскравої білої плями, 2-колонковий темний bento-блок у середині («Витрати сьогодні» + «Найближчий платіж / Залишок боргів / Загальний баланс»).
  - **`TodayWidget` (`life_widget_today_layout.xml`):** фокус-картка (`✓` або `+` коли все виконано), 3-колонкова безрамкова кольорова bento-панель метрик (`Гроші` синя, `Кроки` зелена, `Вхідні` бурштинова), 1-тап рядок активних звичок прямо на віджеті (`today_habit_0`, `today_habit_1`), нижній ряд дій `− Витрата` / `+ Вхідні`.
  - Оновлено `apps/life-os/app/build.gradle.kts` (`versionCode = 22`, `versionName = "2.1.1"`) і `src/app/life-app/page.tsx` (`v2.1.1`).
- **Свіжа верифікація (100% GREEN):**
  - Web: `vitest life-` **56/56 файлів, 332/332 тестів PASS** (вкл. новий прямий тест `src/lib/__tests__/life-widget-summary.test.ts`); `tsc --noEmit` exit 0; `eslint` 0 помилок; `impeccable --json` `[]`; `npm run build` (`next build --webpack`) **exit 0 (`69/69` сторінок)**.
  - Android: `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease` **BUILD SUCCESSFUL (`GRADLE_211_EXIT=0`)**, **28/28 сьютів, 81/81 тестів PASS** (вкл. регресійний тест `mergeCategoriesWithCatalog`); APK `public/downloads/life-os.apk` (`2.1.1`, `versionCode = 22`), розмір **`2 762 428` байт**, SHA-256 **`5147e23ca14e26abee19865de79672e846de8b9e6ec74dfd86e4eb5a84a6e881`**.
- **Стан релізу й гілки:** Закомічено локально в гілці `life-os-m1` (0 CRM-файлів; паралельні CRM-зміни недоторкані). Продакшн **`https://mobimarket-ua.vercel.app`** поки залишається на `2.1.0 (21)` (`dpl_FgizHJu3n3pQXAmb5LEvdKzjRVCU`) і очікує підтвердження власника на push + прод-деплой `2.1.1 (22)`.
- **Застосовані скіли:** `test-driven-development`, `life-os-android`, `life-os-finance`, `life-os-qa`, `verification-before-completion`.
- **Наступний крок (і критерій завершення):** після підтвердження власника запушити `life-os-m1`, викатити `2.1.1 (22)` на `https://mobimarket-ua.vercel.app` з чистого detached worktree, звірити SHA-256 APK на проді, і відкрити новий чистий чат (попередній чат пройшов компакцію контексту).

## 02.01.2027 · 116 · Реалізовано й зібрано Life OS Android 2.1.0 (21): 8 живих Craft-віджетів із 1-тап діями, 10-хв автооновленням і миттєвим оверлеєм витрат/Вхідних

За запитом власника («віджети мають показувати інфу і бути функціональні, must-have — додавання витрати і запис у Вхідні») затверджено **Підхід A** (нативні Craft `RemoteViews` + `WorkManager` + прозора Compose-шторка `QuickWidgetSheetActivity`), зафіксовано нові прямі рішення власника (**суми на робочому столі відкриті одразу без приховування** — оновлює Q&A 24.3/W01; **автооновлення кожні 10 хв**) і повністю реалізовано релізний кандидат **`2.1.0` (`versionCode = 21`)** (0 нових SQL-міграцій):

- **Серверні V2 Widget API (`/api/life/*`, тепер 43 маршрути):**
  - `GET /api/life/widget-summary` (`src/lib/life/services/widget-summary.ts`) — єдиний швидкий зріз V2 (`selectDayFocus`, 5 режимів OS, `loadReserves` вільні гроші, баланс, витрати сьогодні, Elastic Habits, топ-3 цілі `life_aims`, кроки/сон, Вхідні, топ-категорії за частотою використання, `Cache-Control: private, no-store`).
  - `POST /api/life/habits/[id]/log` — 1-тап логування `tier_level: 0..3` у `life_habit_logs`.
  - `POST /api/life/day-mode` — 1-тап перемикання 5 режимів OS із retry на `409 STALE_PLAN`.
  - `POST /api/life/tasks/[id]/log-minutes` — CAS-захищене логування `+10/+15/+30 хв` через `logTaskMinutes`.
  - `POST /api/life/inbox` — адитивно розширено опціональними `text` (нотатка до 1000 симв.) і `area` (нормалізація `finance → money`, retry на `409`).
- **Android `2.1.0 (21)` (`apps/life-os`, `com.vvcrm.lifeos`):**
  - **8 живих Craft-віджетів** (усі 7 існуючих класів збережено без перейменування + новий **`HabitsWidget` «Звички сьогодні»**): `CaptureWidget` (витрата/Вхідні/дохід + витрачено сьогодні + лічильник Вхідних і черги), `NextActionWidget` (`✓ Готово`, `+15/+30 хв`, `Інша →`, перемикання режиму), `TodayWidget` (режим OS ▾, задачі/звички, головна справа + `✓`, вільні гроші + кроки, `− Витрата`, `+ Вхідні`), `MoneyWidget` (Obsidian hero, відкриті суми, `⇄ Баланс/Вільно`, `− Витрата`, `+ Дохід`), `HabitsWidget` (1-тап Elastic `—/М/Н/М+` або `✓` із серіями `🔥`), `GoalsWidget` (топ-3 цілі з `%` і прогрес-баром), `StuckWidget` (`+10 хв старт`, `Легша →`, `+ Думка`), `UniversalWidget` (живий статус-рядок + 3 налаштовувані дії).
  - **Прозорий нативний оверлей поверх робочого столу (`QuickWidgetSheetActivity.kt`):** відкривається за ~0.1 с без WebView, 4 вкладки (`− Витрата | + Думка | + Задача | + Дохід`), автофокус, диктування `LocalDictation`, чіпси рахунків/категорій/сфер/даті/тривалості, ідемпотентні UUID та автоматичний fallback у Keystore-черги (`WalletJournal` / `INBOX_QUEUE`) при офлайні.
  - **10-хвилинний двигун і 1-тап дії:** `WidgetSyncWorker.kt` (10-хв самопереплановуваний `OneTimeWorkRequest` + 15-хв `PeriodicWorkRequest` страховка + `enqueueImmediate` на `onResume`/діях/`HealthSyncWorker`, через process-wide `SessionCoordinator`), `WidgetActionReceiver.kt` (`goAsync` + double-tap guard), `WidgetSnapshotStore.kt` (повне очищення при `logout()`), R8 keep-правила, оновлено `/life-app` до `v2.1.0`.
- **Свіжа верифікація (100% GREEN):**
  - Web: `vitest life-` **55/55 файлів, 331/331 тестів PASS**; `tsc --noEmit` exit 0; `eslint` (8 файлів) 0 помилок; `impeccable --json` `[]`; `npm run build` (`next build --webpack`) **exit 0 (`69/69` сторінок)**.
  - Android: `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease` **BUILD SUCCESSFUL**, **28/28 сьютів, 80/80 тестів PASS**; APK `public/downloads/life-os.apk` (`2.1.0`, `versionCode = 21`), розмір **`2 759 048` байт**, SHA-256 **`ce9fd74a431a054c75e4bdde83291e9a73b679217355add3abea185929559eb2`**.
- **Документи:** [Специфікація](../../superpowers/specs/2027-01-02-life-os-interactive-widgets-design.md) · [План](../../superpowers/plans/2027-01-02-life-os-interactive-widgets.md) · [QA-звіт 2.1.0](../qa/2027-01-02-android-v21-interactive-widgets.md).
- **Стан гілки й прода:** запушено в `origin/life-os-m1` (релізний коміт **`d09afae`**, 0 CRM-файлів, паралельні CRM-зміни збережено) та викачено на продакшн **`https://mobimarket-ua.vercel.app`** (`dpl_FgizHJu3n3pQXAmb5LEvdKzjRVCU`, `READY`, зібрано з чистого detached worktree `WORKTREE_DIRTY_COUNT=0`, попередній прод — `dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA`). Завантажений із прода `/downloads/life-os.apk` збігся байт-у-байт (`2 759 048` байт, `SHA-256 ce9fd74a431a054c75e4bdde83291e9a73b679217355add3abea185929559eb2`, `SHA_MATCH=True`), `/life-app` віддає `200` (`v2.1.0`), усі нові `/api/life/*` без сесії повертають `401`, `vercel logs --level error --since 15m` → **0 помилок**.
- **Застосовані скіли:** `brainstorming`, `writing-plans`, `executing-plans`, `test-driven-development`, `life-os-android`, `life-os-finance`, `life-os-qa`, `verification-before-completion`, `vercel-cli`.
- **Наступний крок (і критерій завершення):** власник встановлює **Life OS 2.1.0 APK** з `https://mobimarket-ua.vercel.app/life-app` поверх `2.0.0` і перевіряє на фізичному телефоні за чеклістом [2027-01-02-android-v21-interactive-widgets.md](../qa/2027-01-02-android-v21-interactive-widgets.md) (відкриті суми на `MoneyWidget`, швидкий оверлей `− Витрата` та `+ Вхідні` онлайн і в офлайн-черзі, 1-тап дії на «Наступній дії» / «Моєму дні» / «Звичках сьогодні», 10-хв автооновлення та очищення при `logout`).

## 02.01.2027 · 115 · Незалежний аудит релізу v2.0.0 після передачі чату + завершення синхронізації специфікацій і скіла Android

Проведено повну незалежну перевірку стану коду, тестів, живого прода та документації після того, як попередній чат зупинився на коміті **`6da67f4`** (`docs(life-os): sync README, PLAN-V2-RESET, REVIEW, DESIGN, ARCHITECTURE and DELIVERY for v2.0.0`), та дороблено залишену синхронізацію:

- **Свіжа незалежна верифікація (`02.01.2027 10:37–10:40`, 0 регресій):**
  - Web Vitest (`npx.cmd vitest run src/lib/__tests__/life-`): **54/54 файлів, 325/325 тестів PASS** (`VITEST_EXIT=0`).
  - TypeScript (`npx.cmd tsc --noEmit`): **0 помилок** (`TSC_EXIT=0`).
  - ESLint (9 F7 веб-файлів): **0 помилок** (`ESLINT_EXIT=0`).
  - Android unit tests (`.\gradlew.bat :app:testDebugUnitTest`): **BUILD SUCCESSFUL** (`GRADLE_UNIT_EXIT=0`).
  - Live prod (`https://mobimarket-ua.vercel.app`, `dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA` `● Ready`, код `cfb4eab`): `GET /life-app → 200`, `HEAD /downloads/life-os.apk → 200` (`Content-Length=2675267`, збігається байт-у-байт із локальним APK `SHA-256 44c4c163acebbcf7816ea600dcc2251b72cdc19a74bbe9caac3ae477e8c00d36`), `POST /api/life/auth/web-session (unauth) → 401`, `GET /api/life/health/sync (unauth) → 401`, `GET /life/login → 200`, `GET /life → 307`, `GET /shop → 200`; `vercel logs --level error --since 1h` → **0 помилок**.
  - Фактична звірка коду: **39** API-маршрутів `/api/life/*`, **16** міграцій `*life*.sql`, `build.gradle.kts` (`versionName = "2.0.0"`, `versionCode = 20`, `compileSdk = 36`, `targetSdk = 35`), контрольний перегляд `web-session/route.ts`, `android-bridge.ts`, `src/lib/life/supabase/server.ts`, `src/proxy.ts`, `src/app/life-app/page.tsx`, `proguard-rules.pro`, `CraftWebAppScreen.kt`, `HealthConnectSyncManager.kt` — без дефектів; **0 битих локальних посилань** across `docs/life-os/**`.
- **Що дороблено після `6da67f4`:**
  - Синхронізовано 5 специфікацій, які ще залишалися на статусі `1.9.1–1.9.3` і поза Git: [01-PRODUCT.md](01-PRODUCT.md), [02-MONEY.md](02-MONEY.md), [04-BEHAVIOR.md](04-BEHAVIOR.md), [05-EXPERIENCE.md](05-EXPERIENCE.md), [07-FIVE-STAGES.md](07-FIVE-STAGES.md) (перевірено на 0 приватних даних/секретів).
  - Оновлено проєктний скіл Android у двох копіях (`.agents/skills/life-os-android/SKILL.md` і `.claude/skills/life-os-android/SKILL.md`) із застарілого стеку Фази 1 до фактичної архітектури **Android 2.0.0 (Craft Edition Hybrid WebView + Mi Fitness Health Connect Sync + WorkManager + SessionCoordinator + Keystore Offline Companion)**.
- **Стан гілки, прода та паралельної роботи:** гілка `life-os-m1` синхронізована з `origin/life-os-m1`; продакшн-код (`cfb4eab` / `dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA`) не змінювався; усі незакомічені робочі зміни паралельного потоку CRM (`inventory-receipts`, `DevicesClient`, `PartForm`, `src/types/database.ts`, `20270102060500_crm_inventory_receipts.sql` тощо) повністю збережено недоторканими.
- **Відкриті межі й чесні обмеження:**
  - Фізичний Android-пристрій по `adb` у середовищі відсутній — приймання APK `2.0.0` на реальному телефоні ще не пройдено.
  - PowerShell 7 (`pwsh`) на машині не встановлено (`Build-Reader.ps1` використовує `ConvertFrom-Markdown` із PS 7+), тому локальна приватна книга `~/.codex/life-os-private/Life-OS.html` залишилась на збірці `01.01.2027 09:42` (перезібрати після встановлення `pwsh` або з середовища з PS 7).
- **Застосовані скіли:** `life-os-android`, `life-os-finance`, `life-os-qa`, `traceability-audit`, `verification-before-completion` (зовнішній пошук `npx skills find "handoff"` виконано, збоїв немає, додаткова інсталяція не знадобилася).
- **Наступний крок (і критерій завершення):** власник встановлює **Life OS 2.0.0 APK** з `https://mobimarket-ua.vercel.app/life-app` поверх `1.9.3` і проходить 4-пунктовий чекліст із [QA-звіту F7](../qa/2027-01-02-f7-android-v2-release.md) (безшовне оновлення й авто-логін, 7-денний синк Mi Fitness → Health Connect, віджети + офлайн-черга, вихід і повторний вхід).

## 02.01.2027 · 114 · Завершено Фазу F7 і викачено на прод: Life OS Android 2.0.0 (Craft Edition + Mi Fitness Health Connect Auto-Sync)

Повністю реалізовано, перевірено незалежним `pro`-рев’юером безпеки й архітектури та викачено на продакшн **`https://mobimarket-ua.vercel.app`** **Фазу F7 — повноцінний порт Life OS V2 на Android (`versionName = "2.0.0"`, `versionCode = 20`)**:

- **Архітектура Android 2.0.0 (Опція 1, затверджена власником):** нативна оболонка `apps/life-os` (`com.vvcrm.lifeos`) показує **100% ідентичний Rhythm 2.0 Craft Edition V2** через захищений автентифікований WebView (`CraftWebAppScreen.kt`) поверх нового HttpOnly cookie-мосту **`POST /api/life/auth/web-session`** + усі нативні суперсили Android:
  - **Автоматична синхронізація Mi Fitness → Health Connect → Supabase (`POST /api/life/health/sync`):** 7-денний foreground sync при відкритті/поверненні, 1-клікова кнопка прямо в WebView (`HealthAreaModule.tsx`, `SettingsWorkspace.tsx`) і нативній шторці (`NativeControlsSheet.kt`), 6-годинний фоновий `WorkManager` (`HealthSyncWorker.kt`, дозвіл `READ_HEALTH_DATA_IN_BACKGROUND`), пагіноване читання сесій сну `[startDay − 18h, endDay]` з атрибуцією крос-північного сну на дату пробудження, злиттям перетинів і відніманням стадій неспання (`HealthSyncModels.kt`, `HealthConnectSyncManager.kt`), та координацією ротації refresh-токенів через process-wide `Mutex` (`SessionCoordinator.kt`).
  - **Нативні можливості пристрою:** біометрія / PIN (`DeviceAppLock`), локальні нагадування `AlarmManager` + `BootReceiver`, 7 віджетів домашнього екрана (з deep-link роутингом у відповідні V2-сторінки через `WebRouteMapper.kt`), Quick Settings Tile, Share-to-Life-OS intent, та **Craft Edition Offline Companion** (`OfflineCraftScreen.kt`) із Keystore-шифрованою чергою офлайн-витрат/доходів і думок у Вхідні.
  - **Нова сторінка встановлення `/life-app` (`src/app/life-app/page.tsx`):** переведено в Rhythm 2.0 Craft Edition для v2.0.0 із QR-кодом, прямим завантаженням `/downloads/life-os.apk` та коротким гідом активації Mi Fitness → Health Connect.
- **Незалежне `pro`-рев’ю безпеки та інженерії (`5 Critical` + `14 Important`):** закрито всі **5 Critical** і **13 Important** (примусовий `httpOnly: true, sameSite: 'lax', secure` на всіх `/life` SSR-куках поверх дефолту `@supabase/ssr`; криптографічна прив’язка `refresh_token` через `refreshSession`; process-wide `SessionCoordinator`; R8 keep-правила для `@JavascriptInterface` і `HealthSyncWorker`; `isLifeBridgeAllowedUrl` суворо для `/life` та `/life/...`; safe external schemes; `onRelease` + `onRenderProcessGone` + `doUpdateVisitedHistory`; `getSdkStatus` + пагінація + fail-closed error handling; перехоплення logout із WebView без race condition; повна dark-палітра `Theme.kt`). Пункт **I12** (підпис `release` debug-ключем у `build.gradle.kts`) свідомо залишено без змін, щоб APK `2.0.0` встановився на телефон власника **поверх `1.9.3` без втрати даних і помилки `INSTALL_FAILED_UPDATE_INCOMPATIBLE`**.
- **Артефакт APK і реліз на проді:**
  - **Git commit (F7):** **`cfb4eab`** у `origin/life-os-m1` (рівно 32 файли F7, 0 CRM-файлів; попередній F6-деплой `1f3d7af` / `dpl_RrvGfQ1KRz5RLpcxHYQ4dVmedQtV` також на проді).
  - **Vercel Production Deploy:** **`dpl_HHoVwxYz1bQvVystRJhf4QnyVtgA`** (`https://vv-ol5t52k4o-winston1234564757s-projects.vercel.app` → **`https://mobimarket-ua.vercel.app`**, `READY`, `DEPLOY_EXIT=0`, зібрано з чистого detached worktree).
  - **APK:** `public/downloads/life-os.apk` (`versionName = 2.0.0`, `versionCode = 20`), розмір **`2 675 267` байт**, SHA-256: **`44c4c163acebbcf7816ea600dcc2251b72cdc19a74bbe9caac3ae477e8c00d36`**.
- **Свіжа верифікація:**
  - Web: `vitest life-` **54/54 файлів, 325/325 тестів PASS**; `tsc --noEmit` exit 0; `eslint` (9 файлів F7) 0 помилок; `impeccable --json` `[]`; `SANITY_CLEAN=0`; `npm run build` (`next build --webpack`) exit 0 (`70/70` сторінок).
  - Android: `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease` **BUILD SUCCESSFUL (`GRADLE_RELEASE_EXIT=0`)**, **27/27 сьютів, 73/73 юніт-тести PASS**.
  - Live prod smoke: `GET /life-app → 200` (`has200=True`), `HEAD /downloads/life-os.apk → 200` (`Content-Length=2675267`), `POST /api/life/auth/web-session (unauth) → 401`, `GET /api/life/health/sync (unauth) → 401`, `GET /life/login → 200`, `GET /life → 307`, `GET /shop → 200`, `vercel logs --level error --since 15m` → **0 помилок**.
- **QA-звіт:** `docs/life-os/qa/2027-01-02-f7-android-v2-release.md` (вердикт **GO**).
- **Наступний крок:** Власник встановлює **Life OS 2.0.0 APK** з `https://mobimarket-ua.vercel.app/life-app` поверх попередньої версії, активує зв’язку **Mi Fitness → Health Connect → Life OS** за 30-секундною інструкцією та проходить ручний чекліст на телефоні.

## 02.01.2027 · 113 · Завершено Фазу F6: AAA «Мій прогрес», «Аналітика», «Я» та «Налаштування» (конструктор правил `Коли → Якщо → Тоді` + симулятор)

Повністю реалізовано, перевірено незалежним рев’юером (`pro`) та закрито через TDD RED → GREEN **Фазу F6** (`docs/life-os/PLAN-V2-RESET.md`) — останній веб-блок **Life OS V2 (Rhythm 2.0 Craft Edition)** перед портом на Android F7 (усі таблиці `life_day_rules`, `life_profile`, `life_settings` уже живі в Supabase `oihiryfvnsxdchwymbge` — 0 нових міграцій):

- **Мій прогрес (`/life/progress` → `ProgressWorkspace.tsx` + `insights.ts`):** Obsidian Rhythm Hero (тижневі стратегічні блоки, виконані задачі, найкраща серія звичок, активні дні, економія звичок утримання), інтерактивна **16-тижнева теплова карта активності** (112 днів, адаптована до `week_starts_on` Пн/Нд, клік по дню з `aria-live`), **рівні 9 сфер** у безрамкових плашках `AREA_BENTO_THEMES` з 10-точковим індикатором та реальна стрічка **Досягнень і віх** (цілі/мрії, моноліти ≥2 год, перемоги дня, активні серії ≥3, економія).
- **Аналітика (`/life/analytics` → `AnalyticsWorkspace.tsx` + `insights.ts`):** перемикач періодів `7 / 30 / 90 днів`, 5 сфокусованих KPI-карток із `▲/▼ %` дельтами до попереднього періоду (повна пагінована вибірка `listAllTransactionsRaw`, виключення `'transfer'` і майбутніх дат, зважена за `weekly_target` стабільність звичок, об’єднання сну/кроків без затирання ручних записів нульовим sync), 2-серійний SVG-графік задач + звичок, розподіл енергії по сферах та чесні міжсферні спостереження.
- **Профіль «Я» (`/life/me` → `MeProfileWorkspace.tsx` + `me/actions.ts` + `profile.ts`):** повна заміна legacy `PersonalPage`; темна картка особистого орієнтира, **чесне 14-денне дзеркало «Пріоритети vs Реальні дії»** (вибір до 3 сфер + фактична кількість задач, звичок і подій без провини), 5 інтерактивних чип-списків цінностей/сильних сторін/енергії, жива **карта майбутнього `1 / 3 / 5 / 10 років`** із `life_aims`, принципи (з 2-кроковим підтвердженням видалення) та спостереження (із серверним `today` та архівом).
- **Налаштування (`/life/settings` → `SettingsWorkspace.tsx` + `settings/actions.ts` + `day-rules.ts`):** повна заміна legacy M0 `SectionBoard`; часовий пояс (IANA-валідація), початок тижня (`1`/`7`), тижневий ритм (узгоджений із `planSchema`: `1..14` блоків × `5..180` хв кратно 5, атомарний запис `savePlan` із retry на `409 STALE_PLAN` перед `updateLifeSettings`), живий статус **Mi Fitness / Health Connect** та Android APK, візуальний 3-кроковий конструктор правил **`Коли → Якщо → Тоді`** (`life_day_rules`, 5 стартових пресетів, перемикач увімк/вимк, 2-крокове видалення) і **живий інтерактивний симулятор** `evaluateDayRules`.
- **Незалежне код-рев’ю F6 (`pro`) та TDD-фікси:** закрито всі 3 Critical (`planSnapshot` у `settings/page.tsx`, узгодження меж `rhythm` і порядку збереження, рівно 1 первинна кнопка на екран), 7 Important (серверний `today`, optimistic concurrency `updated_at` на `life_profile`, React 19 derived-override без `useEffect`, межові значення `0` у правилах, `week_starts_on` для теплової карти, безпечний парсинг дат + `weekly_target` + guard `bestStreakTitle`, повна a11y + touch-targets ≥36px + 390px осі) та Minor-полірування.
- **Свіжа верифікація:** `npx.cmd vitest run src/lib/__tests__/life-` → **53/53 файлів, 322/322 тести PASS**; `npx.cmd tsc --noEmit` → exit 0; `eslint` (15 файлів F6) → 0 помилок; `impeccable --json` → `[]`; `FORBIDDEN_COUNT=0`; `npm run build` → exit 0 (`70/70` сторінок).
- **Стан релізу:** Веб-версія **Life OS V2 (Фази F0–F6)** повністю завершена в гілці `origin/life-os-m1` (прод `https://mobimarket-ua.vercel.app` поки на `a424f1c`, очікує підтвердження власника на прод-викатку F6).
- **Наступний крок:** за командою власника — викатка F6 на прод (`mobimarket-ua.vercel.app` через чистий detached worktree) та/або старт **Фази F7 (Android V2 + фонова синхронізація Mi Fitness → Health Connect → `/api/life/health/sync`)**.

## 02.01.2027 · 112 · Викатка на прод (`mobimarket-ua.vercel.app`): Ієрархія × 3 рівні + 5 Режимів OS + Elastic Habits + F5 9 Сфер (54 рецепти, Mi Fitness API)

- **Production deploy READY:** `dpl_4gTcUCFw8x1ho9pTpCmGk8ACiZnW` (`https://vv-e8orlu7ne-winston1234564757s-projects.vercel.app` → `https://mobimarket-ua.vercel.app`), коміт `a424f1c` (зібрано з чистого worktree — 0 незакомічених CRM-файлів, білд 2m, `DEPLOY_EXIT=0`).
- **Виправлення перед продом (`a424f1c`):** очищено [database.ts](file:///c:/Users/Vitossik/vv-crm/src/types/database.ts) від 3 випадково підхоплених CRM-шматків із `072a810`, що усунуло `Unused '@ts-expect-error'` у `src/lib/actions/finance.ts:139` на чистій збірці GitHub/Vercel (локальна робоча копія збережена для паралельного CRM-дева).
- **Що на проді просто зараз:** уся 6-рівнева ієрархія × 3 рівні, 4-год моноліти + `GlobalFocusTimer`, 3-рівневі шаблони між клієнтами, AAA Elastic Habits, глобальний перемикач 5 режимів OS, 3-рівневі Мрії/Цілі (WOOP + прямі задачі) й Проєкти, і повна Фаза F5 «9 Сфер життя» (Кухня 54 рецепти + тижневе меню, Здоров'я + `/api/life/health/sync`, Люди CRM, Авто Гараж, Дім/Магазин/Розвиток/Особисте).
- **Наступний крок:** перевірка продового `mobimarket-ua.vercel.app` за чеклістом `docs/life-os/qa/2027-01-02-hierarchy-modes-areas-checklist.md` → старт Фази F6 (`Прогрес / Аналітика / Я / Налаштування`).

## 02.01.2027 · 111 · Завершено Фазу F5: AAA «9 Сфер життя» (Кухня 54 рецепти + Меню, Здоров’я + Mi Fitness API, Люди CRM, Авто Гараж, Дім/Магазин/Розвиток/Особисте)

Повністю реалізовано, перевірено незалежним рев'ювером (`pro`) і закрито через TDD **Фазу F5** (`docs/life-os/PLAN-V2-RESET.md`) поверх існуючих живих таблиць Supabase (`life_area_entities`, `life_area_events`, `life_measurements`, `life_meals` — 0 нових SQL-міграцій, 100% сумісність з APK `1.9.3`):

- **Кухня (`KitchenAreaModule.tsx` + `recipes-catalog.ts`):** готовий каталог **54 структурованих бюджетних українських рецептів** (сніданки/обіди/вечері/супи/перекуси — без ручного вводу рецептів на першому екрані), фільтри за часом/категорією/технікою/продуктом, `DrawerSheet` «Режим готування» з порціями `×1..×4`, вбудованими таймерами кроків (`emitStartFocusTimer`), тижневим **Меню**, автоматичним списком **Покупок** із дедуплікацією та відніманням домашніх **Запасів** (`г/кг`, `мл/л`), і 1-клік записом КБЖВ у `life_meals` («Зʼїв → у Здоров’я»).
- **Здоров’я (`HealthAreaModule.tsx` + `/api/life/health/sync`):** темний Apple Fitness Hero + 7-денні SVG-графіки кроків і сну, готовий REST API `GET/POST /api/life/health/sync` для автоматичного мосту **Mi Fitness → Health Connect → Supabase** (`source: 'health_connect'`, захист від затирання `null` та нормалізація `sleep_minutes: 0`), 2-секундний чек-ін енергії/ваги/тренувань і живий блок харчування (`life_meals`).
- **Люди (`PeopleAreaModule.tsx`):** Personal CRM із нагадуваннями днів народження на 30 днів (календарна валідація включно з `02-29` та переходом року), активними обіцянками з 1-клік конвертацією у `life_tasks` (ідемпотентно), профілем у `DrawerSheet` і 2-клік видаленням без `window.confirm()`.
- **Авто (`CarAreaModule.tsx`):** Цифровий гараж із кількома авто, автоматичним розрахунком **л/100 км** і **₴/км** по заправках, дефектами з кошторисом + 1-клік у Задачі, та ТО/документами.
- **Дім · Магазин (CEO) · Розвиток · Особисте (`StudioAreaModule.tsx` + `AreasHubWorkspace.tsx` + `/life/page.tsx`):** 4 студійні сфери з власними акцентами `AREA_BENTO_THEMES`, полицею книг/навичок у Розвитку, індексованими індикаторами уваги Сфер (`listOpenDueAreaKeys`) на головній `/life`, та редіректом `?area=finance → /life/finance`.
- **Незалежне код-рев'ю F5 (`pro`) та фікси:** закрито всі 12 знахідок (ownership checks `project_id`/`task_id`, захист `null` у Health Connect upsert, ручні тренування поверх `hc=0`, атомарна дедуплікація покупок, `key={activeArea}`, reset чернеток авто, `кг/л` мікро-залишки, валідація дат ДН, ідемпотентний `createTaskFromAreaEvent`, `listOpenDueAreaKeys`, перевірка `res.ok` на всіх мутаціях, `aria-invalid` + `aria-describedby`).
- **Чекліст перевірки для власника:** `docs/life-os/qa/2027-01-02-hierarchy-modes-areas-checklist.md`.
- **Свіжа верифікація:** `vitest life-` **52/52 файлів, 316/316 тестів PASS**, `tsc --noEmit` exit 0, `eslint` 0 помилок, `impeccable --json` `[]`, `FORBIDDEN_MATCHES=0`, `npm run build` exit 0 (`71/71` сторінок + `/api/life/health/sync`).
- **Стан релізу:** усе запушено на `origin/life-os-m1`, прод `https://mobimarket-ua.vercel.app` очікує підтвердження власника після перевірки чекліста.
- **Наступний крок:** проходження чекліста власником → прод-деплой → Фаза F6 (`Прогрес / Аналітика / Я / Налаштування`) → Фаза F7 (порт Web V2 на Android + Mi Fitness Health Connect sync).

## 01.01.2027 · 110 · Завершено Етап 2 (Задачі 9–10) + Незалежне Whole-Branch Code Review (pro) + TDD Fix Pass — 100% READY

Повністю реалізовано та верифіковано **обидва етапи (Задачі 1–10)** плану `2027-01-01-life-os-hierarchy-modes.md` плюс пройдено **незалежне рев'ю всієї гілки `7536c04..9cd4672`** (модель `pro`) і закрито всі Critical та Important знахідки через TDD RED → GREEN:

- **Етап 2 (Стратегічний верх `/life/plans` та Проєкти):**
  - 3-рівневі **Мрії** (`Бажання 1р.` · `Велика віха 1–3р.` · `Трансформація 3–10р.`), спокійні індикатори рівнів (`●` / `●●` / `●●●`), WOOP (`Перешкода` + `План Якщо → То`) і бюджет на Tier 3.
  - 3-рівневі **Цілі** (`Ціль-місяць · 4 тиж.` · `Спринт · 12 тиж.` · `Ціль року · 52 тиж.`), фільтр спринтів (`Усі · 4 тиж. · 12 тиж. · Рік`), прямі задачі (`life_tasks.aim_id`) без обов'язкового проєкту з дедуплікацією `aim_id ∪ life_aim_projects` у `computeAimProgressMap`, WOOP на Tier 3 та display-only індикатори стабільності Elastic Habits на картках і в шторці Цілі.
  - 3-рівневі **Проєкти** (`Міні-проєкт` · `Стандартний` · `Комплексний`) + вибір сфери `area` (в `PlansV2Workspace` та `ProjectManager` + `createProjectAction`/`updateProjectAction`), прихований за замовчуванням Паспорт на Tier 1.
- **Фікс-пас після незалежного Whole-Branch Code Review (`e5d5705`, 2 Critical + 14 Important, усі RED → GREEN):**
  - **C1 (`TodayWorkspace`):** `resolveFocusTimerTarget` — «Швидка заміна · 10 хв» передає явний `{ id, title }` нової задачі, «Свідома пауза» передає `null` (таймер більше не записує хвилини в стару задачу).
  - **C2 (`HabitsWorkspace` & `PlansV2Workspace`):** `parseOptionalMoneyInput` — невалідна сума (`100 грн`, `-50`) блокує збереження з inline-помилкою (`aria-invalid` + `aria-describedby`), а не стирає ціну/бюджет у `null`.
  - **I1–I3 (Elastic Habits):** `WeeklyReview` (`/life/progress`, `/life/analytics`) переведено з legacy `body.habits` на V2 `countCompletedHabitsForWeekByArea`; єдине вікно історії `habitStreakWindowStart` (ISO-понеділок ≥182 дн.) у всіх 4 сторінках; `selectBestHabitStreak` нормалізує тижні (`×7`) проти днів.
  - **I4–I5, I13 (Режими OS & Вікно 20 хв):** `aimAreaById` прокинуто на `/life` і `/life/tasks` для ізоляції `shop`-цілей у `rest`; `partitionTasksForMode` зберігає `ACTIVE` таймблоки видимими у `shop`/`deep`/`heavy_shift`; «Між клієнтами» вирівняно до `≤20 хв` (`fitsShopWindow` + `between-clients`), швидке додавання на `/life` успадковує `defaultTaskDraftForMode(mode)`.
  - **I6–I12 + Recurring V2:** суворий `isMissingTaskTemplatesTableError` (`42P01 | PGRST205`); `seqRef` захист від гонки в `LifeModeContext`; перевірка `blockRes.ok` + Undo ритм-блоку + `emitStopFocusTimer` у `GlobalFocusTimer`; fallback на `AIM_LEGACY_COLUMNS` у `createAim`/`updateAim`; ownership-перевірки `assertOwnedAim`/`assertOwnedProject` і заборона `aim_id` на підзадачах; `aria-describedby` підказка формату в `TierDurationPicker`; optimistic CAS + `appliedDelta` Undo біля ліміту `10080` хв у `logTaskMinutes`; перенесення V2-полів у повторюваних задачах (`buildNextRecurringTaskRow`).
- **Свіжа фінальна верифікація:** `npx.cmd vitest run src/lib/__tests__/life-` → **51/51 файлів, 307/307 тестів PASS**; `npx.cmd tsc --noEmit` → exit 0; `eslint` → 0 помилок / 0 попереджень; `impeccable --json` → `[]`; `npm run build` → exit 0 (`72/72` сторінок); жива міграція Supabase `oihiryfvnsxdchwymbge` застосована й підтверджена.
- **Стан гілки та релізу:** гілка `life-os-m1` містить 12 локальних комітів (`7536c04..HEAD`), ще не запушена в `origin/life-os-m1` і не задеплоєна на прод (`https://mobimarket-ua.vercel.app` досі на `c2e8c59`).
- **Наступний крок:** очікуємо рішення власника (`finishing-a-development-branch`: пуш + деплой на прод, PR або локальний перегляд).

## 01.01.2027 · 109 · Завершено Етап 1 (Задачі 1–8): Глобальні режими OS, 3-рівневі Задачі + 4-год Моноліти, Шаблони між клієнтами, Elastic Habits і жива SQL-міграція

Повністю реалізовано та верифіковано **Етап 1** плану `2027-01-01-life-os-hierarchy-modes.md` у режимі Native TDD:

- **Жива БД Supabase (`oihiryfvnsxdchwymbge`):** застосовано строго адитивну міграцію `20270102000000_life_v2_hierarchy_tiers.sql` (`apply_migration` `success: true`, перевірено всі 27 нових колонок і таблицю `life_task_templates` + RLS через `information_schema.columns`).
- **Глобальний перемикач 5 режимів OS:** `LifeModeProvider` + `GlobalModeSwitcher` у `LifeShell` (сайдбар ПК + sticky-шапка телефону), `setTodayModeAction` із `revalidatePath('/life', 'layout')`, 5×5 матриця переходів покрита тестами, `TodayWorkspace` синхронізовано 1:1.
- **Рушій `day-focus.ts`:** реалізовано всі правила пріоритету §5.1.1 (`shop 20 хв` із хованням Tier 2/3 у спойлер «Поза зміною», `deep` із пріоритетом Монолітів/Фокусу над дрібним Tier 1, `heavy_shift` із пробиттям лише `ACTIVE` і критичних `priority=3`, `rest` із хованням лише `area='shop'`).
- **Задачі 3 рівнів + 4-год Моноліти + `GlobalFocusTimer`:** `TierDurationPicker` (`Швидка / Фокус / Моноліт`, вільний ввід `4г / 1.5г / 90хв`), `MonolithProgressStrip` (`+30 хв / +1 год / Таймер` + підказка «Завершити задачу?»), зарахування реальних `elapsedMinutes` у задачу з Undo.
- **Шаблони між клієнтами:** `life_task_templates` (3 рівні, 7 універсальних базових пресетів, 1-клік «Зроблено зараз», вкладка «Шаблони» у `/life/tasks` і закріплена стрічка на `/life` у режимі `shop`).
- **AAA Elastic Habits:** замінено legacy `PersonalPage` на [HabitsWorkspace.tsx](file:///c:/Users/Vitossik/vv-crm/src/components/life/habits/HabitsWorkspace.tsx) (`/life/habits`) + 1-клікові `М / Н / М+` на `/life` + V2-звички в `WeeklyReview`, підтримка `kind='limit'` із економією та тижнево-свідомих стріків (`weekly_target < 7`).
- **Верифікація Етапу 1:** `vitest` `51/51` (`294/294` PASS), `tsc --noEmit` exit 0, `eslint` 0 помилок / 0 попереджень, `impeccable --json` `[]`, `WINDOW_CONFIRM=0`.
- **Наступний крок:** Етап 2 (Задачі 9–10) — стратегічний верх `/life/plans` (3 рівні Мрій, Цілей 4/12/52 тиж. + WOOP + прямі задачі + індикатори звичок, Проєкти з `area`) → фінальна верифікація й незалежний code review всієї гілки.

## 01.01.2027 · 108 · Затверджено специфікацію й план реалізації: 6-рівнева ієрархія × 3 рівні складності, 4-год моноліти, Elastic Habits і глобальний перемикач 5 режимів OS

Пройдено повний цикл `brainstorming` (дослідження GTD Horizons / PPV / 12 Week Year / Deep Work / Elastic Habits / WOOP + незалежний **Builder Check** проти кодової бази) і сформовано покроковий план реалізації (`writing-plans`).

- **Затверджена специфікація:** `docs/superpowers/specs/2027-01-01-life-os-hierarchy-modes-design.md` (власник схвалив підхід **A**: єдине `complexity_tier 1|2|3` + прогресивне розкриття, **варіант А** для 4-год монолітних задач за 2–3 підходи, **варіант А** для Elastic Habits `Міні / Норма / Макс` і глобальний ручний перемикач 5 режимів OS у `LifeShell`).
- **6 інженерних рішень із Builder Check зафіксовані у спеці:** прямі задачі на «Цілі-місяці» через nullable `life_tasks.aim_id` з дедуплікацією в `computeAimProgressMap`; окреме `weekly_target (1..7)` + числові пороги `mini/plus/elite_value` + `steps` + `tier_level (0..3)` для `kind='limit'` і тижнево-свідомі стріки; точна таблиця пріоритетів `selectDayFocus` для `shop` (`20 хв`, Tier 2/3 у спойлер «Поза зміною»), `deep` (Моноліти/Фокус вище за некритичний Tier 1) і `heavy_shift` (тихий режим із пробиттям лише `ACTIVE` та `priority=3 && due_date<=today`); `life_projects.area` для ізоляції `shop` у режимі `rest` без ховання нетегованих; ідемпотентний catch-up backfill `life_plans.body.habits` → V2 `life_habits` без dual-write; display-only індикатор стабільності звичок на картці Цілі.
- **План реалізації (10 задач, 2 етапи):** `docs/superpowers/plans/2027-01-01-life-os-hierarchy-modes.md`
  - **Етап 1 (Задачі 1–8):** Адитивна SQL-міграція `20270102000000_life_v2_hierarchy_tiers.sql` + типи → `hierarchy.ts` + `parseDurationInput` → Глобальний `LifeModeContext` + перемикач 5 режимів у `LifeShell` → `day-focus.ts` + `partitionTasksForMode` → 3-рівневі Задачі, 4-год Моноліти й `GlobalFocusTimer` `+N хв у задачу` → Шаблони між клієнтами (`life_task_templates`) → AAA Elastic Habits (`/life/habits` + `/life`) → Верифікація й жива міграція.
  - **Етап 2 (Задачі 9–10):** Стратегічний верх у `/life/plans` — 3-рівневі Мрії (WOOP), Цілі (4/12/52 тиж. + прямі задачі + WOOP + бейджі звичок) і Проєкти (`area` + прихований паспорт на Tier 1).
- **Поточний стан гілки:** `life-os-m1`, прод на `c2e8c59` (`dpl_DVd6J5cRaFd1kf8c6qeStb8m9EnT`, 0 помилок); робоче дерево має лише нові документи спеки, плану й оновлений чекпоінт (код ще не чіпався).
- **Наступний крок:** Вибір способу виконання плану власником (**Native** у поточній сесії чи **Subagent-driven**) → старт **Етапу 1 (Task 1: SQL-міграція й типи)**.

## 01.01.2027 · 107 · Повний AAA-реліз Wave 1 (11 P0) + Wave 2 (AAA Polish 9.5/10) — верифікація 100% і прод-деплой

За командою власника («Давай 2. Але впевнись що ти все все перевірив») повністю реалізовано, перевірено й підготовлено до викатки об’єднаний реліз **Wave 1 (усі 11 P0-блокерів аудиту)** + **Wave 2 (AAA Polish Sprint)** по всьому ядру Life OS V2 (`Сьогодні`, `Плани`, `Задачі 2.0`, `Фінанси`, `Борги`, `LifeShell`):

- **Wave 1A (контракт live БД, Zod, приватність):**
  - `habits.ts`, `task-collections.ts`, `aims.ts`, `today-view.ts` вирівняно 1:1 під реальні live SQL-колонки (`information_schema.columns` на `oihiryfvnsxdchwymbge` підтверджено); неруйнівний diff `setAimProjects`; видалено приватні ключові слова (`GPT.MD §6`).
  - `actions.ts`, `tasks/actions.ts`, `plans/actions.ts`: `requireLifePageUser()` до `try` + `unstable_rethrow`, сувора Zod-валідація, очищення видалених `projectId` у `plan.items` перед `savePlan`, додано `undoWeeklyRhythmBlockAction` і `createQuickThoughtAction`.
- **Wave 1B (гроші, >1000 tx, регулярні й архів категорій — TDD RED → GREEN):**
  - `finance.ts`: пагінація >1000 рядків у `listAllTransactionsRaw`, реактивація soft-deleted регулярної транзакції без `409 CONFLICT`, дострокове проведення в межах 7 днів (`paid_on <= today`), захист від дублікатів + `409 CATEGORY_ARCHIVED` у `createCategory`, підказка «Капітал → Категорії».
  - Виправлено подвійну кому `,,` у `MoneySplit`, вирівняно `liquidTotalMinor` на `/life` (з урахуванням архівних рахунків) і `asOfDate: today` на `/life/debts`.
- **Wave 1C (auth-редіректи, помилки й захист форм):**
  - Усі 10 `Promise<void>` екшенів фінансів і боргів переведено на `FinanceActionState`/`DebtActionState` з `unstable_rethrow`.
  - `ExpensePicker` + `QuickTransactionDrawer` + `RecurringCreateForm`: 1-клік **`↺ Відновити з архіву «…»`** прямо з пошуку й банерів помилок; «Показати всі» для 7+ регулярних і «Провести сьогодні» в межах 7 днів.
  - `key` на всіх формах (`TaskDetailDrawer`, `TaskDetailForm`, `BankingFeed`, `FinanceWorkspace`), збереження архівних FK `(архів)`, видимі мобільні `+ Позика` / `+ Додати`, закріплений слот `more`.
- **Wave 2A (`QuickCaptureSheet`, `LifeToast`, `GlobalFocusTimer`, навігація):**
  - Миттєвий `QuickCaptureSheet` (`Витрата | Дохід | Задача | Думка`) на `+` і `⌘K` / `Alt+N` без телепорту; наскрізний `GlobalFocusTimer` на `useSyncExternalStore`; глобальні тости `LifeToastHost` із Undo; «Борги» піднято в головну навігацію, прибрано дубль «Профіль Я».
- **Wave 2B (Фінанси й Борги AAA + оптимізація БД):**
  - `loadFinancePageData` (1 читання транзакцій замість 9× / 40+ запитів), `listDebtsWithPayments` (0 N+1 `getDebtDetail`), ліміт кешу погоди (50 міст) + cookie auth у `/api/life/weather`.
  - Edit-потоки для рахунків, категорій і регулярних шаблонів; живий клієнтський слайдер + SVG-порівняння в «Мотиваторі боргів» без reload; живий `−N днів до свободи` у формі погашення; фікс «Закрити повністю» з урахуванням комісії/ручних відсотків; 0 dev-жаргону (`life_settle_v1`, `ACT/365`, `Avalanche`, `Snowball`) і 0 `window.confirm`.
- **Wave 2C (Сьогодні 5с, Плани, Задачі, A11y й WCAG):**
  - `TodayWorkspace`: `clamp()` сум, Вечірній підсумок угорі з 18:00, чітка мітка `Виторг CRM · 7 дн.`, `+N ще` на звичках, `−1` Undo ритму, rollback режиму, `GlobalFocusTimer` + Toast Undo.
  - `PlansV2Workspace`: фікс 12 градієнтів мрій (`preset.gradient || theme.gradient`), «Обкладинка» замість `12 OKLCH`, свіжий lookup проєкту по ID, клік по задачі відкриває `TaskDetailDrawer`, кнопка «Додати» для мобільного inline-композера.
  - `TaskBrowser` / `DrawerSheet` / `SegmentedControl` / `life-theme.module.css`: збереження `query` в добірках, «Відкрити блокер» vs «Зняти очікування» в Канбані, фікс подвійного `onClose`, клавіатурні стрілки `SegmentedControl`, WCAG AA `--life-text-subtle: #636872`.
- **Підтверджена свіжа верифікація:** `vitest` (`47/47`, `269/269` PASS), `tsc --noEmit` (`exit 0`), `eslint` (`0` помилок, `0` попереджень), `impeccable --json` (`[]`), `WINDOW_CONFIRM_COUNT=0`, live Supabase schema 1:1, `npm run build` (`BUILD=0`, `72/72` маршрутів).
- **Наступний крок:** Коміт і пуш Life OS файлів → прод-деплой на `https://mobimarket-ua.vercel.app` → перевірка логів і живих маршрутів → готовність до старту **F5 (9 AAA-сфер життя)**.

## 01.01.2027 · 105 · Проведено незалежний `/multi-agent-brainstorming` аудит Life OS V2 Core (вердикт `REVISE`: 6.9/10 → план Wave 1 P0 + Wave 2 AAA)

За запитом власника проведено повний послідовний аудит 4-ма реально викликаними ізольованими субагентами (`Skeptic Challenger`, `Constraint Guardian`, `User Advocate`, `Integrator Arbiter`) по всіх 5 модулях ядра V2 (`Сьогодні`, `Плани`, `Задачі 2.0`, `Фінанси`, `Борги`, `LifeShell`).

- **Вердикт Арбітра:** **`REVISE`**; чесна оцінка відповідності головній AAA-ідеї (`PRODUCT.md`) — **6.9 / 10** (вітрина 1-го екрана 8/10, щоденна безшовність і Рівень 2 — 6/10).
- **Виявлено 11 критичних P0-блокерів (Хвиля 1 — фікс негайно):** SQL↔TS розсинхрон `life_habits`/`life_habit_logs`/`life_task_collections` (500 на `/life/tasks` і приховані звички на `/life`), вічний `409` після відкату регулярного платежу, пастка архівних категорій (`Продукти` + дублі в `createCategory`), PostgREST 1000-row краш, подвійна кома `,,` у `MoneySplit` і розбіжність балансу на `/life` й `/life/debts`, `requireLifePageUser()` у `try/catch`, відсутня Zod-валідація V2 actions, приватні маркери в `aims.ts`/тесті, мобільні тупики (`+ Позика`, `+ Мрія`, видалення `more`), uncontrolled `defaultValue` затирання, uncaught `Promise<void>` actions.
- **Сформовано Хвилю 2 (P1 AAA Polish Sprint до 9.5/10 перед F5):** `QuickCaptureSheet` на `+`, sticky CTA, зачистка дев-жаргону (`life_settle_v1`, `ACT/365`, `Avalanche/Snowball`, `12 OKLCH`), підняття «Боргів» у головну навігацію, глобальний таймер, Toast Undo замість `window.confirm()`, оптимізація 40+ запитів на `/life/finance` і N+1 на `/life/debts`, Edit-потоки й autosave, WCAG контраст `#636872`.
- **Повний звіт і Decision Log:** збережено в артефакті `multi-agent-audit-v2.md`.
- **Наступний крок:** За підтвердженням власника негайно виконуємо **Хвилю 1 (усі P0-блокери + TDD + викатка на прод)**, а далі **Хвилю 2 (доводка ядра до 9.5/10)** перед стартом F5.

## 01.01.2027 · 104 · Редизайн вибору категорій (`ExpensePicker`: 3-кол. сітка з іконками без скролу, DrawerSheet 560px) + відновлення архівних категорій

За фідбеком власника з прода прибрано незручний вкладений скрол у виборі категорій витрат і розширено бічну панель `DrawerSheet`:

- `src/components/life/ui/ui.module.css`: ширину `DrawerSheet` на ПК збільшено з `460px` → **`560px`** (`min(560px, 92vw)`).
- `src/components/life/finance/ExpensePicker.tsx`: повністю прибрано `max-h-36 overflow-y-auto` (нуль подвійного скролу й обрізаних чіпів); побудовано чисту 3-колонкову сітку з іконками Lucide для кожної категорії (`Топ-9` одразу без жодного скролу + кнопка «Показати ще N категорій» inline + живий пошук і 1-клік `+ Створити «…»`).
- `src/components/life/finance/FinanceWorkspace.tsx`: у вкладці «Капітал → Категорії» додано секцію «В архіві» з 1-кліковим відновленням (`archived = 'false'`), бо `Продукти`, `Комунальні послуги` й `Борги` були заархівовані в БД без кнопки повернення.

## 01.01.2027 · 103 · Хотфікс вибору категорії регулярного платежу (каталог + власні назви) + редеплой на прод

За скріном власника на `/life/finance` усунено першопричину, через яку у «Новому регулярному платежі» була доступна лише системна категорія «Погашення боргів»:

- **Першопричина:** форма регулярного платежу в `FinanceWorkspace.tsx` рендерила сирий `<select>` лише з уже створених рядків `life_categories` (включно з системною `is_system: true` «Погашення боргів», яку серверний `createRecurring` забороняє) і не передавала `new_category` з каталогу `expenseOptions` / `incomeOptions`.
- **Виправлення (TDD RED → GREEN):**
  - `src/lib/life/domain/expense-options.ts` + `src/lib/__tests__/life-expense-options.test.ts`: додано `resolveSelectedCategoryOption` (резолв наявної категорії, будь-якого з 20 пресетів витрат / 5 доходів, або довільної власної назви).
  - `src/components/life/finance/ExpensePicker.tsx` + `QuickTransactionDrawer.tsx`: додано 1-клік створення власної категорії прямо з пошуку (`+ Створити «...»`) у всіх дрейверах.
  - `src/components/life/finance/FinanceWorkspace.tsx`: замінено `<select>` у «Новий регулярний платіж» на керований `RecurringCreateForm` (перемикач `Витрата / Дохід`, `ExpensePicker` із 20 категоріями витрат / 5 категоріями доходів, передача `new_category` + ідемпотентних UUID, без системної «Погашення боргів»); у блоці «Ліміти по категоріях» додано швидку кнопку `+ Категорія`.
- **Перевірки:** `vitest` (`47/47`, `264/264` PASS), `tsc --noEmit` (exit 0), `eslint` (exit 0), `impeccable --json` (`[]`).

## 01.01.2027 · 102 · Викачено Life OS V2 Core (F0–F4 Craft Edition) на продакшн

За прямою командою власника виконано чистий коміт, пуш і продакшн-деплой ядра **Life OS V2** (`Сьогодні`, `Плани на рік`, `Задачі 2.0`, `Фінанси`, `Борги`) на **`https://mobimarket-ua.vercel.app`**.

- **Git:** коміт **`5dd7192`** у `origin/life-os-m1` (82 файли Life OS V2, сторонні CRM-файли не чіпалися).
- **Build & Deploy:** локальний `npm run build` (`next build --webpack`) → **exit 0** (72/72 сторінок); Vercel CLI `--prod` → **`dpl_hzFswmYfq83uhxorYKJEEvkXsQ7B`** (`READY`, Build Duration ~3m, Aliased `https://mobimarket-ua.vercel.app`, `aliasError: null`).
- **Smoke-check живого прода:** `/life/login` → `200`, `/life` → `307` (auth guard), `/shop` → `200`.
- **Наступний крок:** Продовження дорожньої карти — **Фаза F5: 9 AAA-сфер життя** (`Люди (CRM) → Авто (Гараж) → Кухня (50+ готових бюджетних рецептів України) + Дім → Здоров’я (Mi Fitness) → Магазин (CEO) → Розвиток + Особисте`), далі **F6 (Прогрес / Аналітика / Я / Звички)** і **F7 (порт на Android + Mi Fitness → Health Connect)**.

## 01.01.2027 · 101 · Завершено Фазу F2 (Чистий Craft Bento «Сьогодні» /life без town.webp та хвоста M0)

Повністю перебудовано головний екран **`/life` («Сьогодні»)** у самостійний AAA щоденний кокпіт **Rhythm 2.0 Craft Edition**: прибрано панораму `town.webp`, старий `<Day>`, `<NextAction>` та весь M0-хвіст, об’єднано всі ключові дії дня в 1–2 кліки прямо з першого екрана.

- **Домен і Server Actions (TDD RED → GREEN):**
  - `src/lib/life/domain/today-view.ts` + `src/lib/__tests__/life-today-view.test.ts` (5 тестів): `resolveKyivGreeting`, `resolveInitialDayMode`, `computeSevenDayExpenses` (строго `occurred_on <= today`, без майбутніх і видалених записів), `computeHabitsTodaySummary` (V2 `life_habits` / `life_habit_logs`), `computeDebtsTodaySummary`, `getKyivHour`.
  - `src/app/life/(app)/actions.ts`: `toggleTodayHabitAction`, `createQuickHabitAction`, `setTodayModeAction` (синхронізує 4 режими дня з `life_plans.body.rhythm.shifts` та `dayChoices` зі збереженням сумісності APK 1.9.3), `logWeeklyRhythmBlockAction`, `rescheduleTasksDateAction` (1-клік перенесення прострочених на сьогодні або вечірньої решти на завтра).
- **AAA UI `/life` (`src/components/life/today/TodayWorkspace.tsx` + `src/app/life/(app)/page.tsx`):**
  - **Чиста шапка:** київське привітання за годиною, дата, неблокуюча кешована погода (`fetchUkraineWeather`), лічильник виконаного сьогодні та **4-режимний перемикач** (`Звичайний · На зміні · Важка · Вихідний`) з миттєвим перерахунком `selectDayFocus`.
  - **Стрічка 2-секундних дій:** `− Витрата` і `+ Дохід` відкривають живий Craft `QuickTransactionDrawer` прямо на `/life` (з актуальним балансом після операції); `+ Задача`, `⚡ Між клієнтами`, `Думка`, `Покупки`.
  - **Асиметричний ряд 1 (7/5):**
    - Зліва: унікальний смарагдово-обсидіановий **Focus Coach Hero** (`#141718 → #23423C`) на `selectDayFocus` із `✓ Готово!`, вбудованим живим таймером `5 хв / 15 хв`, кліком у `TaskDetailDrawer` та **3-кліковим «Я застряг»** (`Мікро-крок 5 хв` / `Легка заміна ≤10 хв` / `Свідома пауза 15 хв`, 0 `<details>`).
    - Справа: 2×2 безрамковий кольоровий пульс дня — **Вільні гроші** (`#C8DFFE`, 100% синхронно з `/life/finance` `occurred_on <= today` + 7-дн. спарклайн), **МобіМаркет** (`#FFDF91`, продажі 7 дн. + чеки сьогодні + стовпчики), **Звички** (`#C9F0C4`, живі 1-клікові чекбокси V2 `life_habits` + швидке додавання), **Борги** (`#DFD4FF`, залишок + Craft-прогрес).
  - **Асиметричний ряд 2 (7/5):**
    - Зліва: студійна картка **«План дня»** з вкладками `Сьогодні · Прострочені (1-клік «Усі на сьогодні») · ⚡ Між клієнтами · Без дати`, 1-рядковим composer’ом, тайм-блоками та кліком у `TaskDetailDrawer`.
    - Справа: **«Мінімум тижня + Цілі року»** (`+1 блок`, активні V2 цілі з `life_aims`), **«Підсумок дня»** (авто-розкриття з 18:00 + 1-клік «Перенести решту на завтра») і 3×3 палітра **9 сфер життя** з індикаторами уваги.
- **Підтверджені перевірки (свіжий прогін після фінального полірування 390px):**
  - M0/anti-slop grep (`town.webp`, `<details>`, `<progress>`, `SectionBoard`, `border-l-2`, `#DDE4F0`, `#1338BE`, `#0B1220`) → **0 реальних входжень**.
  - `npx.cmd tsc --noEmit` → **PASS (exit 0)**.
  - `npx.cmd eslint` по всіх F2-файлах → **PASS (exit 0, 0 помилок, 0 попереджень)**.
  - `npx.cmd vitest run src/lib/__tests__/life-` → **PASS (`47/47` файлів, `263/263` тестів)**.
  - `npx.cmd --yes impeccable --json` на `TodayWorkspace.tsx` і `page.tsx` → **`[]` (0 зауважень AI-слопу)**.
  - Візуальний контроль 3 Retina-скрінів (Desktop 1366px, Desktop «Я застряг», Mobile 390px) в артефакті `f2-visual-preview.md`.
- **Застосовані скіли:** `test-driven-development`, `impeccable`, `design-engineering`, `bento`, `react-best-practices`, `verification-before-completion`.
- **Межі / без змін:** CRM-файли не чіпалися; `Day.tsx` і `NextAction.tsx` не видалялися (безпечна сумісність); коміт, пуш та прод-деплой не виконувалися.
- **Наступний крок:** Власник тестує живий `/life` (ПК + телефон) → далі стартуємо **Фазу F5: AAA 9 Сфер життя по черзі** (`Люди (CRM) → Авто (Гараж) → Кухня (50+ готових бюджетних рецептів України) + Дім → Здоров’я (під Mi Fitness) → Магазин (CEO) → Розвиток + Особисте`).

## 01.01.2027 · 100 · Завершено Фазу F3 (AAA-Задачі 2.0 + Рівень 2 = Рівень 1 + мобільний адаптив 390px)

Побудовано **Фазу F3 (AAA-Задачі 2.0)** у каноні **Rhythm 2.0 Craft Edition** (унікальна візуальна мова Linear + Things 3 + Теракота у Фокусі, без копіпасту інших розділів), підключено всі 6 V2-колонок таблиці `life_tasks` та збережені розумні добірки `life_task_collections`, повністю зачищено підкомпоненти та сторінку `/life/tasks/[id]` за правилом **«Рівень 2 = Рівень 1»**.

- **Домен і сервіси (TDD RED → GREEN):**
  - `src/lib/life/domain/tasks-view.ts` + `src/lib/__tests__/life-tasks-view.test.ts` (3 тести): `groupTasksForKanban` (4 дії), `groupTasksForEisenhower` (2×2 матриця з квадрантом «Між клієнтами ≤10 хв»), `groupTasksByProjectTree`, `isTaskBlockedByOpen`, `isTaskWaitingOnSomeone`.
  - `src/app/life/(app)/tasks/actions.ts`: `parseTaskForm` підтримує всі 6 V2-полів (`estimated_minutes`, `interruptible`, `area`, `energy_level`, `waiting_on`, `depends_on_task_id`); додано `quickCreateTaskInlineAction`, `patchTaskInlineAction`, `saveTaskCollectionAction`, `deleteTaskCollectionAction`.
  - `src/app/life/(app)/tasks/page.tsx`: паралельно підвантажує `listTaskCollections(supabase, user.id)` та передає `snapshot` і `collections` у `TaskBrowser`.
- **AAA UI `/life/tasks` та Рівень 2 (`/life/tasks/[id]` + `DrawerSheet`):**
  - `src/components/life/tasks/TaskBrowser.tsx`: 5 повноцінних видів (`Список · Канбан · Матриця 2×2 · Дерево · Фокус`), 1-рядковий command-composer із миттєвим `Enter` та інлайн-чіпами (на мобільному — 1-рядкова свайп-стрічка з `min-w-0`), розумні добірки (`⚡ Між клієнтами`, `Сьогодні`, `Очікую`, `Заблоковано`, `Виконані` + власні), 2×2 безрамкова кольорова Bento-матриця Ейзенхауера, вертикальна гілка `.treeBranch` підзадач, та режим «Фокус» (Теракота `#1C1614 → #633824`) на єдиному рушії `selectDayFocus` із вбудованим 5/15/25-хв таймером і мапінгом українських підписів причин.
  - `src/components/life/tasks/TaskDetailDrawer.tsx`: правий SlideOver (ПК) / BottomSheet (мобілка) із 1-кліковими діями (статус, дати, тривалість, `⚡ Між клієнтами`), живими підзадачами, усіма 6 V2-полями, чистим розкриттям повторень/таймблоку/залежностей та інтегрованим «Я застряг · 5 хв».
  - `src/components/life/tasks/ProjectManager.tsx`: Craft-палітра з 8 підібраних пігментів (без сирого `<input type="color">`), м’які рядки проєктів, архів/відновлення/видалення.
  - `src/components/life/tasks/PostponementReview.tsx`: теплий Craft Bento-блок (`#FFDF91/65`) з живим 5-хв таймером, прогрес-баром та клієнтським `TaskStuckTrigger` (замість сирого `<details>`).
  - `src/components/life/tasks/SubtaskSection.tsx`, `TaskDetailForm.tsx`, `src/app/life/(app)/tasks/[id]/page.tsx`: 0 `SectionBoard`, 0 `<details>`, 0 M0-кольорів (`#DDE4F0`, `#1338BE`, `#0B1220`), 3 кольорові мікро-Bento плашки статусу/строку/перенесень, швидкі 1-клікові чіпи та повна підтримка всіх 6 V2-полів.
  - `src/components/life/ui/ui.module.css`: на `<48rem` приховано декоративні SVG-іконки всередині `.segmentedBtn`, завдяки чому всі 5 вкладок (`Список · Канбан · Матриця · Дерево · Фокус`) рівно стають у 390px без обрізання.
- **Підтверджені перевірки (свіжий прогін після фінальної правки):**
  - M0/anti-slop grep по всіх 9 F3-файлах → **0 реальних входжень** (`<details>`, `SectionBoard`, `border-l-2`, `#DDE4F0`, `#1338BE`, `#0B1220`, `rhythm.*`).
  - `npx.cmd tsc --noEmit` → **PASS (exit 0)**.
  - `npx.cmd eslint` на всіх F3-файлах → **PASS (exit 0, 0 помилок, 0 попереджень)**.
  - `npx.cmd vitest run src/lib/__tests__/life-` → **PASS (`46/46` файлів, `258/258` тестів)**.
  - `npx.cmd --yes impeccable --json` на всіх 7 UI-файлах F3 → **`[]` (0 зауважень AI-слопу)**.
  - Візуальний контроль 4 Retina-скрінів (Desktop Список, Desktop Матриця 2×2, Desktop Фокус, Mobile 390px) в артефакті `f3-visual-preview.md`.
- **Застосовані скіли:** `test-driven-development`, `impeccable`, `design-engineering`, `design-anti-slop`, `bento`, `react-best-practices`, `verification-before-completion`.
- **Межі / без змін:** CRM-файли не чіпалися; `TaskItem.tsx` збережено сумісним для `/life` до фази F2; коміт, пуш та прод-деплой не виконувалися.
- **Наступний крок:** Власник перевіряє живі `/life/tasks` і `/life/tasks/[id]` → за його «ок» стартуємо **F2 · Чистий Bento «Сьогодні» (`/life`)** (прибираємо `town.webp` та хвіст M0, підключаємо єдиний `selectDayFocus`, 3-кліковий «Я застряг» і живі Craft-віджети Фінансів / МобіМаркет / Звичок / Боргів).

## 01.01.2027 · 99 · Виправлено фінансову консистентність («Факт <= today»), захист регулярних і верстку Donut

За скріном власника проведено повний `systematic-debugging` аудит фінансових цифр на `/life/finance` і усунуто 5 першопричин розходження між балансом, випискою, графіками й регулярними платежами.

- **Першопричини та виправлення (TDD RED → GREEN):**
  - `src/lib/life/domain/finance.ts`: додано `partitionLedgerByDate(txs, today)` (чітке розділення фактичних операцій `<= today` і майбутніх `> today`), додано опціональний `asOfDate` у `computeBudgetLines` та чесний `today` у `computeCashForecast` (поточний місяць стартує від реального балансу на `today`, не гублячи вже проведені операції).
  - `src/lib/life/services/finance.ts` + `src/app/life/(app)/finance/page.tsx`: єдиний `today` передано в `getFinanceSummary`, `getBudgetsForMonth`, `getFinanceAnalytics`, `getFinanceForecast` і `listAccountsAndTransactionsWithRunning` — тепер головний баланс, сума рахунків, останній `running balance`, місячні Дохід/Витрати, Бюджет і Donut **завжди сходяться до копійки**.
  - `src/app/life/(app)/finance/actions.ts` + `revertPrematureRecurringTransaction`: у `confirmRecurringAction` заблоковано проведення майбутніх дат (`occurrence_date > today`), а також додано `revertPrematureTxAction` (1-клік скасування передчасної транзакції з відкатом `next_occurrence` регулярного шаблону).
  - `src/components/life/finance/FinanceWorkspace.tsx` + `FinanceCharts.tsx` + `QuickTransactionDrawer.tsx`:
    - Передчасно проведені майбутні транзакції винесено в окрему теплу плашку «Проведені наперед операції» з 1-клік кнопкою «Повернути в регулярні».
    - У «Найближчих регулярних» та активних шаблонах показується реальна назва категорії + рахунок; кнопка `Провести` активна лише коли дата настала (`<= today`), для майбутніх — бейдж `через N дн.`; на картці балансу окремо показано «Попереду в місяці».
    - У компактному `CategoryDonutChart` легенду перенесено під кільце на 100% ширини, щоб назви категорій ніколи не обрізалися.
- **Перевірки (свіжий прогін після всіх правок):** `vitest` (`45/45` файлів, `255/255` тестів включно з новим `life-finance-consistency.test.ts`) PASS, `tsc --noEmit` (`TSC_FIX=0`) PASS, `eslint` (`0` помилок, `0` попереджень) PASS, `impeccable --json` (`[]`) PASS. Дані власника в БД автоматично не видалялися — повернення 3 січневих записів доступне власнику в 1 клік прямо на `/life/finance`.
- **Застосовані скіли:** `systematic-debugging`, `test-driven-development`, `life-os-finance`, `verification-before-completion`.

## 01.01.2027 · 98 · Застосовано V2-міграції Supabase та завершено Фазу F4 (AAA-Фінанси й Борги + редизайн модалок Рівня 2)

За згодою власника застосовано обидві адитивні V2-міграції у live Supabase `vv-crm` (`oihiryfvnsxdchwymbge`), побудовано **Фазу F4 (AAA-Фінанси рівня Monobank + Tally та AAA-Борги з мотиватором свободи)** у каноні **Rhythm 2.0 Craft Edition**, і зафіксовано та виконано правило **«Рівень 2 = Рівень 1»** для всіх модалок і `DrawerSheet`.

- **Supabase V2 Migrations (застосовано на `oihiryfvnsxdchwymbge`, зворотна сумісність APK `1.9.3` збережена):**
  - `life_v2_tables` (`supabase/migrations/20270101120000_life_v2_tables.sql`, із виправленням `area in (..., 'money', 'finance', ...)` та розумним backfill сфер) — 12/12 V2-таблиць із увімкненим RLS, мігровано 4 цілі/мрії та 2 звички.
  - `life_media_bucket` (`supabase/migrations/20270101120100_life_media_bucket.sql`) — приватний бакет `life-media` з owner-only RLS.
  - `get_advisors(security)` по всіх 12 нових `life_*` таблицях і `life-media` → **0 попереджень**.
- **Реалізовано F4 AAA-Фінанси (`/life/finance`):**
  - `src/lib/life/domain/finance-view.ts` + `src/lib/__tests__/life-finance-view.test.ts` (TDD RED → GREEN: `splitMinorParts` без `float`, `groupTransactionsByDay`, `computeDailyGuidelineMinor`, `computeDebtMotivatorPresets`).
  - `src/lib/life/services/finance.ts` (`listAccountsAndTransactionsWithRunning`) + `src/app/life/(app)/finance/page.tsx` — точний серверний **running balance** (`account_balance_after_minor`) для кожної транзакції без дублювання формул на клієнті.
  - `src/components/life/finance/FinanceCharts.tsx` — авторські інтерактивні SVG-графіки (`CategoryDonutChart`, `CashflowBarChart`, `NetWorthAreaChart`, `DebtPayoffChart`).
  - `src/components/life/finance/BankingFeed.tsx` — виписка у стилі Monobank по днях із running balance, фільтрами та `DrawerSheet` деталей/редагування.
  - `src/components/life/finance/QuickTransactionDrawer.tsx` — 2–5 с запис витрати/доходу/переказу з явним підтвердженням, живим балансом після операції, `ExpensePicker`, диктуванням та ідемпотентним `draftId`.
  - `src/components/life/finance/FinanceWorkspace.tsx`, `BudgetPlan.tsx`, `CrmPayouts.tsx`, `ReconcileCash.tsx`, `ExpensePicker.tsx` — 5 чистих режимів (`Огляд · Виписка · Бюджет · Графіки · Капітал`), 0 `SectionBoard`, 0 `<details>`, 0 M0-кольорів.
- **Реалізовано F4 AAA-Борги (`/life/debts`):**
  - `src/app/life/(app)/debts/page.tsx` + `src/components/life/debts/DebtsWorkspace.tsx` — фіолетово-обсидіанова картка «Шлях до свободи», серверний лавандовий мотиватор свободи (`−N міс. (~D дн.) · −M ₴ на відсотках`), симулятор `Avalanche` vs `Snowball`, SVG-крива погашення `DebtPayoffChart`, `DrawerSheet` для платежу `life_settle_v1` та редагування умов.
- **Правило «Рівень 2 = Рівень 1» (модалки й підкомпоненти):**
  - Додано в `docs/life-os/design/DESIGN.md` (§4).
  - Переведено на Craft Edition усі модальні й вкладені компоненти `/life/plans`: `ProjectIncubator.tsx`, `ProjectHistory.tsx`, `ProjectPassportForm.tsx`, та `DrawerSheet` мрії/цілі в `PlansV2Workspace.tsx` (0 голих `<details>` і 0 сирих трикутників `▸`).
- **Підтверджені перевірки:**
  - `grep` на `<details|#DDE4F0|#1338BE|#0B1220|SectionBoard|border-l-2` по всіх файлах `finance/`, `debts/`, `plans/` та модалках проєкту → **0 збігів**.
  - `npx.cmd vitest run src/lib/__tests__/life-` → **PASS (`44/44` файли, `252/252` тести)**.
  - `npx.cmd --yes impeccable --json` на 9 ключових компонентах F1 + F4 + модалки → **`[]` (0 зауважень AI-слопу)**.
  - `npx.cmd tsc --noEmit` → **PASS (`TSC_CLEAN=0`)** та `npx.cmd eslint` на змінених файлах → **PASS (`ESLINT_FINAL=0`, 0 помилок, 0 попереджень)**.
  - Візуальний контроль 3 скрінів (ПК 1366px Фінанси, ПК 1366px Борги, Телефон 390px Фінанси) в артефакті `f4-visual-preview.md`.
- **Межі / без змін:** CRM-файли не чіпалися; коміт, пуш та прод-деплой не виконувалися (чекають команди власника).
- **Наступний крок:** Власник тестує живі `/life/finance`, `/life/debts` і оновлені модалки `/life/plans` → за його «ок» стартуємо **F3 · AAA-Задачі 2.0** (5 видів, розумна колекція «Між клієнтами», 1-рядок + inline-чіпси, правий `DrawerSheet` + зачистка `ProjectManager.tsx`), а потім **F2 · Чистий Bento «Сьогодні»**.
- **Застосовані скіли:** `life-os-finance` (тільки жорсткі інваріанти БД/копійок/боргів), `supabase`, `test-driven-development`, `impeccable`, `design-engineering`, `design-anti-slop`, `bento`, `react-best-practices`, `verification-before-completion`. Додатково перевірено зовнішній каталог (`kpi-dashboard-design`), але візуал побудовано за нашим каноном `DESIGN.md` без шаблонного стилю.

## 01.01.2027 · 97 · Затверджено та задокументовано дизайн-канон «Rhythm 2.0 Craft Edition»

Власник затвердив фінальний вигляд F1 на ПК і телефоні 390px та попросив зафіксувати цей стиль у проєктній документації як обов’язкову базу для всіх інших розділів із подальшою унікалізацією кожного AAA-інструмента.

- **Оновлено дизайн-документацію (для всіх агентів і `impeccable`):**
  - `docs/life-os/design/DESIGN.md` — повний канон **Rhythm 2.0 Craft Edition**: YAML-токени, тритонова система матеріалів (Obsidian/Deep Pigment + Borderless Vibrant Plaques + Pure White Studio Cards), повна палітра 9 сфер (`AREA_BENTO_THEMES`), 12 градієнтів, правила `LifeShell` (десктоп-сайдбар + мобільний Floating Dark Pill Dock `#141518`), мобільні правила Bento (карусель 85% + 2-колонкова сітка з `:last-child:nth-child(odd)`), Конституція «0% AI-слопу» та **Матриця унікалізації всіх 13 AAA-розділів Life OS**.
  - `docs/life-os/design/PRODUCT.md` — оновлено продуктову філософію V2.
  - Додано 3 синтетичні еталонні скріни прямо в репозиторій: `docs/life-os/design/craft-v2-desktop-bento.png`, `craft-v2-desktop-tree.png`, `craft-v2-mobile-390.png` (без приватних даних).
  - Оновлено точки входу `docs/life-os/README.md` та `docs/life-os/PLAN-V2-RESET.md`.
- **Стан коду та перевірок:** код застосунку від запису 96 не змінювався (`tsc=0`, `eslint=0`, `vitest=43/43 (248/248)`, `impeccable=[]`). Коміт, пуш, деплой і накат SQL-міграцій V2 ще не виконувалися.
- **Наступний крок:** Узгодити з власником порядок старту наступної ударної фази — **F4 (AAA-Фінанси й Борги: Monobank-стрічка з running balance, графіки, бюджет)** чи **F3 (Задачі 2.0: 5 видів, «Між клієнтами», правий Drawer)** — і чи застосовуємо зараз дві адитивні V2-міграції Supabase.
- **Застосовані скіли:** `design-system-patterns`, `impeccable`, `design-engineering`, `design-anti-slop`, `bento`. Збоїв немає.

## 01.01.2027 · 96 · Завершено F1 «Craft Edition» (ПК + мобільна 390px адаптація без AI-слопу)

Після візуальної критики чернетки F1 і звірки з 6 референсами (`01-fitness`, `02-calories`, `03-tally`, `mono-history`, `pulse-rhythm`, `plans-92`) проведено повне перепроєктування глобальної оболонки `LifeShell`, дизайн-системи «Ритм 2.0 Craft Edition» та екрану `/life/plans` без AI-слопу. Десктоп затверджено власником; мобільну версію 390px дотягнуто до паритету за солідністю.

- **Ключові зміни Craft Edition:**
  - `src/app/life/life-theme.module.css` — чисте полотно `#F5F5F3`, обсидіан `#141518`, `font-synthesis: none`, безрозмірний `line-height: 1.45`.
  - `src/components/life/LifeShell.tsx` — повітряний безрамковий десктоп-сайдбар (активна обсидіанова пілюля + кольорова точка сфери, біла картка профілю внизу) та мобільний **Floating Dark Pill Dock** `#141518` із круглим білим активним слотом `44×44` і кораловим `+` `#ff5a1f`.
  - `src/lib/life/domain/aims.ts` — `AREA_BENTO_THEMES` (безрамкові живі плашки `#C8DFFE`, `#C9F0C4`, `#FFDF91`, `#BEEBF5` + глибокі темні градієнти) та `inferAreaFromTitle`.
  - `src/components/life/ui/ui.module.css` + `SegmentedControl.tsx` + `src/components/life/plans/PlansV2Workspace.tsx` — тритоновий контраст матеріалів (глибокі Мрії + безрамкові кольорові Цілі з 12-точковим прогресом Tally + білі студійні Проєкти з живими задачами), вертикальна гілка Дерева року (`plans-92`), прогресивне розкриття `+ Прив’язати ціль`, строго одна залита первинна кнопка на екрані.
  - **Мобільне шліфування 390px:** виправлено порядок `@media` для `.segmentedBtn`, Мрії переведено в горизонтальний `scroll-snap` свайп (`.mobileSwipeRow`, 85% ширини з підгляданням 2-ї картки), Цілі — у 2-колонковий Bento (`.goalsBentoGrid`, де остання непарна картка автоматично розтягується на 2 колонки `:last-child:nth-child(odd)` без порожніх клітинок), компактна типографіка й `5px` точки Tally.
- **Підтверджені перевірки (свіжий прогін після всіх правок):**
  - `npx.cmd tsc --noEmit` → PASS (`exit 0`).
  - `npx.cmd eslint src/app/life src/components/life src/lib/life src/app/api/life` → PASS (`exit 0`).
  - `npx.cmd vitest run src/lib/__tests__/life-` → PASS (`43/43` файли, `248/248` тестів).
  - `npx.cmd --yes impeccable --json src/components/life/plans/PlansV2Workspace.tsx src/components/life/LifeShell.tsx src/components/life/ui/SegmentedControl.tsx` → `[]` (0 зауважень AI-слопу).
  - Візуальний контроль 3 скрінів (1366px Бенто, 1366px Дерево, 390px Мобілка) через Chrome headless у артефакті `f1-visual-preview.md`.
- **Межі / без змін:** CRM-файли не чіпалися (`git status` чистий у межах Life OS); коміт, пуш, деплой і накат SQL-міграцій (`20270101120000_life_v2_tables.sql`, `20270101120100_life_media_bucket.sql`) у live Supabase не робилися — чекають явної команди власника.
- **Наступний крок:** Після «ок» на оновлену мобілку 390px (і за бажанням дозволу на міграції V2) стартуємо **F3 (Задачі 2.0: 5 видів, розумні списки «Між клієнтами», правий Drawer/BottomSheet)** та **F4 (AAA-Фінанси й Борги: Monobank-стрічка з running balance, графіки/аналітика, єдиний бюджет, мотиватор боргів)**.
- **Застосовані скіли:** `bento`, `design-engineering`, `design-anti-slop`, `design-taste-frontend`, `taste-style-workspace`, `impeccable`, `modern-web-guidance`, `react-best-practices`, `verification-before-completion`. Додаткові 5 професійних дизайн-скілів встановлено глобально (`-g`), збоїв при виконанні немає.

## 01.01.2027 · 95 · Завершено Фазу F0 та зібрано живий візуальний шоукейс Фази F1 («Ритм 2.0» + `/life/plans`)

Виконано **Фазу F0 (Фундамент даних, швидкий SSR, єдиний рушій дня, банківський running balance, цілі та розумні списки)** строго за TDD (RED → GREEN) і побудовано **Фазу F1 (Дизайн-система «Ритм 2.0», UI-кіт `src/components/life/ui/`, чиста 6-роздільна навігація `LifeShell`, живий 1-й екран V2 на `/life/plans`)** для візуального гейту власника на реальному Next.js.

- **Створено SQL-міграції (ще НЕ застосовані на live DB — чекають команди власника):**
  - `supabase/migrations/20270101120000_life_v2_tables.sql` (6 V2-колонок у `life_tasks` + 12 нормалізованих таблиць з `(select auth.uid()) = user_id` RLS, частковими індексами, тригерами `updated_at` та ідемпотентним backfill із `life_plans.body`).
  - `supabase/migrations/20270101120100_life_media_bucket.sql` (приватний bucket `life-media` + owner-only RLS).
  - `src/types/database.ts` оновлено для всіх 16 legacy + 12 нових `life_*` таблиць.
- **Реалізовано F0 домен, кешовану погоду та сервіси (усі з безпечним fallback до накату міграції):**
  - `src/lib/life/domain/finance.ts` (`withRunningBalances` — точний залишок після кожної транзакції з хронологічними корекціями готівки, цілі копійки).
  - `src/lib/life/domain/day-focus.ts` (`selectDayFocus` + `tests/fixtures/life-os/day-focus.json` — єдиний рушій фокусу дня + 3 опції «Я застряг»).
  - `src/lib/life/domain/aims.ts` (`DREAM_GRADIENT_PRESETS` 12 OKLCH градієнтів, `computeAimProgressMap` без подвійного підрахунку, `buildYearTree`).
  - `src/lib/life/domain/task-collections.ts` (`BUILTIN_SMART_COLLECTIONS` включно з «Між клієнтами» ≤10 хв переривні, `filterTasksByCollection`).
  - `src/lib/life/services/weather.ts` + `src/app/api/life/weather/route.ts`; у `src/lib/life/services/plan.ts` вимкнено блокуючий Open-Meteo за замовчуванням у SSR (`includeWeather: true` збережено в `/api/life/plan` для APK `1.9.3`).
  - `src/lib/life/domain/tasks.ts`, `validation/tasks.ts`, `services/tasks.ts` (6 V2-полів із fallback при `42703`/`PGRST204`).
  - `src/lib/life/services/aims.ts` (з fallback `mapLegacyPlanItemsToAims` із `life_plans.body`), `services/task-collections.ts`, `services/habits.ts`.
- **Реалізовано F1 «Ритм 2.0» + живий візуальний шоукейс:**
  - `src/app/life/life-theme.module.css` (OKLCH-токени, семантичні стани, `ease-out-expo`).
  - `src/components/life/ui/` (`ui.module.css`, `BentoCard.tsx`, `HeroBanner.tsx`, `Chip.tsx`, `SegmentedControl.tsx`, `DrawerSheet.tsx` на `<dialog closedby="any">` + Safari fallback, `EmptyState.tsx`, `SparkBar.tsx`).
  - `src/components/life/LifeShell.tsx` (6 основних розділів у десктоп-сайдбарі + компактні інструменти + 5 слотів на телефоні, `DrawerSheet` замість старого `<dialog>` з `<details>`).
  - `src/components/life/plans/PlansV2Workspace.tsx`, `src/app/life/(app)/plans/page.tsx`, `src/app/life/(app)/plans/actions.ts` — живий `/life/plans` із 4 режимами (`Огляд Bento · Дерево року Enter/Tab · Мрії з 12 OKLCH градієнтами · Інкубатор і паспорти`).
- **Підтверджені перевірки:**
  - `npx.cmd tsc --noEmit` → PASS (exit 0).
  - `npx.cmd eslint src/app/life src/components/life src/lib/life src/app/api/life` → PASS (exit 0).
  - `npx.cmd vitest run src/lib/__tests__/life-` → PASS (`43/43` файли, `247/247` тестів, включно з 6 новими F0-тестами).
  - Повний прогін `npx.cmd vitest run` раніше дав `1099/1100` (1 випадковий UUID-флейк `817` у CRM-тесті `repair-supplement.test.ts`, повторно `4/4` PASS; CRM не змінювався).
  - Локальний dev-сервер піднято на `http://localhost:3000`.
- **Межі / ще не робили:** коміт, пуш, деплой, накат SQL-міграцій на live DB, візуальне погодження власника в авторизованій сесії браузера.
- **Наступний крок:** Власник переглядає `http://localhost:3000/life/plans` на ПК і телефоні та затверджує візуальний напрям **«Ритм 2.0»** (і за бажанням дає добро на застосування міграцій V2) → одразу розгортаємо **F3 (Задачі 2.0: 5 видів + розумні колекції «Між клієнтами» + правий drawer)** та **F4 (AAA-Фінанси з банківським running balance, графіками й боргами)**.
- **Застосовані скіли:** `test-driven-development`, `life-os-finance`, `typescript-expert`, `database-design`, `supabase-postgres-best-practices`, `verification-before-completion`, `impeccable` (`reference/product.md` + `load-context.mjs`), `design-system-patterns`, `responsive-design`, `modern-web-guidance`, `react-best-practices`. Зовнішній пошук (`skills find bento / fintech`) виконано, збоїв встановлення немає.

## 01.01.2027 · 94 · Завершено Q&A (`grill-me` + `brainstorming`, Раунди 1–4) та затверджено концепцію V2

Проведено повну 4-раундову сесію `grill-me` + `brainstorming` після незалежного QA-аудиту `1.9.3 (19)` (`f3ad0e2`). Знято всі суперечності й білі плями. Код продукту, БД і прод ще не змінювалися.

- **Фінальний дизайн-документ:** `docs/superpowers/specs/2027-01-01-life-os-v2-design.md`
- **Єдиний майстер-план:** `docs/life-os/PLAN-V2-RESET.md`
- **QA-звіт бази 1.9.3:** `docs/life-os/qa/2027-01-01-independent-full-qa.md`
- **Ключові нові рішення Раундів 1–4:**
  1. **Філософія:** кожен розділ Life OS = самостійний **AAA-інструмент** (рівня Monobank, Linear, Apple Fitness), без шаблонних форм.
  2. **Платформа:** **Web-first до 10/10**, потім чистий порт усього затвердженого на Android (API лишається сумісним із `1.9.3`).
  3. **Дизайн і UX:** «Прогресивна глибина», гібрид «живий бенто + строгий дорогий фінтех», введення «1 поле → Enter + чіпси + автозбереження» (явне підтвердження лише для грошей), **прибрати панораму містечка** на «Сьогодні», у Мріях — **10–12 градієнтів** замість обов'язкових фото-обкладинок.
  4. **Фінанси:** стрічка транзакцій як у банкінгу з **running balance** (залишок після кожної операції), графіки/статистика, порядок у бюджетах.
  5. **Сфери:** Кухня = **готовий каталог 50+ бюджетних рецептів** (не форма «напиши сам»); Здоров'я = **авто-синк Mi Fitness → Health Connect → Supabase** (без ручного запису сну/кроків).
  6. **Порядок виконання:** `F0 (Дані + швидкість + двигун дня)` → `F1 (Ритм 2.0 + навігація + візуальний гейт)` → `F3 (Мрії/Цілі/Проєкти/Задачі)` → `F4 (AAA-Фінанси й Борги)` → `F2 (Чистий бенто Сьогодні)` → `F5 (AAA-Сфери по одній)` → `F6 (Прогрес/Аналітика/Я/Звички/Налаштування)` → `F7 (Порт на Android + Mi Fitness)`.
- **Наступна дія:** Отримати фінальне «Ок, стартуємо!» власника на дизайн-док і план → запустити **Фазу 0 (F0)**, а одразу після неї — **візуальну вітрину F1** для затвердження вигляду.
- **Застосовані скіли:** `grilling` (`grill-me`), `brainstorming`, `writing-plans`, `life-os-qa`, `life-os-finance`, `life-os-android`, `traceability-audit`, `product-manager`, `impeccable`, `information-architecture`, `constructive-dissent`.

## 01.01.2027 · 93 · Незалежна QA-ревізія з нуля та Майстер-план V2 Reset

Проведено повну звірку першоджерела (Q&A 01–92.1, макети «Ритм» / `today-v2`, референси 01–03) з фактичним кодом `1.9.3 (19)` (`life-os-m1 @ f3ad0e2`) і власну QA-ревізію з нуля. Код продукту, БД і прод не змінювалися.

- **QA-звіт і матриця «Хотів vs Є»:** `docs/life-os/qa/2027-01-01-independent-full-qa.md` (13 дефектів P0–P2; вердикт **NO-GO** на подальше накидання фіч поверх JSON-моноліту `life_plans.body` і змішаного UI).
- **Єдиний майстер-план (F0 → F6):** `docs/life-os/PLAN-V2-RESET.md` (правила проти дрейфу + 7 послідовних фаз із критеріями приймання).
- **Підтверджені перевірки на `f3ad0e2`:** `tsc --noEmit` PASS, `eslint` (Life OS) PASS, `vitest` 109/109 (1083/1083) PASS, Android `:app:testDebugUnitTest` UP-TO-DATE; `adb devices` — 0 (фізичний пристрій не перевірено); `scripts/life-os/mvp/test.cjs` тестує статичний HTML замість живого Next.js.
- **Наступна дія:** Отримати від власника підтвердження 4 рішень із §2 `PLAN-V2-RESET.md` (порядок фаз, обкладинки мрій Q&A 92.2, пріоритетна трійка сфер, міграція даних) і стартувати **Фазу 0 (F0)** — розбір `life_plans.body`, розширення `life_tasks`, винос Open-Meteo з SSR, єдиний двигун дня.
- **Застосовані скіли:** `life-os-qa`, `life-os-finance`, `life-os-android`, `traceability-audit`, `product-manager`, `impeccable`, `information-architecture`, `constructive-dissent`, `writing-plans`. Зовнішній пошук виконано, збоїв встановлення немає.


## 01.01.2027 · 92 · Рішення 92.1

Q&A 92.1 · Чинна версія завдань — текст у чаті, варіанти попередньої форми відрізнялися. Зафіксовано чотири рішення.
1. Д без обкладинок. Вхід у «Цілі й проєкти» — бенто з показниками, активними проєктами, строками та візуалізацією цілей. Окремі подання галереї, списку й дерева. На огляді та картках проєктів обходимося без обкладинок.
2. Д, основне Б. Для мрій великі обкладинки, опис, прогрес і бажана дата. Також дошка бажань, каталог за сферами та карта на 1, 3, 5 і 10 років. Одна мрія в усіх поданнях.
3. Г з різними типами перегляду. У кожного проєкту власний налаштовуваний бенто-дашборд. Передбачити перемикання між оглядом, списком задач, дошкою та іншими доречними поданнями. Додаткові подання обговорити окремо.
4. Г. Швидке редагування дати, пріоритету, статусу та підзадач у рядку. Назва відкриває панель праворуч на ПК або знизу на телефоні. З панелі можна перейти на весь екран, повернутись зі збереженням позиції та фільтрів.
Наступне — 92.2 про мрії. Питання ставити прямо в чаті. Сценарії для дев’яти сфер зберігаються в плані. Реалізація і випуск не розпочаті, база f3ad0e2.


## 01.01.2027 · 92 · Відкрито Q&A 92.1

Поглиблення 9 сфер відкладено у spec/06-DELIVERY.md, запис 92. Новий пріоритет — Q&A про мрії, цілі, проєкти й задачі. 6.3, 16.3, 28.5 і 28.6 залишаються основою. Відкрите питання — візуальна ієрархія, швидкий доступ до потрібної дії та повернення до проєкту. Різні цілі можуть мати спільний проєкт, задачі й витрати рахувати один раз.

Інтерактивне порівняння plans-92.html і огляд plans-92.png у docs/life-os/design. Локальні варіанти А, Б і В на вигаданих даних, поєднання Г обговорюється. Перевірено Chrome офлайн на 320, 390, 768, 1250, 1366 px, відкриття і повернення, відмітка задачі та перерахунок у всіх трьох виглядах. Ширина екрана перевірена для кожного режиму. Книга перебудована, локальний пошук і навігація працюють. Питання з варіантами збережені приватно. Відповіді 92.1 очікуються. Наступний крок — зафіксувати відповіді й уточнити вигляд цілі та її зв’язки на вибраному прикладі. Новий дизайн у продукт не переносили. Код і публікація без змін, база f3ad0e2.

Навички life-os-qa, information-architecture, Impeccable, frontend-design, playwright, traceability-audit, handoff. Потрібні навички вже встановлено.


## 01.01.2027 · 92 · План сфер і Q&A про вигляд

У spec/06-DELIVERY.md додано дев’ять відкладених сценаріїв. Пріоритет — Q&A про візуальне подання та взаємодію з мріями, цілями, проєктами й задачами. Звірено 6, 16, 28.5 і 28.6. Гілка life-os-m1 f3ad0e2 без змін коду. Далі показати відмінні візуальні варіанти з однаковими даними. Вибір, реалізація і випуск не погоджені.


## 01.01.2027 · 91 · Випущено на проді

Life OS 1.9.3 (19) · Запити 90–91. GitHub life-os-m1 f3ad0e2f0112e985f8fc4d61bf37803e9f749251. Vercel production Ready на mobimarket-ua.vercel.app, dpl_CAUAWbtxGavj8kLXvEYergwhwQkt. Попередня публікація dpl_9vTxqZnKXPovnDGMnVeRn4vW27wi. Архів з Git, без міграцій і приватних даних.

Нова логіка бенто в розділах, кнопки переходу, сценарії дев’яти сфер, єдиний каталог 28 форм у вебі й APK. У «Людях» першими сьогоднішні події, потім пошук, повні картки з історією. Обіцянка з датою з’являється у плані відповідного дня та має спільний статус із журналом. Для авто, дому й людей доступні дії з конкретної картки. Нагадування у застосунку, без системних push-сповіщень. Детально — docs/life-os/qa/2027-01-01-bento-193.md.

Пройшли Next.js із TypeScript, ESLint застосунку, Vitest 1083 тести, Chrome на 320, 390, 768, 1024, 1280, 1366 px, Android R8 і тести по 69 Debug та Release. Прод без сесії — інсталятор і QR видно, пряме відкриття входу 200 без помилок (під час переходу з інсталятора браузер скасував один запит, форма доступна), 14 приватних сторінок перенаправляють, 7 API повертають 401. Отриманий APK відповідає локальному, SHA-256 4F0361F8CBA27352D047DBF491AAA272D764B977C85D3A24F9A1757542CDC43B, той самий debug-сертифікат.

Далі на реальному Android оновити APK і перевірити з власником одну обіцянку з датою між ПК та телефоном, стан після виконання, зручність кожної сфери. Фізичний пристрій і приватний профіль не перевірено. Не оцінювати готовність за відсотками. Навички life-os-qa, life-os-android, life-os-finance, Impeccable, information-architecture, design-system-patterns, kpi-dashboard-design, responsive-design, android-compose-foundations, Playwright, deploy-to-vercel і handoff. Збоїв встановлення не було.


## 01.01.2027 · 91 · GitHub f3ad0e2

Life OS 1.9.3 (19), 50 файлів. GitHub life-os-m1 підтверджено f3ad0e2, дерево 2d05d6fa5e99744087d86d55fcd67a898f694e3e. Перевірки фінальної версії пройшли. 1083/1083 Vitest, Next з TS, ESLint, Playwright 6 ширин включно з усіма сферами, Debug і Release по 69, APK та його склад перевірено. Запущено Vercel для точного дерева Git. Попередній домен dpl_9vTxqZnKXPovnDGMnVeRn4vW27wi. Наступне — дочекатися Ready, підтвердити домен, promote, перевірити без сесії і зафіксувати отриманий із сайту APK.


## 01.01.2027 · 91 · Повтор перевірок

Додано каталог 28 форм в APK і на вебі, пошук людей, картки авто й дому, екран дій для дев’яти сфер, справи плану на день, посилання-кнопки. APK 1.9.3 (19) 4F0361F8CBA27352D047DBF491AAA272D764B977C85D3A24F9A1757542CDC43B. Gradle R8 та 69 Debug + 69 Release успішні. Без фізичного пристрою. Початковий тест перехопив ранковий діалог, фікстуру виправили. У Chrome на 1366 перевірено профіль, справу й пошук. Ідуть контрольні прогони Next, ESLint, Chrome й Vitest. Наступний крок — завершити контроль і перевірити склад Git, потім push/promote. До публікації домен лишається 1.9.2.


## 01.01.2027 · 91 · Сфери та записи

Власник підтвердив Q&A. Першими справи сьогодні, пошук і повні профілі людей, одна відмітка в плані та профілі, власні дії кожної сфери з вибором об’єкта. Додано спільний каталог 28 типів, разом із заправкою, додаткові поля, нативні картки й нагадування на день. Попередні тести й build пройшли до розширення. Запущено повтор Gradle. Прод досі b65793c. Далі веб, обидва набори перевірок і спільна публікація.


## 01.01.2027 · 90 · Уточнення щодо сфер

Поки готували випуск 1.9.3 (19), власник попросив окремі сценарії для типів записів, зручну навігацію без дрібних текстових стрілок і Q&A. Задано 4 питання, відповіді очікуються. Перша збірка Android R8 та 69+69 тестів, Vitest 1079, Chrome основні сценарії на 5 ширинах і повторний контроль 6 ширин успішні. Гілка й домен b65793c, ще не пушили. Далі уточнити структуру карток і зробити адаптивні форми до випуску.


## 01.01.2027 · 90 · Перевірки 1.9.3

Підключено бенто до розділів, форми входу без персональних даних. TypeScript пройшов після виправлення JSX у журналі. Chrome пройшов 1366 і 390. За знімками скориговано підпис підзадач і ряд дій на мобільному, у сферах пріоритет відкритої справи. Потрібен повторний прогін. Запущено Gradle, Vitest і ESLint. Прод підтверджено на dpl_9vTxqZnKXPovnDGMnVeRn4vW27wi перед змінами. Далі завершити перевірки й опублікувати тільки перевірене дерево Git.


## 01.01.2027 · 90 · Інтеграція

Спільні SectionBoard / SectionStats на Android, веб SectionBoard у задачах, планах, профілі, звичках, оглядах і журналі. Gradle 1.9.3 (19) запущено. Прод без перемикання, Git b65793c. Далі завершити фінанси, налаштування та перевірити обидві платформи.


## 01.01.2027 · 90 · Дизайн розділів

Власник доручив перенести бенто на всі сторінки веба й Android, перевірити й опублікувати. На старті life-os-m1 b65793c, останній підтверджений прод 1.9.2. Оглянуто маршрути. Далі інтегрувати спільні картки стану, дії та навігацію. Приватні екрани входу залишити без персональних даних.


## 31.12.2026 · 89 · Після публікації 1.9.2

Випущено головну «Сьогодні» у форматі бенто на вебі та Android 1.9.2 (18). Видно показники грошей і роботи, швидке додавання, поточну дію та найближчу домовленість навіть на відпочинку. Окремий порядок віджетів для ПК і телефона. Оновлено підсумки дев’яти сфер. Звірка Q&A 01–15 у docs/life-os/qa/2026-12-31-dashboard-192.md. Інші форми відкладені.

GitHub origin/life-os-m1 b65793c, усього 21 файл. Обидва нові коміти CRM збережено. Vercel підтвердив production Ready на mobimarket-ua.vercel.app, dpl_9vTxqZnKXPovnDGMnVeRn4vW27wi. Попередній dpl_7Dq4j7rqBEpBTZ9paJjrUuQwHQWF. Без міграцій та імпорту.

Пройшли TypeScript, ESLint, Next 72/72, Vitest 1079/1079, Chrome на 320–1366 px із синтетичними даними, Android R8 і тести Debug та Release по 69/69. Прод перевірено без сесії. Інсталятор 1.9.2, QR та посилання працюють. Запит під час переходу на /life/login скасовано браузером, форма відкрилась без помилок, прямий вхід HTTP 200. 14 сторінок перенаправлено на вхід, 7 API повернули 401. Отриманий із продакшену APK com.vvcrm.lifeos (18) ідентичний локальному, SHA-256 5F1F82216EE809FA52EB6DB19EE7EDF39AAC0CC58AEBD099785D6DCB60011032. Попередній debug-сертифікат підтверджено.

Далі перевірити оновлення на фізичному Android, оцінити перший екран з власником, звірити повернення після перерви на обох пристроях і узгодити вибір однієї дії в NextAction та dayGuide. Реальний приватний профіль і пристрій не перевіряли. Відсоток готовності не оцінювали.

Навички life-os-android, life-os-finance, life-os-qa, information-architecture, android-compose-foundations, kpi-dashboard-design, Impeccable, traceability-audit, playwright, git-advanced-workflows, deploy-to-vercel, handoff. Збоїв встановлення немає.


## 31.12.2026 · 89 · Перед перемиканням домену

Власник повідомив про 6% тижневого ліміту. GitHub life-os-m1 b65793c підтверджено. Пакет 1.9.2 (18), 21 файл, перевірки локально успішні. Далі звірити результат Vercel, перемкнути лише Ready за незмінного домену і перевірити прод, QR, APK та доступ.


## 31.12.2026 · 89 · Релізна перевірка

Локальний коміт b65793c, 21 файл, tree 7a9d27b36fb4ef2112c536a192f88a786590ff12. На момент випуску origin/life-os-m1 3e7bf98. Обидві зміни CRM після 8484e00 збережені, код домену перевірено. Актуальна попередня публікація dpl_7Dq4j7rqBEpBTZ9paJjrUuQwHQWF. Повторний Vitest 1079/1079 і lint пройшли. Збірка Vercel у процесі. Далі — Git push, promote тільки Ready, перевірити домен і отриманий APK.


## 31.12.2026 · 89 · Сигнал власника про 6% і команда публікації

31.12.2026. Команда — перевірити і запушити готовий пакет. Збереження достроково. База 8484e00 у проді 1.9.1, life-os-m1. Бенто та огляди дев’яти сфер реалізовано локально. Next build, 1079 тестів, Android 69+69, R8, два прогони Chrome пройшли. SHA-256 APK 1.9.2 (18) 5F1F82216EE809FA52EB6DB19EE7EDF39AAC0CC58AEBD099785D6DCB60011032. Підпис debug збігається. Далі синхронізувати інсталятор, lint, перевірити вибрані файли, збірку Vercel, GitHub та робочий домен. Фізичного Android не підключено.


## 31.12.2026 · 89 · Бенто на двох платформах

Головна — показники фінансів і CRM за налаштованим порядком, витрата, дохід, задача, думка, розклад, фокус, цілі, борги, звички та мінімум тижня. Без додаткових форм. Перша ітерація — TypeScript, Chrome 320/390/768/1024/1280/1366 та Gradle Debug/Release пройшли. Додано захист фіксованих справ від витіснення пропозиціями, проходить повторна перевірка. Далі — докази на синтетичних даних і тести. Актуальний прод 1.9.1, зміни 1.9.2 локальні.


## 31.12.2026 · 89 · Уточнення головної

Після звірки Q&A 01–15 власник уточнив головну як бенто-дашборд із ключовими показниками, швидкими діями й основною інформацією. Пробну розробку додаткових форм відкладено поза репозиторієм без публікації. Пріоритет — компактне компонування вебу й Android, зберегти налаштування окремо, перевірити порожні значення, переходи й малу ширину. База 1.9.1 на life-os-m1.


## 31.12.2026 · 89 · Наступний пакет

Поточна база life-os-m1 8484e00, прод 1.9.1 підтверджено 31.12.2026. Запит 89 — опрацювати кожну сферу й щоденні сценарії на двох клієнтах. План — спільні короткі форми, строки й результати зі «Сьогодні», узгоджені дії та зворотний зв’язок. Фізичного Android не виявлено. Наступний крок — реалізувати спільні правила й перевірити, що зміна дати не створює дубля задачі або руху грошей.


## 31.12.2026 · 88 · Після публікації

Life OS 1.9.1 (17) у проді. GitHub life-os-m1 8484e009e23ad33c9506ed49db95b59a800efffc і перевірений tree 9ff457e2c3c8258d3182395d84c7e0bd59ec80f8. Vercel mobimarket-ua.vercel.app → dpl_64z2ZcrSxDWdaHwcVWofEv9sr7WM Ready. Попередній dpl_3vV3SS2eJZbjNaS6UXkY1PDC9YTw. Без нової міграції. Q&A 28.9 і запит 88 — головна, стислий огляд трьох сфер із дев’яти, порядок за термінами, пріоритети, журнал і швидкі дії. Залишок узгодженого обсягу звіряти окремо за сценаріями.

Докази у qa/2026-12-31-release-191.md. Next 72/72, tsc, ESLint, Vitest 1072/1072, Chrome на синтетичних даних, Android 66/66 для Debug та 66/66 для Release, R8. На домені перевірено інсталятор і QR, вхід 200 без помилок при окремому відкритті, 14 редиректів і 7 API без сесії, встановлюваний APK F47742F64E11C12A535FBA561057C5D4E9BC7ED2D90E7679360BBE3B0F4E690C з тим самим debug-сертифікатом. Немає підключеного ADB-пристрою. Реальний приватний акаунт не відкривали. Плагін Vercel повертав 403, використано авторизований CLI. Локальні та зовнішні каталоги перевірено, потрібні скіли встановлені, невдалих інсталяцій немає.

Наступне — перевірити оновлення поверх 1.9.0 на фізичному Android і синхронізацію з вебом у тестовому профілі. Критерій — один і той самий наступний крок, перенесена дата та розгортання справ під час відпочинку, без втрати локальної черги.


## 31.12.2026 · 88 · Кандидат 1.9.1 (17)

Гілка life-os-m1 від 854c1cc, індекс звірено 26 файлів, tree 9ff457e2c3c8258d3182395d84c7e0bd59ec80f8. tsc, ESLint, Vitest 1072/1072, інтегрований Chrome 320/390/768/1024/1366 та додатково 1280, Android 66/66 у кожному варіанті, R8 успішно. APK SHA-256 F47742F64E11C12A535FBA561057C5D4E9BC7ED2D90E7679360BBE3B0F4E690C, підпис як у 1.9.0 (debug). Наступне — звірити збірку, GitHub, домен і файл. На фізичному пристрої й на реальному профілі ще не перевірено.


## 31.12.2026 · 88 · Веб і тести стану сфер

1.9.1 локально. На вебі основна дія вище, поруч сценарій, доступ до плану, огляд і фільтри відкритих справ, швидке створення. Vitest 107 файлів, 1072/1072. Триває перевірка TypeScript, Chrome та R8. Поточний прод 1.9.0, гілка life-os-m1. Наступне — усунути зауваження перевірок, звірити APK і збірку.


## 31.12.2026 · 88 · День і дев’ять сфер

Прод 1.9.0 після перемикання підтверджено на домені, QR, APK, 14 переходів без сесії й API. Локально спільний розрахунок з актуальним терміном задачі, Android 17, прямі переходи, тиха подача на відпочинку. Наступне — веб і перевірка обох клієнтів.


## 31.12.2026 · 87 · Публікація 1.9.0 та новий запит

GitHub life-os-m1 854c1cc підтверджено. Vercel домен mobimarket-ua.vercel.app перемкнуто на dpl_3vV3SS2eJZbjNaS6UXkY1PDC9YTw READY. Далі перевірити домен, QR, входи без сесії та APK після перемикання. Новий запит 88 — максимально пропрацювати «Сьогодні» і всі сфери на обох клієнтах. Базова 1.9.0 вийшла. Працювати з новими правками окремо.


## 31.12.2026 · 87 · Коміт 854c1cc · перевірки успішні, Vercel будує

Кандидат 854c1cc69ba5cd94a0b3ef696f35c4f4d0f5cfeb, дерево 5c259755c896c7b0d57c1139001b11dd46b6d6c0, 104 файли. Локально Next.js 72 сторінки, Gradle успішно, APK 1.9.0 (16) підпис debug збігається з 1.8.0, SHA-256 284B67AD8159340D9F2F8E09872960D9F9538F6F2D3B708056F6A95F2913D105. Тести у qa/2026-12-31-release-190.md. На localhost пройшли інсталятор, QR, вхід, 14 редиректів та 7 анонімних API. На 127.0.0.1 тест входу думки відхилено за origin, перевірити безпосередньо на домені. Міграція 20261231060506 є на сервері. Vercel dpl_3vV3SS2eJZbjNaS6UXkY1PDC9YTw з цього дерева будується без домену. Далі Ready, push, звірка SHA, промоція й завантаження APK з продакшну.


## 31.12.2026 · 87 · Міграцію застосовано, сценарії пройшли

У Supabase застосовано 20261231060506_life_journal_media.sql, узгоджено ім’я локальної міграції. Метадані підтвердили RLS, три політики власника, обидва тригери, заборону читання для anon та прямого UPDATE для authenticated. Chrome пройшов п’ять ширин від 320 до 1366, нові сценарії правил, календаря, рецепта та листа перевірено на 320 і 1366 на синтетичних даних. Регресійний тест відтворив відсутність порожнього масиву при скасуванні останнього резерву, після виправлення 65 з 65 Kotlin у кожному варіанті, ESLint без помилок. Тривають фінальні збірки. Не оприлюднено. Далі підтвердити production build, R8, підпис, відповідність APK і файлів перед пушем.


## 31.12.2026 · 87 · Пріоритети дня та перші результати перевірок

Календар отримав вибір регулярних резервів за ідентифікатором і датою. Дефіцит на найближчі 3 дні, прострочені зобов’язання і стратегічний мінімум впливають на рекомендації дня, ручні налаштування мають пріоритет. Веб і Android, ціль 1.9.0 (16). Виправлено тести бюджету, 1067/1067 Vitest у 106 файлах, перший tsc без помилок, ESLint повторно без помилок. PGlite на двох вигаданих користувачах пройшов RLS, заборону чужих записів, унікальність і видалення разом з батьком. SDK 36 встановлено через вимогу Health Connect. Продовжуються збірки, UI, перевірка APK, міграція й випуск. Поки прод b66bf25, Vercel 7iBPS46nMDUdsYBCPGHkQHbhv5Az READY. Плагін Vercel 403, локальний CLI авторизовано в команді проєкту.


## 31.12.2026 · 87 · Погоджені перевірки та випуск

Власник дозволив наступний пакет веб + Android, потім перевірки та пуш. Орієнтир 70 → 80 не є виміром. Початковий HEAD та origin/life-os-m1 b66bf25. Код етапів 85–86 у робочому дереві, частково в індексі. Схема цільової БД містить life_plans з RLS і лімітом 500000 байтів, таблиці медіа ще немає. Далі пріоритети дня за ризиком платежів, узгодження регулярних платежів з бюджетом, перевірка клієнтів, міграції та випуск 1.9.0 (16).


## 31.12.2026 · 86 · Шаблони паспорта · завершення локального пакета

Після попередньої передачі додано бібліотеку паспортів на вебі й Android. Три стартові структури, до 20 власних, лише назви полів, етапів і критеріїв та видимість. Застосування додає відсутнє до чернетки. Решта пакета 85–86 і карта приймання в spec/07-FIVE-STAGES.md. Зміни локальні, без перевірок, комітів, пушу, застосування міграцій або нового APK. Останній відомий прод b66bf25, life-os-m1, Android 1.8.0 (15). До дозволу власника перевірки та публікація відкладені. Наступна дія після дозволу — перевірити типи вебу й компіляцію Kotlin, включно зі спільними Plan, Board, DayPlan і BudgetPlan. Потрібно усунути помилки обох клієнтів до сценарного приймання. Доказу 70 зі 100 немає.


## 31.12.2026 · 86 · Передача локального пакета 85–86

Орієнтир 55 → 70 зі 100 за погодженими можливостями вебу й Android без ШІ. Статус у spec/07-FIVE-STAGES.md. Локально зміни до прогресу, оглядів, журналу й карток, кухні, вхідних, сценаріїв дня та правил, перших кроків, історії, календаря й вартості покупок у годинах. Перевірки відкладено за прямим дорученням. Підтвердження 70/100 немає. Останній відомий прод b66bf25, life-os-m1, Android 1.8.0 (15). У попередній роботі частина змін про витрати вже була в індексі, пакет ширший. Нових комітів, пушу, APK, імпорту й застосування міграцій немає. Відкриті ризики — сумісність схем, ліміт JSONB, фактична поведінка на обох платформах. Далі за дозволом на перевірки почати з типів вебу та компіляції Kotlin. Критерій — сумісні Plan, DayPlan, Board, бюджет та відповіді API без помилок компіляції. Публікувати лише за окремою командою.


## 31.12.2026 · 86 · Фінансовий календар і ціна в годинах

Ручні позиції, резерви журналу й регулярні події за періодом та датою. Регулярні не віднімаються повторно в ручному прогнозі. Ціна в хвилинах за фактом чи оцінкою обчислюється на сервері з виплат CRM та явно обраних доходів і вручну підтвердженого часу від початку місяця до дати введення. Обидва клієнти локально. Перевірок і випуску не було. Наступне — передача статусу та документування обмежень.


## 31.12.2026 · 86 · Перші кроки та спогади

Сім добровільних кроків з переходами до розділів, окремими пропусками і поверненням. В історії обох клієнтів період до дня, контекстне питання й записи «Тоді й зараз», листи за датою або завершеною ціллю. Текст лежить у приватному плані, відкладене відкриття діє в інтерфейсі. Перевірки й публікація відкладені. Далі фінансова аналітика та інтеграція запланованих витрат.


## 31.12.2026 · 86 · Сценарії й персональні правила дня

Сім сценаріїв, тривалість блоків та редактор правил із шаблонами, копією, пріоритетом, вимикачем і попереднім переглядом умови. Сервер пояснює вибір під час завантаження. Немає фонових запусків чи зовнішніх дій. Ручний вибір до кінця дня або скасування. Веб і Android локально, без перевірок і пушу. Далі текстові капсули та персональне налаштування.


## 31.12.2026 · 86 · Кухня та спільні запаси

Веб і Android отримали три редаговані рецепти, фільтри, таймер відкритого рецепта, меню з порціями, спільні з домом запаси та закупівлю з однією ревізією. Списання лише після підтвердження. Видалення страви не відновлює запаси й не прибирає покупки. Окремих фонових сповіщень таймера немає. Без перевірок і публікації за запитом. Далі персональні сценарії дня, онбординг і спогади.


## 31.12.2026 · 86 · Картки сфер і розбір вхідних

Додано редактори, зв’язані події, пошук, захист від видалення батьківської картки, розбір думки в ціль чи інкубатор із нотаткою в одній ревізії. Обидва клієнти локально, без перевірок та публікації. Далі меню, запаси й покупки. Залишається перевірити сумісність із попередніми клієнтами та переходи після збереження.


## 31.12.2026 · 86 · Напрями прогресу, аналітика й картки сфер у роботі

Локально додано треки, огляд періодів, модель зв’язків журналу та резервування оцінок до підтвердженої оплати. Наступний крок — доробити редактори карток і пов’язану історію на обох платформах, далі кухня й розбір думок. Перевірки відкладено власником, міграції не застосовувалися, публікація чекає окремої вказівки.


## 31.12.2026 · 86 · Власні випробування і порівняння

Додано growth.ts та клієнти на вебі й Android. Свої пороги і віхи, запис вручну за датою, показники справ, звичок, цілей, тіла, кухні, практика й стратегічні блоки. Поточний рівень виводиться з даних конкретного випробування. Панель з порядком показників, порівняння двох відрізків 7/30/90/365 днів, спостереження сон/енергія за наявних даних та розбіжності між пріоритетами і діями. Без перевірок. Далі картки сфер, подарунки, гараж, побут і рішення магазину.


## 31.12.2026 · 86 · Продовження погодженого обсягу без ШІ

Ціль 55 → 70 є орієнтиром автора, не метрикою готовності. Власник просить охопити погоджене на обох платформах без тестів, збірок та публікації. Зберігаємо локальні зміни етапу 85 та стан індексу. Далі GROW-01/03, INS-01, BODY-02, HIST-01, KNOW, FOOD, HOME, CAR, PEOPLE, BIZ і фінансові зв’язки. База life-os-m1 b66bf25.


## 31.12.2026 · 85 · П’ять етапів · передача до майбутньої перевірки

Пакет рішення 85 описано у docs/life-os/spec/07-FIVE-STAGES.md. У коді обох платформ журнал проєктів та «Я застряг», підсумки часу і витрат, вкладення подій, адаптивний день зі змінним порогом CRM й поверненням після тижня, вимірювання і харчування з рецептів, спогади, локальне диктування та черга думок. На Android також Health Connect, віджет і тихі години. Вебчерга живе до закриття вкладки. Додано локальну міграцію 20261231060506_life_journal_media.sql для файлів і голосу. Жодних перевірок цього пакета не запускали за вказівкою власника, до бази не застосовували. Перевірки попереднього етапу не поширюються на нові зміни. Гілка life-os-m1 від b66bf25, частина файлів попереднього етапу в індексі, нові правки також поза індексом. Публічний реліз 1.8.0 (15) не змінювався. Наступна дія після дозволу на перевірки — перевірити типи TypeScript та компіляцію Kotlin і виправити розбіжності моделей. Пуш лише за окремим сигналом.


## 31.12.2026 · 85 · Системні дії й синхронізація

Android отримав зашифровану чергу думок, вибір трьох дій універсального віджета, тихі години та команди зі сповіщення. Веб отримав чергу в пам’яті вкладки, ярлики PWA і маршрути для автентифікованого додавання. Диктування суми та тексту локальне в разі підтримки пристроєм. Клієнти вимагають явного підтвердження. Не запускали перевірок і збірок, не випускали. Далі доповнити харчування та зв’язки між блоками й передати межі реалізації.


## 31.12.2026 · 85 · Пам’ять та приватні вкладення

Додано до обох клієнтів річний і місячний зріз, спогади за датою, пропуск запитання, запис голосу до 90 с, фото або PDF до 1,5 МіБ. Одна чернетка та одне вкладення на запис. Підготовлено авторизований API та міграцію 20261231060506_life_journal_media.sql з RLS і очищенням під час видалення. Міграція локальна, ще не застосована. Не проводили перевірок. Далі швидкі дії, офлайн та сповіщення.


## 31.12.2026 · 85 · Здоров’я · локальні зміни

У вебсферах та нативному Здоров’ї додано денні показники і тренд ваги. Android запитує окремі дозволи Health Connect, читає вибрані показники за день у часовому поясі профілю, заповнює форму перед підтвердженням. Додано пояснення доступу. Скіл android-health-connect встановлено локально. Далі спогади, приватні вкладення, системна інтеграція. Без випуску та перевірок.


## 31.12.2026 · 85 · Адаптивна рекомендація дня

До обох клієнтів додано рекомендації із зайнятими слотами, межею вечора, тижневим мінімумом, ручною зміною й скасуванням. Вісім чеків є пробним сигналом, не оцінкою зміни. Пріоритет і режими не переносять задач. Далі блоки здоров’я, пам’яті й системних дій. Без тестування та випуску.


## 31.12.2026 · 85 · П’ять етапів · локально без перевірок

Власник просить реалізувати всі п’ять блоків на вебі й Android. Перевірки відкладаємо до окремого сигналу, не пушити. База b66bf25, витрати проєкту в індексі. До паспорта додано журнал робіт, рішень, матеріалів та залежностей, підсумок часу, стан, рух і пошук. Зміни не перевірені. Далі спільний розрахунок адаптивного дня, здоров’я, спогади й швидкі дії. Робочий домен не змінювали.


## 30.12.2026 · 84 · Підтверджено облік проєкту на синтетичних даних

Локальний наступний пакет від b66bf25. Тести 1061/1061 у 105 файлах, TypeScript та ESLint успішні. Обидва варіанти Kotlin по 62 тести без помилок. Chrome 1366/390/320/768/1024 пройшов вибір проєкту, перевитрату 54,32 ₴, розкриття суми 654,32 ₴ і наявність посилання на першоджерело. Перевірено окремо два зв’язки цілей та одну оплату. Після змін фінансової операції оновлюються журнал та плани. На сайті й у публічному APK версія 1.8.0 (15) без цього локального пакета. Далі звірити збирання Gradle і Next та книгу. Старий сервер відхиляє expenseProject, наступний APK потрібно версіонувати й видавати після оновлення сервера.


## 30.12.2026 · 84 · PROJ-01 · прив’язка витрат у роботі

Після випуску b66bf25 робота триває локально. На Android і вебі вибір проєкту для разової витрати, серверний підсумок та деталізація у паспорті. Підтверджене списання враховуємо один раз навіть з архіву, рецепт і скасування не входять. Передача порожнього рядка знімає зв’язок, відсутнє поле старого клієнта зберігає попередній вибір. Тривають Gradle, типи, Vitest та тест Chrome. Далі звірити результати й оновити книгу. Домен і публічний APK залишаються 1.8.0. Зміни потребують нового спільного релізу після перевірки.


## 30.12.2026 · 84 · Life OS 1.8.0 (15) на проді

Перевірено GitHub life-os-m1 b66bf25c4e689a789e0800224bcb3fdd4b4b0d0c. Додатковий CLI-деплой містив той самий код застосунку та APK, звірено з робочими файлами. Перемкнули mobimarket-ua.vercel.app на ізольовану збірку dpl_7iBPS46nMDUdsYBCPGHkQHbhv5Az READY. APK SHA-256 0CEADF50FF8EFEE8E3E71EA93189B10B87B11E2C7C9FE2A9A4132795145E8524, підпис debug сумісний з 1.7.1 (14). Локальна Next-збірка 70 сторінок, 1058 Vitest, 61 Kotlin у кожному варіанті, 5 ширин Chrome. На проді 14 редиректів, 12 GET і 3 POST без сесії повернули 401, логін, сторінка 1.8.0, QR й APK пройшли. Міграцій не було. Зберегти розширені поля плану при будь-якому відкаті. Немає фізичного пристрою і перевірки приватного акаунту. Далі локально звірити A11/A18 щодо планових та фактичних витрат проєкту, перевірити окремо скасування і повтор.


## 30.12.2026 · 84 · GitHub підтверджено, звіряємо домен

Відправлено b66bf25 у life-os-m1, 49 файлів, віддалений SHA звірено. Фінальна збірка Vercel dpl_7iBPS46nMDUdsYBCPGHkQHbhv5Az READY. Перед перемиканням виявлено іншу публікацію dpl_4Ncp35c65k717xab6hi8YmaUCSMb. Далі звірити джерело поточного продакшну, зберегти паралельні зміни, перевірити завантаження APK і доступи. Власник просить продовжувати план після випуску.


## 30.12.2026 · 83 · Сторінка встановлення і фінальне дерево

Під час перевірки знайшли застарілий підпис версії 1.5.0 на /life-app. Включено 49-й файл для виправлення напису на 1.8.0. Фінальне дерево 49c0379abe287bb94a2ec185084b7e0a74b13c56, APK і решта 48 файлів незмінні, git diff --cached --check та ESLint сторінки успішні. Використовувати тільки фінальну збірку 7iBPS46nMDUdsYBCPGHkQHbhv5Az з каталогу life-180-421bc2a-final. Попередню без домену не просувати. Далі READY, push life-os-m1 та перевірка промоції. Відкат після збереження incubator потребує сумісної схеми плану.


## 30.12.2026 · 83 · Пакет 1.8.0 (15) підготовлено

Гілка life-os-m1 421bc2a. Перевірений індекс 48 файлів, дерево c5fef1902cf82b98f75d0ae2096830e7a30e9d10. ESLint та tsc успішні, 1058 Vitest у 105 файлах, по 61 Kotlin debug і release, Gradle 4 хв 39 с, фінанси й проєкти Chrome 1366, 390, 320, 768, 1024. Збіг сертифіката з 1.7.1, чинне налаштування debug signing для release, SHA-256 0CEADF50FF8EFEE8E3E71EA93189B10B87B11E2C7C9FE2A9A4132795145E8524. Два збіги пошуку секретів перевірені, обидва назва параметра accessToken. Розпочато збірку Vercel без перемикання домену. Далі перевірити READY, git push, promote і звірити APK. Пристрою ADB немає, операцій зі справжніми даними не робили.


## 30.12.2026 · 83 · Випуск дозволено

Отримано прямий сигнал на пуш. База life-os-m1 421bc2a, TypeScript і ESLint пройшли. Далі тести, підпис, склад індексу, збірка Vercel з ізольованого дерева, push, домен і звірка встановлюваного APK. Не включати приватні матеріали. База та master поза змінами.


## 30.12.2026 · 82 · Підготовка без публікації

Новий сигнал власника — підготувати пакет, push тільки з окремим дозволом. Гілка life-os-m1 421bc2a дорівнює origin. A11 для сервісу, ремонту, покупки й бажання ідентифікатор запису стає ключем витрати. Журнал звіряє підтверджену суму, невідомий стан і скасування, рецепти багаторазові. Старі операції автоматично не пов’язуємо. Нових міграцій немає. ESLint пройшов, інші перевірки виконуються. Далі звірити браузерні сценарії, тести, локальну збірку Next, підпис APK і склад індексу. Без відправлення у Vercel.


## 30.12.2026 · 80–81 · Інкубатор ідей

A19. Додано на вебі та Android спільний орієнтир 1–99, список ідей, перегляд через 72 години, повернення зараз, запуск вручну з тим самим UUID. Старі клієнти зберігають incubator. Попередня збірка паспорта та tsc успішні. Перевірки інкубатора підуть у наступній збірці. Далі A11, відокремити фактичну витрату від оцінки та унеможливити повтор за разовою покупкою. Лише локально, life-os-m1 421bc2a.


## 30.12.2026 · 80–81 · Паспорт проєкту і межі етапу

A18, A20–21. На обох платформах додано шаблон за проєктом, видимість блоків, власні поля, початковий перелік, зміни вимог, перенесення на наступний етап та повернення. Стан задач і критеріїв окремо. Без зміни схеми БД. 3 нових Vitest пройшли, Android звіти debug містять 59 тестів. Завершення збірки й tsc ще перевірити. Витрати за проєктом не агреговано. Далі A19, інкубатор, перегляд за 72 години, м’який ліміт. life-os-m1 421bc2a, лише локально, чекати сигналу для пушу.


## 30.12.2026 · 80–81 · Пауза релізу й продовження локально

За новим рішенням власника push, завантаження збірки й публікацію відкладено до окремого сигналу. Гілка life-os-m1 421bc2a, індекс порожній. Android 1.8.0 (15) зібрався за 4 хвилини, вебфінанси Chrome пройшли 320, 390, 768, 1024, 1366. Далі звірити покриття плану з кодом і довести відсутні сценарії на синтетичних прикладах. Без записів у робочі дані.


## 30.12.2026 · 78–79 · Перед випуском 1.8.0 (15)

Фінальна компіляція Kotlin і по 56 модульних тестів debug та release успішні. 1048 тестів Vitest і 3 додаткові нового API, TypeScript і ESLint пройшли. Перша збірка Gradle 8 хв 25 с, остаточна ще оптимізується R8. Прод підтверджено на dpl_3oXi2vdGeCkRnywBJ4f7LeF3jTog. Плагін Vercel повернув 403, CLI доступний. Далі порівняти сертифікат з 1.7.1, випустити лише перевірене дерево life-os-m1. Без міграцій і записів у реальний профіль.


## 30.12.2026 · 78–79 · Фінанси й Android Share

На life-os-m1 від 421bc2a без публікації. Перша збірка Kotlin дала 55 тестів debug і 55 release без помилок, TSC пройшов до останніх тестів. Додано шаблони через /api/life/recurring, дохідні категорії, спільний ключ підтвердження за датою та шаблоном для вебу й Android. Додані пізніше підтвердження виплат чинного джерела /api/life/payouts, Android SEND text/plain тільки після доступу й ручного збереження. Далі повторно зібрати підписаний APK 1.8.0 (15) після останніх змін, прогнати решту тестів і випустити. Фізичного пристрою немає.


## 30.12.2026 · 78–79 · Нативний журнал

Додано моделі, екран, редактор 16 типів, навігацію, порції, покупки, роботу з задачами, кошторис і порівняння періодів. Додані Kotlin-тести. Перша компіляція триває. Далі регулярні платежі у фінансах через API з перевіркою власника та захистом повтору. База 421bc2a без зміни продакшену.


## 30.12.2026 · 78–79 · Android і випуск

Погоджено перенесення можливостей журналу на Android та публікацію після перевірок. База life-os-m1 421bc2a. План передається як Board з ревізією. Зараз Android пропускає журнал, меню регулярних платежів немає. Далі перевірити створення й редагування запису, задачу, покупки та витрату, додати регулярні платежі, підписати оновлення і звірити домен. ADB без пристрою. Змін продакшену поки немає.


## 30.12.2026 · 77 · Вебжурнал на проді

Дозвіл №77 виконано для готових вебфункцій. [Прод](https://mobimarket-ua.vercel.app/life/areas) · [GitHub 421bc2a](https://github.com/winston1234564757/vv-crm/commit/421bc2a42da9ec42b8f3a54f8c74d400003fb1c4) · life-os-m1 = origin. Домен підтверджено на READY dpl_3oXi2vdGeCkRnywBJ4f7LeF3jTog, дерево 173284f98b9aa572bef12c0ea5e10582bdac864b. Старий dpl_6ngdjfDTeyAVi4KsaPhNXcyYqtq1 не розуміє поле journal у strict-схемі. За потреби відкату лишити новий парсер та збереження поля для старих клієнтів. Базу, CRM та master не змінювали. Приватних операцій не робили. У меню вебу додано Сфери, Вхідні, Нотатки, Пошук. Покриття сценаріїв і локальне демо в журналі QA 2026-12-30-mvp. 1044 Vitest, ESLint, Next локально з VERCEL=1 та на Vercel, Chrome 4 ширини журналу й 5 фінансів. На домені перевірено форму входу, 14 переходів до входу, 10 відповідей API 401, 2 QR, підпис та SHA-256 незміненого APK 1.7.1 (14). Збереження в реальному акаунті та пристрій не перевірені. Далі перенести журнал в Android з тестом збереження після редагування зі старого клієнта, перевірити перехід від думки до задачі й від рецепта до покупок.


## 30.12.2026 · 77 · Дозвіл на прод

Власник доручив випуск зараз. На life-os-m1 підготовлено 17 файлів вебфункцій, дерево 173284f98b9aa572bef12c0ea5e10582bdac864b. 1044 тести, tsc та ESLint пройшли. Попередній домен dpl_6ngdjfDTeyAVi4KsaPhNXcyYqtq1. Vercel MCP 403 для scope, CLI підтвердив проєкт і попередній прод. Розпочато окрему збірку без домену. Далі браузерна перевірка, push перевіреного дерева й переведення домену. APK 1.7.1 без змін. Приватні файли й демонстрація поза комітом.


## 30.12.2026 · 76 · Веб і дані

Локально life-os-m1, cda3000. Чотири нові адреси /life/areas, /life/inbox, /life/notes і /life/search. Підключені журнал у плані з ревізією, збереження поля старими клієнтами, задача з тим самим UUID, порції, покупки, чернетка витрати, порівняння періодів. Перший tsc пройшов. Далі тести, інтерактивний перегляд і перевірка на телефонній ширині. Без міграцій і публікації.


## 30.12.2026 · 76 · Приймання

На life-os-m1 від cda3000 уже є шість основних розділів, профіль і звички. Немає спільної черги думок, журналів сфер і пошуку. Для перевірки потрібні думка → задача без повтору → завершення, рецепт → зміна порцій → спільні покупки, подія → історія → аналіз, повторний вхід і вузький екран. Далі реалізувати в застосунку з чинним захистом та окремий синтетичний перегляд. Прод 1.7.1 без змін.


## 30.12.2026 · 76 · Наскрізний MVP

Новий запит після випуску 1.7.1. Власник хоче пройти основні сценарії всього застосунку та визначити зміни. База cda3000, нових змін коду ще немає. Далі звірити покриття, реалізувати прогалини та перевірити локально на синтетичних даних. Нової публікації не було.


## 30.12.2026 · Випущено Life OS 1.7.1 (14)

Виконано команди 74–75. [Робочий застосунок](https://mobimarket-ua.vercel.app/life) та [інсталятор Android](https://mobimarket-ua.vercel.app/life-app). [GitHub cda3000](https://github.com/winston1234564757/vv-crm/commit/cda3000e7d2730228e7ff82d53b6cde04a0c5049) у life-os-m1. Перевірено на домені dpl_6ngdjfDTeyAVi4KsaPhNXcyYqtq1, дерево f0cc26b2d287425a8a5e95bb99de612616de842f. Попередній деплой dpl_G97tTP8WccfaHuPr8px74RbtVUDv. Зберегти таблицю й тригер історії навіть при відкаті коду. master не змінювався. Локальна документація приватна, поза релізним комітом.

Виправлено №70. Вебформа регулярних платежів пропонує готові та власні категорії за типом. У разі втрати відповіді зберігає введені значення та використовує ті самі ідентифікатори. За 28.9.9 дата, залишок і версії умов тепер доступні в обох клієнтах. При сплаті мінімуму в день за графіком враховано суму без комісій. При скасуванні дата повертається. Кінцева дата договору має пріоритет. Це орієнтир за записами власника. Відображення календаря не підтверджує зарахування грошей банком.

Supabase life_debt_terms (20261230104113). Перевірено перші версії чинних боргів, тригер і обмеження ролей. Перший запис старого договору відображає дату фіксації, давніших змін не реконструюємо. APK com.vvcrm.lifeos 1.7.1, код 14, SHA-256 EC3EA0D9765738C709F8228FD98AB3649101691593E1AF13856DB98C23E8A51A. Сертифікат оновлення збігається з 1.7.0.

Перевірки — 1040 Vitest, ESLint, Chrome на 5 ширинах із синтетичними даними, PGlite, Next у режимі Vercel, Gradle 48 debug та 48 release. Виправлено збій компіляції Kotlin. Перший звичайний локальний Webpack завершився ERR_INVALID_ARG_TYPE, режим Vercel і збірка на платформі пройшли. Плагін Vercel повернув 403, використано авторизований CLI. На домені перевірено форму входу, 7 перенаправлень закритих сторінок, обидва QR та 401 для 9 приватних API. Тести входу власника, фактичних платежів на проді й установлення на фізичному Android не проводились.

Залишається окремий сценарій рефінансування зі зміною кредитора або суми тіла, а також джерело особистих авансів. Наступний крок — перевірити перенесення залишку між різними договорами на синтетичній історії без подвійного обліку й без штучного списання.


## 30.12.2026 · 1.7.1 · Міграцію підтверджено

GitHub cda3000, Vercel READY dpl_6ngdjfDTeyAVi4KsaPhNXcyYqtq1. На цільовому проєкті застосовано 20261230104113 life_debt_terms, є початкові версії чинних боргів. Тригер активний, RLS увімкнено, прямий запис і анонімне читання закрито. Не виконувати міграцію повторно. Далі перевірити ціль домену й APK з домену.


## 30.12.2026 · 75 · 1.7.1 (14) у GitHub

Продовження 74. Пуш виконано, віддалена life-os-m1 cda3000e7d2730228e7ff82d53b6cde04a0c5049. 24 файли, 1040 тестів, ESLint, Chrome 5 ширин, Next у режимі Vercel 65/65, Gradle 48 debug та 48 release. Помилку Android із можливою відсутністю версії умов у старому кеші виправлено. APK підписано тим самим сертифікатом. Триває збірка на Vercel без перемикання домену. Далі після статусу READY застосувати історію умов і перевірити домен та APK.


## 30.12.2026 · 74 · Дозвіл на спільний реліз 1.7.1

Уточнення 74 замінює обмеження 71. Власник доручив завершити поточний пакет і випустити на прод. База a57a635 на life-os-m1, попередня версія 1.7.0 (13) на dpl_G97tTP8WccfaHuPr8px74RbtVUDv. У Supabase перевірено структуру боргів, історію ще не застосовували. Після помилки Webpack ERR_INVALID_ARG_TYPE повторна збірка локально у режимі Vercel. Далі перевірити обидві збірки, підпис, спільну фікстуру, пуш та публікацію.


## 30.12.2026 · 73 · Єдиний прогноз для екрана боргів і огляду

За продовженням власника, діє рішення 71 без окремої публікації. На life-os-m1 поверх a57a635 сервер упорядковує борги й повертає дату в overview. П’ять тестів, включно зі спільною фікстурою, пройшли. Робоче правило для інтерфейсу — у день за графіком переносити наступну дату, якщо внесений за цей день підсумок без комісій покриває заданий мінімум. Строк договору важливіший. Інші дні не розподіляти між періодами автоматично. Жодних змін балансу або списань. Далі прочитати серверну дату в Android, перевірити спільну фікстуру та кеш попередньої версії.


## 30.12.2026 · 70–72 · Категорії та історія умов підготовлені локально

Рішення 71 — випуск із наступним пакетом. life-os-m1 на a57a635, 18 файлів у робочому дереві. Публічний APK 1.7.0 (13) і прод не змінювали. Міграція 20261230081500_life_debt_terms не застосована на сервері. Виправлено регулярні платежі вебу та їх повтор після втрати відповіді. У «Боргах» вебу пріоритет дати й залишку. Версії умов одного боргу доступні у вебі та Android. Невідомі старі умови позначаються. Додано перевірку актуальності вебформи. Для договору з іншим кредитором чи новим тілом механізм перенесення ще не реалізований.

Пройшли 1037 тестів вебу, ESLint, збірка Next 65/65, два локальні сценарії дій сервера на PGlite, RLS та відкат у SQL, 5 ширин Chrome з підміною дій, Android assembleDebug і 46 тестів debug. Чисте застосування патча відтворює дерево 05246c4. На фізичному пристрої та в акаунті власника не перевірено. Release APK підготувати з новим кодом версії під час спільного випуску.

Наступний крок — синхронізувати показ найближчого платежу на Android з вебом через спільний огляд. Перевірити однакову дату для кінця місяця, договір без дати, минулий строк та відсутність повторного нагадування після фактичної сплати. Деталі й знімки у журналі QA 2026-12-29-navigation-expense.md.


## 30.12.2026 · 28.9.9 · Версії умов у наступному пакеті

Веб і API читають журнал умов одного боргу. Підготовлена локальна міграція 20261230081500_life_debt_terms.sql. Новий запис створюється при зміні ставки, мінімуму, дня або кінцевої дати. Дата журналу означає час запису. Раніше укладені договори починаються з позначки про неповну історію. Зміна кредитора, суми тіла, об’єднання чи поділ договорів потребують окремого сценарію. Підтверджено PGlite, RLS, відкат, блокування застарілої вебформи й відсутність повторного залишку. 1037 тестів, ESLint, Chrome на 5 ширинах та остаточна збірка Next 65/65 успішні. Попередня помилка DNS не повторилась. Локально триває перевірка Android. Без відправлення чи застосування SQL згідно з рішенням 71.


## 30.12.2026 · 71–72 · Наступний спільний пакет

Окремо виправлення 70 не випускаємо. Продовжити 28.9.9 локально. На гілці life-os-m1 база a57a635, без пушу, деплою чи застосування міграцій. Для регулярних платежів та дат пройшли 1037 тестів, Chrome 5 ширин, tsc, ESLint, збірка 65/65. Під час збірки отримано тимчасову помилку DNS для каталогу магазину. У PGlite через реальну дію Next і локальний адаптер зі штучною авторизацією перевірено повтор, дві категорії, два шаблони, нуль фактичних операцій. Далі розібрати права та обчислення для зміни договору без подвійного залишку.


## 30.12.2026 · 28.9.9 · Строки й залишок на вебі

Локально над списком боргів показано найближчу дату або минулий строк погашення й залишок тіла, окремо створення позики та порівняння стратегій. Без дат показуємо потребу уточнення. За платежу сьогодні нагадуємо перевірити його перед повтором. Історичні платежі без розподілу або зв’язку з операцією позначаємо. Розрахунки залишків і проведення платежів не змінювали. Відкриті зв’язки між заміненими договорами й синхронізація подання з Android. Playwright пройшов на 5 ширинах на синтетичних даних, два тести строків, tsc та ESLint пройшли. База a57a635 на life-os-m1. Далі повна перевірка збірки й тестів, підтвердити окремий випуск.


## 30.12.2026 · 70 · Відновлення після помилки

Відтворено і виправлено автоматичне скидання select після невдалої відповіді. На 320, 390, 768, 1024, 1366 px Chrome з підміною server actions повторно надсилає ті ж ID і поля, очищає форму після успіху. 1035 Vitest пройшли. Перевірки фінальних правок тривають. Версія прод за останньою перевіркою 1.7.0. Далі локально 28.9.9 — винести підтверджені дати платежів перед моделями погашення, невідомі дати не вигадувати.


## 30.12.2026 · 70 · Регулярні платежі виправлено локально

Вебформа пропонує 20 базових витрат, 5 варіантів доходу та власну назву. Після першого збереження повторний вибір використовує наявну категорію власника того ж типу. Подвійний запит із тим самим ID повертає чинний шаблон, зміна суми конфліктує. Без змін БД й APK. Підтверджено помилку до зміни й успіх на п’яти ширинах Chrome після, 6 тестів сервісу пройшли. Далі завершити повні перевірки, зокрема втрату відповіді у Chrome, перевірити стан дозволу на окремий випуск. На проді за останньою перевіркою a57a635.


## 30.12.2026 · 70 · Порожні категорії регулярних платежів

На life-os-m1, база a57a635, прод 1.7.0. За зверненням власника відтворено у Chrome порожній список регулярної витрати за наявності тільки системної категорії. Новий тест finance-ui.cjs падає на відсутності «Підписки». Причина — форма не використовує каталог 28.8. Далі відкрити шаблонні та власні категорії за типом, перевірити збереження без фактичного руху коштів.


## 30.12.2026 · Life OS 1.7.0 (13) на проді

Команди 68–69 виконані. [Веб](https://mobimarket-ua.vercel.app/life) і [інсталятор](https://mobimarket-ua.vercel.app/life-app) працюють на dpl_G97tTP8WccfaHuPr8px74RbtVUDv, READY. GitHub підтвердив [a57a635](https://github.com/winston1234564757/vv-crm/commit/a57a6357332c3c3190f12095099e8c53a2fcc1cd) у life-os-m1. Дерево 7aa74d08155dc686cc3720f5fc81aa958bb56e6f, 83 файли. master залишився без змін. Попередній деплой для відкату dpl_FM4QdDoDtFM8fJkc5udYksDLbXxp. Зберігати історію звірок і не видаляти дані при відкаті. Старий клієнт не показує окремі додатні коригування.

У випуску навігація, щоденний і тижневий режими, добірки задач, дерево проєктів, звички, персональні цілі, категорії й шаблони витрат, звірка готівки та підключення підтверджених виплат CRM. Міграції Supabase 20261230053224 і 20261230053225 застосовані. Перевірено RLS і права викликів. Без імпорту приватних даних або створення тестових фінансових операцій на проді.

Перевірки пройшли. 1029 тестів у 98 файлах, tsc, ESLint за конфігурацією проєкту, 3 набори PGlite, 5 ширин Chrome із синтетичними даними, 44 Android debug і 44 release, локальна й Vercel збірки 65/65. На основному домені перевірені форма входу, перенаправлення шести розділів, обидва QR-коди та відповіді 401 без сесії для bootstrap, today, budget, overview, reconcile і payouts. Завантажений APK com.vvcrm.lifeos 1.7.0 (13) має той самий сертифікат, що 1.6.5. SHA-256 APK 8C972EF22DD57DF1A430AB1450BBD2ADC9AB0BAD37D3117FC96AD80494F308E4.

Відкриті перевірки на фізичному Android, вхід власника й наскрізний запис із двох клієнтів, конкурентні операції. Поза завершеним обсягом залишаються повний зв’язок договорів при зміні боргу, окреме джерело авансів, поглиблена аналітика й повна відповідність налаштувань між клієнтами. Наступний крок за 28.9.9 — перевірити на синтетичних договорах найближчий платіж і збереження історії при заміні договору, позначати прогалини без подвійного боргу.

Застосовано life-os-qa, life-os-android, life-os-finance, database-migration, supabase:supabase, Playwright, deploy-to-vercel, vercel:deployments-cicd, traceability-audit і handoff. Пошук у локальному й зовнішньому каталогах завершено, потрібні інструменти встановлені, невдалих встановлень немає. Деплой через авторизований CLI через 403 плагіна Vercel. Приватні нотатки, локальна документація і службові файли поза комітом.


## 30.12.2026 · GitHub і міграції підтверджено

Гілка origin/life-os-m1 відповідає a57a6357332c3c3190f12095099e8c53a2fcc1cd, master не змінювали. Вебзбірка dpl_G97tTP8WccfaHuPr8px74RbtVUDv готова, дерево 7aa74d0. Міграції life_explicit_payout_connection та life_cash_reconciliation застосовано в цільовому Supabase з номерами 20261230053224 і 20261230053225. На обох таблицях RLS, тригер активний, права RPC й заборону прямого запису перевірено. Наступний крок — підтвердити домен та виконати перевірки інсталятора і захищених маршрутів.


## 30.12.2026 · 1.7.0 · Локальна збірка готова

Команди 68–69 дозволили пуш і прод. Коміт a57a635 на life-os-m1 відповідає пакету з 83 файлів. Успішно пройшли 1029 вебтестів, Chrome на п’яти ширинах, тести PGlite для платежу, виплат та звірки, 44 + 44 Android-тести, збірка Next.js 65/65 та підпис APK. На Vercel запущено збірку без перемикання домену, через CLI, оскільки плагін повернув 403. Далі перевірити її статус, застосувати міграції та перевірити GitHub, домен і APK.


## 30.12.2026 · Команди 68–69 · Випуск дозволено

Підтверджено спільний пуш і публікацію після перевірок. База life-os-m1 7434b28, пакет із 83 файлів відтворено з патча до ідентичного дерева 7aa74d0. Chrome на п’яти ширинах і три фінансові набори PGlite пройшли. Перевірено схему цільового Supabase, дві нові міграції ще не застосовані. Попередній прод dpl_FM4QdDoDtFM8fJkc5udYksDLbXxp. Далі завершити повторну вебзбірку, звірити коміт і опублікувати пакет з перевіркою домену.


## 30.12.2026 · 1.7.0 (13) · Перевірено підпис

Зібраний локально APK 8C972EF22DD57DF1A430AB1450BBD2ADC9AB0BAD37D3117FC96AD80494F308E4, сертифікат збігається з 1.6.5 (12) на домені. 44 тести debug і 44 release успішні. Веб пройшов 1029 тестів, tsc і ESLint. Фізичного пристрою немає. Продовжити перевірку вебзбірки, Chrome та ізольованого індексу. Команда 67 дозволяє підготовку, відправлення чекає сигналу.

## 30.12.2026 · Команда 67 · Підготовка релізу 1.7.0

Готуємо єдиний локальний пакет з вебом, Android та двома міграціями. Перевірки PGlite пройшли. Далі перевірити актуальні збірки, підпис і склад пакета. Пуш, деплой, зміни на сервері та імпорт даних не виконували. Надсилання лише після окремої команди.

## 30.12.2026 · 28.9.10–11 · Локальні фінансові сценарії

Найновіша команда 66 — не публікувати, не пушити, чекати окремого сигналу лише для відправлення. База 7434b28 на life-os-m1. У робочому дереві дві нові міграції, без змін віддаленої БД. Перевірено в ізольованому PGlite виплату з дати першої явної позначки та звірку готівки з окремим коригуванням надлишку. Межі описано в [специфікації](02-MONEY.md). Локальний APK відстає від коду. Далі 28.9.9, узгодити найближчий платіж і походження боргу, завершити локальні перевірки обох клієнтів. Стан релізу 1.6.5 за останньою перевіркою.

## 29.12.2026 · 28.3–4 · Сфери, профіль та звички

Пріоритет має запис 66, прод і push лише за окремим сигналом. У локальному дереві 7434b28 додано налаштування всіх п’яти кнопок, «Я», звички за сферами, редагування бачення на 1, 3 та 5 років, зіставлення пріоритетів з відмітками у вебогляді. Жодного перенесення приватного інтерв’ю. Пройшли Android debugUnitTest і Chrome на п’яти ширинах. Виправлено Date.now у рендері задач, додано вибір телефонних віджетів у браузері. Індекс порожній, локальний APK застарілий. Далі звірити правила CRM, боргів і готівки, перевіряти локально. [Журнал і межі](../qa/2026-12-29-navigation-expense.md).

## 29.12.2026 · 28.5–6 · Задачі та проєкти

Продовжуємо локально. Немає команди на push. База 7434b28, індекс порожній. Додано добірки з умовами у спільному плані, збереження групування, доступний крок через nextActions, дерево мрій та цілей, вибір проєкту. Після цього пройшли tsc, Android debugUnitTest і Chrome на п’яти ширинах. Додано ручний виклик «Я застряг» без запису причини у БД, потребує повторної перевірки. Поточний локальний release APK передує цим доробкам. Наступний крок — налаштовувана навігація, профіль і звички. [Деталі](../qa/2026-12-29-navigation-expense.md).

## 29.12.2026 · Нова команда власника · Локальна робота без дедлайну

Запис 66 скасовує вимогу випуску до опівночі та попередній дозвіл на публікацію. Продовжувати реалізацію за планом, усі зміни випускати разом тільки після окремого сигналу власника. Нічого не пушили, не публікували, не змінювали на проді. Гілка life-os-m1 7434b28. 1029 вебтестів пройшли. Виправлено звернення до відсутнього поля у проєктах. Далі завершити локальну перевірку, звірити функції з прийнятими сценаріями і допрацьовувати їх за чергою 28.9.

## 29.12.2026 · 1.7.0 (13) · Перевірка перед випуском

Пряма команда власника, запис 65, стосується публікації. Оновлено обидва клієнти й спільний JSON плану. Нові вкладки прогресу й аналітики, ручна важка зміна, тижневі блоки, окремі віджети телефона, шаблони покупок, пошук і групування вебзадач. ESLint пройшов. На базі 7434b28 перевіряються 58 файлів, тести, підпис та релізний APK. Міграцій немає. До перевірки домену актуальним вважати APK 1.6.5. Далі звірити підпис, змінені файли й відтворювану збірку, випустити з перевіреної копії та перевірити завантаження.

## 29.12.2026 · Власник прямо доручив випуск сьогодні

Після 28.9 отримано окрему команду на прод. Імпорт приватної історії не входить. Гілка life-os-m1 7434b28, індекс порожній. Домен обслуговує Vercel CLI dpl_FM4QdDoDtFM8fJkc5udYksDLbXxp, 794 файли src збігаються з робочим деревом до змін для 1.7.0. На домені старий APK 1.6.5 (12). Git-проєкт Vercel має productionBranch master. Вебзбірка та сценарії Chrome, включно з повторним запитом і відновленням параметрів, пройшли. Далі реалізувати спільний запис важкої зміни й тижневого мінімуму, зібрати APK з новим номером та випустити перевірений зріз через чисту копію.

Контрольна точка після перевірки збереження вкладок. Гілка life-os-m1, HEAD 7434b28, індекс порожній, локальні зміни змішані. Виправлено порядок оголошення підказок, ESLint пройшов. Вкладки й порядок блоків відновлено після перезавантаження на 5 ширинах. Далі перевірити остаточний вигляд форми, збірку і книгу. Публікації немає.

## 29.12.2026 · 28.9 · Усі 13 пунктів погоджено, початок реалізації

Проміжна фіксація першого етапу. Додано каталог витрат, серверні підказки для Android, навігацію, вибір категорій та зміни форми у двох клієнтах. Пройшли 1026 Vitest, 41 Android JUnit, TypeScript, збірка APK та Chrome з тестовими діями на 5 ширинах. Виправлено помилку JSX після перенесення плану у вкладку бюджету. Далі завершити стабілізацію, вебзбірку й lint. Реальні записи й публікація поза перевіркою.

Звірено приватний запис 64, а також 63 за 28.8. Власник схвалив перший варіант без правок. [Рішення й порядок](06-DELIVERY.md). Інтерв’ю завершене. Далі реалізувати навігацію та запис витрати на вебі й Android, перевірити спільні сценарії категорій і підтвердження. Потім «Сьогодні» із 27.5, задачі, проєкти, решта сфер. Незавершені розділи приховувати. Імпорт приватних даних та публікація поза цією згодою.

Гілка life-os-m1, HEAD 7434b28, індекс порожній. 25 змінених відстежуваних файлів до цього етапу, зберегти чужу роботу. Останній підтверджений реліз 1.6.5 (12) від 29.12.2026. Перевірки нового коду попереду.

## 29.12.2026 · 28.8 · Перехід до реалізації

Після звірки 28.8 перевірено приватний запис 63. В, В, В, так. Показати набір із 20 категорій з можливістю зняти зайві. Закріплені, потім часті без повторів, пошук. Шаблони покупок у формі й за бажанням у «+». Схожі покупки дають пропозицію, створення лише за вибором власника.

Залишкові питання зібрано й погоджено одним пакетом 28.9.

## 29.12.2026 · 28.7 · Фінанси й шаблонні категорії

Перед передачею перевірено локальну книгу на 390 та 1366 px. Пройдено 27 розділів, пошук 28.7, дев’ять переходів до карти, галерею та дві дизайн-студії. Відсутніх файлів не виявлено.

Приватний запис 62 звірено. В, В, Б, так і додаткова вимога стартових категорій витрат. Змінні блоки й вкладки, панель витрати праворуч на ПК та знизу на телефоні, два входи в одні борги. Уточнено [рішення](../REVIEW.md) та [правила](02-MONEY.md). Гілка life-os-m1, HEAD 7434b28, індекс порожній. Застосунок і реліз без змін, останній підтверджений 1.6.5 (12) від 29.12.2026. Відкриті фізичне приймання й 27.5.

Оновлено [карту](../design/structure.html#finance) та [каталог шаблонів](../design/structure.html#categories). Прототип використовує статичний огляд і тестову історію без перерахунку залишку чи запису в базу. [Перевірено](../qa/design-22.md) на п’яти ширинах. Першими запропоновано платежі, сім активних підказок Android і ще 13 на вибір. Це пропозиція наповнення.

Наступний раунд 28.8 — уточнити стартовий набір, розміщення швидких категорій та шаблонів покупок. Звірити з приватним START-HERE.md, не повторювати вибір підкатегорій чи деталізації чека. Після відповіді перевірити вибір категорії в один крок і доступ до повного каталогу.

## 29.12.2026 · 28.6 · Задачі та добірки

Перед передачею перевірено приватну книгу в Chrome на 390 і 1366 px. Працюють навігація по 27 розділах, пошук 28.6, сім переходів до карти, галерея із шести вкладень та дві дизайн-студії. Відсутніх локальних файлів не виявлено.

Після звірки запису 61. Г, В, В, так. Спочатку строк, далі останнє групування. Компактні налаштовувані рядки, лічильник і найближчий доступний крок, власні автоматичні добірки без копій. [Рішення](../REVIEW.md) та [TASK-04](01-PRODUCT.md) уточнено. Гілка life-os-m1, HEAD 7434b28, індекс порожній. Код застосунку й реліз без змін, останній підтверджений 1.6.5 (12) від 29.12.2026. Приймання на пристрої та 27.5 відкриті.

Оновлено [карту](../design/structure.html#tasks) та [опис](../design/INFORMATION_ARCHITECTURE.md). У [Chrome на п’яти ширинах](../qa/design-22.md) перевірено один запис у проєкті, списку та добірці, налаштування й повторне відкриття. Фільтр «Магазин» у прикладі «Між клієнтами» — пропозиція. Вибір подань 6.3 чинний, показано список.

Далі 28.7 про навігацію у фінансах. Звірити відповідь із варіантами у приватному START-HERE.md. Зберегти погоджений у 27.1 головний показник. Окремо перевірити, чи доступні борги й форма витрат з огляду. Реальну роботу з грошима не виконували.

## 29.12.2026 · 28.5 · Цілі й проєкти

Перед передачею перебудовано локальну книгу. На 390 і 1366 px пройдено 27 розділів, пошук 28.5, шість адрес карти, галерею та обидві дизайн-студії. Відсутніх локальних файлів не виявлено.

Після звірки з варіантами 28.5 збережено й перевірено приватний запис 60. Три відповіді про підтримку рекомендацій трактуємо як Г, В, В. Погоджено один проєкт для кількох цілей. [Рішення](../REVIEW.md) і [продукт](01-PRODUCT.md) оновлено. Гілка life-os-m1, HEAD 7434b28, індекс порожній. Застосунок без змін, останній підтверджений реліз 1.6.5 (12) від 29.12.2026. Відкриті фізичне приймання й 27.5.

На [карті](../design/structure.html#goals) три подання, дві цілі з одним проєктом та перехід до задачі. Повний обхід і приклад [перевірено](../qa/design-22.md) у Chrome на п’яти ширинах. Синтетичні приклади, без запису даних застосунку. Окремий екран телефона — пропозиція. Точні назви та склад меню відкриті.

Далі 28.6 «Задачі». Варіанти для звірки у приватному START-HERE.md. Після відповіді уточнити групування списку, підзадачі, поля рядка та добірки. Не повторювати вибір п’яти подань із 6.3. Перевірити на прикладі 28.5, чи одна задача доступна з проєкту та загального списку.

## 29.12.2026 · 28.4 · Персональний розділ «Я»

Перед передачею перевірено локальну книгу на 390 та 1366 px. Виправлено обробку адрес розділів HTML в локальному генераторі. Усі чотири нові посилання відкривають потрібний екран. Книгу й приватні джерела залишено поза репозиторієм.

Власник обрав Г і В, підтвердив бачення на 1, 3 і 5 років та обов’язкове зіставлення пріоритетів із діями. Профіль можна перевіряти й змінювати, висновки системи — підтверджувати або відхиляти, вплив на планування, рекомендації, режими й аналітику — перевизначати вручну. Враховувати прогалини, завантаження й пояснення власника.

Після перевірки карти. Звірено приватний запис 59, оновлено [специфікацію](01-PRODUCT.md), [рішення](../REVIEW.md), [опис](../design/INFORMATION_ARCHITECTURE.md) і [карту](../design/structure.html#me). [Перевірка](../qa/design-22.md) маршруту від бачення до дії пройшла на п’яти ширинах. Гілка life-os-m1, HEAD 7434b28, індекс порожній. Код застосунку й реліз без змін, останній підтверджений 1.6.5 (12) від 29.12.2026. Приймання на телефоні та 27.5 відкриті.

Далі — 28.5 «Цілі й проєкти». За відповідями уточнити перший екран, місце мрій, відкриття проєкту на ПК та зв’язки з кількома цілями. Варіанти для звірки в приватному START-HERE.md. До відповіді це пропозиції. Поля профілю й спосіб показу розбіжностей залишаються відкритими. Не повторювати інтерв’ю.

## 29.12.2026 · 28.3 · Мій прогрес, звички, «Я» і «Мій шлях»

Після відповіді власника (приватний запис 58). Підтримку пропозиції 28.3.1 трактуємо як комбінований огляд з акцентом на результати. 28.3.2 — Г, звички у сферах зі спільним керуванням і віджетом на «Сьогодні». 28.3.3 — можна спробувати «Я», поля й межі персоналізації відкриті. 28.3.4 — підтримано порівняння себе в часі. Гілка life-os-m1, HEAD 7434b28, індекс порожній. Код застосунку та реліз без змін, останній підтверджений 1.6.5 (12) від 29.12.

Оновлено [карту](../design/structure.html), [опис](../design/INFORMATION_ARCHITECTURE.md) і специфікації. [Перевірено переходи](../qa/design-22.md) у Chrome на п’яти ширинах. Наступний запропонований раунд 28.4 — визначити, як «Я» впливає на рекомендації та як власник може перевірити і виправити припущення системи. Не відновлювати інтерв’ю з нуля. Приймання на телефоні та 27.5 відкриті. Нові зображення приймати з 07.

## 29.12.2026 · 28.2 · Аналітика та «Мій прогрес»

Після відповіді власника, приватний запис 57. Г — готова персоналізована панель із повною перебудовою та каталог. Б — аналітика кожної сфери й загальний розділ для зв’язків між сферами. Власні додаткові панелі відкладено. «Мій прогрес» об’єднує підсумки, хронологію, досягнення, рівні сфер і гейміфікацію. Склад стартових показників відкритий. Гілка life-os-m1, HEAD 7434b28, індекс порожній. Застосунок і реліз без змін, останній підтверджений випуск 1.6.5 (12) від 29.12.

Оновлено [карту](../design/structure.html), [опис](../design/INFORMATION_ARCHITECTURE.md) та специфікацію. [Перевірено](../qa/design-22.md) доступність 12 прикладів звітів і переходи між розділами у Chrome на п’яти ширинах. Далі запропоновано 28.3 — вибрати початковий екран «Мого прогресу» і зафіксувати відповідь перед деталізацією. Приймання на телефоні та 27.5 відкриті. Нові зображення приймати з 07.

## 29.12.2026 · 28.1 · Нижня панель та аналітика

Контрольна точка після відповідей власника (приватний запис 56). 28.1.2 — В, самостійний вибір складу нижньої панелі. 28.1.4 — потрібна окрема «Аналітика». За 28.1.1 і 28.1.3 загальну структуру й спільний простір мрій, цілей та проєктів залишаємо для проби, деталі відкриті. Початкова розкладка та кількість місць не затверджені. Гілка life-os-m1, 7434b28, попередні локальні зміни збережено, індекс порожній. Останнє підтвердження 1.6.5 (12) від 29.12, код застосунку і реліз без змін.

У [локальній карті](../design/structure.html) додано редактор панелі, окрему «Аналітику» та шостий маршрут. [Перевірено у Chrome](../qa/design-22.md) на п’яти ширинах. Далі 28.2 — визначити, що показувати при вході в «Аналітику», і зафіксувати вибір окремо від пропозиції. Не повторювати 28.1. Фізичний телефон і 27.5 залишаються відкритими.

## 29.12.2026 · Інформаційна архітектура всієї Life OS

Власник попросив перейти до структури й навігації на підставі наявних матеріалів (запис 55). Наступного зображення чекати не потрібно. Звірено Q&A, 01–06, LifeShell та LifeOsApp. Готові [опис](../design/INFORMATION_ARCHITECTURE.md) та [локальна карта](../design/structure.html) з п’ятьма маршрутами. Переходи перевірено в Chrome на п’яти ширинах, див. [журнал](../qa/design-22.md). Це пропозиція для оцінки. Продукт і реліз без змін, life-os-m1, 7434b28, останній підтверджений випуск 1.6.5 (12) від 29.12. Відкриті приймання на телефоні й 27.5.

Далі оцінити з власником доступ до боргів і проєктів у запропонованій навігації телефона. Критерій — зафіксувати, що потрібно тримати в одному натисканні та що можна відкрити через «Більше», до деталізації робочих екранів. Нові вкладення зберігати з 07.

## 29.12.2026 · Відгук про вебверсію · кадри 04–06

Власника не влаштовують композиція, розташування елементів і логіка «Задач», «Планів» та «Фінансів» на ПК. Приватний запис 54. Вибір «Ритму» стосувався напряму, показані вебекрани не прийнято. Кадри 04–06 збережено приватно як приклади проблем, розмір 1366 × 768, SHA-256 звірено. [Висновки з коду](../qa/design-22.md) і [сценарії перевірки](05-EXPERIENCE.md) відділено від прямого відгуку.

Контрольна точка після розбору. Гілка life-os-m1, HEAD 7434b28, індекс порожній. Код і реліз не змінено. Останнє підтвердження випуску 1.6.5 (12) від 29.12 нижче. Відкриті приймання на телефоні й 27.5. Далі прийняти наступний оригінал як 07, звірити копію й зафіксувати, що саме він ілюструє. Після завершення добірки спочатку погодити логіку робочих екранів ПК.

## 29.12.2026 · Повернення до дизайн-референсів · 22.3

Контрольна точка після звірки джерел. Запис 52 оцінює першу студію, запис 53 фіксує вибір [«Ритму»](../design/pulse-v2.html) у «Пульсі». Основа вийшла у 1.6.0. Новий запит обмежено аналізом референсів. Зміни коду, макети й публікацію відкладено.

Перевірено life-os-m1, HEAD 7434b28, версію Gradle й збіг SHA-256 локального APK з випуском 1.6.5 (12) нижче. Є сторонні незакомічені зміни, індекс порожній. Статус продакшену за перевіркою 29.12 нижче. Ручне приймання на телефоні й Q&A 27.5 «День аншлагу» залишаються відкритими.

Переглянуто 01–03, розміри та SHA-256 збігаються з приватним маніфестом. [Журнал дизайну](../qa/design-22.md) та [сценарій перевірки](05-EXPERIENCE.md) відділяють висновки від погоджених рішень. Наступна дія після отримання 04 — зберегти оригінал у приватній галереї, звірити байти й SHA-256, додати аналіз та окремо дослівний відгук, якщо він є. До завершення добірки не починати новий макет.

## 29.12.2026 · Третє перенесення у продакшені · 1.6.5 (12)

[Веб Life OS](https://mobimarket-ua.vercel.app/life) і [Android 1.6.5 (12)](https://mobimarket-ua.vercel.app/life-app) опубліковано. GitHub life-os-m1 на 7434b28, джерело fd51caf. Vercel dpl_3Qizc6hTkpAAj3CYqHPyx5GYWAP4 Ready, попередній деплой dpl_K1awmk97o3eZjQduDSVLNSdbMGPr. Адитивну міграцію 20261229110000 перевірено на проді. Підпис відповідає 1.6.4, SHA-256 APK з основного домену 2BC2CB13CF8E08134818B48FE43C985E4E8443259DA9C474E93E50F6DA7512C6.

Три етапи Q&A 27.4: спільний серверний лічильник і запис причини, вебпідказка, Android-підказка. На третьому непереглянутому перенесенні відкритої задачі високого пріоритету доступні локальний таймер «5 хв зараз» або чотири причини. Вибір причини записується без зміни дати й статусу. Раніші перенесення не відновлюються.

У чистому архіві пройшли SQL-сценарій PGlite, 1019 Vitest, 3 сценарії Chrome та 34 Android release JUnit. Основний домен повернув HTTP 200 для входу й інсталятора, HTTP 401 для задач без сесії. Ручне приймання на телефоні відкрите. Наступний продуктовий етап — день аншлагу (Q&A 27.5).

## 29.12.2026 · Три етапи Q&A 27.4 · підготовка 1.6.5 (12)

1. Серверний лічильник збільшується атомарно тільки коли дату відкритої задачі змінюють на пізнішу. Повтор однакового запиту, перенесення на ранішу дату, перше призначення дати й закриття задачі не збільшують лічильник. Старим задачам надано нуль без відновлення історії.
2. У вебі на картці активної задачі високого пріоритету з третім або подальшим непереглянутим перенесенням з’являються таймер «5 хв зараз» і чотири причини.
3. Android використовує той самий серверний підрахунок і підказку. Після збереження третього перенесення редактор лишається відкритим, щоб можна було вибрати наступну дію. Причина записується окремо з перевіркою актуального лічильника. «Уже не треба» записує причину й лишає рішення щодо статусу власнику.

Джерело fd51caf. SQL перевірено на синтетичних даних у PGlite. З чистого архіву пройшли 1019 Vitest, 3 сценарії Chrome, 34 Android release JUnit і підписаний APK. Міграцію 20261229110000 застосовано, обидва поля й тригер перевірено. Коміт 7434b28 запушено в GitHub. Vercel dpl_3Qizc6hTkpAAj3CYqHPyx5GYWAP4 очікує в черзі. До перемикання основний домен обслуговує 1.6.4. Продакшен 1.6.4 (11), 1909652. Далі після перевірок застосувати тільки міграцію 20261229110000, перевірити її й випустити версію. Скіли: executing-plans, life-os-android, life-os-qa, database-migration.

## 29.12.2026 · Спокійне повернення й онлайн-режим у продакшені · 1.6.4 (11)

[Веб Life OS](https://mobimarket-ua.vercel.app/life) і [Android 1.6.4 (11)](https://mobimarket-ua.vercel.app/life-app) опубліковано. GitHub life-os-m1 на 1909652, джерело fe71189, онлайн-режим aaa5146. Vercel dpl_K1awmk97o3eZjQduDSVLNSdbMGPr Ready, попередній деплой dpl_4irVqyyJfrbjgxTur4vSJ6BVEd9J. Міграцій немає. Підпис відповідає 1.6.3, SHA-256 APK з основного домену 71EB2BD1B8D896446FE9DDF99E27D93CE4EF63C8C5C42B168B25D4750E95FDDA.

Q&A 27.3: одна основна справа, до двох альтернатив та відомий платіж сьогодні. Список прострочених розгортається через «Розібрати пізніше». Q&A 27.2: «Сьогодні» подає строки нейтрально, брифінг не акцентує прострочення. Онлайн-режим блокує дії без інтернету й повертає доступ після відновлення мережі. Раніше створені записи черги та онлайн-запити без підтвердження зберігаються для звірки.

У чистому архіві пройшли 1017 Vitest, 6 сценаріїв Chrome на 320, 390 та 1366 px і 33 Android release JUnit. Основний домен повернув HTTP 200 для входу й інсталятора, HTTP 401 для бюджету без сесії. Ручне приймання випуску відкрите. Наступний етап — узгоджений серверний лічильник перенесень і підказка на третьому перенесенні важливої справи (Q&A 27.4).

## 29.12.2026 · Підготовка пакета 1.6.4 (11)

Власник попросив зробити 2–3 етапи й опублікувати разом. У випускі Q&A 27.3: огляд повернення показує одну основну справу, до двох альтернатив і відомий платіж на сьогодні. Усі прострочені справи згорнуті за «Розібрати пізніше» і лишаються доступними для розгортання без дій з даними. За Q&A 27.2 «Сьогодні» не підсвічує накопичені справи як помилку й не показує їх лічильник у брифінгу. Подача спокійна для всіх днів і не потребує визначати активність власника. Третій етап — включення вже погодженого онлайн-режиму: екран «Немає інтернету» блокує дії у вебі й Android, а новий фінансовий запис не створюється без мережі.

Джерело fe71189, онлайн-режим aaa5146. Чистий архів пройшов 1017 Vitest, 6 сценаріїв Chrome і 33 Android release JUnit. APK 1.6.4 (11) підписано ключем попереднього випуску. GitHub на 1909652. Триває деплой dpl_K1awmk97o3eZjQduDSVLNSdbMGPr. Міграцій немає. Поточний продакшен 1.6.3 (10), be56dde, dpl_4irVqyyJfrbjgxTur4vSJ6BVEd9J. Підказка про третє перенесення лишається наступним етапом: її вебчернетка не містить спільного з Android лічильника.

## 29.12.2026 · «Вечірній огляд» у продакшені · 1.6.3 (10)

[Веб Life OS](https://mobimarket-ua.vercel.app/life) і [Android 1.6.3 (10)](https://mobimarket-ua.vercel.app/life-app) опубліковано. GitHub life-os-m1 на be56dde, джерело 4be2a3f. Vercel dpl_4irVqyyJfrbjgxTur4vSJ6BVEd9J Ready на основному домені, попередній деплой dpl_3D4BJ3vCNwVMyU1HT1ysk2R1G2i2. Для оновлення не потрібні міграції. Підпис збігається з 1.6.2, SHA-256 завантаженого APK EA7A08D8BD25D98C7122AAD1A734ED7A24F03FAD551271F5ACB922CB13E5FE9B.

У чистому архіві випуску пройшли 1016 Vitest, 3 сценарії Chrome (320, 390 і 1366 px), Android release — 33 JUnit і підписаний APK. Production-збірка Vercel Ready. На основному домені /life/login і /life-app повернули HTTP 200, /api/life/budget без сесії — HTTP 401. Плашка працює з 18:00 включно до 22:00 виключно за часом профілю. Час і приховування зберігаються окремо для кожного клієнта.

Власник перевіряє телефон вручну. Наступна дія — відкрити «Сьогодні» в межах вікна, натиснути «Оглянути день», перевірити обидва лічильники й «Приховати на сьогодні». Зафіксувати фактичні результати у журналі QA.

## 29.12.2026 · Підготовка вечірнього огляду до 1.6.3 (10)

Власник погодив продакшен і сам перевірить телефон. Джерело 4be2a3f у life-os-m1, містить вечірній огляд і версію APK. З чистого архіву пройшли 1016 Vitest, 3 сценарії Chrome, 33 Android release JUnit і підписаний APK 1.6.3 (10). Коміт be56dde запушено в GitHub. Vercel dpl_3Qizc6hTkpAAj3CYqHPyx5GYWAP4 очікує в черзі. До перемикання основний домен обслуговує 1.6.4. Суміжні локальні зміни віджета, онлайн-режиму й фінансів лишилися у робочому дереві. Міграцій немає. Поточний продакшен 1.6.2 (9), dpl_3D4BJ3vCNwVMyU1HT1ysk2R1G2i2. Далі перевірити APK, запушити, опублікувати чистий архів і звірити основний домен.

## 29.12.2026 · Вечірній огляд на «Сьогодні» (Q&A 27.6)

Локально у вебі й Android на «Сьогодні» з’являється необов’язкова плашка за часом профілю. За замовчуванням 18:00 включно до 22:00 виключно. Огляд відкривається тільки за натисканням. Він показує кількість виконаних за день і справ, що залишилися на сьогодні. «Приховати на сьогодні» запам’ятовує локальну дату профілю. План задач, гроші й тижневий огляд від цієї дії не змінюються.

Межі налаштовуються у вебі через «Налаштувати день», на Android через «Налаштування → Час вечірнього огляду». Налаштування й приховування зберігаються локально за акаунтом і незалежно для браузера та Android. Підтримуються вікна в межах однієї доби. Для випуску міграції не потрібні. Продакшен 1.6.2 (9), 06de49f. Наступний крок — перевірити плашку на телефоні під час приймання та продовжити щоденний цикл за планом.

Перевірки: 2 Vitest, 39 Android JUnit, debug APK, TypeScript і цільовий ESLint пройшли. У синтетичному Chrome на 320, 390 та 1366 px підтверджено появу плашки о 18:00, відкриття тільки за кнопкою, зміну вікна, приховування на день і відсутність горизонтального скролу. Тести домену підтвердили межу 22:00 та перехід між зимовим і літнім часом у Kyiv.

Скіли: executing-plans, life-os-android і life-os-qa. Зовнішній пошук додаткового скіла не знайшов.

## 29.12.2026 · Фінансовий віджет · онлайн через захищений екран

Локально кнопка «Показник» на віджеті «Гроші сьогодні» відкриває план бюджету через звичайний захищений вхід Life OS. Екран завантажує баланс або прогноз відповідно до налаштування акаунта. Підтверджений нуль показується як сума, відсутнє значення — «Невідомо». Глобальний онлайн-режим блокує доступ без інтернету. Віджет сам не передає суму в системну картку.

Прямий онлайн-показ суми залишається відкритим. Android зберігає переданий RemoteViews у системній службі, тому Life OS не має підтвердженої гарантії негайного зникнення вже відображеної суми в разі втрати мережі. Категорія поверхні є підказкою хоста. Два дозволи залишаються окремо збереженими, поки системна картка лишається загальною. [Кешування RemoteViews](https://developer.android.com/reference/android/appwidget/AppWidgetManager#updateAppWidget(int,%20android.widget.RemoteViews)) · [Категорія хоста](https://developer.android.com/reference/android/appwidget/AppWidgetManager#OPTION_APPWIDGET_HOST_CATEGORY).

Перевірки: 37 Android JUnit і debug APK пройшли. Покрито маршрут кнопки віджета через звичайний дозвіл доступу та відображення відсутньої суми без підміни нулем.

Продакшен 1.6.2 (9), 06de49f. ADB зупинено за рішенням власника. Наступний доступний продуктовий зріз — плашка вечірнього огляду на «Сьогодні» за Q&A 27.6. Для прямого показу у віджеті потрібен спосіб гарантувати онлайн-режим і дозволену поверхню. Скіли: life-os-android і life-os-qa.

## 29.12.2026 · ADB завершено · дозволи фінансового віджета

Власник погодив закрити перевірку через ADB і продовжити план. На Samsung SM-A155F підтверджені блокування у відкритому Life OS після втрати зв’язку, відсутність активних дій і відновлення доступу. Холодний запуск без інтернету не має окремого підтвердженого доказу. Повтор цього сценарію знято за рішенням власника. Мережеві налаштування телефона відновлено, сервер ADB зупинено.

Локально в Android «Налаштування → Фінансовий віджет» додано вибір «Баланс / Прогноз» і два незалежні дозволи показу. Обидва вимкнені за замовчуванням. Збережені дозволи читаються лише для акаунта, який їх дав. На системній картці поки загальні дії. Наступний етап — застосувати дозволи до онлайн-рендерингу, уточнити перевірку поверхні хоста й очищення картки після втрати мережі, виходу та відкликання дозволу. Продакшен 1.6.2 (9), 06de49f.

Перевірка: 35 Android JUnit і debug APK пройшли. Нові тести підтвердили незалежні дозволи й відсутність перенесення дозволів між акаунтами.

Скіли: life-os-android і life-os-qa. Зовнішній пошук додаткового відповідного скіла не знайшов.

## 29.12.2026 · ADB · Android без інтернету

Samsung SM-A155F, Android 17, авторизований USB ADB. Локальний debug APK 1.6.2 (9) встановлено як оновлення. У відкритому Life OS підтверджено на екрані «Немає інтернету» після втрати мережі й відсутність активних дій. Після відновлення мережі застосунок знову інтерактивний. Налаштування режиму польоту, Wi-Fi та мобільних даних повернуто до початкових.

Холодний запуск потребує свіжого доказу: телефон заблокував екран під час повторного знімка UI. Фізичний прохід холодного запуску лишається відкритим до розблокування пристрою. Продакшен 1.6.2 (9), 06de49f.

## 29.12.2026 · Перевірка Android через ADB

ADB повернув порожній список пристроїв, служб бездротового налагодження не знайдено. Фізичний сценарій відкритий. Debug APK com.vvcrm.lifeos 1.6.2 (9) перевірено через aapt, SHA-256 703A8503572F761B33A2FDA0F4D5DD4BBB9C1B3A768CB17EABF77A3B08C4323D. Доказ фізичного приймання ще відсутній. Наступна дія після авторизації USB — установити цю збірку як оновлення, перевірити стан «Немає інтернету» при холодному запуску й на відкритому екрані, блокування дій і відновлення після повернення мережі. Продакшен 1.6.2 (9), 06de49f.

## 29.12.2026 · Life OS працює онлайн

Рішення власника: за відсутності інтернету Life OS показує «Немає інтернету» і блокує дії. Це замінює вимогу показувати останню підтверджену суму віджета офлайн (Q&A 26.2) та приймати нові надходження й витрати без мережі. Попередня домовленість Q&A 23.2 діє для раніше створених записів і запитів, розпочатих онлайн без отриманої відповіді: вони зберігаються в черзі того самого акаунта, щоб провести звірку без дубля.

Веб блокує форми й навігацію відкритої сторінки в стані offline браузера та показує повідомлення. PWA показує той самий стан для невдалої навігації. Android використовує перевірену системою мережу й закриває доступ до всіх екранів, включно з діями зі швидких ярликів. Запис у фінансах блокується до створення нового елемента черги. Після повернення мережі Android оновлює дані, а веб повертає доступ до відкритого екрана.

Перевірки: 33 Android JUnit, debug APK, TypeScript і цільовий ESLint пройшли. У Chrome на 320, 390 та 1366 px відключення мережі показало повідомлення й заблокувало фінансовий інтерфейс. Після підключення доступ повернувся.

Для фінансового віджета без інтернету заплановано загальний стан «Немає інтернету». Наступний етап — онлайн-показ за окремими дозволами робочого столу та екрана блокування. Зміни локальні, продакшен 1.6.2 (9), 06de49f. Фізично пройти відключення й повернення мережі та підтвердити, що нова операція не додалася в чергу.

## 29.12.2026 · Фінансовий віджет · платформна перевірка й контракт

Продакшен 1.6.2 (9), 06de49f, підтверджений у попередньому кроці. ADB не бачить фізичного Android. Ручне приймання 1.6.2 та W04 на цільовому телефоні залишаються відкритими.

Перевірка документації Android завершена. `OPTION_APPWIDGET_HOST_CATEGORY` є підказкою хоста. У новому AOSP-досвіді віджети можуть з’являтися на екрані блокування, а доступність на конкретній моделі залежить від виробника. `home_screen` у чинному XML не є підтвердженням фактичної поверхні. Невідома поверхня показує загальну картку. Для майбутнього дозволу робочого столу треба окремо перевірити, чи той самий віджет може показуватися на екрані блокування, і чи сигнал змінюється між цими станами. [AppWidgetManager](https://developer.android.com/reference/android/appwidget/AppWidgetManager#OPTION_APPWIDGET_HOST_CATEGORY) · [Android Developers: Lock screen widget FAQ](https://android-developers.googleblog.com/2025/03/widgets-on-lock-screen-faq.html).

Локально GET /api/life/budget повертає додатковий widgetSnapshot: balanceMinor, forecastMinor, forecastThrough, updatedAt. Баланс із підтвердженими рахунками може бути нульовим. Прогноз — чинний серверний залишок за ручним планом із горизонтом, а без рахунків або рядків плану він null. updatedAt — час формування відповіді сервером. Android читає новий об’єкт і допускає його відсутність на старій версії API. Картка поки загальна, перенесення суми в RemoteViews і збереження для офлайну ще попереду.

Перевірки: 6 цільових Vitest, TypeScript, цільовий ESLint і 33 Android JUnit пройшли. Android-тести підтвердили сумісність зі старою відповіддю та різницю між нулем і відсутнім прогнозом.

Наступний крок — дозволи окремо для кожної поверхні та активного акаунта, захищене зберігання останньої підтвердженої суми й перевірка відкликання, виходу та зміни акаунта (W01, W03–W05). Показ на цільовому хості перевірити після підключення телефону. Застосовано executing-plans, life-os-qa, life-os-android. Зовнішній пошук додаткового скіла не знайшов.

## 29.12.2026 · «Вільні гроші» у продакшені · 1.6.2 (9)

[Веб Life OS](https://mobimarket-ua.vercel.app/life) і [Android 1.6.2 (9)](https://mobimarket-ua.vercel.app/life-app) опубліковано. GitHub life-os-m1 на 06de49f, джерело c3e516c. Vercel dpl_3D4BJ3vCNwVMyU1HT1ysk2R1G2i2 Ready на основному домені, попередній деплой dpl_5CgzYY2kq5WQyGtbDrJMzd85Mnod. Для оновлення не потрібні міграції. Підпис збігається з 1.6.1, SHA-256 завантаженого APK 8FE943FDD638088CEF79E0103D49181A880C71E492BA1B0B45D7EA3EA8301157.

У чистому архіві випуску пройшли 1014 Vitest, Android release — 31 JUnit і підписаний APK. Production-збірка Vercel Ready. На основному домені /life/login і /life-app повернули HTTP 200, /api/life/budget без сесії — HTTP 401. Формула відрізняє підтверджений нуль від відсутніх даних і враховує пов’язане покриття один раз.

Власник перевіряє телефон вручну. Наступна дія — звірити суму в плані бюджету на вебі й Android, показати «Не налаштовано» на порожньому плані та перевірити платіж із пов’язаним резервом. Зафіксувати фактичні результати у журналі QA.

## 29.12.2026 · Підготовка «Вільні гроші» до 1.6.2 (9)

Власник погодив продакшен і ручну перевірку на телефоні. Випуск підготовлено окремим комітом c3e516c у life-os-m1, без сторонніх локальних змін. Пройшли 1014 Vitest з архіву, 31 Android JUnit і підписана збірка. APK 1.6.2 (9), коміт 06de49f вже в GitHub. Один production-деплой dpl_3D4BJ3vCNwVMyU1HT1ysk2R1G2i2 у черзі Vercel. Поточний домен підтверджено на dpl_5CgzYY2kq5WQyGtbDrJMzd85Mnod (1.6.1). Наступна дія — перевірити версію, цільовий домен і підпис APK, потім опублікувати архів і звірити файл з продакшену. Міграцій немає.

## 29.12.2026 · Вільні гроші до найближчих платежів (Q&A 27.1)

У локальному зрізі /api/life/budget, веб і Android використовують серверний показник. У копійках від ліквідного залишку віднімаються внески в активні резерви станом на локальну дату та непокриті прострочені платежі й платежі на найближчу дату в горизонті. Резерв покриває тільки явно пов’язані рядки. Якщо кілька платежів використовують один резерв, покриття витрачається за датою один раз. Місячний план категорій, мінімальні платежі за боргами й денний ліміт залишаються окремими показниками.

Без рахунків або повних даних про резерви показник невідомий, з порожнім планом і доступними джерелами — не налаштований. Підтверджені нуль і дефіцит відображаються як суми. Зв’язок платежу з резервом налаштовується у вебі. Android зберігає наявний зв’язок при редагуванні. Для старих клієнтів збережено поля прогнозу в API, а зв’язок зберігається за ID платежу при редагуванні без поля fundId. База використовує наявний JSON плану, міграції не потрібні.

Перевірки: 1016 Vitest, TypeScript, цільовий ESLint і 14 сценаріїв синтетичного Chrome пройшли. На 320/390/1366 px перевірено порожній план та збереження пов’язаного резерву без подвійного віднімання. Додатковий сценарій підтвердив «Невідомо» без рахунка. 31 Android JUnit і debug APK пройшли після повтору без інкрементальної компіляції Kotlin. Production-збірка Next.js пройшла на повторі з трасуванням після ERR_INVALID_ARG_TYPE. Застосовано life-os-finance, life-os-qa, life-os-android і systematic-debugging. Зовнішній пошук не знайшов додаткового скіла.

Наступне приймання — звірити показник на одному тестовому акаунті у вебі та на фізичному Android. Останній підтверджений прод 1.6.1 (8), 678bbd4.

## 29.12.2026 · P1–P2 · повторне приймання 1.6.1

14 сценаріїв синтетичного Chrome пройшли. На 320, 390 і 1366 px перевірено брифінг, повернення з клавіатури, вибір справи й платіж сьогодні. Фінансовий сценарій підтвердив стабільний повтор після втрати відповіді та оновлення залишку у фікстурі. Vitest для бюджету й повернення — 7/7. ADB повернув порожній список. QA-02 між клієнтами, QA-03 на телефоні й фізичний прохід R01–R06 залишаються відкритими. Вечірня плашка ще в плані.

Останній підтверджений прод — 1.6.1 (8), гілка life-os-m1 на 678bbd4. Повторне приймання виконано локально. У робочому дереві вже є чернетка Q&A 27.1: сервер повертає попередній розрахунок у /api/life/budget, але споживачів нового поля ще немає. Наступний технічний крок — перевірити, як відрізнити відсутній план і неповні дані від підтвердженого нуля та як уникнути подвійного віднімання резервів. Критерій — регресійні тести на ці випадки перед підключенням показника.

Скіли: executing-plans, life-os-qa, life-os-finance.

## 29.12.2026 · «Повернутися до справ» у 1.6.1 (8)

Опубліковано на [основному домені](https://mobimarket-ua.vercel.app/life). GitHub life-os-m1 на 678bbd4. Vercel dpl_5CgzYY2kq5WQyGtbDrJMzd85Mnod Ready, попередній випуск dpl_JAB6F4bC7dBv64nZ1ywBaTaPoeHa. Для оновлення не потрібні міграції. Підпис відповідає 1.6.0. SHA-256 підтвердженого APK з основного домену 4F4E9B4F34D618CE9D8BC73CD665EBCE9A1E40F34EAE39134DC486F4F09AE6EE. [Встановлення Android](https://mobimarket-ua.vercel.app/life-app).

Пройшли 1012 Vitest, 31 Android-тест, release APK, production-збірка і синтетичний Chrome на 320, 390 та 1366 px. HTTP 200 для входу й інсталятора; HTTP 401 для today і budget без сесії. Власник перевіряє Android вручну. Наступна дія — пройти повернення після перерви й офлайн-сценарії на телефоні, додати результат до журналу приймання.

## 28.12.2026 · Раунд Q&A 27 (продуктове grill-me) і оновлення планів

За запитом власника проведено діагностику Life OS (код, БД, Git, APK, документи) і короткий раунд продуктового `grill-me` (тільки питання як до замовника/кінцевого користувача). Узгоджено **Q&A 27.1–27.7** — оновлено [повний план](../Life-OS-Full-Plan.md), [план повернення і віджетів](../Return-and-Widgets-Plan.md), [REVIEW.md](../REVIEW.md), [README.md](../README.md), [02-MONEY.md](02-MONEY.md), [03-ARCHITECTURE.md](03-ARCHITECTURE.md), [04-BEHAVIOR.md](04-BEHAVIOR.md) і [06-DELIVERY.md](06-DELIVERY.md). Код продукту, БД, прод та приватну папку `~/.codex/life-os-private` у цьому кроці не змінювали.

- **27.1 (гроші перед покупкою — з технічним акцентом):** головною цифрою перед незапланованою покупкою можна зробити **вільні гроші до найближчих обов’язкових платежів** (денний ліміт і ціна в годинах роботи — на друге натискання). Власник прямо попросив **технічний акцент**: єдиний чесний розрахунок замість трьох конкуруючих (`life_budgets`, `life_budget_plans`, наївний `life_plans.body.limit - витрати`), захист від хибних нулів і регресійні тести.
- **27.2 (режим виживання):** тиждень лише з витратами й платежами по боргах — повноцінний нормальний режим без червоних міток і почуття провини.
- **27.3 (повернення після паузи):** стіну прострочених справ ховати за спокійну кнопку «Розібрати пізніше», лишаючи платіж сьогодні, 1 головну справу й до 2 альтернатив (нічого не видаляється і не переноситься мовчки).
- **27.4 (3-тє перенесення справи):** короткий прямий факт без моралі + вибір в 1 клік («5 хв зараз» або перенесення з причиною: `клієнти` / `втома` / `не знаю з чого почати` / `уже не треба`).
- **27.5 (аншлаг у магазині):** важка зміна з клієнтами зараховується як виконаний мінімум; стратегічні задачі не пхаються у вечір без явного ввімкнення посиленого режиму.
- **27.6 (ритм оглядів):** обов’язковий чесний розбір — **раз на тиждень** (плюс алерти лише по гарячих платежах); **вечірній огляд** лишається необов’язковим, але **дає про себе знати спокійною плашкою на головній** у вікні приблизно **18:00–22:00** за локальним часом (межі налаштовуються).
- **27.7 (борги і надлишок):** головний мотиватор на екрані боргів — **«−X днів до свободи» і «−Y ₴ переплати»**; для несподіваного плюсу (напр. +3 000 ₴) — коротка пропозиція поділу (борг / резерв) із ручним підтвердженням.

**Фактичний стан репозиторію (звірено 28.12.2026):** гілка `life-os-m1` на 1 коміт попереду `origin/life-os-m1` — локальний коміт `bf5d197` (`1.6.1 (8)` в `build.gradle.kts`), але `public/downloads/life-os.apk` і `app-release.apk` усе ще **`1.6.0 (7)`** (`SHA-256 F1D8329C...`, 18:16); `/life-app` показує `v1.5.0`; `53/58` файлів у `docs/life-os/` плюс `GPT.MD` і `scripts/life-os/` untracked. `src/types/database.ts` не містить 16 таблиць `life_*`, `loadPlan()` блокує SSR до 4.4 с через Open-Meteo, release-APK підписаний `debug`-ключем, `lint` у release вимкнений, `SESSION` у DataStore не шифрується Keystore (на відміну від `WALLET_JOURNAL`).

**Скіли:** прочитано `life-os-android`, `life-os-finance`, `life-os-qa`, `architecture`, `traceability-audit`, `grill-me`/`grilling` (`~/.codex/skills`). **Одна наступна дія:** технічний зріз стабілізації `1.6.1 (8)` + єдина формула «вільних грошей до найближчих платежів» (за 27.1), потім QA-02/03 на реальному акаунті та телефоні. За потреби власника — продублювати Q&A 27 у `~/.codex/life-os-private` і перебудувати книгу `Build-Reader.ps1`.

## 28.12.2026 · Підготовка 1.6.1 (8)

Власник погодив випуск огляду «Повернутися до справ» і сам перевірить на телефоні. Початковий продакшен dpl_JAB6F4bC7dBv64nZ1ywBaTaPoeHa, APK 1.6.0 (7), GitHub 1386481. Запущено повний Vitest, синтетичний Chrome і Android release з JUnit. Міграцій для цього випуску немає. Далі звірити підпис і версію APK, опублікувати тільки зміни огляду та перевірити основний домен.

## 28.12.2026 · Повернення до справ підключено локально

Веб і Android мають кнопку «Повернутися до справ», актуальну попередню задачу, до двох альтернатив та окремі платежі сьогодні з ручного бюджету. Веб запам’ятовує відкриту задачу в межах вкладки й акаунта, Android — поточної сесії ViewModel. Після втрати цього контексту доступні актуальні альтернативи. Міграцій і деплою немає.

Повний Vitest 1012/1012, Gradle 31/31 і debug APK, ESLint і TypeScript пройшли. Production-збірка Next.js пройшла після повтору без змін конфігурації. Chrome у синтетичному середовищі підтвердив огляд з клавіатури, попередню справу, дві альтернативи й платіж на 320/390/1366 px. Використано Executing Plans, Life OS QA, TDD, Next.js, Playwright, Life OS Android, Compose Foundations і Systematic Debugging.

Відкриті QA-02/03 та фізичний прохід R01–R05. Наступна дія — перевірити огляд і синхронізацію на Android у тестовому акаунті. Для фінансового віджета окремо звірити підтримку екрана блокування.

## 28.12.2026 · Огляд у вебі й Android

1012 Vitest, 31 Android-тест і debug APK пройшли. Перевірено R01 у Chrome на трьох ширинах, R02–R05 на рівні домену. Android зберігає попередню справу в сесії ViewModel; після перезапуску застосунку показує поточні альтернативи до відкриття нової справи. QA на фізичному пристрої відкритий. Перша production-збірка Next.js впала на ERR_INVALID_ARG_TYPE під час компіляції. Запущено повтор із трасуванням. Продакшен лишається на 1.6.0.

## 28.12.2026 · Вебогляд перевірено

Функція `returnOverview` використовує чинне ранжування задач та дату `Europe/Kyiv` або інший пояс профілю. Попередня справа враховується, якщо вона доступна в поточному плані. На вебі зберігається лише ID у межах вкладки й акаунта. Платежі беруться з ручного бюджету на локальну дату. Недоступні дані позначені окремо. Міграцій немає.

159 тестів Life OS, TypeScript і цільовий ESLint пройшли. Синтетичний Chrome підтвердив клавіатуру, посилання, ліміт альтернатив і платіж на 320/390/1366 px. Android-код та JUnit-тести підключені, збірка триває. Далі підтвердити спільну збірку, QA на фізичному телефоні лишається відкритим.

## 28.12.2026 · Виконання першого зрізу

Пройшли 11 синтетичних сценаріїв Chrome 1.6.0. QA-02 між клієнтами і QA-03 на пристрої відкриті. ADB показав порожній список. Домен повернення до справ пройшов 4 тести після очікуваного падіння до реалізації. Додано вебогляд, тривають перевірки. Попередня справа — остання відкрита незавершена задача у поточній вкладці з ключем акаунта. Джерело платежів сьогодні — ручний план бюджету. В історію операцій огляд нічого не записує. Далі — перевірити вебінтерфейс і підключити Android. Скіли Executing Plans, Life OS QA, TDD і Next.js.

## 28.12.2026 · План після 1.6.0 і Q&A 23–26

Додаткова перевірка документації підтвердила всі 28 ID, посилання плану та нові глави приватної книги. Повторено 11 синтетичних перевірок Chrome. ADB знову не показав телефону. Результати внесено до [журналу приймання](../qa/rhythm-acceptance.md).

Випуск 1.6.0 (7) на основному домені, `1386481`. Повторно перевірено підпис і SHA-256 APK, HTTP 200 для входу й інсталятора, HTTP 401 для трьох нових API без сесії. Свіжий запуск Vitest Life OS — 155/155 у 20 файлах. Фізичний Android не з'явився в ADB. Реліз, схема й код цього проходу лишилися чинними.

Переписано [повний план](../Life-OS-Full-Plan.md), додано [сесії приймання](../qa/rhythm-acceptance.md) та [план двох зрізів](../Return-and-Widgets-Plan.md). За Q&A 23–26 власник обрав повернення до справ за кнопкою і короткий огляд з вибором задачі. Черга зберігається для того самого акаунта. Фінансовий віджет має перемикач балансу й прогнозу, окремий дозвіл для екрана блокування та час попередньої підтвердженої суми. Нові сценарії R01–R05 і W01–W05 заплановані.

Встановлено writing-plans і executing-plans з obra/superpowers@522986dabe61efd8bee711a6ffe30df679cf6195. Застосовано skill-installer, writing-plans, grilling, life-os-qa, traceability-audit, handoff. Executing Plans підготовлено для етапу реалізації. Наступна дія — QA-02 і QA-03 на синтетичному акаунті й телефоні. Критерій — один запис із копійками після повтору, збіг балансу та захист черги й даних після виходу.

## 28.12.2026 · «Ритм» у продакшені

Life OS 1.6.0 (7) опубліковано на mobimarket-ua.vercel.app. Гілка origin/life-os-m1 на 138648169a11ae668bc94d7930ca3b56e1a225ab. Vercel dpl_JAB6F4bC7dBv64nZ1ywBaTaPoeHa Ready і основний домен підтверджено. Попередній деплой dpl_2ahikpCaS2HnK9AowLoiTXtH4eSz. Чотири адитивні міграції підтверджено. Сайт видає підписаний APK 1.6.0 (7) з SHA-256 F1D8329C61A9EB58C74C21B17C5DB508DC7F59730B5D5026709BCE31B93E2C88. Вхід і сторінка встановлення повертають 200, три нові маршрути без сесії повертають 401. Пройшли 1008 вебтестів, 29 Android і 11 сценаріїв Chrome. ADB не побачив телефон. Власник перевірить вручну. Наступна дія — приймання на телефоні, зокрема розблокування, віджети та синхронізація черги після повернення мережі. Наявні записи не змінювали.

28.12.2026 · Продакшен. Діючий веб уже містив «Ритм»: зіставлено 813 вихідних файлів, лише кінцевий рядок budget/route відрізнявся. Основний домен відповідає 200 для /life/login і /life-app та 401 для нових API без сесії. Міграції перевірено. Android 1.6.0 (7) зібрано, 29 тестів, сертифікат збігається з 1.5.0 (6), SHA-256 F1D8329C61A9EB58C74C21B17C5DB508DC7F59730B5D5026709BCE31B93E2C88. Коміт 1386481. Надсилання Git і продакшен-деплой нового APK у процесі. Наступна дія — перевірити основний домен, тотожність завантажуваного APK і SHA віддаленої гілки.

28.12.2026 · Власник прямо погодив продакшен. Коміт f8cd7b5 містить код «Ритму». Supabase прод: life_sleep_history 20261228161335, life_budget_plans 20261228161337, life_confirmed_crm_payout 20261228161421, life_project_passport 20261228161423. Підтверджено колонки, таблицю й обидва RPC; authenticated не має права запускати імпорт. Попередній активний Vercel dpl_2ahikpCaS2HnK9AowLoiTXtH4eSz, APK 1.5.0 (6). Новий веб збирається у staged production без домену, Android 1.6.0 (7) на R8. Далі звірити сторонні вихідні файли з діючим продом, перевірити staged build, переключити домен і перевірити APK після підпису.

28.12.2026 · Передача документації. [Повний план одним файлом](../Life-OS-Full-Plan.md) звірено з журналами. Перевірено 10 кроків «Ритму», 22 раунди, унікальні A01–A28. Використано traceability-audit і handoff. Гілка life-os-m1, база 414e438, останній підтверджений реліз 1.5.0 (6). Ця передача не змінює код чи публікацію. Наступна технічна дія — звірити спільну Android-збірку кроку 10 з чергою і блокуванням. Фізичний телефон і синхронізація залишаються відкритими.

28.12.2026 · Перевірка «Ритму». 1008 Vitest, 11 синтетичних сценаріїв Chrome, Next.js build, TypeScript, ESLint та локальні 401 нових API пройшли. Після узгодження швидкої форми з чергою debug APK зібрано, release R8 ще виконується. Власник підключив телефон, але adb devices поки порожній. Для фізичної перевірки ізольовано підготовано com.vvcrm.lifeos.qa та локальний синтетичний сервер; інсталяції не було. Далі після появи дозволеного adb перевірити QA на телефоні без заміни звичайного Life OS.

28.12.2026 · Кроки 1–9 підключені у вебі та Android; звірка виплат поки доступна у вебі. 155/155 тестів Life OS, ESLint серверних змін і всі чотири міграції в PGlite пройшли. Веб і Android фінально збираються. Для кроку 10 QA переносить системне блокування й швидкі дії, Android додає чергу. adb не бачить підключеного телефона. Деплою не було.

28.12.2026 · Кроки 8–9 у роботі. Бюджет прогнозує залишок на змінний період, початково 30 днів. CRM приймає явне підтвердження отримувача. Виплати з 01.01.2027 за Києвом звіряються з обраним рахунком і категорією. PGlite підтвердив межу дати, повтор, зміну й скасування. Паспорт проєкту й попередній розрахунок дня додані на сервері. Повний Vitest до двох тестів адаптивного дня — 1006/1006. Далі інтегрувати форми, повторити перевірки й завершити Android крок 10. Міграції локальні, реальна синхронізація та фізичний Android відкриті.

28.12.2026 · Рішення Віктора. Бюджет лише прогнозує залишок, гроші не блокуються. Виплати CRM враховуємо з 01.01.2027 включно за Києвом, раніші не імпортуємо. Підготовлено локальні міграції історії сну й бюджету. 151 тест до бюджету, далі перевірити API та джерело виплат. Без деплою, фізичний Android відкритий.

28.12.2026 · Ритм. Vitest 1003/1003 до історії сну. Chrome з тестовим сховищем підтвердив повтор витрати після втрати відповіді без дубля. Додано серверну історію сну, далі перевірити сумісність і тести. Телефон і реальна синхронізація відкриті. Без публікації.

## 28.12.2026 · відновлено впровадження

Субагенти відновили роботу після ліміту. Локально підключено CSS для Life OS і тему Compose з Onest. У сервісі фінансів повтор з тим самим ID перевіряє дані операції, конкурентна вставка перечитує результат. Усі 150 тестів Life OS успішні. Наступна перевірка — збереження ID у формі й сценарій на синтетичних даних. Відкриті фізичний Android, реальна синхронізація, горизонт резерву та правила старих виплат CRM. Гілка life-os-m1, основа 414e438, останній підтверджений випуск 1.5.0 (6).

## Контрольна точка 95/5 · ліміт субагентів

Аудит обох клієнтів виконано, субагенти зупинені лімітом. Базові фінансові тести 36/36. Перевірити робоче дерево перед продовженням етапу 1. У FinanceWorkspace потрібен стабільний ID чернетки для повтору операції. Пристроїв ADB немає. Останній підтверджений реліз 1.5.0 (6), life-os-m1, 414e438.

## Початок впровадження «Ритму» · 27.12.2026

Власник доручив послідовно виконувати [десять кроків](06-DELIVERY.md), застосовувати скіли, планування й субагентів. Дозвіл на делегування стосується цього впровадження. Починаємо з основи «Ритму» для вебу й Android, далі спільні компоненти та фінанси. Вибір дизайну зафіксовано нижче. Гілка `life-os-m1`, початковий HEAD `414e438`, останній підтверджений реліз 1.5.0 (6). У дереві є попередні зміни документації й скілів. Розробка й перевірки локальні.

Аудит першого етапу визначив входи `src/app/life/layout.tsx` і `apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/theme/Theme.kt`. Ролі світлої теми й типографіку описано в [дизайн-системі](../design/DESIGN.md). Веб використовує наявний локально встановлений Onest. Android зберігає підтримку системної темної теми. `adb` доступний, список підключених пристроїв порожній. Точний наступний крок — під’єднати рольові значення до обох клієнтів і перевірити контраст, типи та збірку до переходу до компонентів.

## Рішення 22.3 · 27.12.2026 · обрано «Ритм»

Власник обрав **1 · «Ритм»** як основу дизайн-системи «Пульс». [Обраний макет](../design/pulse-rhythm.png) · [студія](../design/pulse-v2.html) · [дизайн-система](../design/DESIGN.md) · [поточний план](06-DELIVERY.md). Чинні принципи — тепла світла основа, насичений підсумок у кольорі сфери, виразні числа й компактні рядки. Точні параметри компонентів перевіряємо під час перенесення у веб та Android.

Приймання вибору зафіксовано в карті рішень і журналі дизайну. Докази попереднього вебмакета збережено. Перевірки фізичного Android, повної доступності й реального сценарію синхронізації відкриті. Гілка `life-os-m1`, HEAD `414e438`, індекс порожній. Останній підтверджений реліз 1.5.0 (6) від 27.12.2026. Цей етап охоплює документацію та приватну книгу.

Перша дія за планом впровадження — описати спільні ролі кольору, тексту, кнопок, полів і станів, прив’язати їх до CSS і Compose та визначити обсяг першого фінансового сценарію. Критерій завершення — спільна карта ролей і сценарій «баланс → витрата → оновлений баланс» з перевірками копійок і помилки на обох клієнтах. Брифінг і головна йдуть після перенесення системи на основні екрани.

## Попередній етап 22.3 · 27.12.2026 · порівняння двох варіантів

Власник попросив перейти до двох варіантів і зафіксувати вибір після порівняння. Зібрано [студію «Пульс»](../design/pulse-v2.html) з «Ритмом» і «Фокусом» на спільних демонстраційних даних. На 390 і 1366 px в обох стилях пройшли витрата з виправленням помилки, перенесення задачі, вибір дня на графіку і збереження стану при перемиканні. Ширини 320–1366 px і решта перевірок описані в [журналі](../qa/design-22.md). Гілка `life-os-m1`, HEAD `414e438`, останній підтверджений реліз 1.5.0 (6) від 27.12.2026.

Обидва варіанти розвивали Б «Пульс». Перевірки цього запису стосуються інтерактивних вебмакетів з демонстраційними даними.

## Продовження 22.3 · 27.12.2026 · розібрано референси 01–03

Контрольна точка після огляду. Звірено запис 52 першоджерела, три оригінали й SHA-256 з приватним маніфестом, специфікацію та першу студію. Повний розбір збережено в локальному QA.md. Вибір Б «Пульс» чинний. Шрифт, кнопки, точна палітра і навігація ще відкриті. Спостереження зі зразків внесено до [дизайн-системи](../design/DESIGN.md) і [журналу](../qa/design-22.md).

Приватну книгу перебудовано. У Chrome перевірено 22 глави, пошук огляду, посилання з першоджерела й три зображення галереї на 390 і 1366 px.

Гілка `life-os-m1`, HEAD `414e438`, індекс порожній під час первинної звірки, у дереві є попередні локальні зміни. Останній підтверджений реліз 1.5.0 (6) від 27.12.2026. Цей етап охоплює документацію та приватну книгу.

Наступна дія — прийняти референс 04, зберегти його оригінал під наступним вільним номером, звірити SHA-256 і додати до приватного маніфесту, галереї та конспекту. Після завершення добірки обговорити оновлену дизайн-мову й перевірити повні сценарії витрати, перенесення задачі та перегляду тижневої динаміки. Брифінг і головна відкладені.

## Передача в новий чат · 27.12.2026 · після 22.3

За запитом власника створено [конституцію Life OS](../../../GPT.MD) і додано вказівку в кореневий AGENTS.md. Локальна приватна копія перехідного промту — NEW-CHAT.md поряд із START-HERE.md. Перевірено гілку life-os-m1, HEAD 414e438, наявні незакомічені зміни. За останньою перевіркою реліз 1.5.0 (6). Під час цієї передачі код застосунку, міграції та прод не змінювали. Використано handoff і traceability-audit.

Наступна дія — прийняти продовження добірки, починаючи з 04. Зберігати оригінали з перевіркою копій і джерел, відокремлювати схвалене від гіпотез. Після завершення добірки перевірити нову ітерацію спільної системи на повсякденних діях. Вибір Б закритий, вигляд і поведінку компонентів ще погоджуємо.

## Початок раунду 22.3 · 27.12.2026 · вибір «Пульсу»

Власник переніс фокус на спільну дизайн-систему. Відкласти брифінг і головну з раунду 21. Найбільша проблема — шаблонність, вигляд шрифтів, кольорів і кнопок. Пряма відповідь 22.2 — стримана основа, кожна сфера зі своїм кольором та характером.

[Інтерактивна студія](../design/index.html) · [Опис напрямів і компонентів](../design/DESIGN.md) · [Перевірки](../qa/design-22.md).

**22.3. Власник обрав Б «Пульс» для доопрацювання.** Перша версія отримала 5/10 за вигляд. Завелика мультяшність, надто прості шрифт і кнопки. Насичені кольори подобаються. Пріоритет — якість взаємодії. Власний характер Life OS ще шукаємо.

Три референси збережено в приватній книзі. Далі зібрати решту прикладів, перевірити типографіку, кнопки та поведінку спільних компонентів на повсякденних діях. Повторне голосування А/Б не потрібне. Студія показує першу ітерацію. Конкретні кольори, знак і розміщення розділів залишаються пропозиціями. Прод 1.5.0 на 414e438 без змін. Для Impeccable вказати IMPECCABLE_CONTEXT_DIR=docs/life-os/design. Кореневі файли стосуються CRM.


## Попередній стан · раунд 21

**Ревізія до раунду 22.** [Карта 20 раундів і нових рішень](../REVIEW.md) · [Правила 95/5, скіли та розробка](../WORKFLOW.md) · [Докази релізу](../qa/2026-12-27-day.md). Попередні плани нижче є історією. Власник обрав роботу вдвох. Нова пряма відповідь 21.1–21.3 змінює напрям після 1.5.0.

Випуск 1.5.0 (6) на [основному домені](https://mobimarket-ua.vercel.app/life), код у life-os-m1 на 414e438. Перевірено публічну сторінку, авторизаційний бар’єр і відповідність завантаженого APK. Приватні записи не редагували. На реальному телефоні й наскрізно з акаунтом не перевірено. Повний паспорт проєкту, офлайн-запис, PIN і системні віджети ще відкриті.

**Наступна дія.** Показати дві порівнювані композиції на однакових даних. Звичайний брифінг на один екран, «До справи». Головна з найбільшою наступною дією, під нею гроші й магазин. Порівняти компактну панораму малого міста з погодженою. Уточнити маршрут кнопки. Новий дизайн ще не в проді. Не відновлювати стару чергу автоматично.


**Аудит 21.** На ПК власника повна книга в .codex/life-os-private/Life-OS.html. Відкрити карту, звідти перейти до конспекту й оригіналу. Перевірено 20 переходів до джерел раундів. Точність трактувань і приймання окремих сценаріїв лишаються відкритими. [Регламент](../WORKFLOW.md).

## Архів попередніх рішень і детальні вимоги
[Зміст](../README.md) · останній checkpoint 20.6 · робоче дерево life-os-m1 на f612bfd, чимало змін поза HEAD.

**Поточний етап 1.5.0** · [діагностика, зміни й наступні дії](../qa/2026-12-27-day.md). Цей запис має пріоритет над попередніми планами.

## Дії в новій сесії
1. Відкрити AGENTS.md у корені. Перед кожним етапом шукати скіли локально й зовні, встановлювати відсутні релевантні, одразу застосовувати й називати. Перед кодом — релевантний гайд з node_modules/next/dist/docs. Перевірити git status, не загубити сторонні правки, не використовувати git add . або reset.
2. Прочитати [продукт](01-PRODUCT.md), [останню UX-специфікацію](05-EXPERIENCE.md) та локальну книгу Q&A за потреби. Не проводити повторне інтерв’ю. Власник хоче конкретних прикладів і прототипів українською, без показової згоди. Ім’я Віктор. Не Віталій.
3. Напрям [макета](../briefing/today-v2.html) схвалено в 13.10. Поточна версія включає міський пейзаж у шапці та вбудованому огляді. Архівний sunrise.html залишено для порівняння. Ранковий сюжет сам собою не затверджує інші екрани.
4. Власник попросив почати розробку і зберігати контекст після кожного етапу. Орієнтир — [ядро 17.6](06-DELIVERY.md). Редагувати цей запис після кожного етапу, вказувати зміни, перевірки, незакриті питання й наступну дію. Розробка не передбачає автоматичного деплою.

## Реєстр важливих змін
| Q&A | Рішення, яке має перевагу | Що відкинули або відклали |
|---|---|---|
| 1–2 | Прозорі алгоритми, ручне перевизначення, глибока CRM | Платні API, локальна LLM, читання банку, ПК й GitHub |
| 3.1 | Одна фактична особиста виплата з CRM створює одне надходження | Прибуток бізнесу як особисті гроші, фільтр по тексту |
| 3.2–3.6 | Резерви, ліміт дня, коректне тіло боргу й відсотки | OCR, обов’язкове введення кожної деталі, ототожнення платежу з тілом |
| 4 | Персоналізація, рівні сфер, інсайти та історія | Загальний XP, скидання прогресу, клік за винагороду |
| 5–6 | Можна змінювати режими. Наступна дія, оцінка часу або таймер із кінцем | Ритуали на кожний рух, таймер як обов’язок, план як факт |
| 7–9 | Легке захоплення, звички, кухня, дім і авто | Архів документів, реєстр усіх речей, ранній детальний спортжурнал |
| 10–12 | Особисті контакти та обіцянки, контекст бізнесу | Спільний доступ до окремого рішення, копія дашборду CRM, Academy зараз |
| 13.1–13.8 | Світло, спокій, контроль, А+Б, коротка історія | Постійна темна тема, довгі вступи, повторна розробка погоди |
| 13.9 | Зберегти пейзаж і нижню навігацію. Додати яскравіші кольори, графіки, магазин, звички, дисципліну, власну розкладку | Перший today.html як остаточний UI |
| 13.10 | Загальний вигляд v2 схвалено. Пейзаж маленького міста, текст задачі на всю ширину | Вода в панорамі та ілюстрація телефонів у задачі OLX |
| 14.1–14.6 | Пріоритети, рух до цілей, доступний час. Редаговане навантаження, прямий адаптивний тон і відновлення | Гонитва за обсягом, автоматичне блокування соцмереж за замовчуванням |
| 15.1–15.7 | Автоплан із кількома сценаріями, врахування роботи з клієнтами, налаштовувані вечори, прозора адаптація | Обов’язковий вибір цілі зранку, постійні відмітки зайнятості, автоматична зайнятість усіх вечорів |
| 16.1–16.7 | Усі сценарії, захищений час на стратегічні цілі, власні шаблони проєктів, контроль навантаження й застою | Не обирати за власника, який проєкт зупинити. Не повторювати 11.6 і 16.7 |
| 17.1–17.6 | Критерії завершення великих проєктів, окремі показники результату, підсумки. Спершу робоче ядро й рання перевірка | Очікування повного набору модулів, ототожнення закритих задач із результатом |
| 18.1–18.7 | Пояснюване й редаговане навантаження, прямий тон за обставинами, добровільні записи голосом і текстом, спогади через рік | Діагнози, оцінювання особистості, окремий PIN чи біометрія для щоденника |
| 19.1–19.7 | Покроковий персональний старт, п’ять способів введення, коригувальна операція, PIN на вході, офлайн-доходи й витрати з синхронізацією, усі віджети й шторка | Не додавати окреме маскування сум у застосунку, автоматичну звірку або повний офлайн-запис інших модулів за цим вибором |
| 20.1–20.6 | Блокування разом із телефоном, відбиток або PIN. Швидке створення, інтерактивні сповіщення, частота за категоріями, команди | Немає ліміту за таймером за замовчуванням. Згода на швидке створення не відкриває читання приватних записів |

## Поточна робота
**Зупинка перед стисканням · 27.12.2026.** Віктор попросив негайно зберегти контекст. Прод — 1.4.0 (5), гілка life-os-m1, основа f612bfd, зміни у робочому дереві. Нових змін застосунку, БД чи деплою після цього запиту не було. «1.5.0» нижче є робочою назвою. [Черга робіт і критерії перевірки](06-DELIVERY.md). Продовжити попередній запит без повторного Q&A.

1. Першою відтворити помилку прогнозу на /life/debts. Приватні скріни й арифметика — останній розділ локального QA.md у ~/.codex/life-os-private. У коді computeDebtStrategy за порожнього мінімуму виділяє лише суму відсотків, сторінка передає нуль додаткового бюджету. Перевірити фактичні налаштування, одиниці ставки й мінімум. Власник підтвердив, що процентний борг тільки Mono. Не змінювати реальні записи за припущенням. Межу 600 місяців не показувати як прогноз строку чи загальної переплати.
2. Перенести [погоджений макет](../briefing/today-v2.html) у застосунок з [логікою брифінгу](05-EXPERIENCE.md). Віктор хоче побачити це в Android. Зберегти паритет вебу.
3. Запит на сьогодні — повністю налаштовувані проєкти, цілі, задачі й мрії. Перевірити наявний код, спланувати зв’язки й пройти повний користувацький сценарій з обох клієнтів. Зберегти поточні задачі й фінансові дані.

**Постійне правило Віктора.** При 95% заповнення контексту або 5% залишку будь-якого ліміту негайно оновити передачу роботи, специфікацію й журнал відповідного етапу. Сигнал власника також є підставою. За відсутності лічильника зберігати після кожного етапу, перед передачею чи відомим стисканням. Записати рішення, зміни, перевірки, блокери, стан релізу та наступну дію.

**27.12.2026 · 1.4.0 (5) на проді.** [Звіт](../qa/2026-12-27-settlement.md) · [правила платежу](02-MONEY.md). Додано пов’язаний платіж і розподіл за ACT/365 з ручною звіркою. Оновлено тему, навігацію, фільтри задач і порожні стани. Міграцію Supabase life_settle_v1 застосовано. Звірка на фізичному Android ще відкрита. Публікація через CLI без git push. Релізні архіви в локальній приватній папці. Перед новим етапом дивись правило 95/5 в AGENTS.md.

### Архів 1.3.0
**27.12.2026 · оновлення 1.3.0 (4) на проді.** [Фінанси, борги й новий головний екран](../qa/2026-12-27-wallet.md). Власник попросив більше видимих сценаріїв після 1.2.0. Замість двох заглушок на Android працюють рахунки, категорії, витрати, доходи і борги. Веб та Android використовують спільний огляд. Не повторювати Q&A. Спочатку врахувати відгук власника й перевірити на реальному телефоні, потім перейти до єдиного платежу. Код релізу з робочої копії, без git push. Використовувати останній приватний архів 130, зберегти сторонні правки.

### Попередній етап
**27.12.2026 · перший робочий сценарій ядра 17.6.** У вебі та Android реалізовано вибір наступної дії на «Сьогодні», показ найближчого блоку, відкриття, завершення й ручну зміну підказки «Я застряг». [Звіт, знімки, тести, APK та обмеження](../qa/2026-12-27-next-action.md). На пряме прохання Віктора оновлено [прод](https://mobimarket-ua.vercel.app/life) і [APK 1.2.0 (3)](https://mobimarket-ua.vercel.app/life-app). Публікація через CLI з ізольованого каталогу, без push. Не перезаписувати цей деплой старою гілкою. На реальному пристрої та в акаунті синхронізацію ще не перевіряли. Рішення до 20.6 збережено. Захист входу й команди Android ще попереду.

**Наступний крок.** Зафіксувати тестом розбіжність у [боргах](02-MONEY.md). Внесок 1 000 грн, у якому 150 грн відсотків і 50 грн комісії, зменшує тіло на 800 грн. Перевірити невідоме історичне розбиття, рух із рахунку та захист від дублювання. Зберегти сторонні зміни M1. Секрети не переносити у файли. Для майбутнього фінансового офлайн-запису узгодити проєктний Android-скіл, чергу, API та тести.

## Скіли за видом роботи
- life-os-finance, life-os-android, life-os-qa з .agents/skills про поточні обмеження. Виявлена суперечність щодо відсотків у фінансовому скілі. Не поширювати її на новий контракт, одночасно оновити код, міграцію, інструкцію та тести при реалізації.
- Для інтерв’ю — grilling, define-goal, constructive-dissent. Для документації — deliver-prd, handoff. Для візуальної частини — impeccable, mobile-android-design, responsive-design, animation-performance, choreograph, animate, playwright.
- Для показників — kpi-dashboard-design, measure-dashboard-requirements, data-storytelling, measure-experiment-design, gamification-fit. Для БД — supabase. Для годинника — healthkit-health-connect тільки концепція дозволів і дедуплікації, приклади в скілі для іншого стека. Для Cooklang — meal-planning та cooklang-editing вимагають відсутній Cook MCP. Жоден із цих скілів не є залежністю APK.

## Формат змін
Зберігати для кожного нового рішення номер, дату, вибір, що замінює, реальний сценарій і перевірку. Не прирівнювати чернетки до прийнятих рішень. Точні цифри та прив’язки до фізичної особи залишати лише в локальній частині.


Контрольна точка 95/5 за повідомленням власника про 4%. Android 1.5.0 (6) зібрано, цільовий ESLint пройдено. Ранок, Плани, умови боргів і нова домашня є у двох клієнтах. Перевірити push life-os-m1, готовність прод і SHA завантаження. Фізичного пристрою немає.

GitHub origin/life-os-m1 підтвердив 414e438. Vitest 1000/1000 (89 файлів), tsc, цільовий ESLint, 22 тести Android, assembleRelease успішні. Перевірено версію APK 1.5.0 (6) і підпис. SHA-256 98328D74CA724BFADE14CE3912DE04DDB1E90F61C454D3C35B3955D00ABB3EE4. Vercel dpl_GHbG3xWYtuF7Jo6rtBESuDemAjmZ прийняв архів. Пізніше підтверджено Ready та основний домен. Особисті записи не змінювали.
