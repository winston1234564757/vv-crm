import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, ok } from '@/lib/life/api/response';
import {
  buildDeepAnalyticsBrief,
  buildJorvisHotContext,
} from '@/lib/life/ai/context-builder';
import { runJorvisInsightGeneration } from '@/lib/life/ai/gemini-client';
import {
  createAiMemory,
  getLatestDailyPulse,
  getOrCreateAiSettings,
  insertAiInsight,
  listAiInsights,
} from '@/lib/life/ai/store';
import { dateInTimeZone } from '@/lib/life/domain/dates';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const createInsightSchema = z.object({
  kind: z.enum(['daily_pulse', 'roast', 'weekly_audit']),
  force: z.boolean().optional().default(false),
  toneOverride: z.enum(['brother', 'coach', 'calm']).optional(),
});

const DAILY_PULSE_CACHE_MS = 6 * 60 * 60 * 1000;

export async function GET(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const url = new URL(request.url);
    const rawKind = url.searchParams.get('kind');
    const kind =
      rawKind === 'daily_pulse' || rawKind === 'roast' || rawKind === 'weekly_audit'
        ? rawKind
        : undefined;
    const insights = await listAiInsights(supabase, user.id, kind, 25);
    const res = ok({ insights });
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = createInsightSchema.parse(await request.json().catch(() => ({})));
    const [{ settings: lifeSettings }, aiSettings] = await Promise.all([
      getOrCreateSettings(supabase, user.id),
      getOrCreateAiSettings(supabase, user.id),
    ]);
    const today = dateInTimeZone(lifeSettings.timezone);

    // Cache guard for daily_pulse to protect Gemini RPM quota
    if (input.kind === 'daily_pulse' && !input.force) {
      const existing = await getLatestDailyPulse(supabase, user.id, today);
      if (existing) {
        const ageMs = Date.now() - Date.parse(existing.created_at);
        if (Number.isFinite(ageMs) && ageMs < DAILY_PULSE_CACHE_MS) {
          const res = ok({ insight: existing, cached: true });
          res.headers.set('Cache-Control', 'private, no-store');
          return res;
        }
      }
    }

    const hot = await buildJorvisHotContext(supabase, user.id, lifeSettings.timezone);
    const deepSummaryText =
      input.kind === 'daily_pulse'
        ? ''
        : await buildDeepAnalyticsBrief(supabase, user.id, lifeSettings.timezone, today);

    const tone = input.toneOverride ?? aiSettings.tone;
    const generated = await runJorvisInsightGeneration({
      kind: input.kind,
      tone,
      mode: hot.mode,
      today,
      hotContextText: hot.hotContextText,
      deepSummaryText,
    });

    const insight = await insertAiInsight(supabase, user.id, {
      kind: input.kind,
      day: today,
      tone,
      headline: generated.headline,
      body: generated.body,
      metricsSnapshot: hot.metricsSnapshot,
      actionProposal: generated.proposal,
    });

    // Save up to 2 highest-importance new observations into transparent editable memory on deep audits
    if (input.kind !== 'daily_pulse' && generated.memories.length > 0) {
      const topMemories = [...generated.memories]
        .sort((a, b) => b.importance - a.importance)
        .slice(0, 2);
      for (const m of topMemories) {
        await createAiMemory(supabase, user.id, m).catch(() => null);
      }
    }

    const res = ok({ insight, cached: false, model: generated.model }, 201);
    res.headers.set('Cache-Control', 'private, no-store');
    return res;
  } catch (error) {
    return errorResponse(error);
  }
}
