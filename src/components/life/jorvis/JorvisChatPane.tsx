'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Database, Loader2, Send, Wrench } from 'lucide-react';
import { Dictation } from '@/components/life/Dictation';
import type {
  JorvisActionProposal,
  JorvisMessageRow,
  JorvisStreamEvent,
  JorvisTone,
  JorvisToolTraceItem,
} from '@/lib/life/ai/types';
import { ActionProposalCard } from './ActionProposalCard';

const STARTER_PROMPTS = [
  {
    label: 'Прожар мій тиждень',
    prompt: 'Зроби жорстку прожарку моїх останніх 14 днів по фактах із БД: де я себе дурю, де злив гроші й що змінити за 72 години.',
  },
  {
    label: 'Що робити прямо зараз?',
    prompt: 'Подивись мій режим, час, гроші й задачі — скажи чесно 1 головний крок прямо зараз і чому саме він.',
  },
  {
    label: 'Розклади ідею в проєкт',
    prompt: 'Хочу запустити новий крок розвитку: допоможи розкласти ідею в Ціль на 12 тижнів, Проєкт і 5 конкретних задач по 15–20 хв між клієнтами.',
  },
  {
    label: 'Гроші й борги: правда',
    prompt: 'Копни мої витрати за останні 30 днів і борги: де найбільший витік і як швидше закрити борги без ілюзій?',
  },
] as const;

function renderInlineBold(line: string, keyPrefix: string): ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((segment, idx) => {
    if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-[#141518]">
          {segment.slice(2, -2)}
        </strong>
      );
    }
    return <span key={`${keyPrefix}-t-${idx}`}>{segment}</span>;
  });
}

export function FormattedJorvisText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[14.5px] leading-[1.52] text-[#141518]">
      {lines.map((raw, idx) => {
        const line = raw.trimEnd();
        if (!line.trim()) {
          return <div key={idx} className="h-1.5" />;
        }
        if (/^#{1,3}\s+/.test(line)) {
          return (
            <h4
              key={idx}
              className="pt-1 text-[15px] font-bold tracking-[-0.02em] text-[#141518]"
            >
              {line.replace(/^#{1,3}\s+/, '')}
            </h4>
          );
        }
        if (/^[-•*]\s+/.test(line)) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#141518]/55" />
              <span className="min-w-0 flex-1">
                {renderInlineBold(line.replace(/^[-•*]\s+/, ''), `li-${idx}`)}
              </span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineBold(line, `p-${idx}`)}</p>;
      })}
    </div>
  );
}

type Props = {
  threadId: string | null;
  initialMessages: JorvisMessageRow[];
  tone: JorvisTone;
  contextRoute?: string | null;
  compact?: boolean;
  prefillPrompt?: string | null;
  onThreadResolved?: (threadId: string) => void;
  onMessagesChange?: (messages: JorvisMessageRow[]) => void;
};

