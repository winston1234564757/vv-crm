import { LifeApiError } from '@/lib/life/api/response';
import type { LifeSupabase } from '@/lib/life/supabase/server';
import type {
  JorvisActionProposal,
  JorvisActionStatus,
  JorvisAppliedResult,
  JorvisInsightKind,
  JorvisInsightRow,
  JorvisMemoryCategory,
  JorvisMemoryRow,
  JorvisMessageRow,
  JorvisSettingsRow,
  JorvisThreadRow,
  JorvisTone,
  JorvisToolTraceItem,
} from './types';

type PostgrestErr = { code?: string; message?: string } | null;

type UntypedQueryResult<T> = Promise<{ data: T | null; error: PostgrestErr }>;

type UntypedQueryBuilder = {
  select: (cols: string) => UntypedQueryBuilder;
  insert: (row: Record<string, unknown>) => UntypedQueryBuilder;
  update: (patch: Record<string, unknown>) => UntypedQueryBuilder;
  upsert: (row: Record<string, unknown>, opts?: { onConflict?: string }) => UntypedQueryBuilder;
  delete: () => UntypedQueryBuilder;
  eq: (col: string, val: unknown) => UntypedQueryBuilder;
  is: (col: string, val: null) => UntypedQueryBuilder;
  order: (col: string, opts?: { ascending?: boolean }) => UntypedQueryBuilder;
  limit: (n: number) => UntypedQueryBuilder;
  single: <T>() => UntypedQueryResult<T>;
  maybeSingle: <T>() => UntypedQueryResult<T>;
  then: <T>(
    onfulfilled?: (value: { data: unknown[] | null; error: PostgrestErr }) => T | PromiseLike<T>,
  ) => Promise<T>;
};

/**
 * Isolated helper for life_ai_* tables so we never touch src/types/database.ts
 * while parallel CRM work is uncommitted in the repository.
 */
function aiTable(supabase: LifeSupabase, table: string): UntypedQueryBuilder {
  const client = supabase as unknown as { from: (t: string) => UntypedQueryBuilder };
  return client.from(table);
}

function isMissingTableError(error: PostgrestErr): boolean {
  return Boolean(error && (error.code === '42P01' || error.code === 'PGRST205'));
}

export const DEFAULT_JORVIS_SETTINGS: Omit<JorvisSettingsRow, 'user_id' | 'updated_at'> = {
  tone: 'brother',
  auto_daily_pulse: true,
  show_home_card: true,
  custom_instructions: '',
};

export async function getOrCreateAiSettings(
  supabase: LifeSupabase,
  userId: string,
): Promise<JorvisSettingsRow> {
  const res = await aiTable(supabase, 'life_ai_settings')
    .select('user_id, tone, auto_daily_pulse, show_home_card, custom_instructions, updated_at')
    .eq('user_id', userId)
    .maybeSingle<JorvisSettingsRow>();

  if (isMissingTableError(res.error)) {
    return { user_id: userId, ...DEFAULT_JORVIS_SETTINGS, updated_at: new Date().toISOString() };
  }
  if (res.error) throw res.error;
  if (res.data) return res.data;

  const ins = await aiTable(supabase, 'life_ai_settings')
    .upsert({ user_id: userId, ...DEFAULT_JORVIS_SETTINGS }, { onConflict: 'user_id' })
    .select('user_id, tone, auto_daily_pulse, show_home_card, custom_instructions, updated_at')
    .single<JorvisSettingsRow>();
  if (ins.error || !ins.data) {
    return { user_id: userId, ...DEFAULT_JORVIS_SETTINGS, updated_at: new Date().toISOString() };
  }
  return ins.data;
}

export async function updateAiSettings(
  supabase: LifeSupabase,
  userId: string,
  patch: Partial<{
    tone: JorvisTone;
    auto_daily_pulse: boolean;
    show_home_card: boolean;
    custom_instructions: string;
  }>,
): Promise<JorvisSettingsRow> {
  const current = await getOrCreateAiSettings(supabase, userId);
  const next = {
    user_id: userId,
    tone: patch.tone ?? current.tone,
    auto_daily_pulse: patch.auto_daily_pulse ?? current.auto_daily_pulse,
    show_home_card: patch.show_home_card ?? current.show_home_card,
    custom_instructions:
      patch.custom_instructions !== undefined
        ? patch.custom_instructions.trim().slice(0, 1000)
        : current.custom_instructions,
  };
  const res = await aiTable(supabase, 'life_ai_settings')
    .upsert(next, { onConflict: 'user_id' })
    .select('user_id, tone, auto_daily_pulse, show_home_card, custom_instructions, updated_at')
    .single<JorvisSettingsRow>();
  if (isMissingTableError(res.error)) {
    throw new LifeApiError('MIGRATION_REQUIRED', 'Міграція Джорвіса ще не застосована', 503);
  }
  if (res.error || !res.data) throw res.error ?? new Error('Failed to save AI settings');
  return res.data;
}

