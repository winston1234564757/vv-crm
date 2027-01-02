import type { DayFocusMode } from '@/lib/life/domain/day-focus';

export type JorvisTone = 'brother' | 'coach' | 'calm';

export type JorvisMemoryCategory =
  | 'pattern'
  | 'excuse'
  | 'strength'
  | 'commitment'
  | 'preference';

export type JorvisInsightKind = 'daily_pulse' | 'roast' | 'weekly_audit';

export type JorvisActionStatus = 'none' | 'pending' | 'applied' | 'partial' | 'dismissed';

export type JorvisArea =
  | 'personal'
  | 'finance'
  | 'shop'
  | 'health'
  | 'kitchen'
  | 'car'
  | 'home'
  | 'people'
  | 'growth';

export type JorvisActionBase<TType extends string, TPayload> = {
  id: string;
  type: TType;
  label: string;
  summary: string;
  area?: JorvisArea;
  isMoney?: boolean;
  ref_id?: string;
  payload: TPayload;
};

export type CreateDreamPayload = {
  ref_id?: string;
  title: string;
  area: JorvisArea;
  horizon_years: 1 | 3 | 5 | 10;
  complexity_tier: 1 | 2 | 3;
  description?: string;
  motivation?: string;
  estimated_cost_minor?: number | null;
  obstacle?: string;
  if_then_plan?: string;
};

export type CreateGoalPayload = {
  ref_id?: string;
  parent_ref_id?: string;
  parent_id?: string;
  title: string;
  area: JorvisArea;
  sprint_weeks: 4 | 12 | 52;
  complexity_tier: 1 | 2 | 3;
  target_date?: string | null;
  target_value?: number | null;
  unit?: string;
  description?: string;
  obstacle?: string;
  if_then_plan?: string;
};

export type CreateProjectPayload = {
  ref_id?: string;
  aim_ref_id?: string;
  aim_id?: string;
  name: string;
  area: JorvisArea;
  complexity_tier: 1 | 2 | 3;
  description?: string;
  expected_result?: string;
};

export type CreateTaskPayload = {
  ref_id?: string;
  project_ref_id?: string;
  project_id?: string;
  aim_ref_id?: string;
  aim_id?: string;
  title: string;
  area?: JorvisArea;
  priority: 0 | 1 | 2 | 3;
  due_date?: string | null;
  estimated_minutes?: number | null;
  complexity_tier: 1 | 2 | 3;
  interruptible: boolean;
  notes?: string;
  subtasks?: string[];
};

export type UpdateTaskPayload = {
  task_id: string;
  title?: string;
  due_date?: string | null;
  priority?: 0 | 1 | 2 | 3;
  status?: 'todo' | 'done';
  estimated_minutes?: number | null;
  add_minutes?: number;
};

export type CreateTaskTemplatePayload = {
  title: string;
  area?: JorvisArea;
  estimated_minutes: number;
  complexity_tier: 1 | 2 | 3;
  interruptible: boolean;
  steps?: string[];
  preferred_modes?: DayFocusMode[];
};

export type CreateHabitPayload = {
  title: string;
  area: JorvisArea;
  kind: 'boolean' | 'count' | 'duration' | 'limit';
  complexity_tier: 1 | 2 | 3;
  weekly_target: number;
  mini_label?: string;
  plus_label?: string;
  elite_label?: string;
  target_value?: number | null;
  unit?: string;
  cost_per_unit_minor?: number | null;
  linked_aim_ref_id?: string;
  linked_aim_id?: string;
};

export type CreateAreaEntityPayload = {
  ref_id?: string;
  area: JorvisArea;
  kind: 'person' | 'vehicle' | 'household' | 'recipe' | 'skill';
  title: string;
  notes?: string;
  metadata?: Record<string, unknown>;
};

export type CreateAreaEventPayload = {
  area: JorvisArea;
  kind: string;
  entity_ref_id?: string;
  entity_id?: string;
  project_ref_id?: string;
  project_id?: string;
  title: string;
  body?: string;
  occurred_on: string;
  due_date?: string | null;
  estimate_minor?: number | null;
};

export type CreateJournalEntryPayload = {
  kind: 'thought' | 'note' | 'diary' | 'win' | 'experiment';
  title: string;
  text: string;
  area?: JorvisArea;
  hypothesis?: string;
};