export function JorvisChatPane({
  threadId,
  initialMessages,
  tone,
  contextRoute,
  compact = false,
  prefillPrompt,
  onThreadResolved,
  onMessagesChange,
}: Props) {
  const router = useRouter();
  const [messages, setMessages] = useState<JorvisMessageRow[]>(initialMessages);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(threadId);
  const [draft, setDraft] = useState(prefillPrompt ?? '');
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [activeToolLabel, setActiveToolLabel] = useState<string | null>(null);
  const [streamTools, setStreamTools] = useState<JorvisToolTraceItem[]>([]);
  const [streamProposal, setStreamProposal] = useState<JorvisActionProposal | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const tempSeqRef = useRef(0);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streamText, streamTools.length, activeToolLabel]);

  async function sendMessage(textOverride?: string) {
    const content = (textOverride ?? draft).trim();
    if (!content || streaming) return;

    setErrorMsg('');
    setStreaming(true);
    setStreamText('');
    setStreamTools([]);
    setStreamProposal(null);
    setActiveToolLabel('Збираю живий зріз Life OS…');
    if (!textOverride) setDraft('');

    tempSeqRef.current += 1;
    const optimisticUser: JorvisMessageRow = {
      id: `temp-${tempSeqRef.current}`,
      thread_id: activeThreadId ?? 'pending',
      user_id: '',
      role: 'user',
      content,
      tool_trace: [],
      action_proposal: null,
      action_status: 'none',
      applied_result: null,
      model: null,
      usage_tokens: null,
      created_at: '',
    };

    const nextWithUser = [...messages, optimisticUser];
    setMessages(nextWithUser);

    try {
      const res = await fetch('/api/life/jorvis/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          threadId: activeThreadId,
          message: content,
          contextRoute: contextRoute ?? undefined,
          toneOverride: tone,
        }),
      });

      if (!res.ok || !res.body) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw new Error(errJson.error?.message || 'Джорвіс не зміг відповісти');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let resolvedThread = activeThreadId;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';

        for (const chunk of chunks) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const rawJson = line.slice(5).trim();
          if (!rawJson) continue;
          let ev: JorvisStreamEvent;
          try {
            ev = JSON.parse(rawJson) as JorvisStreamEvent;
          } catch {
            continue;
          }

          if (ev.type === 'meta') {
            resolvedThread = ev.threadId;
            setActiveThreadId(ev.threadId);
            onThreadResolved?.(ev.threadId);
            setActiveToolLabel(null);
          } else if (ev.type === 'tool_start') {
            setActiveToolLabel(`Копаю: ${ev.label}…`);
          } else if (ev.type === 'tool_done') {
            setActiveToolLabel(null);
            setStreamTools((prev) => [...prev, ev.trace]);
          } else if (ev.type === 'delta') {
            setActiveToolLabel(null);
            setStreamText((prev) => prev + ev.text);
          } else if (ev.type === 'proposal') {
            setStreamProposal(ev.proposal);
          } else if (ev.type === 'done') {
            const finalList: JorvisMessageRow[] = [
              ...nextWithUser.map((m) =>
                m.id === optimisticUser.id && resolvedThread
                  ? { ...m, thread_id: resolvedThread }
                  : m,
              ),
              ev.message,
            ];
            setMessages(finalList);
            onMessagesChange?.(finalList);
            setStreamText('');
            setStreamTools([]);
            setStreamProposal(null);
            setActiveToolLabel(null);
          } else if (ev.type === 'error') {
            setErrorMsg(ev.message);
          }
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Помилка з’єднання з Джорвісом');
    } finally {
      setStreaming(false);
      setActiveToolLabel(null);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage();
    }
  }

  return (
    <div className={`flex flex-col ${compact ? 'h-[68vh]' : 'min-h-[540px] flex-1'}`}>
      <div className="flex-1 space-y-3.5 overflow-y-auto pr-1 pb-4">
        {messages.length === 0 && !streaming && (
          <div className="rounded-[24px] bg-white p-5 shadow-[0_0_0_1px_rgba(20,21,24,0.045),0_4px_16px_-10px_rgba(20,21,24,0.08)]">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#141518] text-[13px] font-bold tracking-tight text-white">
                ДЖ
              </span>
              <div>
                <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                  На зв’язку Джорвіс
                </h3>
                <p className="text-[13px] text-[#5A5F68]">
                  Бачу всі твої гроші, борги, задачі, цілі, звички й 9 сфер. Напиши або продиктуй, що треба створити чи розібрати.
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {STARTER_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => void sendMessage(item.prompt)}
                  className="rounded-2xl bg-[#F5F5F3] px-3.5 py-2.5 text-left text-[13px] font-medium text-[#141518] transition-colors hover:bg-[#EAEAE6]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          if (isUser) {
            return (
              <div key={msg.id} className="flex justify-end">
                <div className="max-w-[85%] rounded-[22px] rounded-br-md bg-[#141518] px-4 py-3 text-[14.5px] leading-[1.48] text-[#FCFCFA]">
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="flex items-start gap-2.5">
              <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#141518] text-[11px] font-bold text-white">
                ДЖ
              </span>
              <div className="min-w-0 flex-1 rounded-[22px] rounded-tl-md bg-white p-4 shadow-[0_0_0_1px_rgba(20,21,24,0.045),0_4px_16px_-12px_rgba(20,21,24,0.09)]">
                {msg.tool_trace.length > 0 && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {msg.tool_trace.map((t, i) => (
                      <span
                        key={`${t.name}-${i}`}
                        className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F3] px-2.5 py-1 text-[11.5px] font-medium text-[#5A5F68]"
                      >
                        <Database className="h-3 w-3 text-[#141518]" aria-hidden="true" />
                        <span>{t.label}</span>
                        {t.summary ? <span className="text-[#7F858F]">· {t.summary}</span> : null}
                      </span>
                    ))}
                  </div>
                )}

                <FormattedJorvisText text={msg.content} />

                {msg.action_proposal && (
                  <ActionProposalCard
                    sourceType="message"
                    sourceId={msg.id}
                    proposal={msg.action_proposal}
                    status={msg.action_status}
                    appliedResult={msg.applied_result}
                    onUpdated={(nextStatus, result) => {
                      setMessages((prev) =>
                        prev.map((m) =>
                          m.id === msg.id
                            ? {
                                ...m,
                                action_status: nextStatus,
                                applied_result: result ?? m.applied_result,
                              }
                            : m,
                        ),
                      );
                      router.refresh();
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}

        {streaming && (
          <div className="flex items-start gap-2.5">
            <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#141518] text-[11px] font-bold text-white">
              ДЖ
            </span>
            <div className="min-w-0 flex-1 rounded-[22px] rounded-tl-md bg-white p-4 shadow-[0_0_0_1px_rgba(20,21,24,0.045)]">
              {(activeToolLabel || streamTools.length > 0) && (
                <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                  {streamTools.map((t, i) => (
                    <span
                      key={`${t.name}-${i}`}
                      className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F3] px-2.5 py-1 text-[11.5px] font-medium text-[#5A5F68]"
                    >
                      <Wrench className="h-3 w-3" aria-hidden="true" />
                      {t.label}
                    </span>
                  ))}
                  {activeToolLabel && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFDF91] px-2.5 py-1 text-[11.5px] font-semibold text-[#53401A]">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      {activeToolLabel}
                    </span>
                  )}
                </div>
              )}

              {streamText ? (
                <FormattedJorvisText text={streamText} />
              ) : (
                <div className="flex items-center gap-2 text-[13.5px] text-[#5A5F68]">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Джорвіс думає…</span>
                </div>
              )}

              {streamProposal && (
                <div className="mt-3 rounded-2xl bg-[#F5F5F3] px-3.5 py-2.5 text-[12.5px] font-medium text-[#141518]">
                  Готую 1-тап пакет: {streamProposal.title} ({streamProposal.actions.length} дій)…
                </div>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FCE4E8] px-4 py-3 text-[13px] font-medium text-[#B62539]"
          >
            {errorMsg}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="mt-2 rounded-[22px] bg-white p-2.5 shadow-[0_0_0_1px_rgba(20,21,24,0.06),0_8px_24px_-16px_rgba(20,21,24,0.14)]">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          rows={compact ? 2 : 2}
          disabled={streaming}
          placeholder="Скажи Джорвісу: створити мрію/проєкт/задачі, записати витрату або зробити розбір…"
          aria-label="Повідомлення Джорвісу"
          className="w-full resize-none bg-transparent px-2 py-1 text-[14.5px] leading-snug text-[#141518] placeholder:text-[#7F858F] focus:outline-none"
        />
        <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
          <Dictation
            fill={(spoken) => setDraft((prev) => (prev ? `${prev} ${spoken}` : spoken))}
          />
          <button
            type="button"
            disabled={streaming || !draft.trim()}
            onClick={() => void sendMessage()}
            className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {streaming ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Надіслати</span>
          </button>
        </div>
      </div>
    </div>
  );
}