export async function listAiThreads(
  supabase: LifeSupabase,
  userId: string,
  limit = 30,
): Promise<JorvisThreadRow[]> {
  const res = await aiTable(supabase, 'life_ai_threads')
    .select('id, user_id, title, context_route, pinned, last_message_at, created_at, updated_at, deleted_at')
    .eq('user_id', userId)
    .is('deleted_at', null)
    .order('pinned', { ascending: false })
    .order('last_message_at', { ascending: false })
    .limit(limit);
  if (isMissingTableError(res.error)) return [];
  if (res.error) throw res.error;
  return (res.data ?? []) as JorvisThreadRow[];
}

export async function getAiThread(
  supabase: LifeSupabase,
  userId: string,
  threadId: string,
): Promise<JorvisThreadRow | null> {
  const res = await aiTable(supabase, 'life_ai_threads')
    .select('id, user_id, title, context_route, pinned, last_message_at, created_at, updated_at, deleted_at')
    .eq('id', threadId)
    .eq('user_id', userId)
    .is('deleted_at', null)
    .maybeSingle<JorvisThreadRow>();
  if (isMissingTableError(res.error)) return null;
  if (res.error) throw res.error;
  return res.data;
}

export async function createAiThread(
  supabase: LifeSupabase,
  userId: string,
  input: { title: string; contextRoute?: string | null },
): Promise<JorvisThreadRow> {
  const title = input.title.trim().slice(0, 140) || 'Нова розмова з Джорвісом';
  const res = await aiTable(supabase, 'life_ai_threads')
    .insert({
      user_id: userId,
      title,
      context_route: input.contextRoute?.trim().slice(0, 120) ?? null,
    })
    .select('id, user_id, title, context_route, pinned, last_message_at, created_at, updated_at, deleted_at')
    .single<JorvisThreadRow>();
  if (res.error || !res.data) throw res.error ?? new Error('Failed to create AI thread');
  return res.data;
}

export async function touchAiThread(
  supabase: LifeSupabase,
  userId: string,
  threadId: string,
  title?: string,
): Promise<void> {
  const patch: Record<string, unknown> = { last_message_at: new Date().toISOString() };
  if (title) patch.title = title.trim().slice(0, 140);
  const res = await aiTable(supabase, 'life_ai_threads')
    .update(patch)
    .eq('id', threadId)
    .eq('user_id', userId);
  if (res.error) throw res.error;
}

export async function softDeleteAiThread(
  supabase: LifeSupabase,
  userId: string,
  threadId: string,
): Promise<void> {
  const res = await aiTable(supabase, 'life_ai_threads')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', threadId)
    .eq('user_id', userId)
    .is('deleted_at', null);
  if (res.error) throw res.error;
}

export async function listAiMessages(
  supabase: LifeSupabase,
  userId: string,
  threadId: string,
  limit = 60,
): Promise<JorvisMessageRow[]> {
  const res = await aiTable(supabase, 'life_ai_messages')
    .select(
      'id, thread_id, user_id, role, content, tool_trace, action_proposal, action_status, applied_result, model, usage_tokens, created_at',
    )
    .eq('user_id', userId)
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true })
    .limit(limit);
  if (isMissingTableError(res.error)) return [];
  if (res.error) throw res.error;
  return (res.data ?? []) as JorvisMessageRow[];
}

export async function getAiMessage(
  supabase: LifeSupabase,
  userId: string,
  messageId: string,
): Promise<JorvisMessageRow | null> {
  const res = await aiTable(supabase, 'life_ai_messages')
    .select(
      'id, thread_id, user_id, role, content, tool_trace, action_proposal, action_status, applied_result, model, usage_tokens, created_at',
    )
    .eq('id', messageId)
    .eq('user_id', userId)
    .maybeSingle<JorvisMessageRow>();
  if (res.error) throw res.error;
  return res.data;
}

