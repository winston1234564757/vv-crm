# Life OS V2 · 6-рівнева ієрархія, 3 рівні складності та глобальні режими OS — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deliver a unified 3-level complexity model (`complexity_tier: 1 | 2 | 3`) across all 6 Life OS layers (`Dreams → Goals → Projects → Tasks → Templates Between Clients → Elastic Habits`), multi-session monolithic tasks (2–12+ hours) with `GlobalFocusTimer` logging, and a global 5-mode manual OS switcher inside `LifeShell`.

**Architecture:** One additive, backward-compatible Postgres migration (`20270102000000_life_v2_hierarchy_tiers.sql`) extends `life_tasks`, `life_projects`, `life_aims`, `life_habits`, `life_habit_logs` and creates `life_task_templates` with RLS and idempotent backfills. Pure domain modules (`hierarchy.ts`, `day-focus.ts`, `task-templates.ts`, `habits-elastic.ts`, `aims.ts`) carry all ranking, duration parsing, streak, and deduplication logic under Vitest TDD, while a single `LifeModeProvider` in `LifeShell` synchronizes all routes (`/life`, `/life/tasks`, `/life/habits`, `/life/plans`, `QuickCaptureSheet`) against `setTodayModeAction`.

**Tech Stack:** Next.js 16 App Router (Server Components & Server Actions), React 19, TypeScript (strict, zero `any`), Tailwind CSS + CSS Modules (Craft Edition tokens in `docs/life-os/design/DESIGN.md`), Supabase Postgres + RLS, Zod v4, Vitest, Lucide icons.

