# Life OS M1 — Tasks Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Реалізувати віху M1 «Задачі»: проєкти, задачі, підзадачі, пріоритети, дати, тайм-блоки, повторювані задачі, нагадування в Android, екран «Сьогодні» без фінансових карток, веб + Android, автотести й QA-звіт M1.

**Architecture:** Next.js 16 App Router + Supabase (RLS `user_id = auth.uid()`). Домен і сервіси в `src/lib/life/*`, REST для Android у `src/app/api/life/*`, веб-сторінки й server actions у `src/app/life/**` + `src/components/life/**`. Android `apps/life-os` (Kotlin/Compose/DataStore/HttpURLConnection) читає `/api/life/*` з Bearer-токеном, кешує останні успішні `today`/`bootstrap`/`tasks`, пише лише онлайн, планує локальні нагадування через `AlarmManager` + `BroadcastReceiver` + `BOOT_COMPLETED`.

**Tech Stack:** Next.js 16.2.7, React 19.2.4, TypeScript 5, Supabase JS/SSR, zod 4.4, Vitest 4; Android: Kotlin 2.0.21, Compose BOM 2024.10.01, Material3, Navigation Compose 2.8.4, kotlinx.serialization 1.7.3, DataStore Preferences 1.1.1, HttpURLConnection, JUnit 4.

**Spec:** `docs/superpowers/specs/2026-12-23-life-os-design.md` (§6.2, §7.3, §8, §9, §10, §11, §12, §14). Якщо план і спека розійшлися — правити план/скіл, а не спеку.

## Global Constraints

