import { GoogleGenAI, type Content, type FunctionCall, type Part } from '@google/genai';
import { LifeApiError } from '@/lib/life/api/response';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import { buildInsightPrompt, buildJorvisSystemPrompt } from './prompts';
import { normalizeProposalFromToolArgs } from './proposals';
import {
  executeJorvisReadTool,
  JORVIS_FUNCTION_DECLARATIONS,
  JORVIS_TOOL_LABELS,
  type ReadToolContext,
} from './tools';
import type {
  JorvisActionProposal,
  JorvisInsightKind,
  JorvisMemoryCategory,
  JorvisMessageRow,
  JorvisStreamEvent,
  JorvisTone,
  JorvisToolTraceItem,
} from './types';

const DEFAULT_PRIMARY_MODEL = 'gemini-helium';
const FALLBACK_MODELS = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
] as const;

export function resolveCandidateModels(): string[] {
  const configured = process.env.LIFE_OS_GEMINI_MODEL?.trim();
  const list = configured ? [configured, ...FALLBACK_MODELS] : [...FALLBACK_MODELS];
  return [...new Set(list)];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new LifeApiError(
      'AI_NOT_CONFIGURED',
      'GEMINI_API_KEY ще не налаштовано на цьому сервері. Додай ключ у змінні середовища.',
      503,
    );
  }
  return new GoogleGenAI({ apiKey });
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('404') || msg.includes('not found') || msg.includes('not supported for generatecontent');
}

function isRateLimitError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return msg.includes('429') || msg.includes('resource_exhausted') || msg.includes('quota');
}

export function isTransientOverloadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('deadline_exceeded')
  );
}

export function mapGeminiError(err: unknown): LifeApiError {
  if (err instanceof LifeApiError) return err;
  if (isRateLimitError(err)) {
    return new LifeApiError(
      'AI_RATE_LIMIT',
      'Джорвіс вперся в ліміт запитів Gemini API. Дай йому 30–60 секунд передихнути й спробуй ще раз.',
      429,
    );
  }
  if (isTransientOverloadError(err)) {
    return new LifeApiError(
      'AI_OVERLOADED',
      'Сервери Gemini зараз тимчасово перевантажені (пік навантаження). Натисни ще раз за 10–15 секунд.',
      503,
    );
  }
  let rawMsg = err instanceof Error ? err.message : 'Помилка звернення до Gemini API';
  try {
    const parsed = JSON.parse(rawMsg) as { error?: { message?: string } };
    if (parsed?.error?.message) rawMsg = parsed.error.message;
  } catch {
    /* keep rawMsg */
  }
  return new LifeApiError('AI_ERROR', `Джорвіс тимчасово не зміг відповісти: ${rawMsg.slice(0, 180)}`, 502);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildHistoryContents(history: readonly JorvisMessageRow[]): Content[] {
  return history.slice(-18).map((m) => ({
    role: m.role === 'user' ? 'user' : 'model',
    parts: [{ text: m.content }],
  }));
}

export type RunChatTurnParams = {
  history: readonly JorvisMessageRow[];
  userMessage: string;
  tone: JorvisTone;
  mode: DayFocusMode;
  today: string;
  timezone: string;
  contextRoute?: string | null;
  customInstructions?: string;
  hotContextText: string;
  readCtx: ReadToolContext;
  onEvent?: (ev: JorvisStreamEvent) => void;
};

export type RunChatTurnResult = {
  text: string;
  model: string;
  toolTrace: JorvisToolTraceItem[];
  actionProposal: JorvisActionProposal | null;
  usageTokens: { prompt?: number; output?: number; total?: number } | null;
};

export async function runJorvisChatTurn(params: RunChatTurnParams): Promise<RunChatTurnResult> {
  const ai = getGeminiClient();
  const systemInstruction = buildJorvisSystemPrompt({
    tone: params.tone,
    mode: params.mode,
    today: params.today,
    timezone: params.timezone,
    contextRoute: params.contextRoute,
    customInstructions: params.customInstructions,
    hotContextText: params.hotContextText,
  });

  const candidates = resolveCandidateModels();
  let lastErr: unknown = null;

  for (const model of candidates) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await executeChatLoopWithModel(ai, model, systemInstruction, params);
      } catch (err) {
        lastErr = err;
        if (isModelNotFoundError(err)) {
          break; // try next model immediately
        }
        if (isTransientOverloadError(err)) {
          if (attempt === 0) {
            await delay(1200);
            continue; // 1 quick retry on same model
          }
          break; // move to next healthy fallback model
        }
        if (isRateLimitError(err)) {
          break; // other model families have separate RPM buckets
        }
        throw mapGeminiError(err);
      }
    }
  }

  throw mapGeminiError(lastErr);
}