export async function insertAiMessage(
  supabase: LifeSupabase,
  userId: string,
  input: {
    threadId: string;
    role: 'user' | 'assistant';
    content: string;
    toolTrace?: JorvisToolTraceItem[];
    actionProposal?: JorvisActionProposal | null;
    model?: string | null;
    usageTokens?: { prompt?: number; output?: number; total?: number } | null;
  },
): Promise<JorvisMessageRow> {
  const proposal = input.actionProposal ?? null;
  const res = await aiTable(supabase, 'life_ai_messages')
    .insert({
      thread_id: input.threadId,
      user_id: userId,
      role: input.role,
      content: input.content.slice(0, 32000),
      tool_trace: input.toolTrace ?? [],
      action_proposal: proposal,
      action_status: proposal ? 'pending' : 'none',
      model: input.model ?? null,
      usage_tokens: input.usageTokens ?? null,
    })
    .select(
      'id, thread_id, user_id, role, content, tool_trace, action_proposal, action_status, applied_result, model, usage_tokens, created_at',
    )
    .single<JorvisMessageRow>();
  if (res.error || !res.data) throw res.error ?? new Error('Failed to insert AI message');
  return res.data;
}

export async function updateMessageActionState(
  supabase: LifeSupabase,
  userId: string,
  messageId: string,
  actionStatus: JorvisActionStatus,
  appliedResult?: JorvisAppliedResult | null,
): Promise<JorvisMessageRow> {
  const patch: Record<string, unknown> = { action_status: actionStatus };
  if (appliedResult !== undefined) patch.applied_result = appliedResult;
  const res = await aiTable(supabase, 'life_ai_messages')
    .update(patch)
    .eq('id', messageId)
    .eq('user_id', userId)
    .select(
      'id, thread_id, user_id, role, content, tool_trace, action_proposal, action_status, applied_result, model, usage_tokens, created_at',
    )
    .single<JorvisMessageRow>();
  if (res.error || !res.data) throw res.error ?? new Error('Failed to update message action state');
  return res.data;
}

