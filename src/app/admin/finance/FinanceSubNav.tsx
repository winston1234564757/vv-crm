"use client";

import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export function FinanceSubNav({ active }: { active: "overview" | "cashless" }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-md)] border border-border bg-elevated p-1 w-fit">
      <Link
        href="/admin/finance"
        className={cn(
          "rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition-colors",
          active === "overview"
            ? "bg-surface text-ink shadow-xs"
            : "text-muted hover:text-ink",
        )}
      >
        Огляд фінансів
      </Link>
      <Link
        href="/admin/finance/cashless"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition-colors",
          active === "cashless"
            ? "bg-surface text-ink shadow-xs"
            : "text-muted hover:text-ink",
        )}
      >
        <span>💳 Безготівковий рахунок</span>
      </Link>
    </div>
  );
}
