'use client';

import { useActionState, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckSquare,
  Lightbulb,
} from 'lucide-react';
import { createQuickThoughtAction } from '@/app/life/(app)/actions';
import {
  archiveCategoryAction,
  createTransactionAction,
  type FinanceActionState,
} from '@/app/life/(app)/finance/actions';
import { quickCreateTaskInlineAction } from '@/app/life/(app)/tasks/actions';
import { useLifeMode } from '@/components/life/LifeModeContext';
import { TierDurationPicker } from '@/components/life/tasks/TierDurationPicker';
import { DrawerSheet } from '@/components/life/ui/DrawerSheet';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { SegmentedControl } from '@/components/life/ui/SegmentedControl';
import { ExpensePicker, expenseId } from './finance/ExpensePicker';
import { Dictation } from './Dictation';
import { generateClientUuid } from './tasks/types';
import {
  expenseOptions,
  incomeOptions,
  resolveSelectedCategoryOption,
} from '@/lib/life/domain/expense-options';
import { defaultTaskDraftForMode, type ComplexityTier } from '@/lib/life/domain/hierarchy';
import { formatMinor, parseMoneyToMinor } from '@/lib/life/domain/money';
import { addDaysIso } from '@/lib/life/domain/recurrence';
import type { LifeAccountRow, LifeCategoryRow } from '@/lib/life/domain/finance';
import type { LifeProjectRow } from '@/lib/life/domain/tasks';

type CaptureTab = 'expense' | 'income' | 'task' | 'thought';

type Props = {
  open: boolean;
  onClose: () => void;
  ownerId: string;
  today: string;
  accounts: LifeAccountRow[];
  categories: LifeCategoryRow[];
  projects: LifeProjectRow[];
  purchases?: { href: string; label: string }[];
  initialTab?: CaptureTab;
};

const INITIAL: FinanceActionState = {};
const QUICK_AMOUNTS = [100, 250, 500, 1000] as const;

