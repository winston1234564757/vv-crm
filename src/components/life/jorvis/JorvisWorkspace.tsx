'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Brain,
  CalendarRange,
  Flame,
  Loader2,
  MessageSquare,
  Pin,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { SegmentedControl, type SegmentedOption } from '@/components/life/ui/SegmentedControl';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import type { DayFocusMode } from '@/lib/life/domain/day-focus';
import type {
  JorvisInsightKind,
  JorvisInsightRow,
  JorvisMemoryCategory,
  JorvisMemoryRow,
  JorvisMessageRow,
  JorvisSettingsRow,
  JorvisThreadRow,
  JorvisTone,
} from '@/lib/life/ai/types';
import { ActionProposalCard } from './ActionProposalCard';
import { FormattedJorvisText, JorvisChatPane } from './JorvisChatPane';

type Tab = 'chat' | 'insights' | 'memory';

const TONE_OPTIONS: Array<{ value: JorvisTone; label: string; hint: string }> = [
  { value: 'brother', label: 'Старший брат', hint: 'Жорстка правда + підйоб + мотивація' },
  { value: 'coach', label: 'Стратег', hint: 'Сухі факти й кроки без приколів' },
  { value: 'calm', label: 'Спокійний', hint: 'Бережно, без тиску' },
];

const MODE_LABELS: Record<DayFocusMode, string> = {
  steady: 'Звичайний',
  shop: 'На зміні',
  deep: 'Глибокий фокус',
  heavy_shift: 'Важка зміна (м’який захист)',
  rest: 'Вихідний',
};

const MEMORY_CATEGORY_META: Record<
  JorvisMemoryCategory,
  { label: string; bg: string; color: string }
> = {
  pattern: { label: 'Патерн', bg: '#C8DFFE', color: '#1646CB' },
  excuse: { label: 'Відмазка', bg: '#FFD6C4', color: '#9A3412' },
  strength: { label: 'Сила', bg: '#C9F0C4', color: '#0A6644' },
  commitment: { label: 'Обіцянка', bg: '#FFDF91', color: '#6B4209' },
  preference: { label: 'Правило', bg: '#DFD4FF', color: '#4E2EA8' },
};

type Props = {
  today: string;
  mode: DayFocusMode;
  initialTab?: Tab;
  initialPrompt?: string | null;
  initialSettings: JorvisSettingsRow;
  initialThreads: JorvisThreadRow[];
  initialMessages: JorvisMessageRow[];
  initialInsights: JorvisInsightRow[];
  initialMemories: JorvisMemoryRow[];
};

