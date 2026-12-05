"use client";

import { useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { RANGE_LABELS, RANGE_PRESETS, type RangePreset } from "@/lib/profit";
import { cn } from "@/lib/utils/cn";
import type { AnalyticsTabKey } from "@/lib/data-analytics";

const ANALYTICS_TABS: TabItem<AnalyticsTabKey>[] = [
  { value: "overview", label: "Огляд" },
  { value: "unit", label: "Юніт-економіка" },
  { value: "repairs", label: "Сервіс і ремонти" },
  { value: "inventory", label: "Склад і закупівлі" },
  { value: "clients", label: "Клієнти та B2B" },
];

export function AnalyticsControls({
  preset,
  tab,
}: {
  preset: RangePreset;
  tab: AnalyticsTabKey;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [isPending, startTransition] = useTransition();

  function updateParam(key: "period" | "tab", value: string) {
    const q = new URLSearchParams(params.toString());
    q.set(key, value);
    startTransition(() => {
      router.replace(`${pathname}?${q.toString()}`, { scroll: false });
    });
  }

  return (
    <div className={cn("space-y-4 transition-opacity", isPending && "opacity-60")}>
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <Tabs
          tabs={ANALYTICS_TABS}
          value={tab}
          onValueChange={(next) => updateParam("tab", next)}
          aria-label="Розділи аналітики"
        />

        <div
          role="tablist"
          aria-label="Період аналітики"
          className="-mx-1 flex min-w-0 items-center gap-1 overflow-x-auto rounded-[var(--radius-md)] bg-hover p-1 [scrollbar-width:none] xl:mx-0 [&::-webkit-scrollbar]:hidden"
        >
          {RANGE_PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              role="tab"
              aria-selected={p === preset}
              onClick={() => updateParam("period", p)}
              className={cn(
                "shrink-0 whitespace-nowrap rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-medium transition-colors",
                p === preset ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
              )}
            >
              {RANGE_LABELS[p]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