**Spec:** [docs/superpowers/specs/2027-01-01-life-os-hierarchy-modes-design.md](file:///c:/Users/Vitossik/vv-crm/docs/superpowers/specs/2027-01-01-life-os-hierarchy-modes-design.md)

---

## Global Constraints

- **TypeScript strictness:** Zero `any` anywhere; keep `src/types/database.ts` aligned 1:1 with live Postgres schema.
- **Scope boundary:** NEVER modify or stage unrelated MobiMarket CRM files (`src/components/shop/*`, `src/lib/bridge.ts`, `src/lib/data-*`, `src/lib/__tests__/crm-expense.test.ts`, `docs/SHOP-*`, `shop-ux-plan.md`, `AGENTS.md`, `GPT.MD`).
- **Privacy (`GPT.MD §6`):** Zero personal owner names, shop names, personal debts, or private notes in migrations, starter presets, tests, or UI copy.
- **APK `1.9.3` compatibility:** Additive-only SQL columns (`DEFAULT` or nullable), no breaking REST contract changes, no fragile dual-write into `life_plans.body.habits` (one-time idempotent catch-up backfill in migration, clean web cutover to V2 `life_habits`).
- **Server Action safety:** Always call `requireLifePageUser()` BEFORE `try`, call `unstable_rethrow(error)` inside `catch`, return typed result objects (never uncaught `Promise<void>`), validate inputs with Zod, and call `revalidatePath(...)`.
- **UI & A11y Craft canon:** Follow `docs/life-os/design/DESIGN.md` — calm 3-tier indicators (no neon badge traffic light), zero `window.confirm()`, `IMPECCABLE_CONTEXT_DIR=docs/life-os/design npx.cmd --yes impeccable --json` must return `[]`, Ukrainian UI copy (`Europe/Kyiv`, `pluralUk`), zero dev jargon.
- **Test command:** Always run scoped Life OS suite `npx.cmd vitest run src/lib/__tests__/life-` (pre-existing unrelated `crm-expense.test.ts` is out of scope).

## Review Focus

1. **Dirty or extreme duration strings in free task duration input:** Inputs like `"4г"`, `"1,5 год"`, `"1г 30хв"`, `"90хв"`, `"240"`, `"0"`, `"-15"`, `"1500"`, `"abc"`, `""` must parse deterministically to integer minutes `1..1440` or return `null` (never `NaN`, `0`, or `> 1440`). *(Pinned in Task 2.)*
2. **5×5 OS mode transition residue across `rhythm.shifts` & `dayChoices`:** Leaving `heavy_shift` for `deep`/`steady`/`shop`/`rest` must strip `today` from `rhythm.shifts`; choosing `deep` must never round-trip back to `steady` or `shop` on SSR reload; `setTodayModeAction` must revalidate `/life` layout so all routes stay in sync. *(Pinned in Task 3.)*
3. **Monolith session logging cap & partial timer stop:** Stopping a 45-minute `GlobalFocusTimer` after 12 minutes must offer `+12 хв у задачу` (real elapsed `>= 1`, never 45); repeated logging must cap cleanly at `10080` and never auto-close the task to `done` without explicit click. *(Pinned in Task 5.)*
4. **Elastic Habits `kind='limit'` zero-consumption & weekly-target streaks:** Logging `0` consumed units on a `limit` habit must yield `tier_level = 3` (Макс, streak alive), exceeding `mini_value` must record `tier_level = 0` (breaks streak while keeping spend count for `cost_per_unit_minor`), and a `weekly_target < 7` habit must count consecutive ISO Mon–Sun weeks without breaking on rest days. *(Pinned in Task 7.)*
5. **Goal task deduplication & `rest` mode untagged task safety:** A task carrying both `aim_id` and `project_id` under the same Goal must be counted once in `computeAimProgressMap`; tasks with `area = null` must NEVER be hidden as work in `rest` mode (only explicit `area === 'shop'` on task, project, or linked aim counts as work). *(Pinned in Tasks 4 & 9.)*

---

## File Structure

### New Files
- `supabase/migrations/20270102000000_life_v2_hierarchy_tiers.sql` — Additive SQL migration for all 6 layers, RLS, partial indexes, triggers, and idempotent backfills.
- `src/lib/life/domain/hierarchy.ts` — Shared 3-tier metadata, `parseDurationInput`, `formatDurationUk`, `inferTaskTier`, `defaultTaskDraftForMode`, `computeMonolithProgress`, `isWorkTask`, `OS_MODE_META`.
- `src/lib/life/domain/task-templates.ts` — `LifeTaskTemplateRow`, starter preset catalog (universal Ukrainian presets), mode filtering & step normalization.
- `src/lib/life/services/task-templates.ts` — CRUD & execution (`done_now` / `spawn_task`) for `life_task_templates`.
- `src/lib/life/domain/habits-elastic.ts` — Mode-to-default-tier mapping, numeric threshold auto-tiering, `limit` tiering & savings math, daily & ISO-weekly streak engine.
- `src/components/life/LifeModeContext.tsx` — Single global `LifeModeProvider` + `useLifeMode()` + optimistic mode switcher pill/drawer UI.
- `src/components/life/tasks/TaskTemplatesPanel.tsx` — 3-tier Templates Between Clients tab (in `/life/tasks`) + compact pinned strip (on `/life` in `shop` mode).
- `src/app/life/(app)/habits/actions.ts` — Zod-validated Server Actions for Elastic Habits CRUD + 1-click tier/value logging.
- `src/components/life/habits/HabitsWorkspace.tsx` — AAA Craft Elastic Habits workspace replacing legacy `PersonalPage`.
- Unit tests:
  - `src/lib/__tests__/life-hierarchy.test.ts`
  - `src/lib/__tests__/life-task-templates.test.ts`
  - `src/lib/__tests__/life-habits-elastic.test.ts`

### Modified Files
- `src/types/database.ts` — Sync new columns & `life_task_templates` table types.
- `src/lib/life/domain/tasks.ts`, `src/lib/life/validation/tasks.ts`, `src/lib/life/services/tasks.ts`, `src/lib/life/services/projects.ts` — `complexity_tier`, `logged_minutes`, `aim_id`, `life_projects.area`, `logTaskMinutes`.
- `src/lib/life/domain/day-focus.ts`, `src/lib/life/domain/today-view.ts` — Exact 5-mode precedence rules (`shop`/`deep`/`heavy_shift`/`rest`/`steady`), `partitionTasksForMode`, `weekly_target` & `tier_level >= 1` habit summary.
- `src/app/life/(app)/layout.tsx`, `src/app/life/(app)/actions.ts`, `src/components/life/LifeShell.tsx` — Global `LifeModeProvider`, desktop/mobile mode switcher, `revalidatePath('/life', 'layout')`.
- `src/components/life/ui/GlobalFocusTimer.tsx` — Real `elapsedMinutes` tracking + `+N хв у задачу` credit action.
- `src/app/life/(app)/tasks/actions.ts`, `src/app/life/(app)/tasks/page.tsx`, `src/components/life/tasks/TaskBrowser.tsx`, `src/components/life/tasks/TaskDetailDrawer.tsx`, `src/components/life/tasks/TaskDetailForm.tsx`, `src/components/life/QuickCaptureSheet.tsx` — 3-tier tasks, 4h monoliths, templates tab, mode-aware spoilers.
- `src/app/life/(app)/page.tsx`, `src/components/life/today/TodayWorkspace.tsx` — Consume `useLifeMode()`, `availableMinutes = 20` in `shop`, pinned Templates strip in `shop`, Elastic 1-click habits widget.
- `src/lib/life/services/habits.ts`, `src/app/life/(app)/habits/page.tsx`, `src/app/life/(app)/progress/page.tsx`, `src/app/life/(app)/analytics/page.tsx` — V2 Elastic Habits cutover.
- `src/lib/life/domain/aims.ts`, `src/lib/life/services/aims.ts`, `src/app/life/(app)/plans/actions.ts`, `src/app/life/(app)/plans/page.tsx`, `src/components/life/plans/PlansV2Workspace.tsx` — Stage 2: 3-tier Dreams, 4/12/52w Goals (+ direct `aim_id` tasks, WOOP, habit badges) & 3-tier Projects (`area`, hidden passport on Tier 1).

---

## STAGE 1 · Global OS Modes + Execution Core (Tasks, Monoliths, Templates, Elastic Habits)

### Task 1: Additive SQL Migration & Core Schema Types

**Files:**
- Create: `supabase/migrations/20270102000000_life_v2_hierarchy_tiers.sql`
- Modify: `src/types/database.ts`
- Modify: `src/lib/life/domain/tasks.ts:7-60`
- Modify: `src/lib/life/validation/tasks.ts:50-175`
- Test: `src/lib/__tests__/life-tasks-validation.test.ts`

**Interfaces:**
- Produces:
  - SQL columns on `life_tasks` (`complexity_tier smallint default 2`, `logged_minutes integer default 0`, `aim_id uuid null`), `life_projects` (`complexity_tier smallint default 2`, `area text null`), `life_aims` (`complexity_tier smallint default 2`, `sprint_weeks smallint null`, `obstacle text default ''`, `if_then_plan text default ''`), `life_habits` (`complexity_tier smallint default 1`, `weekly_target smallint default 7`, `mini_label/plus_label/elite_label text default ''`, `mini_value/plus_value/elite_value numeric(12,2) null`, `steps jsonb default '[]'`, `linked_aim_id uuid null`), `life_habit_logs` (`tier_level smallint default 2 check (0..3)`), and table `life_task_templates` with RLS + partial index + `updated_at` trigger.
  - `LifeTaskRow` extended with `complexity_tier?: 1 | 2 | 3`, `logged_minutes?: number`, `aim_id?: string | null`; `TASK_V2_COLUMNS` includes `complexity_tier, logged_minutes, aim_id`.
  - `LifeProjectRow` extended with `complexity_tier?: 1 | 2 | 3`, `area?: string | null`; `PROJECT_V2_COLUMNS` includes `complexity_tier, area`.
  - Zod schemas `taskCreateSchema`, `taskUpdateSchema`, `projectCreateSchema`, `projectUpdateSchema` accepting new additive fields.

- [ ] **Step 1: Write failing validation tests in `src/lib/__tests__/life-tasks-validation.test.ts`**

Add tests asserting:
- `taskCreateSchema` accepts `complexity_tier: 3`, `estimated_minutes: 240`, `logged_minutes: 60`, `aim_id: validUuid` and rejects `complexity_tier: 4` or `logged_minutes: 20000`.
- `projectCreateSchema` accepts `complexity_tier: 1`, `area: 'shop'` and rejects invalid `area: 'invalid_area'`.

- [ ] **Step 2: Run validation test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-tasks-validation.test.ts`
Expected: FAIL (new fields rejected or stripped).

- [ ] **Step 3: Author `supabase/migrations/20270102000000_life_v2_hierarchy_tiers.sql`**

Load `supabase` and `supabase-postgres-best-practices` skills first. Write idempotent SQL (`IF NOT EXISTS`, guarded `do $$` constraint blocks):
1. `alter table public.life_tasks` adding `complexity_tier`, `logged_minutes`, `aim_id references public.life_aims(id) on delete set null`, check constraints, partial index `life_tasks_user_aim_idx on public.life_tasks (user_id, aim_id) where deleted_at is null and aim_id is not null`, and idempotent backfill (`interruptible = true or estimated_minutes <= 20 → 1`, `estimated_minutes >= 120 → 3`).
2. `alter table public.life_projects` adding `complexity_tier` (`1..3`, default `2`) and `area` (10-area check constraint matching `life_tasks_area_check`).
3. `alter table public.life_aims` adding `complexity_tier` (`1..3`, default `2`), `sprint_weeks` (`in (4, 12, 52)`), `obstacle` (`<= 600`), `if_then_plan` (`<= 600`).
4. `alter table public.life_habits` adding `complexity_tier` (`1..3`, default `1`), `weekly_target` (`1..7`, default `7`), `mini_label/plus_label/elite_label` (`<= 120`), `mini_value/plus_value/elite_value numeric(12,2)`, `steps jsonb not null default '[]'::jsonb`, `linked_aim_id uuid references public.life_aims(id) on delete set null` + partial index + idempotent backfill copying `target_value::smallint` into `weekly_target` where `target_value between 1 and 7`.
5. `alter table public.life_habit_logs` adding `tier_level smallint not null default 2 check (tier_level between 0 and 3)`.
6. Idempotent catch-up backfill from `public.life_plans.body->'habits'` into `life_habits` and `life_habit_logs` (`on conflict do nothing`), matching `20270101120000_life_v2_tables.sql`.
7. `create table if not exists public.life_task_templates` with exact columns from Spec §6, RLS `using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)`, partial index `(user_id, complexity_tier, sort_order) where deleted_at is null and archived_at is null`, and `updated_at` trigger.

- [ ] **Step 4: Update `src/types/database.ts`, `src/lib/life/domain/tasks.ts`, and `src/lib/life/validation/tasks.ts`**

Add new fields to `LifeTaskRow`, `LifeProjectRow`, `TASK_V2_COLUMNS`, `PROJECT_V2_COLUMNS`, `src/types/database.ts`, and Zod schemas (`complexityTierSchema`, `loggedMinutesSchema`, `lifeAreaEnum`, `aim_id`).

- [ ] **Step 5: Run validation tests & typecheck**

Run: `npx.cmd vitest run src/lib/__tests__/life-tasks-validation.test.ts` and `npx.cmd tsc --noEmit`
Expected: PASS, exit 0.

- [ ] **Step 6: Commit Task 1**

```powershell
git add supabase/migrations/20270102000000_life_v2_hierarchy_tiers.sql src/types/database.ts src/lib/life/domain/tasks.ts src/lib/life/validation/tasks.ts src/lib/__tests__/life-tasks-validation.test.ts
git commit -m "feat(life-os): add additive SQL migration and types for 6-tier hierarchy and templates"
```

---

### Task 2: Complexity Tier & Duration Domain Engine (`hierarchy.ts`)

**Files:**
- Create: `src/lib/life/domain/hierarchy.ts`
- Test: `src/lib/__tests__/life-hierarchy.test.ts`

**Interfaces:**
- Consumes: `DayFocusMode` from `@/lib/life/domain/day-focus`, `LifeTaskRow`, `LifeProjectRow` from `@/lib/life/domain/tasks`.
- Produces (exported from `src/lib/life/domain/hierarchy.ts`):
  - `ComplexityTier = 1 | 2 | 3`
  - `parseDurationInput(raw: string): number | null`
  - `formatDurationUk(minutes: number): string`
  - `inferTaskTier(input: { complexity_tier?: number | null; estimated_minutes?: number | null; interruptible?: boolean }): ComplexityTier`
  - `defaultTaskDraftForMode(mode: DayFocusMode): { complexity_tier: ComplexityTier; estimated_minutes: number; interruptible: boolean }`
  - `TASK_TIER_PRESETS: Record<ComplexityTier, readonly number[]>` (`1: [5,10,15,20]`, `2: [30,45,60,90]`, `3: [120,180,240,360]`)
  - `computeMonolithProgress(loggedMinutes: number, estimatedMinutes: number | null): { logged: number; estimated: number; pct: number; readyToComplete: boolean }`
  - `isWorkTask(task: { area?: string | null; project_id?: string | null; aim_id?: string | null }, projectAreaById: ReadonlyMap<string, string | null>, aimAreaById?: ReadonlyMap<string, string | null>): boolean`
  - `OS_MODE_META: Record<DayFocusMode, { label: string; shortLabel: string; description: string; defaultHabitTier: 1 | 2 | 3; timerPresets: readonly number[] }>`
  - `TIER_LABELS` for all 6 layers (`dream`, `goal`, `project`, `task`, `template`, `habit`).

- [ ] **Step 1: Write failing unit tests in `src/lib/__tests__/life-hierarchy.test.ts`**

Cover:
- **Review Focus #1:** `parseDurationInput`: `"4г" → 240`, `"4 год" → 240`, `"1.5г" → 90`, `"1,5 год" → 90`, `"1г 30хв" → 90`, `"45хв" → 45`, `"240" → 240`, `"24г" → 1440`, `"0" → null`, `"-10" → null`, `"1500" → null`, `"abc" → null`, `"" → null`.
- `formatDurationUk`: `15 → "15 хв"`, `90 → "1.5 год"`, `120 → "2 год"`, `135 → "2г 15хв"`.
- `inferTaskTier`: explicit `complexity_tier` wins; otherwise `interruptible || <= 20 → 1`, `>= 120 → 3`, else `2`.
- `defaultTaskDraftForMode`: `shop → { tier: 1, estimated_minutes: 10, interruptible: true }`, `deep → { tier: 3, estimated_minutes: 120, interruptible: false }`, `steady → { tier: 2, estimated_minutes: 45, interruptible: false }`, `heavy_shift → { tier: 1, estimated_minutes: 10, interruptible: true }`, `rest → { tier: 1, estimated_minutes: 15, interruptible: true }`.
- `computeMonolithProgress`: `logged=90, estimated=240 → { pct: 38, readyToComplete: false }`; `logged=240, estimated=240 → { pct: 100, readyToComplete: true }`; `logged=300, estimated=240 → { pct: 100, readyToComplete: true }`.
- `isWorkTask`: `area === 'shop'` true; `project.area === 'shop'` true; `aim.area === 'shop'` true; `area === null` with untagged project **false** (Review Focus #5).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-hierarchy.test.ts`
Expected: FAIL (`Cannot find module '@/lib/life/domain/hierarchy'`).

