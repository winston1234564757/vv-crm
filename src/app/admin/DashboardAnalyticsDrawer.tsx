"use client";

import { useState } from "react";
import { AveragesPanel } from "@/components/AveragesPanel";
import { InsightsSection } from "./InsightsSection";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import type { AveragesTotals, RangePreset } from "@/lib/profit";

export function DashboardAnalyticsDrawer({
  averages,
  preset,
}: {
  averages: AveragesTotals | null;
  preset: RangePreset;
}) {
  const [openTab, setOpenTab] = useState<"none" | "averages" | "ai">("none");

  const toggleTab = (tab: "averages" | "ai") => {
    setOpenTab((prev) => (prev === tab ? "none" : tab));
  };

  const days = averages ? Math.max(1, averages.days) : 1;
  const revPerDay = averages ? averages.revenue / days : 0;
  const grossPerDay = averages ? averages.grossProfit / days : 0;
  const netPerDay = averages ? averages.netProfit / days : 0;
  const avgReceipt =
    averages && averages.receipts > 0 ? averages.revenue / averages.receipts : null;

  return (
    <section className="rounded-[var(--radius-lg)] border border-border bg-surface transition-colors">
      {/* Компактна шапка-прев'ю: завжди займає 1 рядок і показує 4 головні середні */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink">
            Аналітика та середні (з відкриття)
          </span>

          {averages && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="text-muted">
                Сер. виторг/день:{" "}
                <strong className="tabular font-semibold text-ink">{uah(revPerDay)}</strong>
              </span>
              <span className="text-muted">
                Сер. маржа/день:{" "}
                <strong className="tabular font-semibold text-success">{uah(grossPerDay)}</strong>
              </span>
              <span className="text-muted">
                Сер. чистими/день:{" "}
                <strong
                  className={cn(
                    "tabular font-semibold",
                    netPerDay >= 0 ? "text-ink" : "text-danger",
                  )}
                >
                  {uah(netPerDay)}
                </strong>
              </span>
              {avgReceipt !== null && (
                <span className="text-muted">
                  Сер. чек:{" "}
                  <strong className="tabular font-semibold text-ink">{uah(avgReceipt)}</strong>
                </span>
              )}
            </div>
          )}
        </div>

        {/* Кнопки розгортання вкладок */}
        <div className="flex items-center gap-2">
          {averages && (
            <button
              type="button"
              onClick={() => toggleTab("averages")}
              aria-expanded={openTab === "averages"}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                openTab === "averages"
                  ? "border-ink bg-ink text-inverse-ink"
                  : "border-border bg-surface-elevated text-ink hover:bg-hover",
              )}
            >
              <span>Середні показники ({Math.round(averages.days)} дн.)</span>
              <svg
                viewBox="0 0 16 16"
                fill="none"
                aria-hidden="true"
                className={cn(
                  "size-3.5 transition-transform",
                  openTab === "averages" && "rotate-180",
                )}
              >
                <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          )}

          <button
            type="button"
            onClick={() => toggleTab("ai")}
            aria-expanded={openTab === "ai"}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
              openTab === "ai"
                ? "border-ink bg-ink text-inverse-ink"
                : "border-border bg-surface-elevated text-ink hover:bg-hover",
            )}
          >
            <span>AI-аналіз</span>
            <svg
              viewBox="0 0 16 16"
              fill="none"
              aria-hidden="true"
              className={cn("size-3.5 transition-transform", openTab === "ai" && "rotate-180")}
            >
              <path d="M4 6L8 10L12 6" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      </div>

      {/* Розгорнутий вміст обраної вкладки */}
      {openTab === "averages" && averages && (
        <div className="border-t border-border-subtle p-4">
          <AveragesPanel averages={averages} />
        </div>
      )}

      {openTab === "ai" && (
        <div className="border-t border-border-subtle p-4">
          <InsightsSection preset={preset} />
        </div>
      )}
    </section>
  );
}