export type CreateDayRulePayload = {
  title: string;
  trigger: 'morning' | 'workday' | 'weekend' | 'evening';
  sleepUnderMinutes?: number | null;
  overdueTasksGte?: number | null;
  freeMoneyUnderMinor?: number | null;
  heavyShift?: boolean;
  recommendMode: DayFocusMode;
  habitTier: 1 | 2 | 3;
  message: string;
};

export type CreateTransactionPayload = {
  kind: 'expense' | 'income';
  amount_minor: number;
  account_id?: string;
  account_name?: string;
  category_name: string;
  occurred_on: string;
  note?: string;
};

export type SaveMemoryPayload = {
  category: JorvisMemoryCategory;
  fact: string;
  evidence?: string;
  importance: 1 | 2 | 3 | 4 | 5;
  pinned?: boolean;
};

export type JorvisActionItem =
  | JorvisActionBase<'create_dream', CreateDreamPayload>
  | JorvisActionBase<'create_goal', CreateGoalPayload>
  | JorvisActionBase<'create_project', CreateProjectPayload>
  | JorvisActionBase<'create_task', CreateTaskPayload>
  | JorvisActionBase<'update_task', UpdateTaskPayload>
  | JorvisActionBase<'create_task_template', CreateTaskTemplatePayload>
  | JorvisActionBase<'create_habit', CreateHabitPayload>
  | JorvisActionBase<'create_area_entity', CreateAreaEntityPayload>
  | JorvisActionBase<'create_area_event', CreateAreaEventPayload>
  | JorvisActionBase<'create_journal_entry', CreateJournalEntryPayload>
  | JorvisActionBase<'create_day_rule', CreateDayRulePayload>
  | JorvisActionBase<'create_transaction', CreateTransactionPayload>
  | JorvisActionBase<'save_memory', SaveMemoryPayload>;

export type JorvisActionProposal = {
  id: string;
  title: string;
  summary: string;
  actions: JorvisActionItem[];
};

export type JorvisToolTraceItem = {
  name: string;
  label: string;
  summary: string;
  durationMs: number;
};

export type JorvisAppliedItem = {
  actionId: string;
  type: JorvisActionItem['type'];
  ok: boolean;
  entityId?: string;
  href?: string;
  title: string;
  error?: string;
};

export type JorvisAppliedResult = {
  appliedAt: string;
  items: JorvisAppliedItem[];
  succeeded: number;
  failed: number;
};

export type JorvisSettingsRow = {
  user_id: string;
  tone: JorvisTone;
  auto_daily_pulse: boolean;
  show_home_card: boolean;
  custom_instructions: string;
  updated_at: string;
};

export type JorvisThreadRow = {
  id: string;
  user_id: string;
  title: string;
  context_route: string | null;
  pinned: boolean;
  last_message_at: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type JorvisMessageRow = {
  id: string;
  thread_id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  tool_trace: JorvisToolTraceItem[];
  action_proposal: JorvisActionProposal | null;
  action_status: JorvisActionStatus;
  applied_result: JorvisAppliedResult | null;
  model: string | null;
  usage_tokens: { prompt?: number; output?: number; total?: number } | null;
  created_at: string;
};

export type JorvisMemoryRow = {
  id: string;
  user_id: string;
  category: JorvisMemoryCategory;
  fact: string;
  evidence: string;
  importance: number;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
};

export type JorvisInsightRow = {
  id: string;
  user_id: string;
  kind: JorvisInsightKind;
  day: string;
  tone: JorvisTone;
  headline: string;
  body: string;
  metrics_snapshot: Record<string, unknown>;
  action_proposal: JorvisActionProposal | null;
  action_status: JorvisActionStatus;
  applied_result: JorvisAppliedResult | null;
  dismissed_at: string | null;
  created_at: string;
};

export type JorvisStreamEvent =
  | { type: 'meta'; threadId: string; userMessageId: string; model: string }
  | { type: 'tool_start'; name: string; label: string }
  | { type: 'tool_done'; trace: JorvisToolTraceItem }
  | { type: 'delta'; text: string }
  | { type: 'proposal'; proposal: JorvisActionProposal }
  | { type: 'done'; message: JorvisMessageRow }
  | { type: 'error'; message: string; code?: string };