async function executeChatLoopWithModel(
  ai: GoogleGenAI,
  model: string,
  systemInstruction: string,
  params: RunChatTurnParams,
): Promise<RunChatTurnResult> {
  const contents: Content[] = [
    ...buildHistoryContents(params.history),
    { role: 'user', parts: [{ text: params.userMessage }] },
  ];

  const toolTrace: JorvisToolTraceItem[] = [];
  let actionProposal: JorvisActionProposal | null = null;
  let finalText = '';
  let usageTokens: { prompt?: number; output?: number; total?: number } | null = null;

  const MAX_STEPS = 5;

  for (let step = 0; step < MAX_STEPS; step += 1) {
    const stream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction,
        temperature: params.tone === 'brother' ? 0.72 : 0.45,
        maxOutputTokens: 4096,
        ...(model.startsWith('gemini-2.5') ? { thinkingConfig: { thinkingBudget: 512 } } : {}),
        tools: [{ functionDeclarations: JORVIS_FUNCTION_DECLARATIONS }],
      },
    });

    let stepText = '';
    const stepFunctionCalls: FunctionCall[] = [];
    const stepModelParts: Part[] = [];

    for await (const chunk of stream) {
      const candidateParts = chunk.candidates?.[0]?.content?.parts ?? [];
      for (const part of candidateParts) {
        if (typeof part.text === 'string' && part.text.length > 0 && !part.thought) {
          stepText += part.text;
          params.onEvent?.({ type: 'delta', text: part.text });
        }
        if (part.functionCall) {
          stepFunctionCalls.push(part.functionCall);
        }
        stepModelParts.push(part);
      }

      if (chunk.usageMetadata) {
        usageTokens = {
          prompt: chunk.usageMetadata.promptTokenCount,
          output: chunk.usageMetadata.candidatesTokenCount,
          total: chunk.usageMetadata.totalTokenCount,
        };
      }
    }

    if (stepText) {
      finalText += (finalText ? '\n\n' : '') + stepText;
    }

    if (stepFunctionCalls.length === 0) {
      break;
    }

    // Append model turn with its function calls (preserving any thought signatures in parts)
    contents.push({
      role: 'model',
      parts:
        stepModelParts.length > 0
          ? stepModelParts
          : stepFunctionCalls.map((fc) => ({ functionCall: fc })),
    });

    const responseParts: Part[] = [];

    for (const fc of stepFunctionCalls) {
      const name = fc.name ?? '';
      const label = JORVIS_TOOL_LABELS[name] ?? name;
      const args = (fc.args ?? {}) as Record<string, unknown>;
      const started = Date.now();

      params.onEvent?.({ type: 'tool_start', name, label });

      if (name === 'propose_actions') {
        const normalized = normalizeProposalFromToolArgs(args, params.today);
        const durationMs = Date.now() - started;
        if (normalized) {
          actionProposal = normalized;
          params.onEvent?.({ type: 'proposal', proposal: normalized });
          const trace: JorvisToolTraceItem = {
            name,
            label,
            summary: `Підготовлено ${normalized.actions.length} дій`,
            durationMs,
          };
          toolTrace.push(trace);
          params.onEvent?.({ type: 'tool_done', trace });
          responseParts.push({
            functionResponse: {
              id: fc.id,
              name,
              response: {
                output: {
                  ok: true,
                  proposalId: normalized.id,
                  actionsCount: normalized.actions.length,
                  note: 'Пакет дій передано власнику у вигляді 1-тап картки. Стисло поясни план і скажи натиснути «Застосувати».',
                },
              },
            },
          });
        } else {
          responseParts.push({
            functionResponse: {
              id: fc.id,
              name,
              response: {
                error: 'Не вдалося провалідувати дії (перевір суми в цілих копійках, дати YYYY-MM-DD і обов’язкові поля).',
              },
            },
          });
        }
        continue;
      }

      const readRes = await executeJorvisReadTool(name, args, params.readCtx);
      const durationMs = Date.now() - started;
      const trace: JorvisToolTraceItem = {
        name,
        label,
        summary: readRes.summary,
        durationMs,
      };
      toolTrace.push(trace);
      params.onEvent?.({ type: 'tool_done', trace });

      responseParts.push({
        functionResponse: {
          id: fc.id,
          name,
          response: { output: readRes.result },
        },
      });
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  const trimmed = finalText.trim();
  const safeText =
    trimmed ||
    (actionProposal
      ? `Зібрав для тебе пакет «${actionProposal.title}» (${actionProposal.actions.length} дій). Глянь пункти нижче, зніми зайве якщо треба і тисни «Застосувати».`
      : 'Готово — перевір деталі вище.');

  return {
    text: safeText,
    model,
    toolTrace,
    actionProposal,
    usageTokens,
  };
}

