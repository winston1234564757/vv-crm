"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils/cn";
import type { RangePreset } from "@/lib/profit";
import type { SmartInsight } from "@/app/api/ai-insights/route";

type Status = "idle" | "loading" | "ready" | "empty";

const IMPACT_DOT: Record<SmartInsight["impact"], string> = {
  high: "bg-danger",
  medium: "bg-warning",
  low: "bg-subtle",
};

const IMPACT_LABEL: Record<SmartInsight["impact"], string> = {
  high: "Високий пріоритет",
  medium: "Зверни увагу",
  low: "Спостереження",
};

function dotClass(impact: SmartInsight["impact"]): string {
  return IMPACT_DOT[impact] ?? IMPACT_DOT.low;
}

export function InsightsSection({ preset }: { preset: RangePreset }) {
  const [status, setStatus] = useState<Status>("idle");
  const [insights, setInsights] = useState<SmartInsight[]>([]);
  const generationRef = useRef(0);

  useEffect(() => {
    generationRef.current += 1;
    setStatus("idle");
    setInsights([]);
  }, [preset]);

  useEffect(() => {
    return () => {
      generationRef.current += 1;
    };
  }, []);

  async function load() {
    generationRef.current += 1;
    const generation = generationRef.current;
    setStatus("loading");
    try {
      const res = await fetch("/api/ai-insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ range: preset }),
      });
      const data = await res.json().catch(() => ({ insights: [] }));
      const list: SmartInsight[] = Array.isArray(data?.insights) ? data.insights : [];
      if (generationRef.current !== generation) return;
      setInsights(list);
      setStatus(list.length > 0 ? "ready" : "empty");
    } catch {
      if (generationRef.current !== generation) return;
      setInsights([]);
      setStatus("empty");
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
          AI-аналіз показників періоду
        </h2>

        {status === "idle" && (
          <Button variant="secondary" size="sm" onClick={load}>
            Згенерувати AI-огляд
          </Button>
        )}
      </div>

      {status === "idle" && (
        <p className="text-xs text-muted">
          Натисни кнопку вище, щоб проаналізувати прибутковість, середній чек та вузькі місця за обраний період.
        </p>
      )}

      {status === "loading" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-4"
            />
          ))}
        </div>
      )}

      {status === "empty" && (
        <div className="flex flex-col items-center gap-2.5 rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-6 text-center">
          <p className="text-xs text-muted">Для цього зрізу немає особливих спостережень</p>
          <Button variant="secondary" size="sm" onClick={load}>
            Спробувати ще
          </Button>
        </div>
      )}

      {status === "ready" && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {insights.map((insight, i) => (
            <div
              key={i}
              className="flex flex-col justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <span className={cn("size-2 rounded-full shrink-0", dotClass(insight.impact))} />
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                    {IMPACT_LABEL[insight.impact] ?? "Аналітика"}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-ink">{insight.title}</h3>
                <p className="text-xs leading-relaxed text-muted">{insight.description}</p>
              </div>
              {insight.action && (
                <p className="border-t border-border-subtle pt-2 text-[11px] font-medium text-ink">
                  {insight.action}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
