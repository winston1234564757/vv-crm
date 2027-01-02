import { z } from 'zod';
import { lifeOwner } from '@/lib/life/api/owner';
import { errorResponse, LifeApiError } from '@/lib/life/api/response';
import { buildJorvisHotContext } from '@/lib/life/ai/context-builder';
import { runJorvisChatTurn } from '@/lib/life/ai/gemini-client';
import {
  createAiThread,
  getAiThread,
  getOrCreateAiSettings,
  insertAiMessage,
  listAiMessages,
  touchAiThread,
} from '@/lib/life/ai/store';
import type { JorvisStreamEvent } from '@/lib/life/ai/types';
import { getOrCreateSettings } from '@/lib/life/services/settings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const chatRequestSchema = z.object({
  threadId: z.uuid().nullable().optional(),
  message: z.string().trim().min(1, 'Напиши щось Джорвісу').max(4000, 'Повідомлення до 4000 символів'),
  contextRoute: z.string().trim().max(120).nullable().optional(),
  toneOverride: z.enum(['brother', 'coach', 'calm']).optional(),
});

function deriveThreadTitle(message: string): string {
  const clean = message.replace(/\s+/g, ' ').trim();
  if (clean.length <= 60) return clean;
  return `${clean.slice(0, 57).trimEnd()}…`;
}

export async function POST(request: Request) {
  try {
    const { user, supabase } = await lifeOwner(request);
    const input = chatRequestSchema.parse(await request.json().catch(() => ({})));

    const [{ settings: lifeSettings }, aiSettings] = await Promise.all([
      getOrCreateSettings(supabase, user.id),
      getOrCreateAiSettings(supabase, user.id),
    ]);

    let thread = input.threadId ? await getAiThread(supabase, user.id, input.threadId) : null;
    if (input.threadId && !thread) {
      throw new LifeApiError('NOT_FOUND', 'Розмову не знайдено', 404);
    }
    if (!thread) {
      thread = await createAiThread(supabase, user.id, {
        title: deriveThreadTitle(input.message),
        contextRoute: input.contextRoute ?? null,
      });
    }

    const historyBefore = await listAiMessages(supabase, user.id, thread.id, 24);
    const userMsg = await insertAiMessage(supabase, user.id, {
      threadId: thread.id,
      role: 'user',
      content: input.message,
    });

    const hot = await buildJorvisHotContext(supabase, user.id, lifeSettings.timezone);
    const tone = input.toneOverride ?? aiSettings.tone;
    const activeThreadId = thread.id;
    const shouldRename =
      historyBefore.length === 0 && thread.title === 'Нова розмова з Джорвісом';

    const encoder = new TextEncoder();

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const send = (ev: JorvisStreamEvent) => {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(ev)}\n\n`));
        };

        try {
          send({
            type: 'meta',
            threadId: activeThreadId,
            userMessageId: userMsg.id,
            model: process.env.LIFE_OS_GEMINI_MODEL?.trim() || 'gemini-helium',
          });

          const turn = await runJorvisChatTurn({
            history: historyBefore,
            userMessage: input.message,
            tone,
            mode: hot.mode,
            today: hot.today,
            timezone: hot.timezone,
            contextRoute: input.contextRoute ?? thread.context_route,
            customInstructions: aiSettings.custom_instructions,
            hotContextText: hot.hotContextText,
            readCtx: {
              supabase,
              userId: user.id,
              today: hot.today,
              timezone: hot.timezone,
            },
            onEvent: send,
          });

          const assistantMsg = await insertAiMessage(supabase, user.id, {
            threadId: activeThreadId,
            role: 'assistant',
            content: turn.text,
            toolTrace: turn.toolTrace,
            actionProposal: turn.actionProposal,
            model: turn.model,
            usageTokens: turn.usageTokens,
          });

          await touchAiThread(
            supabase,
            user.id,
            activeThreadId,
            shouldRename ? deriveThreadTitle(input.message) : undefined,
          );

          send({ type: 'done', message: assistantMsg });
        } catch (err) {
          const message =
            err instanceof LifeApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Джорвіс тимчасово недоступний';
          const code = err instanceof LifeApiError ? err.code : 'AI_ERROR';
          send({ type: 'error', message, code });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'private, no-cache, no-transform',
        Connection: 'keep-alive',
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