export type GeneratedInsightPayload = {
  headline: string;
  body: string;
  proposal: JorvisActionProposal | null;
  memories: Array<{
    category: JorvisMemoryCategory;
    fact: string;
    evidence: string;
    importance: 1 | 2 | 3 | 4 | 5;
  }>;
  model: string;
};

function stripJsonFence(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

const VALID_MEM_CATS = new Set<string>(['pattern', 'excuse', 'strength', 'commitment', 'preference']);

function defaultInsightHeadline(kind: JorvisInsightKind): string {
  if (kind === 'roast') return 'Чесний розбір від Джорвіса';
  if (kind === 'weekly_audit') return 'Тижневий розбір від Джорвіса';
  return 'Пульс дня від Джорвіса';
}

/**
 * Extracts a JSON string property even if the surrounding JSON object was truncated mid-stream.
 */
function extractPartialJsonStringField(raw: string, fieldName: string): string | null {
  const keyMatch = new RegExp(`"${fieldName}"\\s*:\\s*"`).exec(raw);
  if (!keyMatch) return null;
  let i = keyMatch.index + keyMatch[0].length;
  let out = '';
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '\\') {
      const next = raw[i + 1];
      if (next === undefined) break;
      if (next === 'n') out += '\n';
      else if (next === 'r') out += '\r';
      else if (next === 't') out += '\t';
      else if (next === '"' || next === '\\' || next === '/') out += next;
      else if (next === 'u' && i + 5 < raw.length) {
        const hex = raw.slice(i + 2, i + 6);
        const code = Number.parseInt(hex, 16);
        if (Number.isFinite(code)) {
          out += String.fromCharCode(code);
          i += 6;
          continue;
        }
      }
      i += 2;
      continue;
    }
    if (ch === '"') break;
    out += ch;
    i += 1;
  }
  const trimmed = out.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function tryParseJsonObject(cleaned: string): Record<string, unknown> | null {
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* try slice fallback */
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const sliced = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
        return sliced as Record<string, unknown>;
      }
    } catch {
      /* fall through to partial field recovery */
    }
  }
  return null;
}

