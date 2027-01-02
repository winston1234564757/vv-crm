# Life OS Android 2.1.0 Interactive Widgets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline TDD in current session, per `GPT.MD §1.4`). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade all 7 existing Life OS Android widgets plus add a new 8th `HabitsWidget` into live Craft Edition interactive home-screen widgets with 1-tap actions, 10-minute background refresh, and an instant translucent native overlay for adding expenses/income and Inbox items (thoughts/ideas/tasks).

**Architecture:** Thin V2 backend endpoints (`/api/life/widget-summary`, `/api/life/habits/[id]/log`, `/api/life/day-mode`, `/api/life/tasks/[id]/log-minutes`, extended `/api/life/inbox`) share existing domain services with zero new SQL migrations. Android uses native Craft `RemoteViews` XML layouts, `WidgetSnapshotStore` (owner-scoped), `WidgetSyncWorker` (10-min self-chaining `OneTimeWorkRequest` + 15-min `PeriodicWorkRequest` fallback sharing `SessionCoordinator` mutex), `WidgetActionReceiver` (`goAsync` 1-tap mutations), and a translucent Compose `QuickWidgetSheetActivity` for instant keyboard/voice capture with Keystore offline queue fallback.

**Tech Stack:** Next.js App Router (TypeScript strict, Zod, Supabase SSR/Bearer), Vitest; Android Kotlin 2.1.21, Jetpack Compose Material 3, RemoteViews, WorkManager, DataStore + AndroidKeyStore, JUnit 4.

**Spec:** `docs/superpowers/specs/2027-01-02-life-os-interactive-widgets-design.md`

## Global Constraints

- Zero `any` in TypeScript; all money in integer minor units (`*_minor` / `Long`), server computes balances and free-until-next (`loadReserves` / `listAccountsAndTransactionsWithRunning`).
- Zero new SQL migrations; reuse live Supabase V2 tables and existing domain functions (`selectDayFocus`, `toggleHabitLog`, `buildDayModePlanPatch`, `logTaskMinutes`, `computeAimProgressMap`).
- Preserve all 7 existing `AppWidgetProvider` class names (`NextActionWidget`, `MoneyWidget`, `GoalsWidget`, `CaptureWidget`, `TodayWidget`, `StuckWidget`, `UniversalWidget`) and add `HabitsWidget`.
- Per direct owner decision (`02.01.2027`): show financial amounts by default without privacy masking (`allowHome = true`), clear all widget state on `logout()`, refresh every 10 minutes + immediately on actions.
- Never touch unrelated uncommitted CRM files (`src/app/admin/*`, `src/lib/actions/*`, `src/types/database.ts`, `supabase/migrations/20270102060500_*`, `tests/crm-finance/*`).
- Keep debug keystore for `release` in `apps/life-os/app/build.gradle.kts` (`versionCode = 21`, `versionName = "2.1.0"`) so APK installs cleanly over `2.0.0`.
- Do not push or deploy to production without explicit owner confirmation.

## Review Focus

1. **Concurrent token refresh race:** `WidgetSyncWorker`, `WidgetActionReceiver`, `HealthSyncWorker`, and `LifeViewModel` firing at the same time must serialize refresh rotation via `SessionCoordinator.ensureFresh` and retry once on 401.
2. **Double-tap / idempotency on widgets and quick sheet:** Fast double-taps on `✓ Готово`, `+15 хв`, or «Зберегти витрату» must not duplicate expenses/thoughts (stable UUID per draft) or corrupt `logged_minutes` (CAS `logTaskMinutes`).
3. **Offline / flaky network capture:** Submitting an expense or thought from `QuickWidgetSheetActivity` when offline or when network drops mid-request must persist to Keystore `WalletJournal` / `INBOX_QUEUE` with the same UUID without losing text or faking confirmed server balance.
4. **Account logout & empty state hygiene:** Logging out must immediately clear `WidgetSnapshotStore`, cancel `WidgetSyncWorker`, and redraw all 8 widgets into a clean signed-out prompt without stale tasks, habits, or sums.
5. **Narrow / resized widgets & missing data:** Resizing any widget to minimum width/height or having 0 tasks, 0 habits, 0 goals, or unconfigured budget plan must render clean empty/fallback states without text truncation crashes or missing click targets.

---

### Task 1: Backend V2 Widget APIs (Summary, Habit Log, Day Mode, Log Minutes, Extended Inbox)