export function JorvisWorkspace({
  today,
  mode,
  initialTab = 'chat',
  initialPrompt = null,
  initialSettings,
  initialThreads,
  initialMessages,
  initialInsights,
  initialMemories,
}: Props) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [settings, setSettings] = useState<JorvisSettingsRow>(initialSettings);
  const [customDraft, setCustomDraft] = useState(initialSettings.custom_instructions);
  const [savingSettings, setSavingSettings] = useState(false);

  // Chat & threads state
  const [threads, setThreads] = useState<JorvisThreadRow[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(
    initialPrompt ? null : (initialThreads[0]?.id ?? null),
  );
  const [messages, setMessages] = useState<JorvisMessageRow[]>(
    initialPrompt ? [] : initialMessages,
  );
  const [loadingThread, setLoadingThread] = useState(false);
  const [confirmDeleteThreadId, setConfirmDeleteThreadId] = useState<string | null>(null);
  const [showMobileThreads, setShowMobileThreads] = useState(false);

  // Insights state
  const [insights, setInsights] = useState<JorvisInsightRow[]>(initialInsights);
  const [generatingKind, setGeneratingKind] = useState<JorvisInsightKind | null>(null);
  const [insightError, setInsightError] = useState('');

  // Memory state
  const [memories, setMemories] = useState<JorvisMemoryRow[]>(initialMemories);
  const [memCategory, setMemCategory] = useState<JorvisMemoryCategory>('preference');
  const [memFact, setMemFact] = useState('');
  const [memEvidence, setMemEvidence] = useState('');
  const [savingMem, setSavingMem] = useState(false);
  const [confirmDeleteMemId, setConfirmDeleteMemId] = useState<string | null>(null);

  const tabOptions: SegmentedOption<Tab>[] = [
    { value: 'chat', label: 'Чат', count: threads.length, icon: <MessageSquare className="h-3.5 w-3.5" /> },
    { value: 'insights', label: 'Прожарка й Інсайти', count: insights.length, icon: <Flame className="h-3.5 w-3.5" /> },
    { value: 'memory', label: 'Пам’ять про мене', count: memories.length, icon: <Brain className="h-3.5 w-3.5" /> },
  ];

  async function patchSettings(patch: Partial<JorvisSettingsRow>) {
    setSavingSettings(true);
    try {
      const res = await fetch('/api/life/jorvis/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const json = (await res.json().catch(() => ({}))) as { data?: { settings: JorvisSettingsRow } };
      if (res.ok && json.data?.settings) {
        setSettings(json.data.settings);
        emitLifeToast({ message: 'Налаштування Джорвіса збережено', tone: 'ok' });
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function selectThread(id: string) {
    if (id === activeThreadId) {
      setShowMobileThreads(false);
      return;
    }
    setLoadingThread(true);
    setShowMobileThreads(false);
    try {
      const res = await fetch(`/api/life/jorvis/threads/${id}`);
      const json = (await res.json().catch(() => ({}))) as {
        data?: { messages: JorvisMessageRow[] };
      };
      if (res.ok && json.data) {
        setActiveThreadId(id);
        setMessages(json.data.messages);
      }
    } finally {
      setLoadingThread(false);
    }
  }

  function startNewThread() {
    setActiveThreadId(null);
    setMessages([]);
    setShowMobileThreads(false);
  }

  async function refreshThreads() {
    const res = await fetch('/api/life/jorvis/threads');
    const json = (await res.json().catch(() => ({}))) as { data?: { threads: JorvisThreadRow[] } };
    if (res.ok && json.data?.threads) {
      setThreads(json.data.threads);
    }
  }

  async function deleteThread(id: string) {
    const res = await fetch(`/api/life/jorvis/threads/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const remaining = threads.filter((t) => t.id !== id);
      setThreads(remaining);
      setConfirmDeleteThreadId(null);
      if (activeThreadId === id) {
        if (remaining[0]) {
          await selectThread(remaining[0].id);
        } else {
          startNewThread();
        }
      }
      emitLifeToast({ message: 'Розмову видалено', tone: 'default' });
    }
  }

  async function triggerInsight(kind: JorvisInsightKind) {
    setGeneratingKind(kind);
    setInsightError('');
    try {
      const res = await fetch('/api/life/jorvis/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, force: true, toneOverride: settings.tone }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { insight: JorvisInsightRow };
        error?: { message?: string };
      };
      if (!res.ok || !json.data?.insight) {
        throw new Error(json.error?.message || 'Не вдалося згенерувати розбір');
      }
      setInsights((prev) => [json.data!.insight, ...prev.filter((i) => i.id !== json.data!.insight.id)]);
      // Refresh memories in case deep roast added observations
      const memRes = await fetch('/api/life/jorvis/memory');
      const memJson = (await memRes.json().catch(() => ({}))) as {
        data?: { memories: JorvisMemoryRow[] };
      };
      if (memRes.ok && memJson.data?.memories) {
        setMemories(memJson.data.memories);
      }
      emitLifeToast({
        message: kind === 'roast' ? 'Прожарка готова' : 'Тижневий розбір готовий',
        tone: 'ok',
      });
    } catch (err) {
      setInsightError(err instanceof Error ? err.message : 'Помилка генерації');
    } finally {
      setGeneratingKind(null);
    }
  }

  async function addMemory() {
    if (memFact.trim().length < 3 || savingMem) return;
    setSavingMem(true);
    try {
      const res = await fetch('/api/life/jorvis/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: memCategory,
          fact: memFact.trim(),
          evidence: memEvidence.trim(),
          importance: 4,
          pinned: memCategory === 'preference',
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { data?: { memory: JorvisMemoryRow } };
      if (res.ok && json.data?.memory) {
        setMemories((prev) => [json.data!.memory, ...prev.filter((m) => m.id !== json.data!.memory.id)]);
        setMemFact('');
        setMemEvidence('');
        emitLifeToast({ message: 'Джорвіс запам’ятав', tone: 'ok' });
      }
    } finally {
      setSavingMem(false);
    }
  }

  async function togglePinMemory(m: JorvisMemoryRow) {
    const res = await fetch(`/api/life/jorvis/memory/${m.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pinned: !m.pinned }),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: { memory: JorvisMemoryRow } };
    if (res.ok && json.data?.memory) {
      setMemories((prev) => prev.map((x) => (x.id === m.id ? json.data!.memory : x)));
    }
  }

  async function removeMemory(id: string) {
    const res = await fetch(`/api/life/jorvis/memory/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setMemories((prev) => prev.filter((x) => x.id !== id));
      setConfirmDeleteMemId(null);
      emitLifeToast({ message: 'Видалено з пам’яті Джорвіса', tone: 'default' });
    }
  }

  return (
    <div className="space-y-5">
      {/* Obsidian Hero Header */}
      <section className="relative overflow-hidden rounded-[28px] bg-[#141518] p-5 text-[#FCFCFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_18px_40px_-24px_rgba(20,21,24,0.6)] md:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #FF5A1F 0%, transparent 70%)' }}
        />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-[#FF5A1F] text-[15px] font-bold tracking-tight text-white">
                ДЖ
              </span>
              <div className="min-w-0">
                <h1 className="text-[24px] font-bold tracking-[-0.03em] text-white md:text-[26px]">
                  Джорвіс
                </h1>
                <p className="text-[13px] text-white/65">
                  Повний доступ до 100% Life OS · {today} · Режим: {MODE_LABELS[mode]}
                </p>
              </div>
            </div>
          </div>

          {/* Tone Switcher */}
          <div
            role="radiogroup"
            aria-label="Тон спілкування Джорвіса"
            className="inline-flex flex-wrap gap-1 rounded-2xl bg-white/[0.08] p-1"
          >
            {TONE_OPTIONS.map((opt) => {
              const active = settings.tone === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  title={opt.hint}
                  disabled={savingSettings}
                  onClick={() => void patchSettings({ tone: opt.value })}
                  className={`min-h-9 rounded-xl px-3 text-[12.5px] font-semibold transition-colors ${
                    active
                      ? 'bg-white text-[#141518]'
                      : 'text-white/70 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          options={tabOptions}
          value={tab}
          onChange={setTab}
          ariaLabel="Розділи Джорвіса"
        />

        {tab === 'chat' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowMobileThreads((prev) => !prev)}
              className="min-h-10 rounded-full bg-white px-3.5 text-[13px] font-medium text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)] lg:hidden"
            >
              Історія ({threads.length})
            </button>
            <button
              type="button"
              onClick={startNewThread}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-white hover:opacity-90"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Нова розмова
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: CHAT */}
      {tab === 'chat' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          {/* Threads Sidebar */}
          <aside
            className={`${
              showMobileThreads ? 'block' : 'hidden'
            } space-y-1.5 rounded-[24px] bg-white p-3 shadow-[0_0_0_1px_rgba(20,21,24,0.045)] lg:block lg:max-h-[680px] lg:overflow-y-auto`}
          >
            <div className="px-2 pb-1 text-[12px] font-semibold text-[#5A5F68]">
              Історія розмов
            </div>
            {threads.length === 0 ? (
              <p className="px-2 py-4 text-[13px] text-[#7F858F]">
                Ще немає розмов. Почни першу справа!
              </p>
            ) : (
              threads.map((t) => {
                const active = t.id === activeThreadId;
                const confirming = confirmDeleteThreadId === t.id;
                return (
                  <div
                    key={t.id}
                    className={`group flex items-center justify-between gap-1 rounded-2xl px-2.5 py-2 transition-colors ${
                      active ? 'bg-[#141518] text-white' : 'hover:bg-[#F5F5F3] text-[#141518]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => void selectThread(t.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-[13px] font-medium">{t.title}</div>
                      <div
                        className={`text-[11px] tabular-nums ${
                          active ? 'text-white/60' : 'text-[#7F858F]'
                        }`}
                      >
                        {t.last_message_at.slice(0, 10)}
                      </div>
                    </button>

                    {confirming ? (
                      <button
                        type="button"
                        onClick={() => void deleteThread(t.id)}
                        className="shrink-0 rounded-full bg-[#B62539] px-2.5 py-1 text-[11px] font-semibold text-white"
                      >
                        Точно?
                      </button>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Видалити розмову ${t.title}`}
                        onClick={() => setConfirmDeleteThreadId(t.id)}
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full opacity-70 hover:opacity-100 ${
                          active ? 'text-white/80 hover:bg-white/15' : 'text-[#7F858F] hover:bg-black/6'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </aside>

          {/* Chat Pane */}
          <div className="min-w-0">
            {loadingThread ? (
              <div className="flex min-h-[360px] items-center justify-center rounded-[24px] bg-white">
                <Loader2 className="h-5 w-5 animate-spin text-[#5A5F68]" />
              </div>
            ) : (
              <JorvisChatPane
                key={activeThreadId ?? (initialPrompt ? 'prefill' : 'new')}
                threadId={activeThreadId}
                initialMessages={messages}
                tone={settings.tone}
                contextRoute="/life/jorvis"
                prefillPrompt={initialPrompt}
                onThreadResolved={(newId) => {
                  setActiveThreadId(newId);
                  void refreshThreads();
                }}
                onMessagesChange={(next) => {
                  setMessages(next);
                  void refreshThreads();
                }}
              />
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ROAST & INSIGHTS */}
      {tab === 'insights' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={generatingKind !== null}
              onClick={() => void triggerInsight('roast')}
              className="flex min-h-[84px] items-center justify-between gap-3 rounded-[24px] bg-[#141518] p-5 text-left text-white transition-opacity hover:opacity-92 disabled:opacity-55"
            >
              <div>
                <div className="flex items-center gap-2 text-[16px] font-bold tracking-[-0.02em]">
                  <Flame className="h-5 w-5 text-[#FF5A1F]" aria-hidden="true" />
                  Жорстка прожарка (14–30 дн.)
                </div>
                <p className="mt-1 text-[13px] text-white/65">
                  Самообман, перенесення, зливи грошей + 1-тап план на 72 години
                </p>
              </div>
              {generatingKind === 'roast' && <Loader2 className="h-5 w-5 shrink-0 animate-spin" />}
            </button>

            <button
              type="button"
              disabled={generatingKind !== null}
              onClick={() => void triggerInsight('weekly_audit')}
              className="flex min-h-[84px] items-center justify-between gap-3 rounded-[24px] bg-[#C8DFFE] p-5 text-left text-[#141518] transition-opacity hover:opacity-92 disabled:opacity-55"
            >
              <div>
                <div className="flex items-center gap-2 text-[16px] font-bold tracking-[-0.02em]">
                  <CalendarRange className="h-5 w-5 text-[#1646CB]" aria-hidden="true" />
                  Тижневий розбір
                </div>
                <p className="mt-1 text-[13px] text-[#324259]">
                  Підсумок усіх сфер, боргів, звичок і 3 фокуси на новий тиждень
                </p>
              </div>
              {generatingKind === 'weekly_audit' && <Loader2 className="h-5 w-5 shrink-0 animate-spin" />}
            </button>
          </div>

          {insightError && (
            <div role="alert" className="rounded-2xl bg-[#FCE4E8] px-4 py-3 text-[13px] font-medium text-[#B62539]">
              {insightError}
            </div>
          )}

          {insights.length === 0 ? (
            <div className="rounded-[24px] bg-white p-8 text-center shadow-[0_0_0_1px_rgba(20,21,24,0.045)]">
              <ShieldAlert className="mx-auto h-7 w-7 text-[#7F858F]" aria-hidden="true" />
              <p className="mt-2 text-[15px] font-semibold text-[#141518]">
                Ще жодної прожарки не запускали
              </p>
              <p className="mt-1 text-[13.5px] text-[#5A5F68]">
                Натисни «Жорстка прожарка» вище — Джорвіс просканує 30 днів твоїх реальних даних і викладе правду.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {insights.map((ins) => (
                <article
                  key={ins.id}
                  className="rounded-[24px] bg-white p-5 shadow-[0_0_0_1px_rgba(20,21,24,0.045),0_8px_24px_-18px_rgba(20,21,24,0.1)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
                          ins.kind === 'roast'
                            ? 'bg-[#FFD6C4] text-[#9A3412]'
                            : ins.kind === 'weekly_audit'
                              ? 'bg-[#C8DFFE] text-[#1646CB]'
                              : 'bg-[#FFDF91] text-[#6B4209]'
                        }`}
                      >
                        {ins.kind === 'roast'
                          ? 'Прожарка'
                          : ins.kind === 'weekly_audit'
                            ? 'Тижневий розбір'
                            : 'Пульс дня'}
                      </span>
                      <span className="text-[12px] tabular-nums text-[#7F858F]">{ins.day}</span>
                    </div>
                  </div>

                  <h3 className="mt-2.5 text-[18px] font-bold tracking-[-0.02em] text-[#141518]">
                    {ins.headline}
                  </h3>

                  <div className="mt-3">
                    <FormattedJorvisText text={ins.body} />
                  </div>

                  {ins.action_proposal && (
                    <ActionProposalCard
                      sourceType="insight"
                      sourceId={ins.id}
                      proposal={ins.action_proposal}
                      status={ins.action_status}
                      appliedResult={ins.applied_result}
                      onUpdated={(nextStatus, result) => {
                        setInsights((prev) =>
                          prev.map((x) =>
                            x.id === ins.id
                              ? {
                                  ...x,
                                  action_status: nextStatus,
                                  applied_result: result ?? x.applied_result,
                                }
                              : x,
                          ),
                        );
                        router.refresh();
                      }}
                    />
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MEMORY & PERSONAL RULES */}
      {tab === 'memory' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Left: Personal instructions + Add memory */}
          <div className="space-y-4">
            <div className="rounded-[24px] bg-white p-5 shadow-[0_0_0_1px_rgba(20,21,24,0.045)]">
              <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                Особисті правила для Джорвіса
              </h3>
              <p className="mt-1 text-[13px] text-[#5A5F68]">
                Він читає це в кожному повідомленні (наприклад, твій графік, табу чи що тебе найкраще мотивує).
              </p>
              <textarea
                rows={4}
                value={customDraft}
                onChange={(e) => setCustomDraft(e.target.value)}
                maxLength={1000}
                placeholder="Наприклад: Не став складних задач після 20:00. Якщо 2 дні поспіль проїв у кафе — бий по руках цифрами по боргах."
                className="mt-3 w-full rounded-2xl bg-[#F5F5F3] p-3 text-[14px] text-[#141518] placeholder:text-[#7F858F] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-[13px] text-[#141518]">
                  <input
                    type="checkbox"
                    checked={settings.show_home_card}
                    onChange={(e) => void patchSettings({ show_home_card: e.target.checked })}
                    className="h-4 w-4 accent-[#141518]"
                  />
                  Показувати картку Джорвіса на «Сьогодні»
                </label>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void patchSettings({ custom_instructions: customDraft })}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  Зберегти правила
                </button>
              </div>
            </div>

            <div className="rounded-[24px] bg-white p-5 shadow-[0_0_0_1px_rgba(20,21,24,0.045)]">
              <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
                Додати факт у пам’ять
              </h3>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(Object.keys(MEMORY_CATEGORY_META) as JorvisMemoryCategory[]).map((cat) => {
                  const meta = MEMORY_CATEGORY_META[cat];
                  const active = memCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMemCategory(cat)}
                      className={`min-h-8 rounded-full px-3 text-[12px] font-semibold transition-colors ${
                        active ? 'bg-[#141518] text-white' : 'bg-[#F5F5F3] text-[#141518]'
                      }`}
                    >
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="text"
                value={memFact}
                onChange={(e) => setMemFact(e.target.value)}
                maxLength={400}
                placeholder="Що Джорвіс має пам’ятати про тебе?"
                className="mt-3 min-h-11 w-full rounded-2xl bg-[#F5F5F3] px-3.5 text-[14px] text-[#141518] placeholder:text-[#7F858F] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
              <input
                type="text"
                value={memEvidence}
                onChange={(e) => setMemEvidence(e.target.value)}
                maxLength={400}
                placeholder="Контекст / доказ (необов’язково)"
                className="mt-2 min-h-10 w-full rounded-2xl bg-[#F5F5F3] px-3.5 text-[13px] text-[#141518] placeholder:text-[#7F858F] focus:outline-none focus:ring-2 focus:ring-[#1646CB]"
              />
              <button
                type="button"
                disabled={savingMem || memFact.trim().length < 3}
                onClick={() => void addMemory()}
                className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#141518] px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Записати в пам’ять
              </button>
            </div>
          </div>

          {/* Right: Active memory list */}
          <div className="rounded-[24px] bg-white p-5 shadow-[0_0_0_1px_rgba(20,21,24,0.045)]">
            <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#141518]">
              Що Джорвіс знає про тебе ({memories.length})
            </h3>
            <p className="mt-1 text-[13px] text-[#5A5F68]">
              Усе прозоро: можеш закріпити важливе або видалити неточний висновок.
            </p>

            {memories.length === 0 ? (
              <p className="mt-6 text-center text-[13.5px] text-[#7F858F]">
                Пам’ять ще чиста. Після першої Прожарки або розмов Джорвіс почне фіксувати твої реальні патерни й обіцянки.
              </p>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {memories.map((m) => {
                  const meta = MEMORY_CATEGORY_META[m.category] ?? MEMORY_CATEGORY_META.pattern;
                  const confirming = confirmDeleteMemId === m.id;
                  return (
                    <li key={m.id} className="rounded-2xl bg-[#F5F5F3] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                          style={{ backgroundColor: meta.bg, color: meta.color }}
                        >
                          {meta.label}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={m.pinned ? 'Відкріпити' : 'Закріпити'}
                            onClick={() => void togglePinMemory(m)}
                            className={`grid h-7 w-7 place-items-center rounded-full ${
                              m.pinned
                                ? 'bg-[#141518] text-white'
                                : 'text-[#7F858F] hover:bg-black/6 hover:text-[#141518]'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          {confirming ? (
                            <button
                              type="button"
                              onClick={() => void removeMemory(m.id)}
                              className="rounded-full bg-[#B62539] px-2.5 py-1 text-[11px] font-semibold text-white"
                            >
                              Видалити
                            </button>
                          ) : (
                            <button
                              type="button"
                              aria-label="Видалити запис пам’яті"
                              onClick={() => setConfirmDeleteMemId(m.id)}
                              className="grid h-7 w-7 place-items-center rounded-full text-[#7F858F] hover:bg-black/6 hover:text-[#B62539]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-2 text-[14px] font-medium text-[#141518]">{m.fact}</p>
                      {m.evidence && (
                        <p className="mt-1 text-[12px] text-[#5A5F68]">Доказ: {m.evidence}</p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