export function parseInsightModelOutput(
  rawText: string,
  kind: JorvisInsightKind,
  today: string,
): Omit<GeneratedInsightPayload, 'model'> {
  const cleaned = stripJsonFence(rawText);
  const parsed = tryParseJsonObject(cleaned);

  if (parsed) {
    const headline =
      typeof parsed.headline === 'string' && parsed.headline.trim()
        ? parsed.headline.trim().slice(0, 180)
        : defaultInsightHeadline(kind);
    const body =
      typeof parsed.body === 'string' && parsed.body.trim()
        ? parsed.body.trim().slice(0, 16000)
        : 'Даних достатньо, щоб рухатись далі — відкрий чат, розберемо конкретно.';
    const proposal = parsed.proposal
      ? normalizeProposalFromToolArgs(parsed.proposal, today)
      : null;

    const rawMemories = Array.isArray(parsed.memories) ? parsed.memories : [];
    const memories: GeneratedInsightPayload['memories'] = [];
    for (const m of rawMemories.slice(0, 4)) {
      if (!m || typeof m !== 'object') continue;
      const obj = m as Record<string, unknown>;
      const cat =
        typeof obj.category === 'string' && VALID_MEM_CATS.has(obj.category)
          ? (obj.category as JorvisMemoryCategory)
          : 'pattern';
      const fact = typeof obj.fact === 'string' ? obj.fact.trim().slice(0, 400) : '';
      if (fact.length < 5) continue;
      const evidence = typeof obj.evidence === 'string' ? obj.evidence.trim().slice(0, 400) : '';
      const impNum = Number(obj.importance);
      const importance = (impNum >= 1 && impNum <= 5 ? Math.round(impNum) : 3) as 1 | 2 | 3 | 4 | 5;
      memories.push({ category: cat, fact, evidence, importance });
    }

    return { headline, body, proposal, memories };
  }

  // Partial JSON recovery (e.g., if response hit MAX_TOKENS mid-object)
  const recoveredHeadline = extractPartialJsonStringField(cleaned, 'headline');
  const recoveredBody = extractPartialJsonStringField(cleaned, 'body');
  if (recoveredHeadline || recoveredBody) {
    return {
      headline: (recoveredHeadline ?? defaultInsightHeadline(kind)).slice(0, 180),
      body: (
        recoveredBody ??
        'Розбір частково обрізався — відкрий чат Джорвіса, щоб докопати деталі.'
      ).slice(0, 16000),
      proposal: null,
      memories: [],
    };
  }

  // Plain-text fallback if model answered without JSON wrapper
  const plain = cleaned.replace(/^\{|\}$/g, '').trim();
  return {
    headline: defaultInsightHeadline(kind),
    body:
      plain.length > 0
        ? plain.slice(0, 16000)
        : 'Даних достатньо, щоб рухатись далі — відкрий чат, розберемо конкретно.',
    proposal: null,
    memories: [],
  };
}

function extractNonThoughtText(response: {
  text?: string;
  candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
}): string {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  const joined = parts
    .filter((p) => typeof p.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('');
  return (joined || response.text || '').trim();
}

export async function runJorvisInsightGeneration(params: {
  kind: JorvisInsightKind;
  tone: JorvisTone;
  mode: DayFocusMode;
  today: string;
  hotContextText: string;
  deepSummaryText: string;
}): Promise<GeneratedInsightPayload> {
  const ai = getGeminiClient();
  const prompt = buildInsightPrompt(
    params.kind,
    params.tone,
    params.mode,
    params.today,
    params.hotContextText,
    params.deepSummaryText,
  );

  const candidates = resolveCandidateModels();
  let lastErr: unknown = null;

  for (const model of candidates) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const is25 = model.startsWith('gemini-2.5');
        const maxOutputTokens = params.kind === 'daily_pulse' ? 2048 : 8192;
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: params.tone === 'brother' ? 0.72 : 0.45,
            maxOutputTokens,
            responseMimeType: 'application/json',
            ...(is25
              ? {
                  thinkingConfig: {
                    thinkingBudget: params.kind === 'daily_pulse' ? 0 : 1024,
                  },
                }
              : {}),
          },
        });

        let rawText = extractNonThoughtText(response);
        const finishReason = response.candidates?.[0]?.finishReason;
        if (finishReason && finishReason !== 'STOP') {
          console.warn(`[jorvis] insight model=${model} kind=${params.kind} finishReason=${finishReason}`);
        }

        // If thinking consumed all tokens and produced empty text, retry once with thinking disabled
        if (!rawText && is25) {
          const retryResp = await ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              temperature: 0.55,
              maxOutputTokens,
              responseMimeType: 'application/json',
              thinkingConfig: { thinkingBudget: 0 },
            },
          });
          rawText = extractNonThoughtText(retryResp);
        }

        const parsed = parseInsightModelOutput(rawText, params.kind, params.today);
        return { ...parsed, model };
      } catch (err) {
        lastErr = err;
        if (isModelNotFoundError(err)) {
          break;
        }
        if (isTransientOverloadError(err)) {
          if (attempt === 0) {
            await delay(1200);
            continue;
          }
          break;
        }
        if (isRateLimitError(err)) {
          break;
        }
        throw mapGeminiError(err);
      }
    }
  }

  throw mapGeminiError(lastErr ?? new Error(`Failed with ${DEFAULT_PRIMARY_MODEL}`));
}