**Files:**
- Create: `src/lib/life/services/widget-summary.ts`
- Create: `src/app/api/life/widget-summary/route.ts`
- Create: `src/app/api/life/habits/[id]/log/route.ts`
- Create: `src/app/api/life/day-mode/route.ts`
- Create: `src/app/api/life/tasks/[id]/log-minutes/route.ts`
- Modify: `src/app/api/life/inbox/route.ts`
- Test: `src/lib/__tests__/life-widget-api.test.ts`

**Interfaces:**
- Produces:
  - `GET /api/life/widget-summary` -> `{ data: WidgetSummaryResponse }` (`Cache-Control: private, no-store`)
  - `POST /api/life/habits/[id]/log` body `{ day?: string, tier_level: 0 | 1 | 2 | 3 }` -> `{ data: { habit_id, day, tier_level } }`
  - `POST /api/life/day-mode` body `{ mode: DayFocusMode, day?: string }` -> `{ data: { mode, day } }`
  - `POST /api/life/tasks/[id]/log-minutes` body `{ add_minutes: number }` -> `{ data: { task_id, logged_minutes, applied_delta } }`
  - `POST /api/life/inbox` body `{ id, day, title, text?, area?, owner? }` -> `{ data: { id } }`

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/life-widget-api.test.ts`** covering 401 auth guard on all new routes, `GET /api/life/widget-summary` V2 payload shape + `Cache-Control`, `POST /api/life/habits/[id]/log` tier logging + invalid UUID 400, `POST /api/life/day-mode` with `409 STALE_PLAN` retry, `POST /api/life/tasks/[id]/log-minutes` CAS delta + bounds validation, and `POST /api/life/inbox` preserving `text` and `area` while staying backward compatible.
- [ ] **Step 2: Run `npx.cmd vitest run src/lib/__tests__/life-widget-api.test.ts`** — Expected: FAIL (modules missing).
- [ ] **Step 3: Implement `widget-summary.ts` and the 4 new + 1 extended route handlers** using existing Life OS services (`selectDayFocus`, `listAccountsAndTransactionsWithRunning`, `loadReserves`, `listHabitsWithLogs`, `listAimsWithLinks`, `computeAimProgressMap`, `toggleHabitLog`, `buildDayModePlanPatch`, `logTaskMinutes`, `listMeasurements`).
- [ ] **Step 4: Run `npx.cmd vitest run src/lib/__tests__/life-widget-api.test.ts` and `npx.cmd tsc --noEmit` and `npx.cmd eslint <touched files>`** — Expected: PASS, exit 0.

---

### Task 2: Android Widget Models, API Client Extensions & Pure Logic Unit Tests

**Files:**
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/data/WidgetModels.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/system/WidgetSnapshotStore.kt`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/network/LifeApiClient.kt`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/system/FinancialWidgetPreferences.kt`
- Test: `apps/life-os/app/src/test/java/com/vvcrm/lifeos/system/WidgetLogicTest.kt`

**Interfaces:**
- Produces:
  - `@Serializable` `WidgetSummaryData`, `WidgetFocusData`, `WidgetTaskItem`, `WidgetMoneyData`, `WidgetHabitsData`, `WidgetHabitItem`, `WidgetGoalItem`, `WidgetHealthData`, `WidgetQuickCaptureData`, `WidgetRefItem`
  - Pure `WidgetLogic`: `nextDayMode(current)`, `dayModeLabel(mode)`, `nextHabitTier(complexityTier, kind, currentTier)`, `habitTierShortLabel(tier)`, `resolveDisplayedTask(focus, altIndex)`, `stepMinutesFor(task)`, `formatCompactMoney(minor)`
  - `WidgetSnapshotStore(context)`: `read(ownerEmail)`, `save(ownerEmail, data)`, `clear()`, `cycleAltIndex(ownerEmail, totalCount)`, `readAltIndex(ownerEmail)`, `setStatusNote(ownerEmail, note)`
  - `LifeApiClient`: `fetchWidgetSummary`, `logHabitTier`, `setDayMode`, `logTaskMinutes`, `submitInboxThought`