export async function listAiMemory(
  supabase: LifeSupabase,
  userId: string,
  limit = 60,
): Promise<JorvisMemoryRow[]> {
  const res = await aiTable(supabase, 'life_ai_memory')
    .select('id, user_id, category, fact, evidence, importance, pinned, created_at, updated_at, archived_at')
    .eq('user_id', userId)
    .is('archived_at', null)
    .order('pinned', { ascending: false })
    .order('importance', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (isMissingTableError(res.error)) return [];
  if (res.error) throw res.error;
  return (res.data ?? []) as JorvisMemoryRow[];
}

export async function createAiMemory(
  supabase: LifeSupabase,
  userId: string,
  input: {
    category: JorvisMemoryCategory;
    fact: string;
    evidence?: string;
    importance?: number;
    pinned?: boolean;
  },
): Promise<JorvisMemoryRow> {
  const normalizedFact = input.fact.trim().slice(0, 400);
  // Deduplicate exact same active fact
  const existing = await listAiMemory(supabase, userId, 80);
  const dup = existing.find(
    (m) => m.fact.trim().toLowerCase() === normalizedFact.toLowerCase(),
  );
  if (dup) return dup;

  const res = await aiTable(supabase, 'life_ai_memory')
    .insert({
      user_id: userId,
      category: input.category,
      fact: normalizedFact,
      evidence: (input.evidence ?? '').trim().slice(0, 400),
      importance: Math.min(5, Math.max(1, Math.round(input.importance ?? 3))),
      pinned: Boolean(input.pinned),
    })
    .select('id, user_id, category, fact, evidence, importance, pinned, created_at, updated_at, archived_at')
    .single<JorvisMemoryRow>();
  if (res.error || !res.data) throw res.error ?? new Error('Failed to save AI memory');
  return res.data;
}

export async function updateAiMemory(
  supabase: LifeSupabase,
  userId: string,
  memoryId: string,
  patch: Partial<{
    category: JorvisMemoryCategory;
    fact: string;
    evidence: string;
    importance: number;
    pinned: boolean;
    archived: boolean;
  }>,
): Promise<JorvisMemoryRow> {
  const dbPatch: Record<string, unknown> = {};
  if (patch.category !== undefined) dbPatch.category = patch.category;
  if (patch.fact !== undefined) dbPatch.fact = patch.fact.trim().slice(0, 400);
  if (patch.evidence !== undefined) dbPatch.evidence = patch.evidence.trim().slice(0, 400);
  if (patch.importance !== undefined) {
    dbPatch.importance = Math.min(5, Math.max(1, Math.round(patch.importance)));
  }
  if (patch.pinned !== undefined) dbPatch.pinned = patch.pinned;
  if (patch.archived !== undefined) {
    dbPatch.archived_at = patch.archived ? new Date().toISOString() : null;
  }

  const res = await aiTable(supabase, 'life_ai_memory')
    .update(dbPatch)
    .eq('id', memoryId)
    .eq('user_id', userId)
    .select('id, user_id, category, fact, evidence, importance, pinned, created_at, updated_at, archived_at')
    .single<JorvisMemoryRow>();
  if (res.error || !res.data) throw res.error ?? new Error('Failed to update AI memory');
  return res.data;
}

export async function deleteAiMemory(
  supabase: LifeSupabase,
  userId: string,
  memoryId: string,
): Promise<void> {
  const res = await aiTable(supabase, 'life_ai_memory')
    .delete()
    .eq('id', memoryId)
    .eq('user_id', userId);
  if (res.error) throw res.error;
}

export async function listAiInsights(
  supabase: LifeSupabase,
  userId: string,
  kind?: JorvisInsightKind,
  limit = 20,
): Promise<JorvisInsightRow[]> {
  let q = aiTable(supabase, 'life_ai_insights')
    .select(
      'id, user_id, kind, day, tone, headline, body, metrics_snapshot, action_proposal, action_status, applied_result, dismissed_at, created_at',
    )
    .eq('user_id', userId);
  if (kind) q = q.eq('kind', kind);
  const res = await q.order('day', { ascending: false }).order('created_at', { ascending: false }).limit(limit);
  if (isMissingTableError(res.error)) return [];
  if (res.error) throw res.error;
  return (res.data ?? []) as JorvisInsightRow[];
}

export async function getLatestDailyPulse(
  supabase: LifeSupabase,
  userId: string,
  today: string,
): Promise<JorvisInsightRow | null> {
  const res = await aiTable(supabase, 'life_ai_insights')
    .select(
      'id, user_id, kind, day, tone, headline, body, metrics_snapshot, action_proposal, action_status, applied_result, dismissed_at, created_at',
    )
    .eq('user_id', userId)
    .eq('kind', 'daily_pulse')
    .eq('day', today)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle<JorvisInsightRow>();
  if (isMissingTableError(res.error)) return null;
  if (res.error) throw res.error;
  return res.data;
}

export async function getAiInsight(
  supabase: LifeSupabase,
  userId: string,
  insightId: string,
): Promise<JorvisInsightRow | null> {
  const res = await aiTable(supabase, 'life_ai_insights')
    .select(
      'id, user_id, kind, day, tone, headline, body, metrics_snapshot, action_proposal, action_status, applied_result, dismissed_at, created_at',
    )
    .eq('id', insightId)
    .eq('user_id', userId)
    .maybeSingle<JorvisInsightRow>();
  if (res.error) throw res.error;
  return res.data;
}

export async function insertAiInsight(
  supabase: LifeSupabase,
  userId: string,
  input: {
    kind: JorvisInsightKind;
    day: string;
    tone: JorvisTone;
    headline: string;
    body: string;
    metricsSnapshot?: Record<string, unknown>;
    actionProposal?: JorvisActionProposal | null;
  },
): Promise<JorvisInsightRow> {
  const proposal = input.actionProposal ?? null;
  const res = await aiTable(supabase, 'life_ai_insights')
    .insert({
      user_id: userId,
      kind: input.kind,
      day: input.day,
      tone: input.tone,
      headline: input.headline.trim().slice(0, 180),
      body: input.body.trim().slice(0, 16000),
      metrics_snapshot: input.metricsSnapshot ?? {},
      action_proposal: proposal,
      action_status: proposal ? 'pending' : 'none',
    })
    .select(
      'id, user_id, kind, day, tone, headline, body, metrics_snapshot, action_proposal, action_status, applied_result, dismissed_at, created_at',
    )
    .single<JorvisInsightRow>();
  if (res.error || !res.data) throw res.error ?? new Error('Failed to save AI insight');
  return res.data;
}

export async function updateInsightState(
  supabase: LifeSupabase,
  userId: string,
  insightId: string,
  patch: Partial<{
    actionStatus: JorvisActionStatus;
    appliedResult: JorvisAppliedResult | null;
    dismissed: boolean;
  }>,
): Promise<JorvisInsightRow> {
  const dbPatch: Record<string, unknown> = {};
  if (patch.actionStatus !== undefined) dbPatch.action_status = patch.actionStatus;
  if (patch.appliedResult !== undefined) dbPatch.applied_result = patch.appliedResult;
  if (patch.dismissed !== undefined) {
    dbPatch.dismissed_at = patch.dismissed ? new Date().toISOString() : null;
  }
  const res = await aiTable(supabase, 'life_ai_insights')
    .update(dbPatch)
    .eq('id', insightId)
    .eq('user_id', userId)
    .select(
      'id, user_id, kind, day, tone, headline, body, metrics_snapshot, action_proposal, action_status, applied_result, dismissed_at, created_at',
    )
    .single<JorvisInsightRow>();
  if (res.error || !res.data) throw res.error ?? new Error('Failed to update AI insight');
  return res.data;
}
