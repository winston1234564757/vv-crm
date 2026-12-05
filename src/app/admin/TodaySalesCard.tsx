import Link from "next/link";
import { BentoCell } from "@/components/ui/BentoCell";
import { cn } from "@/lib/utils/cn";
import { dayKey, dayLabel } from "@/lib/utils/day";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type { DashboardMoney } from "@/lib/data-dashboard";

function fmtTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("uk-UA", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Kyiv",
  });
}

const PAYMENT_LABELS: Record<
  DashboardMoney["todaySales"]["receipts"][number]["paymentMethod"],
  string
> = {
  cash: "Готівка",
  card: "Картка",
  mixed: "Змішана",
  debt: "В борг",
};

export function TodaySalesCard({
  sales,
  selectedDate,
  span = 5,
}: {
  sales: DashboardMoney["todaySales"];
  selectedDate?: string;
  span?: 4 | 5 | 6 | 12;
}) {
  const todayStr = dayKey(new Date());
  const isToday = !selectedDate || selectedDate === todayStr;
  const headerTitle = isToday
    ? "Операції сьогодні"
    : `Операції · ${dayLabel(selectedDate)}`;

  const totalRev = Math.max(1, sales.revenue);
  const cashPct = Math.round((sales.cashRevenue / totalRev) * 100);
  const cardPct = Math.round((sales.cardRevenue / totalRev) * 100);
  const debtPct = Math.max(0, 100 - cashPct - cardPct);

  return (
    <BentoCell span={span} className="justify-between gap-3.5">
      <div className="space-y-3">
        {/* ── Шапка картки ── */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              {headerTitle}
            </p>
            <div className="mt-1 flex items-baseline gap-2.5">
              <p className="font-display text-2xl font-semibold leading-none tabular tracking-tight text-ink">
                {uah(sales.revenue)}
              </p>
              <span className="text-xs font-medium tabular text-muted">
                {sales.count} {pluralUk(sales.count, "операція", "операції", "операцій")}
              </span>
            </div>
          </div>

          <Link
            href="/admin/sales"
            className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-border bg-surface-elevated px-2.5 py-1 text-xs font-medium text-ink transition-colors hover:bg-hover"
          >
            Журнал →
          </Link>
        </div>

        {/* ── Розбивка оплат (Готівка / Картка / Борг) ── */}
        {sales.count > 0 && (
          <div className="space-y-1.5 rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated px-3 py-2">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1.5 text-muted">
                <span className="size-2 rounded-full bg-success" />
                <span>Готівка:</span>
                <strong className="tabular font-semibold text-ink">{uah(sales.cashRevenue)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 text-muted">
                <span className="size-2 rounded-full bg-accent" />
                <span>Картка:</span>
                <strong className="tabular font-semibold text-ink">{uah(sales.cardRevenue)}</strong>
              </span>
              {sales.debt > 0 && (
                <span className="inline-flex items-center gap-1 text-warning font-semibold tabular">
                  Борг: {uah(sales.debt)}
                </span>
              )}
            </div>

            {sales.revenue > 0 && (
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-border-subtle">
                {cashPct > 0 && (
                  <div
                    className="h-full bg-success transition-all"
                    style={{ width: `${cashPct}%` }}
                    title={`Готівка: ${cashPct}%`}
                  />
                )}
                {cardPct > 0 && (
                  <div
                    className="h-full bg-accent transition-all"
                    style={{ width: `${cardPct}%` }}
                    title={`Картка: ${cardPct}%`}
                  />
                )}
                {debtPct > 0 && sales.debt > 0 && (
                  <div
                    className="h-full bg-warning transition-all"
                    style={{ width: `${debtPct}%` }}
                    title={`Борг: ${debtPct}%`}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* ── Живий список чеків та виданих ремонтів дня ── */}
        {sales.count === 0 ? (
          <div className="flex items-center justify-between rounded-[var(--radius-md)] border border-dashed border-border-subtle px-3.5 py-5 text-xs text-muted">
            <span>{isToday ? "Сьогодні ще нічого не пробили" : "За цей день операцій немає"}</span>
            {isToday && (
              <Link href="/admin/pos" className="font-semibold text-ink hover:underline">
                Відкрити касу →
              </Link>
            )}
          </div>
        ) : (
          <ul className="max-h-64 divide-y divide-border-subtle overflow-y-auto overflow-x-hidden border-y border-border-subtle">
            {sales.receipts.map((s) => (
              <li key={`${s.kind}-${s.id}`}>
                <Link
                  href={s.href}
                  className="group flex items-center justify-between gap-2 py-2 px-1 rounded-[var(--radius-sm)] transition-colors hover:bg-hover"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="tabular text-[11px] font-medium text-muted shrink-0">
                        {fmtTime(s.at)}
                      </span>
                      {s.kind === "repair" && (
                        <span className="inline-flex items-center rounded bg-surface-elevated px-1.5 py-0.2 text-[10px] font-medium text-muted border border-border-subtle shrink-0">
                          ремонт
                        </span>
                      )}
                      <span className="truncate text-xs font-medium text-ink group-hover:text-accent transition-colors">
                        {s.title}
                      </span>
                    </div>
                    {s.subtitle && (
                      <p className="mt-0.5 truncate pl-9 text-[11px] text-muted">{s.subtitle}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 text-right">
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap",
                        s.paymentMethod === "debt"
                          ? "bg-warning-bg text-warning font-semibold"
                          : s.paymentMethod === "card"
                            ? "bg-surface-elevated text-muted border border-border-subtle"
                            : "text-muted",
                      )}
                    >
                      {PAYMENT_LABELS[s.paymentMethod]}
                    </span>
                    <span className="tabular text-xs font-semibold text-ink whitespace-nowrap">
                      {uah(s.amount)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Link
        href="/admin/sales"
        className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-ink"
      >
        Усі продажі та чеки →
      </Link>
    </BentoCell>
  );
}