- [ ] **Step 1: Write failing JUnit tests in `WidgetLogicTest.kt`** covering mode cycle (`steady->shop->deep->heavy_shift->rest->steady`), Elastic vs boolean/limit habit tier cycle, task alternative wrap-around, Tier-3 monolith `+30 хв` vs Tier 1–2 `+15 хв`, compact UAH formatting from minor units, JSON decoding of `WidgetSummaryData`, and `FinancialWidgetSettings` default `allowHome = true`.
- [ ] **Step 2: Run `.\gradlew.bat :app:testDebugUnitTest --tests "com.vvcrm.lifeos.system.WidgetLogicTest"`** — Expected: FAIL (classes not found).
- [ ] **Step 3: Implement `WidgetModels.kt`, `WidgetSnapshotStore.kt`, `LifeApiClient` methods, and `FinancialWidgetPreferences` default `allowHome = true`.**
- [ ] **Step 4: Run `.\gradlew.bat :app:testDebugUnitTest`** — Expected: BUILD SUCCESSFUL, all tests PASS.

---

### Task 3: Android Background Engine — `WidgetSyncWorker` (10-min refresh) & `WidgetActionReceiver`

**Files:**
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/system/WidgetSyncWorker.kt`
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/system/WidgetActionReceiver.kt`
- Modify: `apps/life-os/app/proguard-rules.pro`

**Interfaces:**
- Consumes: `SessionCoordinator.ensureFresh`, `LifeStorage`, `LifeApiClient`, `WidgetSnapshotStore`, `WidgetLogic`, `WidgetUpdater.refreshAll(context)`
- Produces:
  - `WidgetSyncWorker`: `schedule(context)` (10-min self-chaining `OneTimeWorkRequest` + 15-min `PeriodicWorkRequest`), `enqueueImmediate(context)`, `cancel(context)`, `syncOnce(context)`
  - `WidgetActionReceiver`: PendingIntent builders `refreshIntent`, `completeTaskIntent`, `addMinutesIntent`, `nextAltIntent`, `cycleModeIntent`, `cycleHabitIntent`, `toggleMoneyMetricIntent`

- [ ] **Step 1: Implement `WidgetSyncWorker.kt`** with `SessionCoordinator` mutex + 401 force-refresh retry, saving snapshot to `WidgetSnapshotStore`, updating all widgets via `WidgetUpdater.refreshAll(applicationContext)`, and rescheduling the next 10-min `OneTimeWorkRequest` while a session exists.
- [ ] **Step 2: Implement `WidgetActionReceiver.kt`** handling all 7 widget broadcast actions via `goAsync()` + coroutine on `Dispatchers.IO`, in-flight action guard against double-taps, optimistic status feedback, and automatic `syncOnce` refresh after mutations.
- [ ] **Step 3: Add R8 keep rule for `WidgetSyncWorker` in `apps/life-os/app/proguard-rules.pro`.**

---

### Task 4: Transparent Native Compose Overlay (`QuickWidgetSheetActivity`)

**Files:**
- Create: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/ui/QuickWidgetSheetActivity.kt`
- Modify: `apps/life-os/app/src/main/res/values/themes.xml`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/system/LifeShortcutIntents.kt`

**Interfaces:**
- Consumes: `LifeStorage`, `SessionCoordinator`, `LifeApiClient`, `WidgetSnapshotStore`, `WalletJournal`, `QuickCapturePreferences`, `LocalDictation`, `Money`, `WidgetSyncWorker.enqueueImmediate`
- Produces:
  - `QuickWidgetSheetActivity.pendingIntent(context, mode, requestCode)` with modes `MODE_EXPENSE`, `MODE_INCOME`, `MODE_INBOX`, `MODE_TASK`

- [ ] **Step 1: Add translucent theme `Theme.LifeOS.QuickSheet` to `themes.xml`.**
- [ ] **Step 2: Implement `QuickWidgetSheetActivity.kt`** with Rhythm 2.0 Craft Edition bottom sheet UI:
  - **Expense / Income tab:** autofocus numeric amount field + `LocalDictation`, 1-tap account chips + top-8 category chips (pre-selected from `QuickCapturePreferences` / snapshot / cached wallet), optional 1-line comment, stable UUID per draft, explicit «Зберегти витрату/дохід» submit; falls back cleanly to Keystore-encrypted `WalletJournal` queue when offline/network fails, updates widget snapshot queue counter and triggers `WidgetSyncWorker.enqueueImmediate`, shows brief Toast and finishes back to home screen.
  - **Inbox / Task tab:** segmented switch `Думка / Ідея` ↔ `Задача`, autofocus title + `LocalDictation`; for Thought: optional note (`text`) + area chips → `POST /api/life/inbox` (or Keystore `INBOX_QUEUE` offline); for Task: quick chips (`Сьогодні / Завтра / Без дати`, `10 хв / 20 хв / 1 год`, priority) → `POST /api/life/tasks` (offline offers 1-tap save to offline Inbox queue so text is never lost).
  - Signed-out state offers 1-tap open `MainActivity` login.