- [ ] **Step 3: Implement `src/lib/life/domain/hierarchy.ts`**

Implement all exported pure helpers and Ukrainian metadata tables matching Spec §4.1 and §5.1.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx.cmd vitest run src/lib/__tests__/life-hierarchy.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 2**

```powershell
git add src/lib/life/domain/hierarchy.ts src/lib/__tests__/life-hierarchy.test.ts
git commit -m "feat(life-os): add complexity tier, duration parser and OS mode domain helpers"
```

---

### Task 3: Global 5-Mode Persistence & `LifeModeContext` Switcher in `LifeShell`

**Files:**
- Create: `src/components/life/LifeModeContext.tsx`
- Modify: `src/app/life/(app)/actions.ts:86-147`
- Modify: `src/app/life/(app)/layout.tsx:11-50`
- Modify: `src/components/life/LifeShell.tsx:75-250` (and mobile header block)
- Modify: `src/components/life/today/TodayWorkspace.tsx` (consume `useLifeMode()`, remove duplicate mode state)
- Test: `src/lib/__tests__/life-today-view.test.ts`

**Interfaces:**
- Consumes: `OS_MODE_META` from `@/lib/life/domain/hierarchy`, `setTodayModeAction` from `@/app/life/(app)/actions`, `resolveInitialDayMode` from `@/lib/life/domain/today-view`.
- Produces:
  - `LifeModeProvider({ initialMode, today, children })`
  - `useLifeMode(): { mode: DayFocusMode; pending: boolean; setMode: (next: DayFocusMode) => void }`
  - `GlobalModeSwitcher({ variant: 'sidebar' | 'mobile' })` rendered inside `LifeShell`.
  - Pure helper `buildDayModePlanPatch(plan, mode, today)` exported from `src/lib/life/domain/today-view.ts` so the 5×5 round-trip transition matrix is unit-tested directly.