- Усі `life_*` запити — через Supabase-клієнт користувача (RLS) і додатково з фільтром `user_id`; ownership `project_id`/`parent_task_id` перевіряти явно.
- Авторизація API: `requireLifeApiUser(request)` → `401 UNAUTHENTICATED` / `403 FORBIDDEN_EMAIL`. Веб: `requireLifePageUser()` → редірект на `/life/login`.
- Формат API: успіх `{ "data": ... }`; помилка `{ "error": { "code", "message", "fieldErrors?" } }`, повідомлення українською. Нові коди не вигадувати: `VALIDATION_ERROR` 400, `UNAUTHENTICATED` 401, `FORBIDDEN_EMAIL` 403, `NOT_FOUND` 404, `CONFLICT` 409, `ARCHIVE_REQUIRED` 409, `INTERNAL` 500.
- `today` і межі дня — у `life_settings.timezone` (дефолт `Europe/Kyiv`), єдине джерело — сервер. `timestamptz` зберігається й передається в UTC ISO (`toISOString()`); `date` — `YYYY-MM-DD`.
- Повторення: `recurrence_anchor_date` — перша дата серії; для `monthly`/`yearly` день (і місяць) береться з anchor і затискається до останнього дня цільового місяця. Наступний екземпляр створюється лише при переході `todo → done`, лише якщо серію не зупинено і немає активного (`status='todo'`, `deleted_at is null`) екземпляра тієї ж серії на обчислену дату. «Зупинити повторення» очищає `recurrence_rule` і `recurrence_anchor_date` (вимога check constraint з M0).
- Підзадачі лише 1 рівень; підзадача успадковує `project_id` батька. Батько зі своїм `parent_task_id` або задача, що вже має дітей, не може стати підзадачею.
- Android-кеш — лише читання. Офлайн-запис заборонений: кнопки створення/редагування вимкнені з поясненням. Після успішного запису кеш оновлюється через повторне завантаження.
- Next.js 16: перед написанням коду прочитати релевантні гайди в `node_modules/next/dist/docs/` (async `params`/`searchParams`, route handlers, server actions, `revalidatePath`).
- У репозиторії можуть бути сторонні CRM-зміни. Комітити ТІЛЬКИ Life OS файли точковим `git add -- <paths>` + `git commit --only <paths>`; ніколи `git add -A`/`git add .`. Не чіпати `src/proxy.ts` і CRM-файли.
- Секрети — лише в env / `local.properties`; не комітити `.env*`, пароль власника, токени. У QA-командах пароль передавати через тимчасову env-змінну й одразу видаляти.
- Гілка: створити `life-os-m1` від `life-os-m0` (або від `master`, якщо PR #1 уже змерджено). Не робити force-push і не змінювати base PR без підтвердження користувача.

## M1 Scope (і що НЕ входить)

Входить:
1. Домен: обчислення наступної дати повторення (daily/weekly/monthly/yearly, clamp дня місяця, високосні роки), UTC-межі дня в timezone профілю, конвертація wall-time форм у UTC.
2. Валідація zod для проєктів, задач, фільтрів, PATCH-семантики (включно з очищенням nullable-полів).
3. Сервіси й REST: `/api/life/projects` (+`/[id]`), `/api/life/tasks` (+`/[id]`), оновлений `/api/life/today` (tasks_due, tasks_overdue, tasks_no_date, time_blocks). Генерація наступного екземпляра при `done`, зупинка повторення.
4. Міграція: частковий унікальний індекс на активний екземпляр серії `(user_id, recurrence_series_id, due_date) where deleted_at is null and status='todo' and recurrence_series_id is not null`.
5. Веб: `/life` (Сьогодні: задачі, прострочені, без дати, тайм-блоки; без фінансових карток), `/life/tasks`, `/life/tasks/[id]` — CRUD проєктів/задач/підзадач, повторення, тайм-блоки, нагадування; server actions + inline-помилки + стани завантаження.
6. Android: типи задач/проєктів, API-клієнт, кеш списку задач, Tasks/Task details/Today екрани, створення/редагування/видалення, підзадачі, проєкти, фільтри, тайм-блоки, повторення, нагадування через `AlarmManager` + `BroadcastReceiver` + `BOOT_COMPLETED`, дозвіл `POST_NOTIFICATIONS` (уже запитується), офлайн-банер і блокування запису.
7. Автотести Vitest + JUnit, `npm test`, `npm run build`, `gradlew :app:testDebugUnitTest :app:assembleRelease`, копія APK, version bump (M1: `versionCode=2`, `versionName="1.1.0"`), QA-звіт `docs/life-os/qa/2026-12-26-m1-qa.md`.

Не входить (M2–M5): фінанси, рахунки/категорії/транзакції, борги, регулярні фінансові шаблони (`recurring_due` у `/today` лишається `[]`; фінансові поля `today` — `null`), цілі/майно/net worth, push, офлайн-запис, редагування налаштувань.

## Контракти API M1

Усі роути: `export const dynamic = 'force-dynamic'`; помилки через `errorResponse(error)`; тіло `await request.json().catch(() => ({}))`; `params` у Next 16 — `Promise<{ id: string }>`.

Формат рядків (snake_case, як у БД): `LifeProject`, `LifeTask` повертаються повністю (без приховування nullable-полів — `null` явно).

### Проєкти
- `GET /api/life/projects` → `200 { data: { projects: LifeProject[] } }`. Усі невидалені, включно з архівними; сортування: активні перші, далі `sort_order`, `created_at`.
- `POST /api/life/projects` body `{ id, name, color?, sort_order? }` → `201 { data: { project } }`; повторний POST із тим самим `id` (свій, не видалений) → `200 { project }` (ідемпотентність); чужий/видалений `id` → `409 CONFLICT`.
- `PATCH /api/life/projects/[id]` body `{ name?, color?, sort_order?, archived? }` → `200 { data: { project } }`. `archived: true` → `archived_at = now`, `false` → `null` (час ставить сервер). Не знайдено/видалено → `404 NOT_FOUND`.
- `DELETE /api/life/projects/[id]` → якщо є невидалені задачі з `project_id = id` → `409 ARCHIVE_REQUIRED` «Спочатку архівуйте або перенесіть задачі проєкту»; інакше soft-delete (`deleted_at = now`) → `200 { data: { deleted: true } }`.

### Задачі
- `GET /api/life/tasks?project_id=&status=&from=&to=&parent_task_id=` → `200 { data: { tasks: LifeTask[] } }`. Невидалені; фільтри: `project_id`/`parent_task_id` uuid, `status` з enum, `from`/`to` — `due_date >= from`, `due_date <= to`. Сортування: `status='todo'` перші (у запиті сортуємо в TS після вибірки: todo → done → cancelled), далі `due_date` asc (null останні), `priority` desc, `sort_order`, `created_at`. (Набір задач одного користувача невеликий; сортування в TS детерміноване й простіше за складні `.order`.)
- `POST /api/life/tasks` body `{ id, title, notes?, project_id?, parent_task_id?, priority?, due_date?, remind_at?, scheduled_start?, scheduled_end?, recurrence_rule? }` → `201 { data: { task } }`; ідемпотентний повтор свого невидаленого `id` → `200 { task }`; чужий/видалений → `409 CONFLICT`. `status` на створенні завжди `todo`, `completed_at=null`. `recurrence_rule` non-null вимагає `due_date`, тоді `recurrence_anchor_date=due_date`, `recurrence_series_id=id`. Якщо `parent_task_id` задано — батько існує, не видалений, `parent.parent_task_id is null`; `project_id` примусово = `parent.project_id` (вхідний ігнорується). `project_id` (без батька) має існувати, бути не видаленим і не архівним.
- `GET /api/life/tasks/[id]` → `200 { data: { task, subtasks: LifeTask[] } }`; `subtasks` — невидалені з `parent_task_id=id`, відсортовані за `sort_order`, `created_at`. Не знайдено → `404`.
- `PATCH /api/life/tasks/[id]` body — будь-яка підмножина полів створення + `status` (`todo|done|cancelled`) + `recurrence_rule: rule|null`; порожній об'єкт → `400 VALIDATION_ERROR`. → `200 { data: { task, next_task: LifeTask | null } }`.
  - `status: "done"` (якщо попередній статус не `done`) → `completed_at=now`; `todo`/`cancelled` → `completed_at=null`. Повторний PATCH `done→done` не генерує новий екземпляр.
  - `recurrence_rule: null` → очистити `recurrence_rule` і `recurrence_anchor_date`; `recurrence_series_id` лишити для історії. Якщо задача раніше не мала правила, а PATCH задає правило → нова серія: `recurrence_anchor_date = effective due_date`, `recurrence_series_id = task.id`; якщо правило вже було — anchor не змінюється (навіть якщо змінили `due_date`). Правило non-null вимагає effective `due_date`.
  - Генерація `next_task` лише при `prev.status !== 'done' && next.status === 'done'` і чинному `recurrence_rule` (якщо в тому ж PATCH правило очищено — не генерувати). Дата = `nextTaskDueDate(effective due_date, effective anchor, rule)`. Якщо вже є активний екземпляр (`status='todo'`, `deleted_at is null`) цієї серії на цю дату — `next_task=null` (дубль не створювати). Інакше вставити новий екземпляр: новий UUID, `user_id`, `project_id`, `parent_task_id` (як у батьківського екземпляра), `title`, `notes`, `priority`, `status='todo'`, `due_date=nextDate`, `remind_at=null`, `scheduled_start=null`, `scheduled_end=null`, `recurrence_rule` (та сама), `recurrence_series_id` (якщо був null — `task.id`), `recurrence_anchor_date` (якщо був null — effective anchor), `completed_at=null`, `sort_order`. Гонка `23505` на новому унікальному індексі → перечитати активний екземпляр і повернути `next_task=null`.
  - `parent_task_id` PATCH: `null` → відв'язати (проєкт лишається поточний); задати батька → перевірити батька (не сам, не видалений, без свого батька), перевірити що в задачі немає невидалених дітей (інакше 400 fieldErrors.parent_task_id), `project_id` = `parent.project_id` (навіть якщо в PATCH передано інший). Зміна `project_id` без зміни батька: для підзадачі проєкт завжди дорівнює проєкту батька (або 400, якщо намагаються вказати інший).
  - `project_id`: якщо значення відрізняється від поточного — перевірити активний/неархівний/невидалений; якщо не змінюється (напр., задача в архівному проєкті редагує лише назву) — дозволити.
  - `scheduled_start`/`scheduled_end` перевіряються після merge з поточними: або обидва null, або обидва задані й `end > start`.
- `DELETE /api/life/tasks/[id]` → soft-delete задачі та всіх її невидалених підзадач (`deleted_at = now`) → `200 { data: { deleted: true } }`; не знайдено → `404`.

### Today
- `GET /api/life/today?date=YYYY-MM-DD` → `200 { data: { date, tasks_due, tasks_overdue, tasks_no_date, time_blocks, finance_summary: null, recurring_due: [], debts_upcoming: [], net_worth_summary: null } }`.
  - Базовий набір: невидалені задачі `status='todo'` (включно з підзадачами).
  - `tasks_due`: `due_date = date`; `tasks_overdue`: `due_date < date`; `tasks_no_date`: `due_date is null`. Сортування: `priority desc`, `due_date asc` (null останні), `scheduled_start asc` (null останні), `sort_order`, `created_at`.
  - `time_blocks`: активні задачі з обома `scheduled_start`/`scheduled_end`, що перетинають `[dayStart, dayEnd)` у timezone профілю (`scheduled_start < dayEnd && scheduled_end > dayStart`), сортування `scheduled_start asc`. Задача може бути і в `tasks_due`, і в `time_blocks`.

### Помилки валідації
`VALIDATION_ERROR` 400 з `fieldErrors`; для бізнес-конфліктів задач (некоректний батько/проєкт/повторення) — `400 VALIDATION_ERROR` з `fieldErrors` на відповідне поле. `NOT_FOUND` 404 для відсутніх/видалених/чужих записів (не розкривати існування чужих).

## Доменні алгоритми

### Наступна дата повторення (`src/lib/life/domain/recurrence.ts`)
```ts
export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type RecurrenceRule = { freq: RecurrenceFreq; interval: number };
// date-only операції через UTC-полудень, щоб уникнути DST:
// daily: current + interval днів; weekly: current + 7*interval днів
// monthly: target = (year(current), month(current) + interval); day = clamp(anchorDay, daysInMonth(target))
// yearly: target = (year(current) + interval, month(anchor)); day = clamp(anchorDay, daysInMonth(target))
```
Приклади (обов'язкові тести): anchor `2026-01-31`, due `2026-01-31`, monthly/1 → `2026-02-28`; далі від поточного `2026-02-28` → `2026-03-31`; `2024-01-31` → `2024-02-29` → `2024-03-31`; yearly anchor `2024-02-29` → `2025-02-28` → `2026-02-28`; daily/3, weekly/2; monthly/2 з `2026-01-31` → `2026-03-31`; грудень → січень наступного року.

### Межі дня й wall-time (`src/lib/life/domain/dates.ts`)
Додати браузеро- і серверо-сумісні функції на `Intl.DateTimeFormat` (без зовнішніх бібліотек):
- `zonedDateParts(instant: Date, timeZone: string)` → `{ year, month, day, hour, minute, second }` (числа).
- `timeZoneOffsetMs(instant: Date, timeZone: string)` → різниця місцевого часу й UTC (мс), знайти ітеративно 2 рази (достатньо для DST).
- `zonedDayRangeUtc(timeZone, isoDate)` → `{ startUtc: string; endUtc: string }` — `[00:00 локального дня, 00:00 наступного дня)` в UTC ISO.
- `zonedLocalInputToUtcIso(local: string, timeZone: string)` → `string | null`, де `local` — `YYYY-MM-DDTHH:mm` (значення `<input type="datetime-local">`), тлумачиться як локальний час профілю; невалідне → `null`. Обробляти неіснуючий час переходу на літній час (нормалізувати) і неоднозначний час переходу на зимовий (вибирати перший/зимовий варіант детерміновано; задокументувати в тесті).
- `utcIsoToZonedLocalInput(iso: string, timeZone: string)` → `YYYY-MM-DDTHH:mm` або `''`.
- `formatDateTimeInTimeZone(iso: string, timeZone: string)` → `ДД.ММ.РРРР ГГ:ХХ` для UI.
Тести: Europe/Kyiv зима (UTC+2) і літо (UTC+3), дні переходу (остання неділя березня/жовтня), roundtrip `utcIso → local input → utcIso`, невалідні входи.

## Файлова мапа M1

```
supabase/migrations/20261226000000_life_os_tasks_recurrence_unique.sql
src/lib/life/domain/recurrence.ts
src/lib/life/domain/dates.ts                             (розширити)
src/lib/life/domain/tasks.ts                             (чисті хелпери сортування/групування)
src/lib/life/validation/tasks.ts
src/lib/life/services/projects.ts
src/lib/life/services/tasks.ts
src/lib/life/services/today.ts
src/app/api/life/projects/route.ts
src/app/api/life/projects/[id]/route.ts
src/app/api/life/tasks/route.ts
src/app/api/life/tasks/[id]/route.ts
src/app/api/life/today/route.ts                          (замінити заглушку)
src/lib/__tests__/life-recurrence.test.ts
src/lib/__tests__/life-dates.test.ts                     (розширити)
src/lib/__tests__/life-task-validation.test.ts
src/lib/__tests__/life-task-routes.test.ts
src/app/life/(app)/page.tsx                              (Сьогодні)
src/app/life/(app)/tasks/page.tsx
src/app/life/(app)/tasks/actions.ts
src/app/life/(app)/tasks/[id]/page.tsx
src/components/life/tasks/types.ts                       (спільні UI-типи/лейбли)
src/components/life/tasks/TaskItem.tsx
src/components/life/tasks/QuickAddTaskForm.tsx
src/components/life/tasks/ProjectManager.tsx
src/components/life/tasks/TaskComposer.tsx
src/components/life/tasks/TaskDetailForm.tsx
src/components/life/tasks/SubtaskSection.tsx
apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/LifeModels.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/LifeStorage.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/TaskPayloads.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/network/LifeApiClient.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/LifeViewModel.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/ReminderPlanner.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/ReminderScheduler.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/ReminderReceiver.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/BootReceiver.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/util/DateTimeUtils.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/TodayScreen.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/TasksScreen.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/TaskEditorScreen.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/LifeOsApp.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/MainActivity.kt
apps/life-os/app/src/main/java/com/vvcrm/lifeos/SettingsScreen.kt (за потреби: підказка про нагадування/час)
apps/life-os/app/src/main/AndroidManifest.xml
apps/life-os/app/src/main/res/values/strings.xml
apps/life-os/app/build.gradle.kts                        (versionCode 2, versionName 1.1.0)
apps/life-os/app/src/test/java/com/vvcrm/lifeos/data/LifeModelsTest.kt
apps/life-os/app/src/test/java/com/vvcrm/lifeos/data/TaskPayloadsTest.kt
apps/life-os/app/src/test/java/com/vvcrm/lifeos/reminders/ReminderPlannerTest.kt
apps/life-os/app/src/test/java/com/vvcrm/lifeos/util/DateTimeUtilsTest.kt
public/downloads/life-os.apk                             (release-збірка M1)
.claude/skills/life-os-android/SKILL.md + .agents/skills/life-os-android/SKILL.md (оновити статус нагадувань M1)
docs/life-os/qa/2026-12-26-m1-qa.md
```

---

## Task 1: Міграція унікальності активної серії + домен повторення й дат

**Files:**
- Create: `supabase/migrations/20261226000000_life_os_tasks_recurrence_unique.sql`
- Create: `src/lib/life/domain/recurrence.ts`
- Modify: `src/lib/life/domain/dates.ts`
- Create: `src/lib/__tests__/life-recurrence.test.ts`
- Modify: `src/lib/__tests__/life-dates.test.ts`

- [ ] **Step 1: Створити міграцію.**

```sql
-- M1: один активний екземпляр серії на дату (захист від дублікатів при одночасному done).
create unique index if not exists life_tasks_active_series_due_uniq
  on public.life_tasks (user_id, recurrence_series_id, due_date)
  where deleted_at is null
    and recurrence_series_id is not null
    and status = 'todo';
```

Застосувати до Supabase (проєкт `oihiryfvnsxdchwymbge`; `db push` заблоковано дрейфом історії):
```powershell
npx supabase db query --linked -f supabase/migrations/20261226000000_life_os_tasks_recurrence_unique.sql
npx supabase db query --linked "insert into supabase_migrations.schema_migrations(version, name) values ('20261226000000','life_os_tasks_recurrence_unique') on conflict (version) do nothing;"
```
Перевірити індекс запитом `select indexname from pg_indexes where indexname='life_tasks_active_series_due_uniq';` (через `npx supabase db query --linked "..."`).

- [ ] **Step 2: Написати падаючі тести на повторення.**

`src/lib/__tests__/life-recurrence.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { nextTaskDueDate } from '@/lib/life/domain/recurrence';

describe('nextTaskDueDate', () => {
  it('adds days and weeks with interval', () => {
    expect(nextTaskDueDate('2026-03-01', '2026-03-01', { freq: 'daily', interval: 1 })).toBe('2026-03-02');
    expect(nextTaskDueDate('2026-12-30', '2026-12-30', { freq: 'daily', interval: 3 })).toBe('2027-01-02');
    expect(nextTaskDueDate('2026-03-01', '2026-03-01', { freq: 'weekly', interval: 2 })).toBe('2026-03-15');
  });

  it('clamps monthly to month end and returns to anchor day afterwards', () => {
    expect(nextTaskDueDate('2026-01-31', '2026-01-31', { freq: 'monthly', interval: 1 })).toBe('2026-02-28');
    expect(nextTaskDueDate('2026-02-28', '2026-01-31', { freq: 'monthly', interval: 1 })).toBe('2026-03-31');
    expect(nextTaskDueDate('2024-01-31', '2024-01-31', { freq: 'monthly', interval: 1 })).toBe('2024-02-29');
    expect(nextTaskDueDate('2024-02-29', '2024-01-31', { freq: 'monthly', interval: 1 })).toBe('2024-03-31');
    expect(nextTaskDueDate('2026-12-31', '2026-12-31', { freq: 'monthly', interval: 2 })).toBe('2027-02-28');
  });

  it('handles yearly anchors including Feb 29', () => {
    expect(nextTaskDueDate('2024-02-29', '2024-02-29', { freq: 'yearly', interval: 1 })).toBe('2025-02-28');
    expect(nextTaskDueDate('2025-02-28', '2024-02-29', { freq: 'yearly', interval: 1 })).toBe('2026-02-28');
    expect(nextTaskDueDate('2028-02-29', '2024-02-29', { freq: 'yearly', interval: 4 })).toBe('2032-02-29');
  });
});
```

- [ ] **Step 3: Запустити тест і переконатися, що він падає (немає модуля).**

`npx vitest run src/lib/__tests__/life-recurrence.test.ts`

- [ ] **Step 4: Реалізувати `src/lib/life/domain/recurrence.ts`.**

Експортувати `RecurrenceFreq`, `RecurrenceRule`, `nextTaskDueDate(currentDue: string, anchorDate: string, rule: RecurrenceRule): string`. Реалізувати date-only через `Date.UTC(y, m - 1, d)` + `getUTCDate/getUTCMonth/getUTCFullYear`; `isValidIsoDate` не імпортувати з циклу (уникати циклічних залежностей) або перевіряти локально. `daysInMonth(year, month)` = `new Date(Date.UTC(year, month, 0)).getUTCDate()`. Для monthly/ yearly anchor парсити як `YYYY-MM-DD`; clamp `Math.min(anchorDay, daysInMonth(targetYear, targetMonth))`. Форматувати назад `YYYY-MM-DD` через `padStart`.

- [ ] **Step 5: Написати падаючі тести на межі дня/wall-time.**

Додати в `src/lib/__tests__/life-dates.test.ts`:
```ts
import { formatDateTimeInTimeZone, utcIsoToZonedLocalInput, zonedDayRangeUtc, zonedLocalInputToUtcIso } from '@/lib/life/domain/dates';

describe('life timezone day ranges and wall time', () => {
  it('computes Europe/Kyiv day bounds in winter and summer', () => {
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-12-26')).toEqual({
      startUtc: '2026-12-25T22:00:00.000Z',
      endUtc: '2026-12-26T22:00:00.000Z',
    });
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-07-01')).toEqual({
      startUtc: '2026-06-30T21:00:00.000Z',
      endUtc: '2026-07-01T21:00:00.000Z',
    });
  });

  it('handles DST transition days', () => {
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-03-29')).toEqual({
      startUtc: '2026-03-28T22:00:00.000Z',
      endUtc: '2026-03-29T21:00:00.000Z',
    });
    expect(zonedDayRangeUtc('Europe/Kyiv', '2026-10-25')).toEqual({
      startUtc: '2026-10-24T21:00:00.000Z',
      endUtc: '2026-10-25T22:00:00.000Z',
    });
  });

  it('converts datetime-local input in profile timezone to UTC and back', () => {
    expect(zonedLocalInputToUtcIso('2026-12-26T10:30', 'Europe/Kyiv')).toBe('2026-12-26T08:30:00.000Z');
    expect(zonedLocalInputToUtcIso('2026-07-01T10:30', 'Europe/Kyiv')).toBe('2026-07-01T07:30:00.000Z');
    expect(zonedLocalInputToUtcIso('bad', 'Europe/Kyiv')).toBeNull();
    expect(utcIsoToZonedLocalInput('2026-12-26T08:30:00.000Z', 'Europe/Kyiv')).toBe('2026-12-26T10:30');
    expect(utcIsoToZonedLocalInput('2026-07-01T07:30:00.000Z', 'Europe/Kyiv')).toBe('2026-07-01T10:30');
  });

  it('formats date-time for UI', () => {
    expect(formatDateTimeInTimeZone('2026-12-26T08:30:00.000Z', 'Europe/Kyiv')).toBe('26.12.2026 10:30');
  });
});
```

- [ ] **Step 6: Запустити й реалізувати `src/lib/life/domain/dates.ts`.**

Команда: `npx vitest run src/lib/__tests__/life-dates.test.ts`. Реалізувати через `Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit' })`, `formatToParts`. `timeZoneOffsetMs`: `asUTC = Date.UTC(parts...) - instant.getTime()`, повторити один раз з `new Date(instant.getTime() - offset)` для стабілізації. `zonedDayRangeUtc`: для дати `D` знайти `start = utcFromLocal(Y,M,D,0,0,0, zone)` (ітерація від `Date.UTC(Y,M-1,D)`), `end = utcFromLocal(nextDate, 0,0,0, zone)`; повернути `.toISOString()`. `zonedLocalInputToUtcIso`: regex `^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$`, валідна дата/час, `utcFromLocal` → ISO. `utcIsoToZonedLocalInput`: `new Date(iso)` валідний → parts → `YYYY-MM-DDTHH:mm`. `formatDateTimeInTimeZone`: `dd.mm.yyyy hh:mm` з parts. Усі функції не залежать від `process.env.TZ` і працюють у браузері.

- [ ] **Step 7: Запустити обидва тести й закомітити.**

`npx vitest run src/lib/__tests__/life-recurrence.test.ts src/lib/__tests__/life-dates.test.ts`
Потім точково закомітити лише ці файли:
```powershell
git add -- supabase/migrations/20261226000000_life_os_tasks_recurrence_unique.sql src/lib/life/domain/recurrence.ts src/lib/life/domain/dates.ts src/lib/__tests__/life-recurrence.test.ts src/lib/__tests__/life-dates.test.ts
git commit --only -m "feat(life-os): add task recurrence domain and day-range helpers" -- supabase/migrations/20261226000000_life_os_tasks_recurrence_unique.sql src/lib/life/domain/recurrence.ts src/lib/life/domain/dates.ts src/lib/__tests__/life-recurrence.test.ts src/lib/__tests__/life-dates.test.ts
```

---

## Task 2: Валідація задач і проєктів

**Files:**
- Create: `src/lib/life/validation/tasks.ts`
- Create: `src/lib/__tests__/life-task-validation.test.ts`

- [ ] **Step 1: Написати падаючі тести валідації.**

Покрити:
- `projectCreateSchema`: валідний `{id: uuid, name: '  Дім  '}` → `name` trimmed; відсутній/невалідний `id`, порожня/довша за 200 назва → fail; `color` nullable/optional; `sort_order` int.
- `projectUpdateSchema`: `{name}` ok; `{archived: true}` ok; порожній `{}` fail; невідомі поля відхиляються? (zod object за замовчуванням strip — ок, головне порожній fail).
- `taskCreateSchema`: мінімальний `{id, title}` ok, дефолти не потрібні (сервер сам ставить `priority=0`); `title` trim 1..500; `priority` лише 0..3; `due_date` строгий `YYYY-MM-DD`; `remind_at`/`scheduled_start`/`scheduled_end` — ISO datetime з offset/`Z`; `recurrence_rule` `{freq, interval 1..99}` або `null`; `scheduled_start` без `scheduled_end` → fail; `scheduled_end <= scheduled_start` → fail; `recurrence_rule` без `due_date` → fail (`.superRefine` на create).
- `taskUpdateSchema`: будь-яка підмножина, включно з `recurrence_rule: null`, `due_date: null`, `scheduled_start: null, scheduled_end: null`; порожній `{}` fail; `recurrence_rule: null` без due_date ok; `recurrence_rule: {…}` без `due_date` у PATCH дозволено (сервіс перевірить effective due_date), тому валідація часу в PATCH перевіряє лише коли обидва поля присутні в патчі; невідомі ключі strip; `status` enum.
- `taskQuerySchema`: `from`/`to` дати; `status`; uuid-фільтри; невалідні → fail.

- [ ] **Step 2: Запустити тест (падає).**

`npx vitest run src/lib/__tests__/life-task-validation.test.ts`

- [ ] **Step 3: Реалізувати `src/lib/life/validation/tasks.ts`.**

Використати `zod` 4.4.3 (`z.iso.datetime({ offset: true })` уже перевірено працює; `z.string().uuid()` теж). Експортувати:
```ts
export const taskStatusSchema = z.enum(['todo', 'done', 'cancelled']);
export const recurrenceRuleSchema = z.object({
  freq: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(99),
}).strict();
const isoDateTime = z.string().refine((v) => !Number.isNaN(Date.parse(v)) && /T/.test(v), 'Некоректна дата й час');
export const taskCreateSchema = ...
export const taskUpdateSchema = ...
export const taskQuerySchema = ...
export const projectCreateSchema = ...
export const projectUpdateSchema = ...
```
Повідомлення українською. `taskUpdateSchema` — `z.object({...}).partial().refine(v => Object.keys(v).length > 0, 'Немає змін')`. Для `taskCreateSchema`/`taskUpdateSchema` не додавати `recurrence_anchor_date`, `recurrence_series_id`, `completed_at` у вхідні схеми.

- [ ] **Step 4: Тест зелений, закомітити.**

`npx vitest run src/lib/__tests__/life-task-validation.test.ts`
```powershell
git add -- src/lib/life/validation/tasks.ts src/lib/__tests__/life-task-validation.test.ts
git commit --only -m "feat(life-os): validate task and project payloads" -- src/lib/life/validation/tasks.ts src/lib/__tests__/life-task-validation.test.ts
```

---

## Task 3: Сервіси проєктів і задач (Supabase)

**Files:**
- Create: `src/lib/life/services/projects.ts`
- Create: `src/lib/life/services/tasks.ts`
- Create: `src/lib/life/domain/tasks.ts`
- Create: `src/lib/life/services/today.ts`

Перед кодом прочитати `node_modules/next/dist/docs/` щодо route handlers (async params) і Supabase-патернів із M0 (`src/lib/life/services/settings.ts`, `src/app/api/life/bootstrap/route.ts`).

- [ ] **Step 1: Створити типи й чисті хелпери в `src/lib/life/domain/tasks.ts`.**

```ts
export type LifeTaskStatus = 'todo' | 'done' | 'cancelled';
export type LifeTaskRow = {
  id: string; user_id: string; project_id: string | null; parent_task_id: string | null;
  title: string; notes: string | null; status: LifeTaskStatus; priority: number;
  due_date: string | null; remind_at: string | null;
  scheduled_start: string | null; scheduled_end: string | null;
  recurrence_rule: import('./recurrence').RecurrenceRule | null;
  recurrence_series_id: string | null; recurrence_anchor_date: string | null;
  completed_at: string | null; sort_order: number;
  created_at: string; updated_at: string; deleted_at: string | null;
};
export type LifeProjectRow = { id: string; user_id: string; name: string; color: string | null; sort_order: number; archived_at: string | null; created_at: string; updated_at: string; deleted_at: string | null };
export const TASK_COLUMNS = 'id, user_id, project_id, parent_task_id, title, notes, status, priority, due_date, remind_at, scheduled_start, scheduled_end, recurrence_rule, recurrence_series_id, recurrence_anchor_date, completed_at, sort_order, created_at, updated_at, deleted_at';
export const PROJECT_COLUMNS = 'id, user_id, name, color, sort_order, archived_at, created_at, updated_at, deleted_at';
export function sortTasksForList<T extends Pick<LifeTaskRow, 'status'|'due_date'|'priority'|'sort_order'|'created_at'>>(tasks: T[]): T[] { ... }
export function groupTodayTasks(tasks: LifeTaskRow[], date: string): { tasks_due: LifeTaskRow[]; tasks_overdue: LifeTaskRow[]; tasks_no_date: LifeTaskRow[] } { ... }
```
`sortTasksForList`: статус todo(0) → done(1) → cancelled(2), далі `due_date` asc (null останні), `priority` desc, `sort_order` asc, `created_at` asc. `groupTodayTasks`: фільтр `status==='todo'`, розкласти за `due_date` (`<date`, `=date`, `null`) і відсортувати за `priority desc`, `due_date asc` null last, `scheduled_start asc` null last, `sort_order`, `created_at`. Додати юніт-тести сортування/групування у `life-task-validation.test.ts` або окремий `life-task-domain.test.ts` (створити, якщо простіше).

- [ ] **Step 2: Реалізувати `src/lib/life/services/projects.ts`.**

```ts
export async function listProjects(supabase: LifeSupabase, userId: string): Promise<LifeProjectRow[]>
export async function createProject(supabase: LifeSupabase, userId: string, input: ProjectCreateInput): Promise<{ project: LifeProjectRow; created: boolean }>
export async function updateProject(supabase: LifeSupabase, userId: string, id: string, input: ProjectUpdateInput): Promise<LifeProjectRow>
export async function deleteProject(supabase: LifeSupabase, userId: string, id: string): Promise<void>
```
Деталі:
- `listProjects`: select `PROJECT_COLUMNS`, `eq('user_id', userId)`, `is('deleted_at', null)`, сортування в TS: `archived_at === null ? 0 : 1`, `sort_order`, `created_at`.
- `createProject`: якщо `id` уже існує: select за `id` + `user_id`; якщо не видалений — повернути `{project, created:false}`; інакше `LifeApiError('CONFLICT', 'Проєкт з таким ідентифікатором уже існує', 409)`. Вставка: `id`, `user_id`, `name`, `color ?? null`, `sort_order ?? 0`, `created_at: now`, `updated_at: now`; `23505` → перевірити чи це власний повтор (race) і повернути існуючий, інакше `CONFLICT`.
- `updateProject`: select існуючого (`id`, `user_id`, `deleted_at is null`), немає → `NOT_FOUND` 404. Побудувати patch лише з переданих полів; `archived === true` → `archived_at = now` (якщо вже архівний — не змінювати timestamp? простіше: якщо вже архівний, лишити поточний; якщо false → null). `now = new Date().toISOString()`. Повернути оновлений рядок через `.select(PROJECT_COLUMNS).single()`.
- `deleteProject`: знайти проєкт (404). Перевірити `life_tasks` count `project_id=id`, `user_id`, `deleted_at is null` (`.select('id', { count: 'exact', head: true })`); count > 0 → `LifeApiError('ARCHIVE_REQUIRED', 'Спочатку архівуйте або перенесіть задачі проєкту', 409)`. Інакше update `deleted_at=now`, `updated_at=now`.

- [ ] **Step 3: Реалізувати `src/lib/life/services/tasks.ts`.**

Експорти:
```ts
export async function listTasks(supabase, userId, filters): Promise<LifeTaskRow[]>
export async function getTaskDetail(supabase, userId, id): Promise<{ task: LifeTaskRow; subtasks: LifeTaskRow[] }>
export async function createTask(supabase, userId, input): Promise<{ task: LifeTaskRow; created: boolean }>
export async function updateTask(supabase, userId, id, input): Promise<{ task: LifeTaskRow; next_task: LifeTaskRow | null }>
export async function deleteTask(supabase, userId, id): Promise<void>
```
Допоміжні приватні функції: `getOwnedTask` (select за id+user+deleted null → 404), `assertActiveProject(supabase, userId, projectId)` (select `life_projects` id+user+deleted null+archived_at null → інакше `LifeApiError('VALIDATION_ERROR', 'Проєкт недоступний', 400, { project_id: 'Проєкт не знайдено або архівовано' })`), `assertValidParent(supabase, userId, parentId, selfId?)` (не self, select батька з user+deleted null, `parent_task_id must be null`), `assertTimeBlock(start, end)`.
- `listTasks`: select `TASK_COLUMNS` з `user_id`, `deleted_at is null`; застосувати фільтри (uuid/status/from/to/parent_id); якщо `parent_task_id` не передано — повертати ВСІ задачі (включно з підзадачами), щоб UI міг будувати дерево/фільтрувати; сортувати `sortTasksForList`.
- `getTaskDetail`: `getOwnedTask`; subtasks select `parent_task_id=id`, `deleted_at is null`, `order('sort_order')`, `.order('created_at')`.
- `createTask(input)`:
  - idempotency: select за `id` + `user_id`. Знайдено не видалений → `{ task, created: false }`; знайдено видалений → `CONFLICT` 409.
  - `let projectId = input.project_id ?? null`; якщо `input.parent_task_id`: `parent = assertValidParent`; `projectId = parent.project_id` (успадкування, навіть null). Інакше якщо `projectId` — `assertActiveProject`.
  - recurrence: `const rule = input.recurrence_rule ?? null`; якщо `rule && !input.due_date` → `LifeApiError('VALIDATION_ERROR', 'Для повторення потрібна дата виконання', 400, { due_date: 'Вкажіть дату для повторюваної задачі' })`. `anchor = rule ? input.due_date : null`; `seriesId = rule ? input.id : null`.
  - time block: якщо один із `scheduled_start`/`scheduled_end` заданий без іншого → 400 fieldErrors; якщо обидва — перевірити `new Date(end) > new Date(start)`.
  - insert рядок з усіма полями БД (nullable явно `null`), `status:'todo'`, `completed_at:null`, `priority: input.priority ?? 0`, `sort_order: input.sort_order ?? 0` (у схемі створення `sort_order` не обов'язковий; можна додати опційно 0), timestamps `now`. `.select(TASK_COLUMNS).single()`. `23505`: у гонці перечитати власний рядок id+user+deleted null → повернути `{task, created:false}`, інакше `CONFLICT`.
- `updateTask(id, input)`:
  - `existing = getOwnedTask`. Немає → 404.
  - Побудувати `patch` лише з переданих полів (`Object.prototype.hasOwnProperty`/`'field' in input`), не додавати `undefined`.
  - Робота з `parent_task_id`: якщо поле є:
    - `null`: `patch.parent_task_id = null`; якщо одночасно передано `project_id` — перевірити його як звичайний проєкт; інакше лишити поточний `project_id`.
    - новий uuid: якщо дорівнює `id` → 400; перевірити батька `assertValidParent`; перевірити що в задачі немає невидалених дітей (count `parent_task_id=id`, `deleted_at is null`, `id != id`? достатньо count > 0 → 400 `parent_task_id` «Не можна зробити підзадачею задачу з підзадачами»); встановити `patch.parent_task_id = parent.id`, `patch.project_id = parent.project_id`.
    - якщо батько не змінюється, але задача вже підзадача (`existing.parent_task_id`), і в patch передано `project_id`, відмінний від `existing.project_id` → 400 fieldErrors.project_id «Підзадача успадковує проєкт батька».
    - якщо `project_id` передано і не перезаписується батьком: якщо `project_id !== existing.project_id`, і не null → `assertActiveProject`; якщо null — дозволити (відв'язати від проєкту, тільки якщо не підзадача).
  - `title/notes/priority/remind_at/due_date` — просто в patch.
  - Валідація time block на merge: `start = 'scheduled_start' in input ? input.scheduled_start : existing.scheduled_start`, аналогічно end; якщо `(start===null)!==(end===null)` → 400; якщо обидва non-null і `new Date(end) <= new Date(start)` → 400. У patch записати start/end, якщо відповідне поле є в input.
  - Recurrence:
    - effective due: `const due = 'due_date' in input ? input.due_date : existing.due_date`.
    - якщо `'recurrence_rule' in input`:
      - `input.recurrence_rule === null` → `patch.recurrence_rule = null; patch.recurrence_anchor_date = null;` (series_id не чіпати).
      - non-null: якщо `!due` → 400 fieldErrors.due_date. Якщо `existing.recurrence_rule` non-null → лишити `anchor = existing.recurrence_anchor_date ?? due`, `series = existing.recurrence_series_id ?? existing.id`; якщо раніше правила не було (або воно було null) → нова серія: `anchor = due`, `series = existing.id`, `patch.recurrence_anchor_date = anchor`, `patch.recurrence_series_id = series`, `patch.recurrence_rule = input.recurrence_rule`. Для вже повторюваної — `patch.recurrence_rule` оновити, anchor/series не змінювати (якщо були null — заповнити fallback).
    - якщо `recurrence_rule` не передано, але передано `due_date` — anchor/rule не чіпати (якщо правило вже є, anchor лишається першим днем серії; якщо due_date став null, а правило лишилось — 400 fieldErrors.due_date «Приберіть повторення перед очищенням дати»).
  - Status: `prev = existing.status`; `nextStatus = input.status ?? existing.status`. Якщо `input.status === 'done'`: якщо `existing.status !== 'done'` → `patch.completed_at = now`; якщо вже done — не змінювати `completed_at` (якщо null — поставити now). Якщо `nextStatus` in `todo|cancelled` → `patch.completed_at = null`. `patch.status = nextStatus` (якщо передано status; можна завжди).
  - `updated_at = now`.
  - Update `.eq('id', id).eq('user_id', userId).select(TASK_COLUMNS).single()` → `updated`.
  - Генерація next: `shouldGenerate = prev !== 'done' && nextStatus === 'done'`; чинне правило після патчу: `effectiveRule = 'recurrence_rule' in input ? input.recurrence_rule : existing.recurrence_rule`; `effectiveDue = updated.due_date`; `effectiveAnchor = updated.recurrence_anchor_date`; `effectiveSeries = updated.recurrence_series_id ?? updated.id`. Якщо `shouldGenerate && effectiveRule && effectiveDue && effectiveAnchor`:
    - `nextDue = nextTaskDueDate(effectiveDue, effectiveAnchor, effectiveRule)`.
    - Перевірити активний дубль: select id з `life_tasks` `user_id`, `recurrence_series_id = effectiveSeries`, `due_date = nextDue`, `status='todo'`, `deleted_at is null` → якщо є, `next_task = null`.
    - Інакше insert copy (див. контракт: title, notes, priority, project_id, parent_task_id, sort_order; status todo; due_date nextDue; null для remind/scheduled/completed; rule/anchor/series; новий `crypto.randomUUID()`; timestamps now) `.select(TASK_COLUMNS).single()`. Якщо `insertError?.code === '23505'` → `next_task = null`; інші помилки → throw.
  - Повернути `{ task: updated, next_task }`.
- `deleteTask`: `getOwnedTask` (404); `now`; update `life_tasks` set `deleted_at=now, updated_at=now` where `user_id=userId` and (`id=id` or `parent_task_id=id`) and `deleted_at is null`. (RLS + user_id). Повернути.

- [ ] **Step 4: Реалізувати `src/lib/life/services/today.ts`.**

```ts
export async function getTodayData(supabase: LifeSupabase, userId: string, timeZone: string, date: string)
```
- `const { startUtc, endUtc } = zonedDayRangeUtc(timeZone, date)`.
- Два запити паралельно: (1) всі невидалені `status='todo'` задачі (`select(TASK_COLUMNS)`, `user_id`, `deleted_at is null`, `status='todo'`); (2) задачі для тайм-блоків: `user_id`, `deleted_at is null`, `status='todo'`, `scheduled_start is not null`, `scheduled_end is not null`, `scheduled_start < endUtc`, `scheduled_end > startUtc`, order `scheduled_start asc`. Або один запит усіх todo і фільтрувати time_blocks у TS (`scheduled_start < endUtc && scheduled_end > startUtc`) — простіше й менше round-trips; так і зробити (один запит). Перевірити error.
- `groupTodayTasks(tasks, date)` → due/overdue/no_date; `time_blocks = tasks.filter(has both && new Date(start) < new Date(endUtc) && new Date(end) > new Date(startUtc)).sort(by scheduled_start asc)`. Повернути `{ date, tasks_due, tasks_overdue, tasks_no_date, time_blocks, finance_summary: null, recurring_due: [], debts_upcoming: [], net_worth_summary: null }`.

- [ ] **Step 5: TypeScript-перевірка.**

`npx tsc --noEmit` (якщо проєкт має окремий скрипт — `npm run build` пізніше; для швидкості допустимо `npx tsc --noEmit`).

- [ ] **Step 6: Закомітити.**

```powershell
git add -- src/lib/life/domain/tasks.ts src/lib/life/services/projects.ts src/lib/life/services/tasks.ts src/lib/life/services/today.ts
git commit --only -m "feat(life-os): add task, project and today services" -- src/lib/life/domain/tasks.ts src/lib/life/services/projects.ts src/lib/life/services/tasks.ts src/lib/life/services/today.ts
```
(Якщо додано `src/lib/__tests__/life-task-domain.test.ts` — включити його в обидві команди.)

---

## Task 4: REST-роути M1 і тести роутів

**Files:**
- Create: `src/app/api/life/projects/route.ts`
- Create: `src/app/api/life/projects/[id]/route.ts`
- Create: `src/app/api/life/tasks/route.ts`
- Create: `src/app/api/life/tasks/[id]/route.ts`
- Modify: `src/app/api/life/today/route.ts`
- Create: `src/lib/__tests__/life-task-routes.test.ts`

- [ ] **Step 1: Прочитати Next.js docs щодо Route Handlers у `node_modules/next/dist/docs/` (async params).**

- [ ] **Step 2: Написати падаючі тести роутів із моками.**

`src/lib/__tests__/life-task-routes.test.ts`: `vi.mock('@/lib/life/auth', ...)` повертає `{ user: { id: 'u1' }, supabase: {} }`; `vi.mock('@/lib/life/services/tasks', ...)`, `projects`, `today`, `settings`; імпортувати route handlers. Мінімум тести:
- `GET /api/life/tasks` без токена (не мокаючи auth у окремому describe або через `vi.mocked(requireLifeApiUser).mockRejectedValueOnce(new LifeApiError('UNAUTHENTICATED','Потрібна авторизація',401))`) → 401 `UNAUTHENTICATED`.
- `POST /api/life/tasks` з невалідним тілом → 400 `VALIDATION_ERROR`, `fieldErrors.title`.
- `POST /api/life/tasks` валідний → 201 і `{ data: { task } }`; сервіс повернув `created:false` → 200.
- `GET /api/life/tasks/[id]` сервіс кинув `LifeApiError('NOT_FOUND', ..., 404)` → 404.
- `PATCH /api/life/tasks/[id]` → 200 `{ data: { task, next_task } }` (перевірити, що `next_task` присутній).
- `DELETE /api/life/tasks/[id]` → 200 `{ data: { deleted: true } }`.
- `POST /api/life/projects` → 201/200; `DELETE /api/life/projects/[id]` при `ARCHIVE_REQUIRED` → 409 з кодом.
- `GET /api/life/today?date=2026-12-26` → 200 і виклик `getTodayData` з timezone зі settings.
- Невалідний uuid у `[id]` → 400 (zod uuid-перевірка в роуті або сервісі; додати `idSchema = z.string().uuid()` у `validation/tasks.ts` або локально).

- [ ] **Step 3: Запустити — падає (немає роутів).**

`npx vitest run src/lib/__tests__/life-task-routes.test.ts`

- [ ] **Step 4: Реалізувати роути.**

Шаблон (усі роути):
```ts
import { errorResponse, LifeApiError, ok } from '@/lib/life/api/response';
import { requireLifeApiUser } from '@/lib/life/auth';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { supabase, user } = await requireLifeApiUser(request);
    // ...
    return ok({ tasks });
  } catch (error) {
    return errorResponse(error);
  }
}
```
- `projects/route.ts`: `GET` → `listProjects`; `POST` → `projectCreateSchema.parse(await request.json().catch(() => ({})))`, `createProject`, `ok({ project }, created ? 201 : 200)`.
- `projects/[id]/route.ts`: `export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) { const { id } = await context.params; ... }`; валідувати id uuid (`LifeApiError('VALIDATION_ERROR', 'Некоректний ідентифікатор', 400)` або zod `idSchema`); `projectUpdateSchema.parse(body)`; `updateProject`; `DELETE` → `deleteProject`, `ok({ deleted: true })`.
- `tasks/route.ts`: `GET`: `const url = new URL(request.url); const query = taskQuerySchema.parse({ project_id: url.searchParams.get('project_id') || undefined, status: ... || undefined, from: ... || undefined, to: ... || undefined, parent_task_id: ... || undefined });` → `listTasks`; `POST`: `taskCreateSchema.parse` → `createTask` → 201/200.
- `tasks/[id]/route.ts`: `GET` → `getTaskDetail` `ok({ task, subtasks })`; `PATCH` → `taskUpdateSchema.parse` → `updateTask` `ok({ task, next_task })`; `DELETE` → `deleteTask` `ok({ deleted: true })`.
- `today/route.ts`: замінити заглушку: `requireLifeApiUser`, `todayQuerySchema.parse`, `getOrCreateSettings(supabase, user.id)`, `const date = query.date ?? dateInTimeZone(settings.timezone)`, `const data = await getTodayData(supabase, user.id, settings.timezone, date)`, `return ok(data)`. Прибрати старі заглушки.
- У `validation/tasks.ts` додати `export const idSchema = z.string().uuid('Некоректний ідентифікатор');` і використовувати для `params.id` (parse у try → `VALIDATION_ERROR` 400).

- [ ] **Step 5: Тести зелені, перевірити tsc і закомітити.**

`npx vitest run src/lib/__tests__/life-task-routes.test.ts`
```powershell
git add -- src/app/api/life/projects/route.ts "src/app/api/life/projects/[id]/route.ts" src/app/api/life/tasks/route.ts "src/app/api/life/tasks/[id]/route.ts" src/app/api/life/today/route.ts src/lib/life/validation/tasks.ts src/lib/__tests__/life-task-routes.test.ts
git commit --only -m "feat(life-os): add tasks, projects and today API routes" -- src/app/api/life/projects/route.ts "src/app/api/life/projects/[id]/route.ts" src/app/api/life/tasks/route.ts "src/app/api/life/tasks/[id]/route.ts" src/app/api/life/today/route.ts src/lib/life/validation/tasks.ts src/lib/__tests__/life-task-routes.test.ts
```

---

## Task 5: Веб — «Сьогодні» та список задач/проєктів

**Files:**
- Modify: `src/app/life/(app)/page.tsx`
- Modify: `src/app/life/(app)/tasks/page.tsx`
- Create: `src/app/life/(app)/tasks/actions.ts`
- Create: `src/components/life/tasks/types.ts`
- Create: `src/components/life/tasks/TaskItem.tsx`
- Create: `src/components/life/tasks/QuickAddTaskForm.tsx`
- Create: `src/components/life/tasks/ProjectManager.tsx`
- Create: `src/components/life/tasks/TaskComposer.tsx`

- [ ] **Step 1: Прочитати Next.js 16 docs щодо Server Actions, `useActionState`, `revalidatePath`, async `searchParams`.**

- [ ] **Step 2: Створити `src/components/life/tasks/types.ts`.**

Експортувати українські лейбли та серіалізований тип форми:
```ts
import type { LifeProjectRow } from '@/lib/life/domain/tasks';
import type { LifeTaskRow } from '@/lib/life/domain/tasks';
export type ActionResult = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; taskId?: string };
export const PRIORITY_LABELS: Record<number, string> = { 0: 'Немає', 1: 'Низький', 2: 'Середній', 3: 'Високий' };
export const STATUS_LABELS = { todo: 'Активна', done: 'Виконана', cancelled: 'Скасована' } as const;
export const RECURRENCE_LABELS = { daily: 'Щодня', weekly: 'Щотижня', monthly: 'Щомісяця', yearly: 'Щороку' } as const;
export const RECURRENCE_FREQS = ['daily', 'weekly', 'monthly', 'yearly'] as const;
export function formatDueDate(date: string | null): string { ... } // 'Без дати' / '2026-12-26'
export type ProjectWithActive = LifeProjectRow;
```
(Не імпортувати server-only модулі в клієнтські компоненти; `domain/tasks.ts` має лишатися pure TS без `next/headers`.)

- [ ] **Step 3: Створити server actions `src/app/life/(app)/tasks/actions.ts`.**

`'use server';` Усі дії: `requireLifePageUser()` → `{ user, supabase }`; парсити `FormData`; викликати сервіс; `revalidatePath('/life')`, `revalidatePath('/life/tasks')`, за потреби `revalidatePath(`/life/tasks/${id}`)`; ловити `LifeApiError`/`ZodError` → `{ error, fieldErrors }` (для Zod використати `zodFieldErrors`); не кидати сирі помилки в UI. Експортувати:
```ts
export async function createTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
export async function createQuickTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
export async function updateTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
export async function setTaskStatusAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
export async function deleteTaskAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
export async function createProjectAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
export async function updateProjectAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
export async function deleteProjectAction(_prev: ActionResult, formData: FormData): Promise<ActionResult>
```
Парсинг полів:
- Задача: `id`, `title`, `notes`, `project_id` (порожнє → null), `parent_task_id` (порожнє → null), `priority` (Number), `due_date` (порожнє → null), `remind_at` (значення `datetime-local` → `zonedLocalInputToUtcIso(value, timezone)`; порожнє → null; невалідне → fieldErrors.remind_at), `scheduled_start`/`scheduled_end` аналогічно. `recurrence_freq` (`''` → null) + `recurrence_interval` → `recurrence_rule`; для `updateTaskAction` завжди передавати `recurrence_rule` (null, якщо freq порожній) — це і є зупинка повторення. Для `createTaskAction` — `recurrence_rule` лише якщо freq задано (інакше null). `timezone` отримати з `getOrCreateSettings(supabase, user.id)`.
- `createQuickTaskAction`: `{ id, title }` (з Today; due_date за замовчуванням `today`? Швидке створення на «Сьогодні»: якщо due_date порожній — передати `today` (з settings) щоб задача з'явилася в «На сьогодні»; або лишити без дати? Краще: quick add на Today ставить `due_date = today`, на Tasks — без дати. Реалізувати окремо: `createQuickTaskAction` ставить `today` з `dateInTimeZone(settings.timezone)`).
- Проєкт: `id`, `name`, `color` (порожнє → null), `sort_order` (Number ?? 0); `updateProjectAction`: `id`, `name`, `archived` (`'true'` → true, `'false'` → false, відсутнє — omit). `deleteProjectAction`: `id`.
- `setTaskStatusAction`: `id`, `status`; викликає `updateTask(supabase, user.id, id, { status })`; повертає `{ ok: true }` (next_task не потрібен UI).
- `deleteTaskAction`: `id`, `deleteTask`.

- [ ] **Step 4: Реалізувати `TaskItem.tsx` (клієнтський компонент).**

Показує задачу: чекбокс/кнопку виконання (для `todo`: action `setTaskStatusAction` з `status=done`; для `done`: `status=todo`), назву-лінк `/life/tasks/${task.id}`, бейджі пріоритету/проєкту/дати/повторення/тайм-блоку, статус. Використовувати `useActionState` з формою навколо кнопки; `pending` блокує кнопку (`aria-busy`, disabled). Опційно `compact` для Today. Не дублювати стилі — узгодити з палітрою M0 (`#1338BE`, `#DDE4F0`, `#475569`, `#64748B`, rounded-xl/2xl).

- [ ] **Step 5: Реалізувати `QuickAddTaskForm.tsx`.**

Клієнтський: прихований `id` (генерується `useState(() => crypto.randomUUID())` на монтуванні; після `state.ok` — новий UUID через `useEffect`/key і очищення поля), поле `title` (required, maxLength 500), кнопка «Додати» з `pending` → «Додаємо…». Inline помилка `state.error`/`fieldErrors.title`. Використовує `createQuickTaskAction`.

- [ ] **Step 6: Реалізувати `ProjectManager.tsx`.**

Клієнтський: список проєктів (активні + архівні з бейджем «Архів»), форма створення (`id` UUID, `name`, `color` опційно input type=color/text), кнопки «Архівувати»/«Відновити» (форма `updateProjectAction` з `archived=true/false`), «Видалити» з `window.confirm('Видалити проєкт?')` (`deleteProjectAction`). Inline помилки, зокрема 409 ARCHIVE_REQUIRED показується як повідомлення. Показувати підказку «Проєкт з задачами можна лише архівувати».

- [ ] **Step 7: Реалізувати `TaskComposer.tsx`.**

Клієнтський: форма створення задачі на `/life/tasks`: прихований UUID, `title`, `notes` (textarea), `project_id` (select активних проєктів), `priority` (select 0..3 з `PRIORITY_LABELS`), `due_date` (date), `recurrence_freq` (select '' / daily / weekly / monthly / yearly) + `recurrence_interval` (number 1..99, disabled якщо freq ''), `scheduled_start`/`scheduled_end` (`datetime-local`), `remind_at` (`datetime-local`), підказка «Час у часовому поясі профілю: {timezone}». Кнопка «Створити» з pending. Inline `fieldErrors`. Використовує `createTaskAction`. (Підзадачі створюються на сторінці деталей.)

- [ ] **Step 8: Оновити `/life` (`src/app/life/(app)/page.tsx`).**

Server component: `requireLifePageUser`, `getOrCreateSettings`, `today = dateInTimeZone(settings.timezone)`, `data = await getTodayData(supabase, user.id, settings.timezone, today)`. Рендер:
- Заголовок «Сьогодні» + дата.
- `QuickAddTaskForm`.
- Секції (з порожніми станами українською): «Прострочені» (`tasks_overdue`), «На сьогодні» (`tasks_due`), «Без дати» (`tasks_no_date`), «Тайм-блоки» (`time_blocks`, час у timezone форматувати `formatDateTimeInTimeZone` / `HH:mm`; показувати період start–end).
- Кожен рядок — `TaskItem` з лінком на деталі.
- Жодних фінансових карток, `recurring_due`, `finance_summary`, `net_worth_summary`. Прибрати M0-текст «Фундацію готово».
- Посилання «Всі задачі →» на `/life/tasks`.

- [ ] **Step 9: Оновити `/life/tasks` (`src/app/life/(app)/tasks/page.tsx`).**

Server component: `searchParams: Promise<{ status?: string; project_id?: string }>` (await). `requireLifePageUser`, `getOrCreateSettings`; паралельно `listProjects` (включно архівні для менеджера) та `listTasks` (фільтр статусу з searchParams, якщо валідний; project_id якщо uuid). Рендер:
- Заголовок «Задачі».
- `ProjectManager` (передати projects).
- Фільтри-лінки/чипи: Всі / Активні (`todo`) / Виконані (`done`) / Скасовані (`cancelled`) + фільтр за проєктом (select/GET-форма або лінки) — прості лінки з `searchParams`.
- `TaskComposer` (активні проєкти).
- Список задач (`TaskItem`), підзадачі показувати з відступом/лейблом «Підзадача» або окремою групою; порожній стан «Задач ще немає — створіть першу».
- Сортування з сервісу (todo перші).

- [ ] **Step 10: Перевірити `npm run build` (або `npx tsc --noEmit`) і закомітити.**

```powershell
git add -- "src/app/life/(app)/page.tsx" "src/app/life/(app)/tasks/page.tsx" "src/app/life/(app)/tasks/actions.ts" src/components/life/tasks
git commit --only -m "feat(life-os): build today and tasks web pages" -- "src/app/life/(app)/page.tsx" "src/app/life/(app)/tasks/page.tsx" "src/app/life/(app)/tasks/actions.ts" src/components/life/tasks
```

---

## Task 6: Веб — деталі задачі, підзадачі, повторення, тайм-блоки

**Files:**
- Create: `src/app/life/(app)/tasks/[id]/page.tsx`
- Create: `src/components/life/tasks/TaskDetailForm.tsx`
- Create: `src/components/life/tasks/SubtaskSection.tsx`

- [ ] **Step 1: Створити `TaskDetailForm.tsx`.**

Клієнтський (`'use client'`): отримує `task: LifeTaskRow`, `projects: LifeProjectRow[]` (включно архівні для відображення поточного), `timezone`. Форма `updateTaskAction` з `useActionState`:
- Прихований `id`.
- `title`, `notes` (textarea), `project_id` (select активних + поточний архівний, якщо він архівний), `priority`, `status` (select todo/done/cancelled), `due_date`, `recurrence_freq`/`recurrence_interval` (поточні значення з `task.recurrence_rule`; якщо поле порожнє — сервер очистить `recurrence_rule`), `remind_at`, `scheduled_start`, `scheduled_end` — значення через `utcIsoToZonedLocalInput(iso, timezone)`; підказка про часовий пояс.
- Кнопка «Зберегти» (pending → «Зберігаємо…»), inline `fieldErrors` для кожного поля, загальна помилка.
- Окрема форма `deleteTaskAction` з `window.confirm('Видалити задачу та її підзадачі?')` (кнопка «Видалити задачу»).
- Для `task.status === 'todo'`: кнопка «Виконати» (`setTaskStatusAction`, status=done); для `done`: «Повернути в роботу» (status=todo). Показувати `task.completed_at` у timezone, якщо є.
- Якщо `task.recurrence_rule` non-null — текст «Повторюється: {freq} кожні {interval} …» + підказка, що очищення поля повторення зупиняє серію (наступні екземпляри не створюються).
- Використовувати `useActionState`; після `state.ok` можна показати «Збережено» локальним станом або `state.ok`.

- [ ] **Step 2: Створити `SubtaskSection.tsx`.**

Клієнтський: список `subtasks` (кожна — `TaskItem` або спрощений рядок із лінком на `/life/tasks/[subtaskId]`), форма додавання підзадачі: приховані `id` (UUID), `parent_task_id = task.id`, `title`; кнопка «Додати підзадачу»; `createTaskAction` (due_date/priority можна не задавати; сервер успадкує проєкт). Inline помилка. Якщо `task.parent_task_id != null` — підказка «Це підзадача; вкладені підзадачі недоступні» і форма додавання прихована. Якщо у задачі вже є підзадачі — приховати/заборонити? Ні, сама задача може мати підзадачі; лише якщо `task.parent_task_id` non-null — не показувати форму.

- [ ] **Step 3: Створити сторінку `/life/tasks/[id]/page.tsx`.**

Server component, `params: Promise<{ id: string }>` (await). `requireLifePageUser`, `getOrCreateSettings`; валідувати uuid; `getTaskDetail` (якщо `LifeApiError NOT_FOUND` або невалідний id → `notFound()`). Завантажити `listProjects` (включно архівні) для select. Рендер:
- Хлібні крихти/назад на `/life/tasks`.
- Заголовок (назва задачі), статус-бейдж, якщо підзадача — лінк на батька `/life/tasks/[parent_task_id]`.
- `TaskDetailForm` з даними задачі.
- `SubtaskSection` з `subtasks`.
- Показувати метадані: створено/оновлено у timezone.
- Якщо `task.deleted_at` — не показувати (сервіс і так 404).

- [ ] **Step 4: Перевірити збірку й закомітити.**

`npm run build` (якщо падає через сторонні CRM-файли — зафіксувати помилку й перевірити `npx tsc --noEmit`; не чіпати CRM).
```powershell
git add -- "src/app/life/(app)/tasks/[id]/page.tsx" src/components/life/tasks/TaskDetailForm.tsx src/components/life/tasks/SubtaskSection.tsx
git commit --only -m "feat(life-os): add task details, subtasks and recurrence editor" -- "src/app/life/(app)/tasks/[id]/page.tsx" src/components/life/tasks/TaskDetailForm.tsx src/components/life/tasks/SubtaskSection.tsx
```

---

## Task 7: Android — моделі, кеш, API-клієнт

**Files:**
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/LifeModels.kt`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/LifeStorage.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/TaskPayloads.kt`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/network/LifeApiClient.kt`
- Modify: `apps/life-os/app/src/test/java/com/vvcrm/lifeos/data/LifeModelsTest.kt`
- Create: `apps/life-os/app/src/test/java/com/vvcrm/lifeos/data/TaskPayloadsTest.kt`
- Create: `apps/life-os/app/src/test/java/com/vvcrm/lifeos/util/DateTimeUtilsTest.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/util/DateTimeUtils.kt`

Перед кодом завантажити/перечитати проєктний скіл `life-os-android`; правило: Android лише парсить/показує, усі обчислення повторень — на сервері.

- [ ] **Step 1: Розширити `LifeModels.kt`.**

Додати:
```kotlin
@Serializable
data class RecurrenceRule(
    val freq: String = "daily",
    val interval: Int = 1,
)

@Serializable
data class LifeProject(
    val id: String,
    val name: String,
    val color: String? = null,
    @SerialName("sort_order") val sortOrder: Int = 0,
    @SerialName("archived_at") val archivedAt: String? = null,
)

@Serializable
data class LifeTask(
    val id: String,
    @SerialName("project_id") val projectId: String? = null,
    @SerialName("parent_task_id") val parentTaskId: String? = null,
    val title: String,
    val notes: String? = null,
    val status: String = "todo",
    val priority: Int = 0,
    @SerialName("due_date") val dueDate: String? = null,
    @SerialName("remind_at") val remindAt: String? = null,
    @SerialName("scheduled_start") val scheduledStart: String? = null,
    @SerialName("scheduled_end") val scheduledEnd: String? = null,
    @SerialName("recurrence_rule") val recurrenceRule: RecurrenceRule? = null,
    @SerialName("recurrence_series_id") val recurrenceSeriesId: String? = null,
    @SerialName("recurrence_anchor_date") val recurrenceAnchorDate: String? = null,
    @SerialName("completed_at") val completedAt: String? = null,
    @SerialName("sort_order") val sortOrder: Int = 0,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
)

@Serializable
data class LifeTasksResponse(val tasks: List<LifeTask> = emptyList())

@Serializable
data class LifeTaskDetailResponse(
    val task: LifeTask,
    val subtasks: List<LifeTask> = emptyList(),
)

@Serializable
data class LifeTaskMutationResponse(
    val task: LifeTask,
    @SerialName("next_task") val nextTask: LifeTask? = null,
)

@Serializable
data class LifeProjectsResponse(val projects: List<LifeProject> = emptyList())

@Serializable
data class LifeProjectResponse(val project: LifeProject)

@Serializable
data class LifeDeleteResponse(val deleted: Boolean = true)
```
Змінити `LifeBootstrapResponse.projects: List<LifeProject> = emptyList()`; `LifeTodayResponse` поля `tasksDue`, `tasksOverdue`, `tasksNoDate`, `timeBlocks` — `List<LifeTask> = emptyList()`. Решта `JsonElement?` (`financeSummary`, `recurringDue`, `debtsUpcoming`, `netWorthSummary`) лишити сумісними. Перевірити, що `explicitNulls=false` + `ignoreUnknownKeys=true` парсить відповіді без нових полів.

- [ ] **Step 2: Створити `util/DateTimeUtils.kt`.**

Функції (java.time, minSdk 26):
```kotlin
object DateTimeUtils {
    fun parseIsoInstantOrNull(value: String?): Instant?  // OffsetDateTime.parse / Instant.parse, null-safe
    fun toUtcIso(date: LocalDate, hour: Int, minute: Int, zone: ZoneId): String
    fun toLocalDateTime(iso: String?, zone: ZoneId): String // "dd.MM.yyyy HH:mm" або ""
    fun formatDueDate(date: String?): String // "—" або "dd.MM.yyyy"
    fun formatTime(iso: String?, zone: ZoneId): String // "HH:mm" або ""
}
```
`toUtcIso`: `ZonedDateTime.of(date, LocalTime.of(hour, minute), zone).toInstant().toString()`. Для `ZoneId` пристрою vs профілю: у формі використовувати `ZoneId.systemDefault()` (Spec §10: нагадування плануються в системному поясі; Settings показує попередження). JUnit `DateTimeUtilsTest`: `parseIsoInstantOrNull` для `Z`/`+02:00`/null/сміття; `toUtcIso` для Europe/Kyiv зима/літо; форматування.

- [ ] **Step 3: Створити `data/TaskPayloads.kt`.**

Типізовані вхідні дані + побудова JSON для API (щоб явно передавати `null` для очищення полів):
```kotlin
data class TaskFormData(
    val title: String,
    val notes: String? = null,
    val projectId: String? = null,
    val priority: Int = 0,
    val dueDate: String? = null,
    val remindAt: String? = null,
    val scheduledStart: String? = null,
    val scheduledEnd: String? = null,
    val recurrenceFreq: String? = null,
    val recurrenceInterval: Int = 1,
)
fun taskCreateJson(id: String, data: TaskFormData): JsonObject
fun taskUpdateJson(data: TaskFormData, status: String? = null): JsonObject // усі редаговані поля явно, включно з JsonNull для nullable
fun taskRecurrenceJson(freq: String?, interval: Int): JsonElement // JsonNull або {"freq","interval"}
fun projectCreateJson(id: String, name: String, color: String? = null, sortOrder: Int = 0): JsonObject
fun projectUpdateJson(name: String?, archived: Boolean? = null): JsonObject
```
Використати `buildJsonObject { put(...); put("notes", data.notes?.let(::JsonPrimitive) ?: JsonNull) }`, `put("recurrence_rule", ...)`. `taskUpdateJson` завжди включає `title`, `notes`, `project_id`, `priority`, `due_date`, `remind_at`, `scheduled_start`, `scheduled_end`, `recurrence_rule` (і `status`, якщо non-null) — форма редагування надсилає повний стан. `taskCreateJson` включає nullable-поля лише якщо non-null (окрім `recurrence_rule` — якщо freq null, поле не додавати або `null`; обидва валідні для API). JUnit `TaskPayloadsTest`: перевірити, що `JsonNull` справді серіалізується як `null` (не зникає), `recurrence_rule: null` присутній у patch, create містить `id`.

- [ ] **Step 4: Розширити `LifeStorage.kt`.**

Додати ключі `TASKS = stringPreferencesKey("cached_tasks_json")`, `TASKS_AT = longPreferencesKey("cached_tasks_at")`; методи `saveTasks(raw: String)`, `loadTasks(): CachedJson?`; `clearCache()` видаляє TASKS/TASKS_AT. (Існуючі today/bootstrap без змін.)

- [ ] **Step 5: Розширити `LifeApiClient.kt`.**

Додати `private val requestJson = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = true; encodeDefaults = true }` для кодування тіл; `json` для декодування лишити. Нові методи:
```kotlin
suspend fun fetchTasks(accessToken: String, query: String = ""): ApiResult<Pair<LifeTasksResponse, String>>
suspend fun fetchTask(accessToken: String, id: String): ApiResult<LifeTaskDetailResponse>
suspend fun createTask(accessToken: String, body: JsonObject): ApiResult<LifeTaskMutationResponse>
suspend fun updateTask(accessToken: String, id: String, body: JsonObject): ApiResult<LifeTaskMutationResponse>
suspend fun deleteTask(accessToken: String, id: String): ApiResult<Unit>
suspend fun createProject(accessToken: String, body: JsonObject): ApiResult<LifeProjectResponse>
suspend fun updateProject(accessToken: String, id: String, body: JsonObject): ApiResult<LifeProjectResponse>
suspend fun deleteProject(accessToken: String, id: String): ApiResult<Unit>
```
`fetchTasks`: GET `/api/life/tasks` + query (`?project_id=...` за потреби; URL-encode значення); `fetchWithRaw`. `createTask`: POST `/api/life/tasks`; PATCH/DELETE відповідно; `DELETE` повертає `ApiResult<Unit>` (як `logout`). Кодувати `JsonObject` через `requestJson.encodeToString(JsonObject.serializer(), body)` або `body.toString()` (JsonObject.toString() дає валідний JSON; перевага `body.toString()` — без зайвих serializer imports; перевірити тестом). Декодування `LifeTaskMutationResponse` тощо через `decode<DataEnvelope<T>>`. Переконатися, що `CancellationException` пробрасується (уже є).

- [ ] **Step 6: Оновити JUnit `LifeModelsTest.kt`.**

Додати тести парсингу:
- `LifeTasksResponse` з двома задачами (snake_case, `recurrence_rule` object, nullable поля відсутні).
- `LifeTaskDetailResponse` з `subtasks`.
- `LifeTaskMutationResponse` з `next_task` і без нього.
- `LifeTodayResponse` з `tasks_due` як об'єктами `LifeTask` і `time_blocks`.
- `LifeBootstrapResponse.projects` як `LifeProject`.

- [ ] **Step 7: Запустити JUnit і закомітити.**

У `apps/life-os`: `.\gradlew.bat :app:testDebugUnitTest` (якщо PowerShell ламає wrapper — використати node-хелпер/`cmd /c gradlew.bat ...`).
```powershell
git add -- apps/life-os/app/src/main/java/com/vvcrm/lifeos/data apps/life-os/app/src/main/java/com/vvcrm/lifeos/network/LifeApiClient.kt apps/life-os/app/src/main/java/com/vvcrm/lifeos/util/DateTimeUtils.kt apps/life-os/app/src/test/java/com/vvcrm/lifeos/data apps/life-os/app/src/test/java/com/vvcrm/lifeos/util/DateTimeUtilsTest.kt
git commit --only -m "feat(life-os): add task models, cache and API client methods" -- apps/life-os/app/src/main/java/com/vvcrm/lifeos/data apps/life-os/app/src/main/java/com/vvcrm/lifeos/network/LifeApiClient.kt apps/life-os/app/src/main/java/com/vvcrm/lifeos/util/DateTimeUtils.kt apps/life-os/app/src/test/java/com/vvcrm/lifeos/data apps/life-os/app/src/test/java/com/vvcrm/lifeos/util/DateTimeUtilsTest.kt
```

---

## Task 8: Android — нагадування (AlarmManager + BroadcastReceiver + BOOT_COMPLETED)

**Files:**
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/ReminderPlanner.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/ReminderScheduler.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/ReminderReceiver.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders/BootReceiver.kt`
- Create: `apps/life-os/app/src/test/java/com/vvcrm/lifeos/reminders/ReminderPlannerTest.kt`
- Modify: `apps/life-os/app/src/main/AndroidManifest.xml`
- Modify: `apps/life-os/app/src/main/res/values/strings.xml`

- [ ] **Step 1: Написати падаючі JUnit-тести `ReminderPlannerTest.kt`.**

Тестувати чисту функцію `planTaskReminders(tasks: List<LifeTask>, nowMillis: Long): List<TaskReminder>`:
- активна задача `status="todo"` з `remind_at` у майбутньому → включена (`taskId`, `title`, `triggerAtMillis`);
- `remind_at` у минулому / null / невалідний ISO → ігнорується;
- `status="done"` / `"cancelled"` → ігнорується;
- кілька задач сортуються за `triggerAtMillis`; ISO з `+02:00` і `Z` парсяться однаково (`OffsetDateTime.parse` → `Instant`).
- (Опційно) `trigger` не раніше ніж `nowMillis`.

- [ ] **Step 2: Запустити тест (падає) і реалізувати `ReminderPlanner.kt`.**

`data class TaskReminder(val taskId: String, val title: String, val triggerAtMillis: Long)`; `fun planTaskReminders(...)` використовує `DateTimeUtils.parseIsoInstantOrNull`; фільтрує `task.status == "todo"`, `trigger > nowMillis` (строго), сортує. (Якщо `remind_at == now` — не планувати, щоб не спамити.)

- [ ] **Step 3: Реалізувати `ReminderScheduler.kt`.**

```kotlin
class ReminderScheduler(private val context: Context) {
    fun reschedule(tasks: List<LifeTask>, nowMillis: Long = System.currentTimeMillis())
    fun cancelAll()
}
```
- Зберігати ID запланованих задач у `SharedPreferences("life_os_reminders")` (`scheduled_ids` як StringSet). `reschedule`: спочатку скасувати всі збережені PendingIntent (і `cancel` AlarmManager), очистити set; потім `planTaskReminders(tasks, nowMillis).forEach { schedule(it) }`; зберегти нові id. `cancelAll`: скасувати всі збережені + очистити (викликати при logout).
- `schedule(reminder)`: `Intent(context, ReminderReceiver::class.java).putExtra(EXTRA_TASK_ID, reminder.taskId).putExtra(EXTRA_TITLE, reminder.title)`; `PendingIntent.getBroadcast(context, reminder.taskId.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or FLAG_IMMUTABLE)`. `alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, reminder.triggerAtMillis, pendingIntent)` (без exact-alarm permission; якщо на пристрої доступний exact — можна використати `setExactAndAllowWhileIdle` тільки коли `Build.VERSION.SDK_INT < 31 || alarmManager.canScheduleExactAlarms()`, інакше fallback; не додавати нових спеціальних дозволів). Перевірити, що `triggerAtMillis` у майбутньому.
- Константи `EXTRA_TASK_ID`, `EXTRA_TITLE`, `CHANNEL_ID = "life_os_reminders"` у companion object (доступні receiver/Scheduler).

- [ ] **Step 4: Реалізувати `ReminderReceiver.kt`.**

`onReceive(context, intent)`: отримати `taskId`/`title`; `NotificationManager`; створити канал `NotificationChannel(CHANNEL_ID, "Нагадування про задачі", IMPORTANCE_HIGH)` на API 26+ (minSdk 26). `NotificationCompat.Builder(context, CHANNEL_ID)` з `setSmallIcon(android.R.drawable.ic_popup_reminder)` (або власна іконка; перевірити, що існує й білий силует), `setContentTitle(title.ifBlank { "Нагадування" })`, `setContentText("Час виконати задачу")`, `setPriority(PRIORITY_HIGH)`, `setAutoCancel(true)`, `setContentIntent(...)` → `MainActivity` з `Intent.FLAG_ACTIVITY_SINGLE_TOP or FLAG_ACTIVITY_CLEAR_TOP`, extra `EXTRA_OPEN_TASK_ID = taskId`, `PendingIntent.FLAG_UPDATE_CURRENT or FLAG_IMMUTABLE`. Перевірити `POST_NOTIFICATIONS` permission на API 33+ (`ContextCompat.checkSelfPermission`) — якщо немає, не падати (return). Використовувати `NotificationManagerCompat.notify(taskId.hashCode(), notification)` (перевірити залежність `androidx.core:core-ktx` — є; `NotificationManagerCompat` у `androidx.core.app`).

- [ ] **Step 5: Реалізувати `BootReceiver.kt`.**

`onReceive`: запустити `goAsync()` + корутина на `Dispatchers.IO`: `LifeStorage(context.applicationContext).loadTasks()` → декодувати `LifeTasksResponse` → `ReminderScheduler(context).reschedule(tasks)` → `pendingResult.finish()` у `finally`. Обробити `Intent.ACTION_BOOT_COMPLETED` і `Intent.ACTION_MY_PACKAGE_REPLACED` (і `ACTION_LOCKED_BOOT_COMPLETED`? Достатньо boot + package replaced).

- [ ] **Step 6: Оновити `AndroidManifest.xml` і `strings.xml`.**

Додати `<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />`. У `<application>`:
```xml
<receiver android:name=".reminders.ReminderReceiver" android:exported="false" />
<receiver android:name=".reminders.BootReceiver" android:exported="true">
    <intent-filter>
        <action android:name="android.intent.action.BOOT_COMPLETED" />
        <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
    </intent-filter>
</receiver>
```
(Системні broadcast-и доставляються exported receiver-у; неекспортований boot receiver може не отримати їх.) У `strings.xml` додати рядки каналу/повідомлень українською (`reminder_channel_name`, `reminder_default_title`, `reminder_default_text`).

- [ ] **Step 7: JUnit зелені, закомітити.**

`.\gradlew.bat :app:testDebugUnitTest`
```powershell
git add -- apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders apps/life-os/app/src/test/java/com/vvcrm/lifeos/reminders apps/life-os/app/src/main/AndroidManifest.xml apps/life-os/app/src/main/res/values/strings.xml
git commit --only -m "feat(life-os): add local task reminders and boot reschedule" -- apps/life-os/app/src/main/java/com/vvcrm/lifeos/reminders apps/life-os/app/src/test/java/com/vvcrm/lifeos/reminders apps/life-os/app/src/main/AndroidManifest.xml apps/life-os/app/src/main/res/values/strings.xml
```

---

## Task 9: Android — ViewModel, екрани «Сьогодні», «Задачі», редактор задачі

**Files:**
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/LifeViewModel.kt`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/MainActivity.kt`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/LifeOsApp.kt`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/TodayScreen.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/TasksScreen.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/TaskEditorScreen.kt`
- Modify: `apps/life-os/app/build.gradle.kts` (versionCode 2, versionName "1.1.0")
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/SettingsScreen.kt` (за потреби: згадка про нагадування)

- [ ] **Step 1: Розширити `LifeUiState` і `LifeViewModel`.**

Додати в стан:
```kotlin
val tasks: List<LifeTask> = emptyList(),
val tasksCachedAtMillis: Long? = null,
val detailTask: LifeTask? = null,
val detailSubtasks: List<LifeTask> = emptyList(),
val detailLoading: Boolean = false,
val saving: Boolean = false,
val actionMessage: String? = null,
```
- `restore()`: завантажити `storage.loadTasks()`, декодувати `LifeTasksResponse`; `cachedAt` врахувати max(today, bootstrap, tasks); `offline` якщо є будь-який кеш; `tasks` з кешу.
- `refreshData()`: прибрати дублювання ручного refresh; зробити внутрішню `suspend fun loadAll(initial: LifeSession, showLoading: Boolean)`:
  - `ensureFreshSession`; паралельно/послідовно `fetchToday`, `fetchBootstrap`, `fetchTasks` (можна `coroutineScope { async ... }`); на 401 для будь-якого — один refresh і повтор; якщо 401 знову → `signOutLocally`; якщо network → `offline=true`, лишити кеш; якщо інша помилка → `error`.
  - Після успіху: `storage.saveToday(raw)`, `saveBootstrap(raw)`, `saveTasks(raw)`; оновити `today`, `bootstrap`, `tasks`, `cachedAtMillis = System.currentTimeMillis()`, `offline=false`, `loading=false`, `error=null`; викликати `ReminderScheduler(application).reschedule(tasks)` (на `Dispatchers.IO`/після оновлення стану).
  - Якщо tasks-запит упав, а today/bootstrap успішні — не втрачати все: можна оновити today/bootstrap, поставити `error` для задач; але простіше вимагати всі три успішні для `offline=false` (узгоджено з M0). Зафіксувати поведінку: частковий успіх → зберегти те, що прийшло, `error = message`, `loading=false`, кеш не чистити.
  - `refreshData()` публічний: guard `if (state.loading || state.saving) return`, викликати `loadAll`.
- Деталі: `loadTaskDetail(id: String)` — якщо offline і є кешована задача? Можна знайти в `state.tasks` і показати без підзадач + банер; інакше `api.fetchTask`; 401 → refresh один раз; помилка → `error`. `clearTaskDetail()`.
- Мутації (усі перевіряють `if (_state.value.offline) { actionMessage = "Немає мережі: зміни недоступні"; return }`; `saving=true`; після успіху `loadAll(session, showLoading=false)` і якщо відкрита деталь — повторити `loadTaskDetail`; помилка network → `offline=true`, повідомлення; 401 → refresh + один повтор; інша → `error`/`actionMessage`):
  - `createTask(form: TaskFormData, onDone: () -> Unit)`: UUID генерувати в UI або VM (передати id); `api.createTask(session.accessToken, taskCreateJson(id, form))`; після успіху `onDone()` (навігація назад) + reload.
  - `updateTask(id: String, form: TaskFormData, status: String? = null)`; `setTaskStatus(id, status)` (можна викликати окремо для чекбокса/кнопки «Виконати»); `deleteTask(id)`.
  - Проєкти: `createProject(name: String)`, `archiveProject(id, archived: Boolean)`, `deleteProject(id)` — після успіху reload (bootstrap містить активні проєкти).
  - `logout()`: додатково `ReminderScheduler(application).cancelAll()`.
- Прибрати застарілий M0-код, який дублює refresh; зберегти `handleFetchError`/`signOutLocally`.

- [ ] **Step 2: Оновити `MainActivity.kt`.**

- Читати `intent.getStringExtra(ReminderScheduler.EXTRA_OPEN_TASK_ID)` (для launch і `onNewIntent`; `launchMode=singleTop` уже є). Тримати `mutableStateOf<String?>(null)` `openTaskId`; у `onNewIntent` оновлювати. Передавати `openTaskId` у `LifeOsApp(state, viewModel, openTaskId, onOpenTaskHandled = { openTaskId = null })`. Після логіну/наявної сесії `LifeOsApp` у `LaunchedEffect(openTaskId, state.session)` навігує на `task/$id` і викликає `onOpenTaskHandled`.
- Запит `POST_NOTIFICATIONS` уже є після логіна — лишити.

- [ ] **Step 3: Оновити `LifeOsApp.kt` (навігація + FAB).**

- Типізувати `state.today` списки як `LifeTask` (моделі вже змінені).
- Маршрути: `today`, `tasks`, `task/new`, `task/{taskId}` (аргумент `taskId`), `finance`, `debts`, `settings`. Заголовки: `task/new` → «Нова задача», `task/{taskId}` → «Задача», з кнопкою «Назад» у top bar (якщо `navController.previousBackStackEntry != null`). Нижня навігація підсвічує `tasks` для маршрутів, що починаються з `task/`; `popUpTo("today")`.
- FAB (`FloatingActionButton` з іконкою `Icons.Outlined.Add`, contentDescription «Нова задача») показувати на `today` і `tasks`: `navController.navigate("task/new")`. `Scaffold` отримує `floatingActionButton`.
- `TodayScreen` отримує `onOpenTask: (String) -> Unit`, `onRetry`; `TasksScreen` — `state`, `onOpenTask`, `onCreateProject`, `onArchiveProject`, `onDeleteProject`, `onToggleTask`, `onRetry`.
- `TaskEditorScreen(taskId: String?, state, viewModel, onBack)`: для `task/new` — форма створення; для `task/{id}` — `LaunchedEffect(taskId)` викликає `viewModel.loadTaskDetail(id)`, показує `detailTask`/`detailSubtasks`; якщо offline — банер і вимкнені кнопки збереження/додавання/видалення з поясненням «Офлайн: редагування недоступне».
- Оновити `proguard-rules.pro` за потреби (моделі вже покриті `com.vvcrm.lifeos.data.**`).

- [ ] **Step 4: Оновити `TodayScreen.kt`.**

- Прибрати M0-картку «Фундацію готово» і «Категорій у bootstrap»; жодних фінансових карток.
- Картка дати/часового поясу; офлайн-банер (існуючий); помилка; `FloatingActionButton` у Scaffold.
- Секції: «Прострочені» (`today.tasksOverdue`), «На сьогодні» (`today.tasksDue`), «Без дати» (`today.tasksNoDate`), «Тайм-блоки» (`today.timeBlocks` з часом `HH:mm` у системному поясі/профільному; використати `DateTimeUtils`). Кожна задача — клікабельна картка/рядок: чекбокс/кнопка виконання (вимкнена офлайн), назва, пріоритет/дата/проєкт (ім'я проєкту знайти в `bootstrap.projects`), тап → `onOpenTask(task.id)`. Порожні стани українською («На сьогодні задач немає» тощо). Кнопки «Оновити» при offline/error; `loading` індикатор.

- [ ] **Step 5: Створити `TasksScreen.kt`.**

- Офлайн-банер і блокування створення/редагування/чекбоксів.
- Фільтри: статус (Всі/Активні/Виконані/Скасовані) і проєкт (Всі + активні проєкти з `bootstrap.projects`; врахувати, що `bootstrap.projects` типизировано `LifeProject`). Фільтрація локально по `state.tasks`; список `LazyColumn`; кожна задача — рядок із чекбоксом (toggle status), назвою, бейджами пріоритету/дати/повторення/підзадачі, тап → `onOpenTask`. Порожній стан.
- Секція/діалог «Проєкти»: кнопка відкриває `AlertDialog`/`ModalBottomSheet` зі списком активних проєктів, полем нової назви та кнопкою «Створити», кнопками «Архівувати»/«Видалити» (з confirm для видалення; показувати повідомлення помилки з API, зокрема 409 ARCHIVE_REQUIRED). Офлайн — кнопки вимкнені.
- `actionMessage`/`error` показувати як Snackbar або картку вгорі; `saving` → індикатор/disabled.

- [ ] **Step 6: Створити `TaskEditorScreen.kt`.**

- Поля: назва (обов'язкова), нотатки (багаторядкове), проєкт (випадаючий список активних + поточний), пріоритет (0..3), дата (`DatePickerDialog`), нагадування (дата + час через `DatePickerDialog`/`TimePickerDialog`, у системному поясі; кнопка «Очистити»), тайм-блок: початок і кінець (дата+час, кнопки очищення; перевірка в UI, що кінець > початок), повторення: перемикач/чекбокс + freq (`daily/weekly/monthly/yearly`) + interval (1..99); для існуючої повторюваної задачі — кнопка «Зупинити повторення» (очищає freq/interval, зберігає форму). Підказка: «Повторення генерує наступну задачу після виконання».
- Для існуючої задачі: статус (кнопки «Виконати»/«Повернути в роботу»/«Скасувати» або випадаючий список), кнопка «Зберегти», кнопка «Видалити задачу» (confirm). Після успішного збереження/створення — `onBack()`.
- Підзадачі (лише для задачі без `parent_task_id`): список `detailSubtasks` (клікабельні → відкрити `task/{id}` або inline), поле «Нова підзадача» + кнопка «Додати» (створює задачу з `parent_task_id = task.id`; після успіху reload detail). Якщо задача сама підзадача — показати посилання/назву батька (можна завантажити з `state.tasks` або `detailTask.parentTaskId`).
- Використовувати `TaskFormData` + `TaskPayloads` (`taskCreateJson`/`taskUpdateJson`); під час `saving` кнопки disabled, показувати індикатор; помилки API — українською в картці/полях (якщо `ApiResult.Error` передається як message; для fieldErrors достатньо загального message, але бажано показати `fieldErrors`).
- Офлайн: поля можна читати, але кнопки збереження/видалення/додавання вимкнені з текстом «Офлайн: редагування недоступне».

- [ ] **Step 7: Збірка й ручна перевірка компіляції, закомітити.**

У `apps/life-os`: `.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug` (debug швидше; release у Task 10).
```powershell
git add -- apps/life-os/app/src/main/java/com/vvcrm/lifeos/LifeViewModel.kt apps/life-os/app/src/main/java/com/vvcrm/lifeos/MainActivity.kt apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui apps/life-os/app/build.gradle.kts
git commit --only -m "feat(life-os): implement Android tasks screens, cache sync and reminders" -- apps/life-os/app/src/main/java/com/vvcrm/lifeos/LifeViewModel.kt apps/life-os/app/src/main/java/com/vvcrm/lifeos/MainActivity.kt apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui apps/life-os/app/build.gradle.kts
```

---

## Task 10: QA M1, release APK, документація, деплой

**Files:**
- Modify: `apps/life-os/app/build.gradle.kts` (переконатися: `versionCode = 2`, `versionName = "1.1.0"`)
- Modify: `public/downloads/life-os.apk`
- Modify: `.claude/skills/life-os-android/SKILL.md`, `.agents/skills/life-os-android/SKILL.md` (оновити: нагадування M1 реалізовані; кеш tasks; версія M1)
- Create: `docs/life-os/qa/2026-12-26-m1-qa.md`

- [ ] **Step 1: Повні автотести й збірки.**

```powershell
npm test
npm run build
```
У `apps/life-os`:
```powershell
.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease
```
Усі мають бути зелені; зафіксувати фактичні лічильники (файли/тести Vitest, JUnit тести, BUILD SUCCESSFUL). Якщо `npm run build` падає через сторонні CRM-файли — не чіпати CRM, зафіксувати точну помилку й перевірити, чи вона відтворюється на базовому коміті; для Life OS перевірити `npx tsc --noEmit`/цільові тести.

- [ ] **Step 2: Скопіювати APK і порахувати sha256.**

```powershell
Copy-Item apps\life-os\app\build\outputs\apk\release\app-release.apk public\downloads\life-os.apk -Force
(Get-FileHash public\downloads\life-os.apk -Algorithm SHA256).Hash.ToLower()
(Get-Item public\downloads\life-os.apk).Length
```
Перевірити `aapt`/`apkanalyzer` (за наявності) або `unzip`-метадані, що versionCode 2 / versionName 1.1.0; зафіксувати sha256 і розмір.

- [ ] **Step 3: Деплой на Vercel production і smoke API.**

Деплой із робочого дерева/снапшота (як у M0; чистий worktree може не збиратися через незакомічені CRM-файли). Використати `npx vercel --prod` (не комітити CRM). Після деплою:
- Перевірити `https://mobimarket-ua.vercel.app/life/login` і залогінений `/life`, `/life/tasks`, `/life/tasks/[id]`.
- Smoke API з тимчасовою env-змінною пароля (не друкувати пароль, не комітити):
  - login → token; `GET /api/life/bootstrap` містить projects; `POST /api/life/projects` (створити тестовий проєкт з UUID, потім видалити/архівувати); `POST /api/life/tasks` (створити задачу з due_date=today, recurrence_rule monthly), `GET /api/life/today` містить її у `tasks_due`; `PATCH` status done → `next_task` створено на обчислену дату; `PATCH` `recurrence_rule:null` → anchor/rule очищені; `DELETE` задачі/проєкту; перевірити 401 без токена і 409 ARCHIVE_REQUIRED для проєкту з задачею.
  - Після тесту прибрати створені тестові сутності (soft-delete) або використати окремі тестові назви; не залишати сміття в робочих даних користувача (якщо реальні дані вже є — створювати задачі з явним префіксом `[M1 QA]` і видаляти після).
- Браузерна перевірка (якщо доступна вкладка OpenCode): `/life` без фінансових карток, `/life/tasks` CRUD, `/life/tasks/[id]` підзадачі/повторення/тайм-блок; консоль без помилок; перевірити offline-поведінку веб (помилка з кнопкою повтору, без кешу).

- [ ] **Step 4: Оновити проєктний скіл `life-os-android` (обидві копії).**

У `.claude/skills/life-os-android/SKILL.md` і `.agents/skills/life-os-android/SKILL.md`: рядок про нагадування M1 замінити на опис реалізованого `ReminderScheduler`/`ReminderReceiver`/`BootReceiver` (AlarmManager, канал `life_os_reminders`, `EXTRA_OPEN_TASK_ID`, reschedule після завантаження/при boot, cancel при logout); додати кеш tasks і versionCode/versionName M1. Перевірити ідентичність копій.

- [ ] **Step 5: Написати QA-звіт `docs/life-os/qa/2026-12-26-m1-qa.md` за скілом `life-os-qa`.**

Обов'язкові розділи: дата/віха/коміт/веб-URL/APK+sha256+version; скіли; таблиця автотестів із фактичними результатами; «Перевірено автоматично» (конкретні кейси: recurrence clamp/leap, timezone day range/DST, валідація, route tests, JUnit models/payloads/reminder planner/date utils, збірки); «Перевірено вручну/браузері» (що реально зроблено); «Потребує перевірки користувачем» (фізичний Android: логін, Today/Tasks/Details, створення/редагування/видалення, підзадачі, повторення, тайм-блок, нагадування після `remind_at` і після перезавантаження пристрою, офлайн-кеш і блокування запису, дозвіл POST_NOTIFICATIONS); список багів зі severity (P0/P1 мають бути закриті для go); рішення go/no-go (якщо немає фізичного пристрою — go з відкритими пунктами ручної перевірки, як у M0, або no-go за правилом скіла; не вигадувати перевірку на пристрої).
Оновити ledger/`progress.md` за потреби (якщо існує в `.superpowers` — не комітити тимчасові файли).

- [ ] **Step 6: Закомітити QA/скіл/APK.**

```powershell
git add -- public/downloads/life-os.apk docs/life-os/qa/2026-12-26-m1-qa.md .claude/skills/life-os-android/SKILL.md .agents/skills/life-os-android/SKILL.md apps/life-os/app/build.gradle.kts
git commit --only -m "docs(life-os): add M1 QA report and release APK" -- public/downloads/life-os.apk docs/life-os/qa/2026-12-26-m1-qa.md .claude/skills/life-os-android/SKILL.md .agents/skills/life-os-android/SKILL.md apps/life-os/app/build.gradle.kts
```
Перевірити `git status --short` — жодних випадкових CRM-файлів у комітах; гілку `life-os-m1` (якщо створена) не пушити/не створювати PR без підтвердження користувача.

---

## Execution Handoff

Після затвердження плану запропонувати користувачу два варіанти виконання:
1. **Subagent-driven (рекомендовано):** по одному subagent на задачу з ревʼю після кожного.
2. **Inline:** виконувати задачі послідовно в поточній сесії за скілом `executing-plans`.

Перед стартом уточнити в користувача: (а) чи створювати гілку `life-os-m1` від `life-os-m0` зараз (PR #1 ще відкритий), чи після мерджу PR #1 від `master`; (б) чи потрібно прибирати з PR #1 зайві коміти (`c101035`, `83f9304`), чи лишити як є (без force-push/зміни base без явного дозволу).





