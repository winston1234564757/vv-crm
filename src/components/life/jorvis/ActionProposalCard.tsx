'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CircleDollarSign,
  Layers,
  Loader2,
  X,
} from 'lucide-react';
import { emitLifeToast } from '@/components/life/ui/LifeToast';
import { AREA_BENTO_THEMES } from '@/lib/life/domain/aims';
import type {
  JorvisActionProposal,
  JorvisActionStatus,
  JorvisAppliedResult,
} from '@/lib/life/ai/types';

type Props = {
  sourceType: 'message' | 'insight';
  sourceId: string;
  proposal: JorvisActionProposal;
  status: JorvisActionStatus;
  appliedResult?: JorvisAppliedResult | null;
  onUpdated?: (nextStatus: JorvisActionStatus, result?: JorvisAppliedResult | null) => void;
};

export function ActionProposalCard({
  sourceType,
  sourceId,
  proposal,
  status,
  appliedResult,
  onUpdated,
}: Props) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    proposal.actions.map((a) => a.id),
  );
  const [busy, setBusy] = useState(false);
  const [localStatus, setLocalStatus] = useState<JorvisActionStatus>(status);
  const [localResult, setLocalResult] = useState<JorvisAppliedResult | null>(appliedResult ?? null);
  const [errorMsg, setErrorMsg] = useState('');

  const isLocked = localStatus === 'applied' || localStatus === 'dismissed';
  const hasMoney = proposal.actions.some((a) => a.isMoney && selectedIds.includes(a.id));

  function toggleItem(id: string) {
    if (isLocked || busy) return;
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function toggleAll() {
    if (isLocked || busy) return;
    if (selectedIds.length === proposal.actions.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(proposal.actions.map((a) => a.id));
    }
  }

  async function handleApply() {
    if (selectedIds.length === 0 || busy || isLocked) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/life/jorvis/actions/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType,
          sourceId,
          actionIds: selectedIds,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        data?: { status: JorvisActionStatus; result: JorvisAppliedResult };
        error?: { message?: string };
      };
      if (!res.ok || !json.data) {
        throw new Error(json.error?.message || 'Не вдалося застосувати пакет дій');
      }
      setLocalStatus(json.data.status);
      setLocalResult(json.data.result);
      onUpdated?.(json.data.status, json.data.result);
      emitLifeToast({
        message:
          json.data.result.failed === 0
            ? `Готово: виконано дій — ${json.data.result.succeeded}`
            : `Виконано ${json.data.result.succeeded}, помилок: ${json.data.result.failed}`,
        tone: json.data.result.failed === 0 ? 'ok' : 'error',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Помилка виконання');
    } finally {
      setBusy(false);
    }
  }

  async function handleDismiss() {
    if (busy || isLocked) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/life/jorvis/actions/dismiss', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceType, sourceId }),
      });
      if (!res.ok) throw new Error('Не вдалося пропустити пакет');
      setLocalStatus('dismissed');
      onUpdated?.('dismissed', null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Помилка');
    } finally {
      setBusy(false);
    }
  }

  const appliedMap = new Map((localResult?.items ?? []).map((item) => [item.actionId, item]));

  return (
    <div className="mt-3 rounded-[22px] bg-[#F5F5F3] p-4 shadow-[0_0_0_1px_rgba(20,21,24,0.06)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-[#141518] text-white">
              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <h4 className="truncate text-[14.5px] font-semibold tracking-[-0.02em] text-[#141518]">
              {proposal.title}
            </h4>
          </div>
          <p className="mt-1 text-[12.5px] leading-snug text-[#5A5F68]">{proposal.summary}</p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
            localStatus === 'applied'
              ? 'bg-[#C9F0C4] text-[#0A5A3D]'
              : localStatus === 'partial'
                ? 'bg-[#FFDF91] text-[#6B3E07]'
                : localStatus === 'dismissed'
                  ? 'bg-black/[0.06] text-[#5A5F68]'
                  : 'bg-white text-[#141518] shadow-[0_0_0_1px_rgba(20,21,24,0.06)]'
          }`}
        >
          {localStatus === 'applied'
            ? 'Застосовано'
            : localStatus === 'partial'
              ? 'Частково виконано'
              : localStatus === 'dismissed'
                ? 'Пропущено'
                : `${proposal.actions.length} дій`}
        </span>
      </div>

      {!isLocked && proposal.actions.length >= 3 && (
        <div className="mt-2.5 flex justify-end">
          <button
            type="button"
            onClick={toggleAll}
            className="text-[12px] font-medium text-[#5A5F68] underline-offset-2 hover:text-[#141518] hover:underline"
          >
            {selectedIds.length === proposal.actions.length ? 'Зняти всі' : 'Обрати всі'}
          </button>
        </div>
      )}

      <ul className="mt-2.5 space-y-1.5">
        {proposal.actions.map((action) => {
          const checked = selectedIds.includes(action.id);
          const applied = appliedMap.get(action.id);
          const theme = action.area
            ? AREA_BENTO_THEMES[action.area as keyof typeof AREA_BENTO_THEMES]
            : null;

          return (
            <li
              key={action.id}
              className={`rounded-2xl bg-white p-2.5 transition-opacity ${
                !checked && !isLocked ? 'opacity-55' : 'opacity-100'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {isLocked ? (
                  <span
                    className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full ${
                      applied?.ok
                        ? 'bg-[#C9F0C4] text-[#007650]'
                        : applied && !applied.ok
                          ? 'bg-[#FCE4E8] text-[#B62539]'
                          : 'bg-black/[0.05] text-[#7F858F]'
                    }`}
                  >
                    {applied?.ok ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : applied && !applied.ok ? (
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <X className="h-3 w-3" aria-hidden="true" />
                    )}
                  </span>
                ) : (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    aria-label={action.label}
                    onClick={() => toggleItem(action.id)}
                    className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-lg transition-colors ${
                      checked
                        ? 'bg-[#141518] text-white'
                        : 'bg-[#EFEFEC] text-transparent hover:bg-black/10'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {theme && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: theme.accent }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[13.5px] font-semibold text-[#141518]">
                      {action.label}
                    </span>
                    {action.isMoney && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#C8DFFE] px-2 py-0.5 text-[11px] font-semibold text-[#1646CB]">
                        <CircleDollarSign className="h-3 w-3" aria-hidden="true" />
                        Гроші
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#5A5F68]">{action.summary}</p>
                  {applied?.error && (
                    <p className="mt-1 text-[12px] font-medium text-[#B62539]">{applied.error}</p>
                  )}
                </div>

                {applied?.ok && applied.href && (
                  <Link
                    href={applied.href}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F5F5F3] px-2.5 py-1 text-[11.5px] font-semibold text-[#141518] hover:bg-black/[0.08]"
                  >
                    Відкрити
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {errorMsg && (
        <p role="alert" className="mt-2.5 text-[12.5px] font-medium text-[#B62539]">
          {errorMsg}
        </p>
      )}

      {!isLocked && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleDismiss}
            className="min-h-10 rounded-full px-3.5 text-[13px] font-medium text-[#5A5F68] transition-colors hover:bg-black/[0.06] hover:text-[#141518]"
          >
            Пропустити
          </button>

          <button
            type="button"
            disabled={busy || selectedIds.length === 0}
            aria-disabled={busy || selectedIds.length === 0}
            onClick={handleApply}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-[#141518] px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-45"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {hasMoney
                ? `Підтвердити й записати (${selectedIds.length})`
                : `Застосувати вибране (${selectedIds.length})`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