export function QuickCaptureSheet({
  open,
  onClose,
  ownerId,
  today,
  accounts,
  categories,
  projects,
  purchases = [],
  initialTab = 'expense',
}: Props) {
  const [tab, setTab] = useState<CaptureTab>(initialTab);
  const activeAccounts = useMemo(() => accounts.filter((a) => !a.archived_at), [accounts]);
  const activeProjects = useMemo(
    () => projects.filter((p) => !p.deleted_at && !p.archived_at),
    [projects],
  );

  // Money form state
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? '');
  const effectiveAccountId = accountId || activeAccounts[0]?.id || '';
  const [moneyNote, setMoneyNote] = useState('');
  const [occurredOn, setOccurredOn] = useState(today);
  const draftIdRef = useRef('');
  const draftInputRef = useRef<HTMLInputElement | null>(null);
  const newCategoryIdRef = useRef('');

  const expItems = useMemo(() => expenseOptions(categories, []), [categories]);
  const incItems = useMemo(() => incomeOptions(categories), [categories]);
  const archivedExpCategories = useMemo(
    () =>
      categories
        .filter((c) => c.kind === 'expense' && Boolean(c.archived_at) && !c.is_system)
        .map((c) => ({ id: c.id, name: c.name })),
    [categories],
  );

  const [selectedExp, setSelectedExp] = useState(() => (expItems[0] ? expenseId(expItems[0]) : ''));
  const [selectedInc, setSelectedInc] = useState(() => (incItems[0] ? expenseId(incItems[0]) : ''));

  // Task form state (defaults react cleanly to global OS mode)
  const { mode: osMode } = useLifeMode();
  const modeDefaults = defaultTaskDraftForMode(osMode);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState<string | null>(today);
  const [taskTierOverride, setTaskTierOverride] = useState<ComplexityTier | null>(null);
  const [taskMinutesOverride, setTaskMinutesOverride] = useState<number | null | undefined>(undefined);
  const [taskInterruptibleOverride, setTaskInterruptibleOverride] = useState<boolean | null>(null);
  const [taskProjectId, setTaskProjectId] = useState('');

  const taskTier: ComplexityTier = taskTierOverride ?? modeDefaults.complexity_tier;
  const taskMinutes: number | null =
    taskMinutesOverride === undefined ? modeDefaults.estimated_minutes : taskMinutesOverride;
  const taskInterruptible: boolean =
    taskInterruptibleOverride === null ? modeDefaults.interruptible : taskInterruptibleOverride;

  // Thought form state
  const [thoughtTitle, setThoughtTitle] = useState('');
  const [thoughtText, setThoughtText] = useState('');

  const [inlineError, setInlineError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();

  async function restoreCategory(id: string): Promise<boolean> {
    const fd = new FormData();
    fd.set('id', id);
    fd.set('archived', 'false');
    const res = await archiveCategoryAction(fd);
    return Boolean(res.ok);
  }

  const [moneyState, moneyFormAction, moneyPending] = useActionState(
    async (prev: FinanceActionState, fd: FormData) => {
      const postedId = fd.get('id');
      const id = (typeof postedId === 'string' && postedId) || (draftIdRef.current ||= generateClientUuid());
      if (!id) return { ok: false, error: 'Онови сторінку перед записом операції.' };
      fd.set('id', id);

      const res = await createTransactionAction(prev, fd);
      if (res.ok) {
        draftIdRef.current = '';
        newCategoryIdRef.current = '';
        if (draftInputRef.current) draftInputRef.current.value = '';
        const amt = parseMoneyToMinor(amount);
        setAmount('');
        setMoneyNote('');
        emitLifeToast({
          message:
            tab === 'income'
              ? `Дохід ${amt ? formatMinor(amt) : ''} записано`
              : `Витрату ${amt ? formatMinor(amt) : ''} записано`,
          tone: 'ok',
        });
        onClose();
      }
      return res;
    },
    INITIAL,
  );

  const selectedOption =
    tab === 'expense'
      ? resolveSelectedCategoryOption(selectedExp, expItems)
      : tab === 'income'
        ? resolveSelectedCategoryOption(selectedInc, incItems)
        : null;
  const isPresetCategory = Boolean(selectedOption?.isNew);
  const resolvedCategoryId =
    selectedOption?.id ?? (isPresetCategory ? (newCategoryIdRef.current ||= generateClientUuid()) : '');
  const amountMinor = parseMoneyToMinor(amount);

  function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim() || busy) return;
    setInlineError(null);
    const title = taskTitle.trim();
    startBusy(async () => {
      const res = await quickCreateTaskInlineAction({
        title,
        dueDate: taskDue,
        complexityTier: taskTier,
        estimatedMinutes: taskMinutes,
        interruptible: taskInterruptible,
        projectId: taskProjectId || null,
      });
      if (!res.ok) {
        setInlineError(res.error ?? 'Не вдалося створити задачу');
        return;
      }
      setTaskTitle('');
      setTaskTierOverride(null);
      setTaskMinutesOverride(undefined);
      setTaskInterruptibleOverride(null);
      emitLifeToast({ message: `Задачу «${title}» додано`, tone: 'ok' });
      onClose();
    });
  }

  function handleSaveThought(e: React.FormEvent) {
    e.preventDefault();
    if (!thoughtTitle.trim() || busy) return;
    setInlineError(null);
    const title = thoughtTitle.trim();
    startBusy(async () => {
      const res = await createQuickThoughtAction({
        title,
        text: thoughtText.trim(),
        today,
      });
      if (!res.ok) {
        setInlineError(res.error ?? 'Не вдалося зберегти думку');
        return;
      }
      setThoughtTitle('');
      setThoughtText('');
      emitLifeToast({ message: 'Думку збережено у Вхідні', tone: 'ok' });
      onClose();
    });
  }

  return (
    <DrawerSheet
      open={open}
      onClose={onClose}
      title="Швидкий запис"
      subtitle="Зберігається миттєво, не залишаючи поточну сторінку"
    >
      <div className="space-y-4">
        <SegmentedControl<CaptureTab>
          ariaLabel="Тип швидкого запису"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setInlineError(null);
            newCategoryIdRef.current = '';
          }}
          options={[
            { value: 'expense', label: 'Витрата', icon: <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /> },
            { value: 'income', label: 'Дохід', icon: <ArrowDownLeft className="h-3.5 w-3.5" aria-hidden="true" /> },
            { value: 'task', label: 'Задача', icon: <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" /> },
            { value: 'thought', label: 'Думка', icon: <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" /> },
          ]}
        />

        {(tab === 'expense' || tab === 'income') && (
          activeAccounts.length === 0 ? (
            <div className="space-y-3 rounded-[18px] bg-[var(--life-surface-subtle)] p-4">
              <p className="text-[13.5px] text-[var(--life-text-muted)]">
                Щоб записати гроші, додай хоча б один активний рахунок у розділі «Фінанси».
              </p>
              <Link
                href="/life/finance"
                onClick={onClose}
                className="inline-flex min-h-10 items-center rounded-full bg-[#141518] px-4 text-[13px] font-medium text-[#FCFCFA]"
              >
                Відкрити «Фінанси» →
              </Link>
            </div>
          ) : (
            <form
              action={moneyFormAction}
              onSubmit={() => {
                draftIdRef.current ||= generateClientUuid();
                if (draftInputRef.current) draftInputRef.current.value = draftIdRef.current;
              }}
              className="space-y-4"
            >
              <input type="hidden" ref={draftInputRef} name="id" />
              <input type="hidden" name="kind" value={tab} />
              <input type="hidden" name="account_id" value={effectiveAccountId} />
              <input type="hidden" name="category_id" value={resolvedCategoryId} />
              {isPresetCategory && selectedOption ? (
                <input type="hidden" name="new_category" value={selectedOption.name} />
              ) : null}

              <div className="rounded-[20px] bg-[var(--life-surface-subtle)] p-4">
                <label className="block text-[12px] font-medium text-[var(--life-text-muted)]">
                  Сума, ₴
                  <input
                    name="amount"
                    required
                    inputMode="decimal"
                    autoFocus
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0,00"
                    className="mt-1 block w-full bg-transparent text-[2rem] font-bold tracking-[-0.03em] text-[#141518] placeholder:text-[#141518]/25 tabular-nums focus:outline-none"
                  />
                </label>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  {QUICK_AMOUNTS.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmount(String(val))}
                      className="min-h-8 rounded-full bg-white px-3 text-[12.5px] font-medium text-[#141518] shadow-[0_1px_2px_rgba(20,21,24,0.05)] transition-colors hover:bg-[#141518] hover:text-white"
                    >
                      {val} ₴
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {activeAccounts.map((acc) => {
                  const active = acc.id === effectiveAccountId;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => setAccountId(acc.id)}
                      className={`min-h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-[#141518] text-[#FCFCFA]'
                          : 'bg-[var(--life-surface-subtle)] text-[#141518] hover:bg-[var(--life-surface-muted)]'
                      }`}
                    >
                      {acc.name}
                    </button>
                  );
                })}
              </div>

              {tab === 'expense' ? (
                <ExpensePicker
                  owner={ownerId}
                  items={expItems}
                  selected={selectedExp}
                  archivedCategories={archivedExpCategories}
                  onRestoreCategory={restoreCategory}
                  onSelect={(k) => {
                    setSelectedExp(k);
                    newCategoryIdRef.current = '';
                  }}
                />
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {incItems.map((item) => {
                    const key = expenseId(item);
                    const active = key === selectedInc;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => {
                          setSelectedInc(key);
                          newCategoryIdRef.current = '';
                        }}
                        className={`min-h-9 rounded-full px-3.5 text-[13px] font-medium transition-colors ${
                          active
                            ? 'bg-[#C9F0C4] text-[#141518]'
                            : 'bg-[var(--life-surface-subtle)] text-[var(--life-text-muted)] hover:text-[#141518]'
                        }`}
                      >
                        {item.name}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                  <span>Дата</span>
                  <input
                    name="occurred_on"
                    type="date"
                    required
                    value={occurredOn}
                    onChange={(e) => setOccurredOn(e.target.value)}
                    className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
                  />
                </label>
                <div className="space-y-1">
                  <span className="block text-[12px] font-medium text-[var(--life-text-muted)]">
                    Коментар
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      name="note"
                      value={moneyNote}
                      onChange={(e) => setMoneyNote(e.target.value)}
                      placeholder="Кава, пальне…"
                      className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
                    />
                    <Dictation
                      fill={(text) => setMoneyNote((prev) => (prev ? `${prev} ${text}` : text))}
                    />
                  </div>
                </div>
              </div>

              {moneyState.error && (
                <div role="alert" className="space-y-2 rounded-[12px] bg-[var(--life-error-tint)] px-3.5 py-2.5 text-[13px] text-[var(--life-error)]">
                  <p>{moneyState.error}</p>
                  {moneyState.archivedCategoryId ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await restoreCategory(moneyState.archivedCategoryId!);
                        if (ok && tab === 'expense') setSelectedExp(moneyState.archivedCategoryId!);
                        else if (ok && tab === 'income') setSelectedInc(moneyState.archivedCategoryId!);
                      }}
                      className="inline-flex min-h-8 items-center rounded-full bg-white px-3 text-[12px] font-semibold text-[#141518]"
                    >
                      ↺ Відновити категорію зараз
                    </button>
                  ) : null}
                </div>
              )}

              <div className="sticky bottom-0 -mx-1 bg-white/95 px-1 pt-2 pb-1 backdrop-blur-sm">
                <button
                  type="submit"
                  disabled={moneyPending || !amountMinor || amountMinor <= 0}
                  className="min-h-12 w-full rounded-full bg-[#141518] px-5 text-[14.5px] font-semibold text-[#FCFCFA] shadow-[0_8px_20px_-8px_rgba(20,21,24,0.45)] transition-colors hover:bg-[#23252a] disabled:opacity-45"
                >
                  {moneyPending
                    ? 'Записую…'
                    : tab === 'income'
                      ? `Підтвердити дохід${amountMinor ? ` · ${formatMinor(amountMinor)}` : ''}`
                      : `Підтвердити витрату${amountMinor ? ` · ${formatMinor(amountMinor)}` : ''}`}
                </button>
              </div>
            </form>
          )
        )}

        {tab === 'task' && (
          <form onSubmit={handleSaveTask} className="space-y-4">
            <label className="block space-y-1.5 text-[12.5px] font-medium text-[var(--life-text-muted)]">
              <span>Що потрібно зробити?</span>
              <input
                type="text"
                required
                autoFocus
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Напр. замовити скло або зателефонувати"
                className="min-h-12 w-full rounded-[14px] bg-[var(--life-surface-subtle)] px-3.5 text-[15px] font-medium text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[#141518]/20"
              />
            </label>

            <div className="space-y-2.5 rounded-[16px] bg-[var(--life-surface-subtle)] p-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Сьогодні', value: today },
                  { label: 'Завтра', value: addDaysIso(today, 1) },
                  { label: 'Без дати', value: null },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setTaskDue(opt.value)}
                    className={`min-h-8 rounded-full px-3 text-[12.5px] font-medium transition-colors ${
                      taskDue === opt.value
                        ? 'bg-[#141518] text-[#FCFCFA]'
                        : 'bg-white text-[#141518] hover:bg-black/[0.04]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <TierDurationPicker
                compact
                tier={taskTier}
                minutes={taskMinutes}
                disabled={busy}
                onSelectTier={(nextTier, recMinutes, nextInterruptible) => {
                  setTaskTierOverride(nextTier);
                  setTaskMinutesOverride(recMinutes);
                  setTaskInterruptibleOverride(nextInterruptible);
                }}
                onSelectMinutes={(nextMins, inferred) => {
                  setTaskMinutesOverride(nextMins);
                  if (inferred) {
                    setTaskTierOverride(inferred);
                    setTaskInterruptibleOverride(inferred === 1);
                  }
                }}
              />
            </div>

            {activeProjects.length > 0 && (
              <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
                <span>Проєкт (необов’язково)</span>
                <select
                  value={taskProjectId}
                  onChange={(e) => setTaskProjectId(e.target.value)}
                  className="min-h-10 w-full rounded-[12px] bg-[var(--life-surface-subtle)] px-3 text-[13.5px] text-[#141518]"
                >
                  <option value="">Без проєкту</option>
                  {activeProjects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {inlineError && (
              <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[13px] text-[var(--life-error)]">
                {inlineError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !taskTitle.trim()}
              className="min-h-12 w-full rounded-full bg-[#141518] px-5 text-[14.5px] font-semibold text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
            >
              {busy ? 'Додаю…' : 'Додати задачу'}
            </button>
          </form>
        )}

        {tab === 'thought' && (
          <form onSubmit={handleSaveThought} className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-[12.5px] font-medium text-[var(--life-text-muted)]">
                Коротка думка або ідея
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  required
                  autoFocus
                  maxLength={140}
                  value={thoughtTitle}
                  onChange={(e) => setThoughtTitle(e.target.value)}
                  placeholder="Зафіксуй думку за секунду…"
                  className="min-h-12 w-full rounded-[14px] bg-[var(--life-surface-subtle)] px-3.5 text-[15px] font-medium text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none focus:ring-2 focus:ring-[#141518]/20"
                />
                <Dictation
                  fill={(text) => setThoughtTitle((prev) => (prev ? `${prev} ${text}` : text))}
                />
              </div>
            </div>

            <label className="block space-y-1 text-[12px] font-medium text-[var(--life-text-muted)]">
              <span>Деталі (необов’язково)</span>
              <textarea
                rows={3}
                maxLength={1000}
                value={thoughtText}
                onChange={(e) => setThoughtText(e.target.value)}
                placeholder="Контекст, посилання чи наступний крок…"
                className="w-full rounded-[14px] bg-[var(--life-surface-subtle)] p-3.5 text-[13.5px] text-[#141518] placeholder:text-[var(--life-text-subtle)] focus:outline-none"
              />
            </label>

            {inlineError && (
              <p role="alert" className="rounded-[12px] bg-[var(--life-error-tint)] px-3 py-2 text-[13px] text-[var(--life-error)]">
                {inlineError}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !thoughtTitle.trim()}
              className="min-h-12 w-full rounded-full bg-[#141518] px-5 text-[14.5px] font-semibold text-[#FCFCFA] hover:bg-[#23252a] disabled:opacity-45"
            >
              {busy ? 'Зберігаю…' : 'Зберегти у Вхідні'}
            </button>
          </form>
        )}

        {/* Quick secondary shortcuts without clutter */}
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--life-separator)] pt-3 text-[12px]">
          <Link
            href="/life/plans#new-aim"
            onClick={onClose}
            className="rounded-full bg-[var(--life-surface-subtle)] px-3 py-1.5 font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
          >
            + Нова мрія або ціль →
          </Link>
          <Link
            href="/life/debts"
            onClick={onClose}
            className="rounded-full bg-[var(--life-surface-subtle)] px-3 py-1.5 font-medium text-[var(--life-text-muted)] hover:text-[#141518]"
          >
            Погасити борг →
          </Link>
          {purchases.map((p) => (
            <Link
              key={p.href}
              href={p.href}
              onClick={onClose}
              className="rounded-full bg-[var(--life-surface-subtle)] px-3 py-1.5 font-medium text-[#141518]"
            >
              {p.label}
            </Link>
          ))}
        </div>
      </div>
    </DrawerSheet>
  );
}