---

### Task 5: 8 Live Craft Edition `RemoteViews` Widgets, XML Layouts & App Lifecycle Wiring

**Files:**
- Create drawables: `life_widget_surface_dark.xml`, `life_widget_pill.xml`, `life_widget_pill_dark.xml`, `life_widget_pill_accent.xml`, `life_widget_pill_green.xml`, `life_widget_pill_blue.xml`, `life_widget_pill_amber.xml`
- Modify: `life_widget_surface.xml`, `life_system_strings.xml`, `res/xml/life_widget_*.xml` (resize modes & target cells)
- Create: `res/xml/life_widget_habits.xml`
- Create layouts: `life_widget_capture_layout.xml`, `life_widget_next_layout.xml`, `life_widget_today_layout.xml`, `life_widget_money_layout.xml`, `life_widget_habits_layout.xml`, `life_widget_goals_layout.xml`, `life_widget_stuck_layout.xml`, `life_widget_universal_layout.xml`
- Modify: `apps/life-os/app/src/main/java/com/vvcrm/lifeos/system/LifeWidgetProvider.kt` (all 7 existing classes + `HabitsWidget` + `WidgetUpdater`)
- Modify: `apps/life-os/app/src/main/AndroidManifest.xml` (register `HabitsWidget`, `WidgetActionReceiver`, `QuickWidgetSheetActivity`)
- Modify: `MainActivity.kt`, `LifeViewModel.kt`, `NativeControlsSheet.kt`, `DeviceActions.kt`, `HealthSyncWorker.kt`

- [ ] **Step 1: Create Craft Edition widget drawables and 8 specialized XML layouts** with clear typography, tabular figures, clean empty/logged-out states, and ≥44dp touch targets on action buttons.
- [ ] **Step 2: Rewrite `LifeWidgetProvider.kt`** with `WidgetUpdater.refreshAll(context)` rendering live `WidgetSnapshotStore` data + offline queue counts + 1-tap `WidgetActionReceiver` and `QuickWidgetSheetActivity` intents across all 8 widgets.
- [ ] **Step 3: Wire manifest + app lifecycle:** schedule 10-min `WidgetSyncWorker` on sign-in, `enqueueImmediate` on `onResume` / `HealthSyncWorker` completion / `FinancialWidgetPreferences` change / `LifeViewModel` mutations, clear `WidgetSnapshotStore` + cancel `WidgetSyncWorker` + redraw all 8 widgets on `logout()`.
- [ ] **Step 4: Run `.\gradlew.bat :app:testDebugUnitTest`** — Expected: PASS.

---

### Task 6: Version 2.1.0 (21), Full Verification, Release APK, Review Pass & Handoff

**Files:**
- Modify: `apps/life-os/app/build.gradle.kts` (`versionCode = 21`, `versionName = "2.1.0"`)
- Modify: `src/app/life-app/page.tsx` (update badge & highlights to `2.1.0` interactive widgets)
- Update: `public/downloads/life-os.apk` (from `assembleRelease`)
- Create: `docs/life-os/qa/2027-01-02-android-v21-interactive-widgets.md`
- Modify: `docs/life-os/spec/00-CONTINUE.md` (Checkpoint 116)

- [ ] **Step 1: Bump version to `2.1.0 (21)` and update `/life-app` highlights.**
- [ ] **Step 2: Run full verification suite:**
  - `npx.cmd vitest run src/lib/__tests__/life-`
  - `npx.cmd tsc --noEmit`
  - `npx.cmd eslint <all touched web files>`
  - `IMPECCABLE_CONTEXT_DIR=docs/life-os/design npx.cmd --yes impeccable --json src/app/life-app/page.tsx`
  - `npm.cmd run build`
  - `.\gradlew.bat :app:testDebugUnitTest :app:assembleRelease`
- [ ] **Step 3: Copy release APK to `public/downloads/life-os.apk`, record size and SHA-256.**
- [ ] **Step 4: Perform thorough whole-diff review against the Review Focus checklist, fix any Critical/Important findings via TDD, re-verify green suite, record QA report + Checkpoint 116, and ask owner before push/prod deploy.**
