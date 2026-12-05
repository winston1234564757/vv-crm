import Link from "next/link";
import { BentoCell } from "@/components/ui/BentoCell";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils/cn";
import { orderStatus as orderStatusLabels } from "@/lib/domain-labels";
import { dayLabel } from "@/lib/utils/day";
import { pluralUk } from "@/lib/utils/plural";
import type { OrderRow } from "@/lib/data-operations";

export function OrdersCard({
  rows,
  total,
  arrived,
  ready,
  overdue,
  span = 5,
}: {
  rows: OrderRow[];
  total: number;
  arrived: number;
  ready: number;
  overdue: number;
  span?: 4 | 5 | 6 | 12;
}) {
  return (
    <BentoCell span={span} className="justify-between gap-3.5">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Замовлення клієнтів
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <p className="font-display text-2xl font-semibold leading-none tabular tracking-tight text-ink">
                {total}{" "}
                <span className="font-sans text-xs font-normal text-muted">
                  {pluralUk(total, "активне", "активні", "активних")}
                </span>
              </p>
              {overdue > 0 && (
                <span className="rounded bg-danger-bg px-2 py-0.5 text-[11px] font-semibold tabular text-danger">
                  прострочено: {overdue}
                </span>
              )}
              {arrived > 0 && (
                <span className="rounded bg-surface-elevated border border-border-subtle px-2 py-0.5 text-[11px] font-medium tabular text-ink">
                  приїхало: {arrived}
                </span>
              )}
              {ready > 0 && (
                <span className="rounded bg-success-bg px-2 py-0.5 text-[11px] font-semibold tabular text-success">
                  готово: {ready}
                </span>
              )}
            </div>
          </div>

          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-hover"
          >
            Усі →
          </Link>
        </div>

        {total === 0 ? (
          <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-dashed border-border-subtle px-3.5 py-4 text-xs text-muted">
            <span>Відкритих замовлень під клієнта зараз немає</span>
            <Link href="/admin/orders" className="font-medium text-ink hover:underline">
              Створити →
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-border-subtle border-y border-border-subtle">
            {rows.map((o) => (
              <li key={o.id}>
                <Link
                  href="/admin/orders"
                  className="flex items-center justify-between gap-3 py-2 px-1.5 -mx-1.5 rounded-[var(--radius-sm)] transition-colors hover:bg-hover"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-ink">
                      <span className="tabular text-muted mr-1.5">{o.no}</span>
                      {o.customer}
                    </span>
                    {o.deadline && (
                      <span
                        className={cn(
                          "block truncate text-[11px] capitalize mt-0.5",
                          o.overdue ? "font-semibold text-danger" : "text-muted",
                        )}
                      >
                        {o.overdue ? "дедлайн минув: " : "до "}
                        {dayLabel(o.deadline)}
                      </span>
                    )}
                  </span>
                  <Badge tone={orderStatusLabels[o.status]?.tone ?? "neutral"}>
                    {orderStatusLabels[o.status]?.label ?? o.status}
                  </Badge>
                </Link>
              </li>
            ))}
            {total > rows.length && (
              <li className="pt-2 text-[11px] text-muted">
                і ще {total - rows.length} у журналі замовлень
              </li>
            )}
          </ul>
        )}
      </div>
    </BentoCell>
  );
}