- [ ] **Step 1: Write failing 5×5 mode-transition tests in `src/lib/__tests__/life-today-view.test.ts` (Review Focus #2)**

Assert for EVERY `(fromMode, toMode)` pair across all 5 modes (`steady`, `shop`, `deep`, `heavy_shift`, `rest`):
- Applying `buildDayModePlanPatch(plan, fromMode, '2027-01-01')` then `buildDayModePlanPatch(patched, toMode, '2027-01-01')` causes `resolveInitialDayMode(result, '2027-01-01') === toMode`.
- Specifically verify `heavy_shift → deep` removes `'2027-01-01'` from `rhythm.shifts` and sets `label: 'Глибокий фокус'`, `mode: 'deep'`, `focus: 'balance'`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-today-view.test.ts`
Expected: FAIL (`buildDayModePlanPatch` not exported).

- [ ] **Step 3: Implement `buildDayModePlanPatch` in `today-view.ts` and wire `setTodayModeAction` in `src/app/life/(app)/actions.ts`**

- Update `setTodayModeAction` to use `buildDayModePlanPatch` and call `revalidatePath('/life', 'layout')`.
- Confirm `resolveInitialDayMode` checks `rhythm.shifts` → `choice.focus === 'rest'` → `choice.focus === 'income' || choice.label === 'На зміні'` → `choice.mode === 'deep'` → `choice.mode === 'light'` → `'steady'`.

- [ ] **Step 4: Build `LifeModeContext.tsx` and wire into `layout.tsx`, `LifeShell.tsx`, `TodayWorkspace.tsx`**

- `layout.tsx` computes `initialMode = resolveInitialDayMode(snapshot?.body ?? {}, today)` and passes `initialMode` to `<LifeShell>`.
- `LifeShell.tsx` wraps children in `<LifeModeProvider initialMode={initialMode} today={today}>` and renders `<GlobalModeSwitcher variant="sidebar" />` under `+ Швидкий запис` (desktop) and `<GlobalModeSwitcher variant="mobile" />` inside the sticky mobile header next to `LO`.
- Clicking a mode performs 0ms optimistic context update, calls `setTodayModeAction(next, today)` + `router.refresh()`, and rolls back + emits `LifeToast` on failure.
- `TodayWorkspace.tsx` reads `{ mode, setMode, pending }` from `useLifeMode()` instead of maintaining a separate local `useState(initialMode)`.

- [ ] **Step 5: Run tests & typecheck**

Run: `npx.cmd vitest run src/lib/__tests__/life-today-view.test.ts` and `npx.cmd tsc --noEmit`
Expected: PASS, exit 0.

- [ ] **Step 6: Commit Task 3**

```powershell
git add src/lib/life/domain/today-view.ts src/lib/__tests__/life-today-view.test.ts src/app/life/(app)/actions.ts src/app/life/(app)/layout.tsx src/components/life/LifeModeContext.tsx src/components/life/LifeShell.tsx src/components/life/today/TodayWorkspace.tsx
git commit -m "feat(life-os): add global 5-mode manual OS switcher and LifeModeContext across LifeShell"
```

---

### Task 4: Upgraded `day-focus.ts` & Mode-Aware Partitioning Engine (TDD)

**Files:**
- Modify: `src/lib/life/domain/day-focus.ts`
- Test: `src/lib/__tests__/life-day-focus.test.ts`

**Interfaces:**
- Consumes: `inferTaskTier`, `isWorkTask`, `ComplexityTier` from `@/lib/life/domain/hierarchy`.
- Produces (exported from `src/lib/life/domain/day-focus.ts`):
  - `DayFocusTask` extended with `complexity_tier`, `logged_minutes`, `aim_id`.
  - `DayFocusInput` extended with optional `projectAreaById?: ReadonlyMap<string, string | null>` and `aimAreaById?: ReadonlyMap<string, string | null>`.
  - `DayFocusResult` extended with `hiddenCount: number` and `hiddenLabel: string | null`.
  - `partitionTasksForMode(input: { tasks: T[]; mode: DayFocusMode; today: string; projectAreaById: ReadonlyMap<string, string | null>; aimAreaById?: ReadonlyMap<string, string | null> }): { visible: T[]; tucked: T[]; tuckedLabel: string | null }`.

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/life-day-focus.test.ts`**

Add assertions matching Spec §5.1.1 & Review Focus #5:
- **`shop` mode (`availableMinutes: 20`):** Only `ACTIVE` timeblock or Tier 1 (`<= 20 хв`, interruptible) become `primary`/`alternatives`. Both Tier 2 (45m) and Tier 3 Monolith (240m) are excluded from `primary`/`alternatives` and counted in `hiddenCount` (`hiddenLabel === 'Поза зміною'`).
- **`deep` mode:** A today Tier 3 Monolith (240m, `priority=1`) beats an overdue Tier 1 quick task (5m, `priority=1`), while an overdue critical fire (`priority=3`) or `ACTIVE` timeblock still beats the Monolith.
- **`heavy_shift` mode:** Quiet (`primary === null`, `quiet === true`) when only normal backlog/today tasks exist, EXCEPT an `ACTIVE` timeblock OR a critical deadline (`priority === 3 && due_date <= today`) surfaces as `primary`.
- **`rest` mode + `partitionTasksForMode`:** `selectDayFocus` stays quiet (`quiet === true`, only `ACTIVE` timeblock pierces); `partitionTasksForMode` moves `area === 'shop'` (task or project) into `tucked` (`'Робоче · приховано у вихідний'`) while keeping `area === null` untagged personal tasks in `visible`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-day-focus.test.ts`
Expected: FAIL on the new mode precedence assertions.

- [ ] **Step 3: Implement updated `selectDayFocus` and `partitionTasksForMode` in `src/lib/life/domain/day-focus.ts`**

Follow the exact precedence table from Spec §5.1.1 without breaking existing `ACTIVE` / `WAITING` / `BLOCKED` / `stoppedProjectIds` invariants.

- [ ] **Step 4: Run tests & typecheck**

Run: `npx.cmd vitest run src/lib/__tests__/life-day-focus.test.ts` and `npx.cmd tsc --noEmit`
Expected: PASS, exit 0.

- [ ] **Step 5: Commit Task 4**

```powershell
git add src/lib/life/domain/day-focus.ts src/lib/__tests__/life-day-focus.test.ts
git commit -m "feat(life-os): implement 3-tier mode precedence and task partitioning in day-focus engine"
```

---

### Task 5: 3-Tier Tasks, 4h Monoliths & `GlobalFocusTimer` Session Logging

**Files:**
- Create: `src/lib/life/domain/focus-timer.ts`
- Modify: `src/lib/life/services/tasks.ts`
- Modify: `src/app/life/(app)/tasks/actions.ts`
- Modify: `src/components/life/ui/GlobalFocusTimer.tsx`
- Modify: `src/components/life/tasks/TaskBrowser.tsx`
- Modify: `src/components/life/tasks/TaskDetailDrawer.tsx`
- Modify: `src/components/life/tasks/TaskDetailForm.tsx`
- Modify: `src/components/life/QuickCaptureSheet.tsx`
- Test: `src/lib/__tests__/life-focus-timer.test.ts` (new pure helper tests)

**Interfaces:**
- Consumes: `parseDurationInput`, `formatDurationUk`, `inferTaskTier`, `defaultTaskDraftForMode`, `TASK_TIER_PRESETS`, `computeMonolithProgress` from `hierarchy.ts`; `partitionTasksForMode` from `day-focus.ts`; `useLifeMode` from `LifeModeContext.tsx`.
- Produces:
  - `logTaskMinutes(supabase, userId, id, deltaMinutes)` in `src/lib/life/services/tasks.ts` (clamps `0..10080`, keeps `status` unchanged, revalidates).
  - `logTaskMinutesAction(id: string, deltaMinutes: number): Promise<ActionResult<{ logged_minutes: number }>>` in `src/app/life/(app)/tasks/actions.ts`.
  - Pure exported helpers in `src/lib/life/domain/focus-timer.ts`: `computeElapsedTimerMinutes(totalSeconds: number, remainingSeconds: number): number` (returns `0` if `< 30`s elapsed, else `Math.max(1, Math.round(elapsedSeconds / 60))`) and `clampLoggedMinutes(current: number, delta: number): number` (bounds `0..10080`), both tested in `life-focus-timer.test.ts`.

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/life-focus-timer.test.ts` (Review Focus #3)**

Assert:
- `computeElapsedTimerMinutes(2700, 1980)` (45m timer stopped with 33m left → 12m elapsed) === `12`.
- `computeElapsedTimerMinutes(2700, 0)` === `45`.
- `computeElapsedTimerMinutes(2700, 2690)` (10s elapsed) === `0`.
- `clampLoggedMinutes(90, 60)` === `150`; `clampLoggedMinutes(10050, 60)` === `10080`; `clampLoggedMinutes(15, -30)` === `0`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-focus-timer.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement service & server action updates (`services/tasks.ts`, `tasks/actions.ts`)**

- Persist `complexity_tier`, `logged_minutes`, `aim_id` in `createTask` / `updateTask` (with safe fallback when columns don't exist yet in test/unmigrated envs, matching existing `isMissingColumnError` pattern).
- Add `logTaskMinutes` + `logTaskMinutesAction` (`requireLifePageUser()` before `try`, Zod `z.number().int().min(-1440).max(1440)`).
- Update `quickCreateTaskInlineAction` and `patchTaskInlineAction` to accept `complexity_tier`, `logged_minutes`, `aim_id`.

- [ ] **Step 4: Upgrade `GlobalFocusTimer.tsx`**

- Extract pure `computeElapsedTimerMinutes` into `src/lib/life/domain/focus-timer.ts` (used by `GlobalFocusTimer` and tested in `life-focus-timer.test.ts`).
- When `timer.taskId` is present and elapsed `>= 1` min (both on `done` AND on explicit `✓ Завершити сесію` button while running/paused): show primary button **`+N хв у задачу`** that calls `logTaskMinutesAction(timer.taskId, elapsedMinutes)` + optional `+1 блок` rhythm credit + Toast with Undo (`-N хв`).

- [ ] **Step 5: Upgrade Task UI (`TaskBrowser.tsx`, `TaskDetailDrawer.tsx`, `TaskDetailForm.tsx`, `QuickCaptureSheet.tsx`)**

- Replace rigid `5 / 10 / 30 / 60 хв` row with calm 3-tier selector (`⚡ Швидка` · `🎯 Фокус` · `⛰ Моноліт`), tier-specific duration presets (`TASK_TIER_PRESETS`), and a compact free duration input (`4г`, `1.5г`, `90хв`) validated via `parseDurationInput`.
- Default composer tier/duration reacts automatically to `useLifeMode().mode` via `defaultTaskDraftForMode(mode)` (without overwriting what the user already manually changed!).
- For Tier 3 Monoliths (or `estimated_minutes >= 90`), show a clean Craft progress bar (`1.5 / 4 год · 38%`) on task rows & drawer + 1-click `+30 хв`, `+1 год` (with Undo toast) + «Запустити таймер»; when `readyToComplete`, display subtle `✓ Завершити задачу?` suggestion without auto-closing.
- Apply `partitionTasksForMode` in `TaskBrowser` and `TodayWorkspace` (`availableMinutes = 20` in `shop`) with 1-click collapsible spoiler (`Поза зміною (N)` / `Дрібні задачі (N)` / `Робоче · приховано у вихідний (N)`).

- [ ] **Step 6: Run tests, typecheck & lint**

Run: `npx.cmd vitest run src/lib/__tests__/life-` and `npx.cmd tsc --noEmit`
Expected: PASS, exit 0.

- [ ] **Step 7: Commit Task 5**

```powershell
git add src/lib/life/domain/focus-timer.ts src/lib/life/services/tasks.ts src/app/life/(app)/tasks/actions.ts src/components/life/ui/GlobalFocusTimer.tsx src/components/life/tasks/TaskBrowser.tsx src/components/life/tasks/TaskDetailDrawer.tsx src/components/life/tasks/TaskDetailForm.tsx src/components/life/QuickCaptureSheet.tsx src/components/life/today/TodayWorkspace.tsx src/lib/__tests__/life-focus-timer.test.ts
git commit -m "feat(life-os): add 3-tier tasks, 4h monolith progress tracking and timer session logging"
```

---

### Task 6: Templates Between Clients (`life_task_templates`)

**Files:**
- Create: `src/lib/life/domain/task-templates.ts`
- Create: `src/lib/life/services/task-templates.ts`
- Create: `src/components/life/tasks/TaskTemplatesPanel.tsx`
- Modify: `src/app/life/(app)/tasks/actions.ts`
- Modify: `src/app/life/(app)/tasks/page.tsx`
- Modify: `src/app/life/(app)/page.tsx`
- Modify: `src/components/life/tasks/TaskBrowser.tsx`
- Modify: `src/components/life/today/TodayWorkspace.tsx`
- Test: `src/lib/__tests__/life-task-templates.test.ts`

**Interfaces:**
- Consumes: `ComplexityTier` from `hierarchy.ts`, `createTask` from `services/tasks.ts`, `emitStartFocusTimer` from `GlobalFocusTimer.tsx`, `useLifeMode` from `LifeModeContext.tsx`.
- Produces:
  - `LifeTaskTemplateRow`, `STARTER_TASK_TEMPLATES` (7 universal Ukrainian templates across Tiers 1–3, zero private owner data), `filterTemplatesForMode(templates, mode)`, `normalizeTemplateSteps(raw: string): string[]`.
  - `listTaskTemplates`, `createTaskTemplate`, `updateTaskTemplate`, `deleteTaskTemplate`, `runTaskTemplate` (`mode: 'done_now' | 'today_todo'`, spawns subtasks from `steps` for Tier 2/3).
  - Server actions: `createTaskTemplateAction`, `deleteTaskTemplateAction`, `runTaskTemplateAction`, `seedStarterTemplatesAction`.

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/life-task-templates.test.ts`**

Assert:
- `STARTER_TASK_TEMPLATES` has 6–8 entries spanning Tiers 1, 2, 3 with valid minutes (`1..1440`), valid areas, and zero private identifiers.
- `filterTemplatesForMode(list, 'shop')` prioritizes Tier 1 templates containing `'shop'` in `preferred_modes`.
- `filterTemplatesForMode(list, 'heavy_shift')` returns only templates containing `'heavy_shift'`.
- `normalizeTemplateSteps(" Крок 1 \n\n Крок 2 \n")` → `["Крок 1", "Крок 2"]` (capped at 30 steps, max 200 chars each).

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-task-templates.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `domain/task-templates.ts`, `services/task-templates.ts`, and server actions**

- For `runTaskTemplate(..., { execution: 'done_now', today })`: creates task with `status: 'done'`, `completed_at: now`, `due_date: today` (so it counts in «Виконано сьогодні» without cluttering open `todo` list — Spec §8 Risk 2).
- For `execution: 'today_todo'`: creates root `todo` task on `today` + inserts child subtasks for each entry in `template.steps`.

- [ ] **Step 4: Build `TaskTemplatesPanel.tsx` and wire into `/life/tasks` and `/life`**

- Inside `/life/tasks`: clean `Шаблони` view/tab grouped by Tier 1 (Мікро-тригери), Tier 2 (Чекліст-рутини), Tier 3 (Плейбуки), 1-click starter template import when empty, 2-second `+ Новий шаблон` drawer, `✓ Зроблено зараз` (Tier 1) & `Запустити` (Tier 2/3, with optional timer launch prompt for Tier 3).
- Inside `/life` (`TodayWorkspace`): when `mode === 'shop'`, display a compact pinned 1-click strip of top Tier 1 micro-trigger templates right beneath the Focus Coach card.

- [ ] **Step 5: Run tests & typecheck**

Run: `npx.cmd vitest run src/lib/__tests__/life-task-templates.test.ts` and `npx.cmd tsc --noEmit`
Expected: PASS, exit 0.

- [ ] **Step 6: Commit Task 6**

```powershell
git add src/lib/life/domain/task-templates.ts src/lib/life/services/task-templates.ts src/components/life/tasks/TaskTemplatesPanel.tsx src/app/life/(app)/tasks/actions.ts src/app/life/(app)/tasks/page.tsx src/app/life/(app)/page.tsx src/components/life/tasks/TaskBrowser.tsx src/components/life/today/TodayWorkspace.tsx src/lib/__tests__/life-task-templates.test.ts
git commit -m "feat(life-os): add 3-tier task templates between clients and shop-mode quick strip"
```

---

### Task 7: Elastic Habits Engine & AAA `/life/habits` Workspace + Today Widget

**Files:**
- Create: `src/lib/life/domain/habits-elastic.ts`
- Create: `src/app/life/(app)/habits/actions.ts`
- Create: `src/components/life/habits/HabitsWorkspace.tsx`
- Modify: `src/lib/life/services/habits.ts`
- Modify: `src/lib/life/domain/today-view.ts`
- Modify: `src/app/life/(app)/actions.ts` (update `toggleTodayHabitAction` to accept optional `tierLevel`, `createQuickHabitAction` to set `weekly_target: 5`)
- Modify: `src/app/life/(app)/habits/page.tsx` (replace legacy `<PersonalPage habits />`)
- Modify: `src/components/life/today/TodayWorkspace.tsx` (1-click mode-adapted `М / Н / М+` habit logging)
- Modify: `src/app/life/(app)/progress/page.tsx`, `src/app/life/(app)/analytics/page.tsx` (read V2 `life_habits` + `life_habit_logs` for habit counts)
- Test: `src/lib/__tests__/life-habits-elastic.test.ts`

**Interfaces:**
- Consumes: `OS_MODE_META`, `ComplexityTier` from `hierarchy.ts`; `useLifeMode` from `LifeModeContext.tsx`.
- Produces (exported from `src/lib/life/domain/habits-elastic.ts`):
  - `HabitTierLevel = 0 | 1 | 2 | 3`
  - `resolveDefaultHabitTier(mode: DayFocusMode): 1 | 2 | 3` (`heavy_shift|rest → 1`, `steady|shop → 2`, `deep → 3`)
  - `evaluateHabitLogTier(habit: Pick<LifeHabitRow, 'kind' | 'mini_value' | 'plus_value' | 'elite_value'>, numericValue: number): HabitTierLevel`
  - `isHabitLogCompleted(log: Pick<LifeHabitLogRow, 'tier_level' | 'value'>): boolean` (strictly `tier_level >= 1`)
  - `computeHabitStreak(habit: Pick<LifeHabitRow, 'weekly_target'>, logs: readonly Pick<LifeHabitLogRow, 'logged_on' | 'tier_level' | 'value'>[], today: string): { count: number; unit: 'days' | 'weeks'; currentWeekDone: number; weeklyTarget: number }`
  - `computeLimitSavingsMinor(habit: Pick<LifeHabitRow, 'kind' | 'mini_value' | 'cost_per_unit_minor'>, logs: readonly Pick<LifeHabitLogRow, 'logged_on' | 'value'>[], daysWindow: number, today: string): number`

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/life-habits-elastic.test.ts` (Review Focus #4)**

Assert:
- `resolveDefaultHabitTier`: `heavy_shift → 1`, `rest → 1`, `steady → 2`, `shop → 2`, `deep → 3`.
- Positive numeric habit (`duration`, `mini=10, plus=20, elite=45`): `5 → 0`, `10 → 1`, `25 → 2`, `45 → 3`.
- **Limit habit (`kind='limit'`, `elite=0, plus=1, mini=2`, `cost_per_unit_minor=7500`):** `0 → 3` (Макс, `isHabitLogCompleted === true` even though `value === 0`!), `1 → 2`, `2 → 1`, `3 → 0` (breaks streak!). Savings math reflects avoided units × `cost_per_unit_minor`.
- **Daily streak (`weekly_target=7`):** 3 consecutive days with mixed tiers `1, 3, 2` → `{ count: 3, unit: 'days' }`; missing yesterday + today → `0`; `tier_level: 0` breaks streak.
- **Weekly-aware streak (`weekly_target=3`):** 2 consecutive completed ISO Mon–Sun weeks (`>= 3` logs each, with rest days in between) + 1 day done in current week (still reachable) → `{ count: 2, unit: 'weeks', currentWeekDone: 1, weeklyTarget: 3 }`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-habits-elastic.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `habits-elastic.ts`, update `services/habits.ts` & `today-view.ts`**

- Update `LifeHabitRow` & `LifeHabitLogRow` in `services/habits.ts` with `complexity_tier`, `weekly_target`, `mini/plus/elite_label`, `mini/plus/elite_value`, `steps`, `linked_aim_id`, `tier_level`.
- Update `toggleHabitLog` to support explicit `tier_level` (0..3) and numeric `value` (auto-computing `tier_level` via `evaluateHabitLogTier` when numeric thresholds are defined).
- Update `computeHabitsTodaySummary` in `today-view.ts` to read `weekly_target` (falling back to legacy `target_value` if `1..7`) and count days via `isHabitLogCompleted(log)` (fixing `value === 0` for `limit` habits!) + expose `todayTier: HabitTierLevel | null` and `streak`.

- [ ] **Step 4: Build `habits/actions.ts`, `HabitsWorkspace.tsx`, replace `/life/habits/page.tsx`, upgrade Today widget & `/life/progress`, `/life/analytics`**

Load `impeccable` and `design-engineering` skills before authoring `HabitsWorkspace.tsx`.
- `/life/habits`: Hero summary (today's done / total, active mode recommended tier, weekly matrix with 3 calm green intensities for `Міні / Норма / Макс`), 2-second quick-add bar (`1 поле → Enter`), Craft `DrawerSheet` for editing 3 complexity tiers, `Міні / Норма / Макс` labels & optional numeric thresholds, `steps` ritual checklist, `weekly_target` (1–7), `linked_aim_id` goal selector, and `kind='limit'` cost savings card.
- `/life` (`TodayWorkspace` Habits card): 1-click checkbox completes at `resolveDefaultHabitTier(mode)` (`Міні` on `heavy_shift`/`rest`, `Норма` on `steady`/`shop`, `Макс` on `deep`) + inline compact `М / Н / М+` switcher pill with zero modals.
- Switch `/life/progress` and `/life/analytics` habit reads to `listHabits` + `listHabitLogs` so web screens share one V2 source of truth.

- [ ] **Step 5: Run tests, typecheck & lint**

Run: `npx.cmd vitest run src/lib/__tests__/life-` and `npx.cmd tsc --noEmit`
Expected: PASS, exit 0.

- [ ] **Step 6: Commit Task 7**

```powershell
git add src/lib/life/domain/habits-elastic.ts src/lib/life/services/habits.ts src/lib/life/domain/today-view.ts src/app/life/(app)/actions.ts src/app/life/(app)/habits/actions.ts src/app/life/(app)/habits/page.tsx src/components/life/habits/HabitsWorkspace.tsx src/components/life/today/TodayWorkspace.tsx src/app/life/(app)/progress/page.tsx src/app/life/(app)/analytics/page.tsx src/lib/__tests__/life-habits-elastic.test.ts src/lib/__tests__/life-today-view.test.ts
git commit -m "feat(life-os): build AAA Elastic Habits workspace, streak engine and mode-adapted logging"
```

---

### Task 8: Stage 1 Verification, Live Migration & Craft Audit

**Files:**
- Modify: `docs/life-os/spec/00-CONTINUE.md` (Stage 1 completion checkpoint)

**Interfaces:**
- Consumes: All Stage 1 deliverables (Tasks 1–7).
- Produces: Verified green Stage 1 build + live Supabase schema parity + `impeccable --json = []` audit.

- [ ] **Step 1: Apply additive migration to live Supabase project `oihiryfvnsxdchwymbge` (confirm with owner if required) and verify `information_schema.columns`**

Run SQL verification via `supabase_mcp` (`execute_sql`) confirming every column on `life_tasks`, `life_projects`, `life_aims`, `life_habits`, `life_habit_logs`, and `life_task_templates` + RLS policy exists 1:1.

- [ ] **Step 2: Run full Stage 1 verification suite**

Run:
- `npx.cmd vitest run src/lib/__tests__/life-` → 100% PASS
- `npx.cmd tsc --noEmit` → exit 0
- `npx.cmd eslint` on all touched Life OS files → 0 errors, 0 warnings
- `$env:IMPECCABLE_CONTEXT_DIR='docs/life-os/design'; npx.cmd --yes impeccable --json <modified UI files>` → `[]`
- Grep `window.confirm` across `src/components/life` → `0` hits
- `npm run build` (clean, no competing dev server) → exit 0

- [ ] **Step 3: Checkpoint Stage 1 in `docs/life-os/spec/00-CONTINUE.md` and commit**

```powershell
git add docs/life-os/spec/00-CONTINUE.md
git commit -m "docs(life-os): checkpoint Stage 1 hierarchy, modes, monoliths, templates and elastic habits"
```

---

## STAGE 2 · Strategic Top (`Плани на рік`: 3-Tier Dreams, 4/12/52w Goals + WOOP, 3-Tier Projects)

### Task 9: Strategic Domain & Services (`aims.ts`, `projects.ts`, Deduplicated Goal Tasks & Habit Badges)

**Files:**
- Modify: `src/lib/life/domain/aims.ts`
- Modify: `src/lib/life/services/aims.ts`
- Modify: `src/lib/life/services/projects.ts`
- Modify: `src/app/life/(app)/plans/actions.ts`
- Modify: `src/app/life/(app)/plans/page.tsx`
- Test: `src/lib/__tests__/life-aims.test.ts`

**Interfaces:**
- Consumes: `ComplexityTier` from `hierarchy.ts`, `computeHabitStreak` from `habits-elastic.ts`, `LifeTaskRow.aim_id` & `LifeProjectRow.area` from Task 1.
- Produces:
  - `LifeAimRow` extended with `complexity_tier: ComplexityTier`, `sprint_weeks: 4 | 12 | 52 | null`, `obstacle: string`, `if_then_plan: string`.
  - `computeAimProgressMap(aims, links, tasks)` updated to aggregate **unique tasks by `task.id`** from BOTH `task.aim_id === aim.id` AND `life_aim_projects` (zero double-counting — Review Focus #5).
  - `computeAimHabitBadges(habits, logs, today): Map<string, { habitId: string; title: string; streakCount: number; streakUnit: 'days' | 'weeks'; weekDone: number; weeklyTarget: number }[]>` (display-only consistency badges per `aim_id`, never blended into `%`).
  - `saveAimV2Action` & `quickCreateProjectAction` & `updateProjectMetaAction` accepting `complexity_tier`, `sprint_weeks`, `obstacle`, `if_then_plan`, `area`.

- [ ] **Step 1: Write failing tests in `src/lib/__tests__/life-aims.test.ts` (Review Focus #5)**

Assert:
- Tier 1 Goal (`sprint_weeks=4`, zero projects) with 2 direct `life_tasks` (`aim_id = goal.id`, 1 `done`, 1 `todo`) computes `progressPct === 50`, `doneTasks === 1`, `totalTasks === 2`.
- A Goal that has a task linked BOTH via `task.aim_id = goal.id` AND via `task.project_id` attached in `life_aim_projects` counts that task **strictly once** (`totalTasks === 1`, never `2`).
- `computeAimHabitBadges` groups linked habits by `linked_aim_id` with streak & weekly hit rate without altering `computeAimProgressMap`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx.cmd vitest run src/lib/__tests__/life-aims.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement updates in `domain/aims.ts`, `services/aims.ts`, `services/projects.ts`, `plans/actions.ts`, `plans/page.tsx`**

- Update `AIM_COLUMNS` and `PROJECT_V2_COLUMNS` (with graceful `isMissingColumnError` fallback if needed).
- Load `listHabits` + 28-day `listHabitLogs` in `src/app/life/(app)/plans/page.tsx` so `PlansV2Workspace` renders live consistency pills on Goals.
- Allow `quickCreateTaskV2Action` to accept `aimId` for creating direct tasks on Tier 1 Goals without forcing a project.

- [ ] **Step 4: Run tests & typecheck**

Run: `npx.cmd vitest run src/lib/__tests__/life-aims.test.ts` and `npx.cmd tsc --noEmit`
Expected: PASS, exit 0.

- [ ] **Step 5: Commit Task 9**

```powershell
git add src/lib/life/domain/aims.ts src/lib/life/services/aims.ts src/lib/life/services/projects.ts src/app/life/(app)/plans/actions.ts src/app/life/(app)/plans/page.tsx src/lib/__tests__/life-aims.test.ts
git commit -m "feat(life-os): support 3-tier aims, WOOP, direct goal tasks deduplication and project areas"
```

---

### Task 10: Craft UI for 3-Tier Dreams, Goals & Projects in `PlansV2Workspace` + Final Verification

**Files:**
- Modify: `src/components/life/plans/PlansV2Workspace.tsx`
- Modify: `src/components/life/tasks/ProjectManager.tsx` (allow editing project `complexity_tier` & `area`)
- Modify: `docs/life-os/spec/00-CONTINUE.md` (Final Stage 2 checkpoint)

**Interfaces:**
- Consumes: `TIER_LABELS`, `ComplexityTier` from `hierarchy.ts`; `computeAimHabitBadges` & updated `LifeAimRow` from `aims.ts`; `saveAimV2Action`, `quickCreateProjectAction`, `quickCreateTaskV2Action` from `plans/actions.ts`.
- Produces: Complete 6-layer × 3-tier Craft Edition experience across `/life/plans`, `/life/tasks`, `/life/habits`, `/life`, and `LifeShell`.

- [ ] **Step 1: Upgrade `PlansV2Workspace.tsx` & `ProjectManager.tsx` (progressive disclosure)**

Load `impeccable` and `design-engineering` skills before editing UI:
- **Dreams (3 tiers):** Tier selector (`Бажання 1р.` · `Велика віха 1–3р.` · `Трансформація 3–10р.`), calm level indicator dots (`●` / `●●` / `●●●`), WOOP (`obstacle` / `if_then_plan`) + `estimated_cost_minor` revealed progressively on Tier 3.
- **Goals (3 tiers):** Tier selector (`Ціль-місяць · 4 тиж.` · `Спринт · 12 тиж.` · `Ціль року · 52 тиж.`), sprint filter chip bar (`Усі · 4 тиж. · 12 тиж. · Рік`), direct `+ Задача` inline composer on Tier 1 Goals (`aim_id`), WOOP (`Перешкода` + `План Якщо → То`) on Tier 3 Goals, and calm display-only Elastic Habit consistency badges (`🔥 N дн./тиж. · X/Y`) on Goals with linked habits.
- **Projects (3 tiers + `area`):** Tier selector (`Міні-проєкт` · `Стандартний` · `Комплексний`) and sphere selector `area` (enabling `rest` mode to hide `shop` projects cleanly). Hide full Project Passport collapsible on Tier 1 Mini-projects by default (1-click «Показати паспорт» still available if needed).

- [ ] **Step 2: Run full end-to-end verification (Verification Before Completion)**

Load `verification-before-completion` skill and run fresh commands:
- `npx.cmd vitest run src/lib/__tests__/life-` → 100% PASS
- `npx.cmd tsc --noEmit` → exit 0
- `npx.cmd eslint` across all modified files → 0 errors, 0 warnings
- `$env:IMPECCABLE_CONTEXT_DIR='docs/life-os/design'; npx.cmd --yes impeccable --json src/components/life/LifeModeContext.tsx src/components/life/tasks/TaskTemplatesPanel.tsx src/components/life/habits/HabitsWorkspace.tsx src/components/life/plans/PlansV2Workspace.tsx src/components/life/tasks/TaskBrowser.tsx src/components/life/today/TodayWorkspace.tsx` → `[]`
- `npm run build` → exit 0
- Visual check on local dev server (Desktop 1366px + Mobile 390px) for `/life`, `/life/tasks`, `/life/habits`, `/life/plans`, confirming all 5 modes switch cleanly and zero broken layouts.

- [ ] **Step 3: Checkpoint & commit Stage 2**

Update `docs/life-os/spec/00-CONTINUE.md` with full verification evidence and commit cleanly (strictly Life OS files only).

```powershell
git add src/components/life/plans/PlansV2Workspace.tsx src/components/life/tasks/ProjectManager.tsx docs/life-os/spec/00-CONTINUE.md
git commit -m "feat(life-os): complete Stage 2 3-tier Dreams, Goals with WOOP and Projects in PlansV2"
```
