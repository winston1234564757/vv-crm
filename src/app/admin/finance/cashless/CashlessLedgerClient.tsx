"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { format } from "date-fns";
import { uk } from "date-fns/locale";
import { Pagination, usePagination } from "@/components/ui/Pagination";
import { PeriodFilterBar, usePeriodFilter } from "@/components/ui/PeriodFilterBar";
import Drawer from "@/components/ui/Drawer";
import { IconSearch } from "@/components/icons";
import { uah } from "@/lib/utils/money";
import { cn } from "@/lib/utils/cn";
import type { CashlessLedgerData, CashlessLedgerRow } from "@/lib/data-cashless-ledger";

type ChannelFilter = "all" | "terminal" | "transfer" | "outflow";

const REF_LABELS: Record<string, string> = {
  sale: "Продаж",
  repair_payment: "Ремонт",
  terminal_fee: "Комісія 1.3%",
  client_order: "Аванс замовлення",
  expense: "Витрата",
  transfer: "Переказ",
  purchase: "Закупівля",
};

const ENTITY_TYPE_LABELS: Record<string, string> = {
  customer: "Клієнт",
  external: "Зовнішній контрагент / Банк",
  cash_register: "Каса",
  safe: "Сейф",
  supplier: "Постачальник",
};

function ChannelBadge({ row }: { row: CashlessLedgerRow }) {
  if (row.referenceType === "terminal_fee") {
    return (
      <span className="inline-flex items-center rounded bg-warning-subtle px-1.5 py-0.5 text-[11px] font-semibold text-warning">
        Комісія 1.3%
      </span>
    );
  }
  if (row.direction === "out") {
    return (
      <span className="inline-flex items-center rounded bg-danger-subtle px-1.5 py-0.5 text-[11px] font-semibold text-danger">
        Списання
      </span>
    );
  }
  if (row.channel === "terminal") {
    return (
      <span className="inline-flex items-center rounded bg-accent-subtle px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink">
        💳 Термінал (-1.3%)
      </span>
    );
  }
  if (row.channel === "transfer") {
    return (
      <span className="inline-flex items-center rounded bg-success-subtle px-1.5 py-0.5 text-[11px] font-semibold text-success">
        📲 Переказ (0%)
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded bg-elevated px-1.5 py-0.5 text-[11px] font-medium text-muted">
      Надходження
    </span>
  );
}

function referenceLink(row: CashlessLedgerRow): { href: string; label: string } | null {
  if (!row.referenceId) return null;
  if (row.referenceType === "repair_payment" || row.referenceType === "terminal_fee") {
    return { href: `/admin/repairs/${row.referenceId}`, label: "Відкрити картку ремонту →" };
  }
  if (row.referenceType === "client_order") {
    return { href: `/admin/orders`, label: "Перейти до замовлень →" };
  }
  if (row.referenceType === "sale") {
    return { href: `/admin/sales`, label: "Перейти до журналу продажів →" };
  }
  return null;
}

export function CashlessLedgerClient({ data }: { data: CashlessLedgerData }) {
  const periodFilter = usePeriodFilter("month");

  const [filter, setFilter] = useState<ChannelFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedTx, setSelectedTx] = useState<CashlessLedgerRow | null>(null);

  const { summary, rows } = data;

  const periodRows = useMemo(
    () => rows.filter((r) => periodFilter.matchesDate(r.createdAt)),
    [rows, periodFilter],
  );

  const periodSummary = useMemo(() => {
    let terminalGross = 0;
    let terminalFee = 0;
    let terminalNet = 0;
    let transfer = 0;
    let outflow = 0;

    for (const r of periodRows) {
      if (r.direction === "in") {
        if (r.channel === "terminal") {
          terminalGross += r.grossAmount;
          terminalFee += r.feeAmount;
          terminalNet += r.grossAmount - r.feeAmount;
        } else if (r.channel === "transfer") {
          transfer += r.netAmount;
        }
      } else {
        outflow += r.netAmount;
      }
    }

    return {
      terminalGross,
      terminalFee,
      terminalNet,
      transfer,
      outflow,
      txCount: periodRows.length,
    };
  }, [periodRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodRows.filter((r) => {
      if (filter === "terminal" && r.channel !== "terminal") return false;
      if (filter === "transfer" && r.channel !== "transfer") return false;
      if (filter === "outflow" && r.direction !== "out") return false;
      if (q) {
        const refText = (
          r.referenceType ? REF_LABELS[r.referenceType] ?? r.referenceType : ""
        ).toLowerCase();
        if (
          !r.description.toLowerCase().includes(q) &&
          !refText.includes(q) &&
          !(r.createdByName || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [periodRows, filter, search]);

  const pagination = usePagination(filteredRows, {
    pageSize: 50,
    resetKey: `${periodFilter.label}:${filter}:${search}`,
  });

  const periodLabel = periodFilter.label;

  return (
    <div className="space-y-6">
      {/* Панель вибору періоду + кроковий степпер */}
      <PeriodFilterBar filter={periodFilter} />

      {/* KPI Картки */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Поточний баланс</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-ink">
            {uah(summary.currentBalance)}
          </p>
          <p className="mt-1 text-[11px] text-muted">{summary.registerName}</p>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Термінал (повна сума)</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-ink">
            {uah(periodSummary.terminalGross)}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            Чистими: {uah(periodSummary.terminalNet)} · {periodLabel}
          </p>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Комісія терміналу (1.3%)</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-warning">
            −{uah(periodSummary.terminalFee)}
          </p>
          <p className="mt-1 text-[11px] text-muted">{periodLabel}</p>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
          <p className="text-xs font-medium text-muted">Перекази на карту (0%)</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-success">
            {uah(periodSummary.transfer)}
          </p>
          <p className="mt-1 text-[11px] text-muted">{periodLabel}</p>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4 col-span-2 sm:col-span-1">
          <p className="text-xs font-medium text-muted">Списання з рахунку</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular text-danger">
            −{uah(periodSummary.outflow)}
          </p>
          <p className="mt-1 text-[11px] text-muted">
            Операцій: {periodSummary.txCount} ({periodLabel})
          </p>
        </div>
      </div>

      {/* Фільтри та пошук */}
      <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: "all", label: "Усі операції" },
                { key: "terminal", label: "💳 Термінал (-1.3%)" },
                { key: "transfer", label: "📲 Переказ (0%)" },
                { key: "outflow", label: "Списання / перекази" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={cn(
                  "rounded-[var(--radius-sm)] border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  filter === tab.key
                    ? "border-ink bg-ink text-surface"
                    : "border-border bg-elevated text-muted hover:text-ink",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <IconSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Пошук за описом, типом, автором..."
              className="h-9 w-full rounded-[var(--radius-md)] border border-border bg-elevated pl-9 pr-3 text-xs text-ink placeholder:text-muted outline-none focus:border-ink"
            />
          </div>
        </div>

        {/* Таблиця історії */}
        {pagination.pageItems.length === 0 ? (
          <div className="rounded-[var(--radius-md)] border border-dashed border-border p-10 text-center text-sm text-muted">
            За обраним періодом та фільтрами операцій по безготівковому рахунку немає.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <th className="py-2.5 pr-4">Дата</th>
                  <th className="py-2.5 pr-4">Тип</th>
                  <th className="py-2.5 pr-4">Опис</th>
                  <th className="py-2.5 pr-4">Канал</th>
                  <th className="py-2.5 pr-4 text-right">Повна сума</th>
                  <th className="py-2.5 pr-4 text-right">Комісія</th>
                  <th className="py-2.5 pr-4 text-right">На рахунок (Net)</th>
                  <th className="py-2.5 text-right">Баланс до → після</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {pagination.pageItems.map((row) => {
                  const isRepairIn =
                    row.direction === "in" && row.referenceType === "repair_payment";
                  const netImpact =
                    row.direction === "out"
                      ? -row.netAmount
                      : isRepairIn
                        ? row.grossAmount
                        : row.netAmount;

                  return (
                    <tr
                      key={row.id}
                      onClick={() => setSelectedTx(row)}
                      className="hover:bg-hover/50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 pr-4 whitespace-nowrap tabular text-muted">
                        {format(new Date(row.createdAt), "dd.MM.yyyy HH:mm", { locale: uk })}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap font-medium text-ink">
                        {(row.referenceType && REF_LABELS[row.referenceType]) || "Операція"}
                      </td>
                      <td className="py-3 pr-4 max-w-xs truncate text-ink" title={row.description}>
                        {row.description}
                      </td>
                      <td className="py-3 pr-4 whitespace-nowrap">
                        <ChannelBadge row={row} />
                      </td>
                      <td className="py-3 pr-4 text-right whitespace-nowrap tabular text-muted">
                        {uah(row.grossAmount)}
                      </td>
                      <td className="py-3 pr-4 text-right whitespace-nowrap tabular">
                        {row.feeAmount > 0 ? (
                          <span className="font-semibold text-warning">−{uah(row.feeAmount)}</span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-right whitespace-nowrap tabular font-semibold">
                        <span className={netImpact >= 0 ? "text-success" : "text-danger"}>
                          {netImpact >= 0 ? `+${uah(netImpact)}` : `−${uah(Math.abs(netImpact))}`}
                        </span>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap tabular text-muted">
                        {row.balanceBefore !== null && row.balanceAfter !== null ? (
                          <span>
                            {row.balanceBefore.toLocaleString("uk-UA")} →{" "}
                            <strong className="text-ink">
                              {row.balanceAfter.toLocaleString("uk-UA")} ₴
                            </strong>
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination
          page={pagination.page}
          pageCount={pagination.pageCount}
          total={pagination.total}
          start={pagination.start}
          shown={pagination.pageItems.length}
          pageSize={pagination.pageSize}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="операцій"
        />
      </div>

      {/* Drawer з розширеною інформацією по транзакції */}
      <Drawer
        isOpen={!!selectedTx}
        onClose={() => setSelectedTx(null)}
        title="Деталі транзакції"
        size="default"
      >
        {selectedTx && (() => {
          const link = referenceLink(selectedTx);
          const isRepairIn =
            selectedTx.direction === "in" && selectedTx.referenceType === "repair_payment";
          const netImpact =
            selectedTx.direction === "out"
              ? -selectedTx.netAmount
              : isRepairIn
                ? selectedTx.grossAmount
                : selectedTx.netAmount;

          return (
            <div className="space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-border bg-elevated p-4">
                <div>
                  <p className="text-[11px] font-medium text-muted">
                    {(selectedTx.referenceType && REF_LABELS[selectedTx.referenceType]) || "Операція"}
                  </p>
                  <p
                    className={cn(
                      "mt-1 font-display text-2xl font-semibold tabular",
                      netImpact >= 0 ? "text-success" : "text-danger",
                    )}
                  >
                    {netImpact >= 0 ? `+${uah(netImpact)}` : `−${uah(Math.abs(netImpact))}`}
                  </p>
                </div>
                <ChannelBadge row={selectedTx} />
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-[var(--radius-sm)] border border-border bg-surface p-3">
                  <p className="text-[11px] text-muted">Повна сума (Gross)</p>
                  <p className="mt-1 text-sm font-semibold tabular text-ink">
                    {uah(selectedTx.grossAmount)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-border bg-surface p-3">
                  <p className="text-[11px] text-muted">Комісія 1.3%</p>
                  <p className="mt-1 text-sm font-semibold tabular text-warning">
                    {selectedTx.feeAmount > 0 ? `−${uah(selectedTx.feeAmount)}` : "0 ₴"}
                  </p>
                </div>
                <div className="rounded-[var(--radius-sm)] border border-border bg-surface p-3">
                  <p className="text-[11px] text-muted">Вплив на баланс</p>
                  <p className="mt-1 text-sm font-semibold tabular text-ink">
                    {netImpact >= 0 ? `+${uah(netImpact)}` : `−${uah(Math.abs(netImpact))}`}
                  </p>
                </div>
              </div>

              <div className="rounded-[var(--radius-md)] border border-border bg-surface divide-y divide-border-subtle">
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <span className="text-muted">Дата й час</span>
                  <span className="font-medium tabular text-ink">
                    {format(new Date(selectedTx.createdAt), "dd MMMM yyyy, HH:mm:ss", {
                      locale: uk,
                    })}
                  </span>
                </div>
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <span className="text-muted">Напрямок руху</span>
                  <span className="font-medium text-ink">
                    {ENTITY_TYPE_LABELS[selectedTx.fromType] ?? selectedTx.fromType} →{" "}
                    {ENTITY_TYPE_LABELS[selectedTx.toType] ?? selectedTx.toType}
                  </span>
                </div>
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <span className="text-muted">Баланс до → після</span>
                  <span className="font-medium tabular text-ink">
                    {selectedTx.balanceBefore !== null && selectedTx.balanceAfter !== null
                      ? `${selectedTx.balanceBefore.toLocaleString("uk-UA")} ₴ → ${selectedTx.balanceAfter.toLocaleString("uk-UA")} ₴`
                      : "Не зафіксовано"}
                  </span>
                </div>
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <span className="text-muted">Провів операцію</span>
                  <span className="font-medium text-ink">
                    {selectedTx.createdByName || "Система / Автоматично"}
                  </span>
                </div>
                <div className="flex justify-between gap-4 px-3.5 py-2.5">
                  <span className="text-muted">ID транзакції</span>
                  <span className="font-mono text-[11px] text-muted">{selectedTx.id}</span>
                </div>
              </div>

              <div className="rounded-[var(--radius-md)] border border-border bg-elevated p-3.5 space-y-1">
                <p className="text-[11px] font-semibold text-muted">Повний опис</p>
                <p className="text-xs leading-relaxed text-ink whitespace-pre-wrap">
                  {selectedTx.description}
                </p>
              </div>

              {link && (
                <Link
                  href={link.href}
                  className="inline-flex w-full items-center justify-center rounded-[var(--radius-md)] border border-accent bg-accent-subtle px-4 py-2.5 text-xs font-semibold text-accent-ink hover:bg-accent hover:text-on-accent transition-colors"
                >
                  {link.label}
                </Link>
              )}
            </div>
          );
        })()}
      </Drawer>
    </div>
  );
}
