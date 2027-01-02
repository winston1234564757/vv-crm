'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Flame, Loader2, RefreshCw, X } from 'lucide-react';
import type { JorvisInsightRow } from '@/lib/life/ai/types';

type Props = {
  initialPulse: JorvisInsightRow | null;
  autoDailyPulse: boolean;
  showHomeCard: boolean;
};

export function JorvisPulseCard({ initialPulse, autoDailyPulse, showHomeCard }: Props) {
  const [pulse, setPulse] = useState<JorvisInsightRow | null>(initialPulse);
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = useState(Boolean(initialPulse?.dismissed_at));
  const [unavailable, setUnavailable] = useState(false);
  const autoFetchedRef = useRef(false);

  async function fetchPulse(force: boolean) {
    setLoading(true);
    try {
      const res = await fetch('/api/life/jorvis/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind: 'daily_pulse', force }),
      });
      if (!res.ok) {
        if (res.status === 503) setUnavailable(true);
        return;
      }
      const json = (await res.json().catch(() => ({}))) as {
        data?: { insight: JorvisInsightRow };
      };
      if (json.data?.insight) {
        setPulse(json.data.insight);
        setHidden(Boolean(json.data.insight.dismissed_at) && !force);
      }
    } catch {
      /* silent background fallback — never breaks Today screen */
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!showHomeCard || hidden || pulse || !autoDailyPulse || autoFetchedRef.current) return;
    autoFetchedRef.current = true;
    void fetchPulse(false);
  }, [showHomeCard, hidden, pulse, autoDailyPulse]);

  if (!showHomeCard || hidden || unavailable) return null;

  async function handleDismiss() {
    setHidden(true);
    if (!pulse) return;
    await fetch(`/api/life/jorvis/insights/${pulse.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dismissed: true }),
    }).catch(() => null);
  }

  return (
    <section
      aria-label="Слово Джорвіса"
      className="relative overflow-hidden rounded-[26px] bg-[#141518] p-4 text-[#FCFCFA] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_14px_30px_-20px_rgba(20,21,24,0.55)] md:p-5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-14 -right-12 h-36 w-36 rounded-full opacity-25 blur-2xl"
        style={{ background: 'radial-gradient(circle, #FF5A1F 0%, transparent 70%)' }}
      />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#FF5A1F] text-[11px] font-bold text-white">
            ДЖ
          </span>
          <div className="min-w-0">
            <div className="text-[12px] font-medium text-white/60">Джорвіс · Пульс дня</div>
            <h3 className="truncate text-[15.5px] font-semibold tracking-[-0.02em] text-white">
              {pulse ? pulse.headline : loading ? 'Дивлюся твої цифри…' : 'Потрібен чесний погляд на день?'}
            </h3>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={loading}
            aria-label="Оновити пульс Джорвіса"
            onClick={() => void fetchPulse(true)}
            className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/80 transition-colors hover:bg-white/18 hover:text-white disabled:opacity-45"
          >
            {loading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            aria-label="Сховати картку на сьогодні"
            onClick={() => void handleDismiss()}
            className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/70 transition-colors hover:bg-white/18 hover:text-white"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {pulse && (
        <p className="relative mt-2.5 whitespace-pre-line text-[13.5px] leading-[1.48] text-white/82">
          {pulse.body}
        </p>
      )}

      <div className="relative mt-3.5 flex flex-wrap items-center gap-2">
        <Link
          href={
            pulse
              ? `/life/jorvis?prompt=${encodeURIComponent(`Розберемо детальніше: ${pulse.headline}`)}`
              : '/life/jorvis'
          }
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-[#141518] transition-opacity hover:opacity-90"
        >
          <span>Розібрати з Джорвісом</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
        <Link
          href="/life/jorvis?tab=insights"
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white/10 px-3.5 text-[12.5px] font-medium text-white/85 transition-colors hover:bg-white/18"
        >
          <Flame className="h-3.5 w-3.5 text-[#FF5A1F]" aria-hidden="true" />
          <span>Прожарка</span>
        </Link>
      </div>
    </section>
  );
}
