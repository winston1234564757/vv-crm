"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Modal from "@/components/ui/Modal";
import { Badge } from "@/components/ui/Badge";
import { EmptyState } from "@/components/ui/EmptyState";
import { PeriodFilterBar, usePeriodFilter } from "@/components/ui/PeriodFilterBar";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import { SHOP_TIME_ZONE } from "@/lib/utils/day";
import { cn } from "@/lib/utils/cn";
import type {
  CheckProfitDistributionEntry,
  DistributionHistoryEntry,
  OwnerShare,
} from "@/lib/data-dashboard";

interface DistributionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  checkDistributions: CheckProfitDistributionEntry[];
  distributions: DistributionHistoryEntry[];
  distributionRates: { reinvestPercent: number; profitPercent: number };
  owners: OwnerShare[];
}

type HistoryTab = "checks" | "registers";

const PAGE_SIZE = 15;

function shortName(name: string): string {
  return name.split("@")[0];
}

function formatDateTime(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  return {
    date: d.toLocaleDateString("uk-UA", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: SHOP_TIME_ZONE,
    }),
    time: d.toLocaleTimeString("uk-UA", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: SHOP_TIME_ZONE,
    }),
  };
}

export function DistributionHistoryModal({
  isOpen,
  onClose,
  checkDistributions,
  distributions,
  distributionRates,
  owners,
}: DistributionHistoryModalProps) {
  const [tab, setTab] = useState<HistoryTab>("checks");
  const periodFilter = usePeriodFilter("month");
  const [kindFilter, setKindFilter] = useState<"all" | "sale" | "repair">("all");
  const [methodFilter, setMethodFilter] = useState<"all" | "cash" | "cashless">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const filteredChecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return checkDistributions.filter((item) => {
      if (!periodFilter.matchesDate(item.at)) {
        return false;
      }
      if (kindFilter !== "all" && item.kind !== kindFilter) {
        return false;
      }
      if (q) {
        const label = item.kind === "sale" ? "продаж" : "ремонт";
        const matchAmt = String(item.checkAmount).includes(q) || String(item.profitPoolAmount).includes(q);
        if (!label.includes(q) && !matchAmt) return false;
      }
      return true;
    });
  }, [periodFilter, checkDistributions, kindFilter, search]);

  const checkStats = useMemo(() => {
    let totalChecks = 0;
    let totalCost = 0;
    let totalMargin = 0;
    let totalProfitPool = 0;
    const perOwner: Record<string, { id: string; name: string; isMe: boolean; total: number }> = {};

    for (const o of owners) {
      perOwner[o.id] = { id: o.id, name: o.name, isMe: o.isMe, total: 0 };
    }

    for (const c of filteredChecks) {
      totalChecks += c.checkAmount;
      totalCost += c.costAmount;
      totalMargin += c.marginAmount;
      totalProfitPool += c.profitPoolAmount;
      for (const s of c.ownerShares) {
        if (!perOwner[s.ownerId]) {
          perOwner[s.ownerId] = { id: s.ownerId, name: s.ownerName, isMe: s.isMe, total: 0 };
        }
        perOwner[s.ownerId].total += s.shareAmount;
      }
    }

    const effectiveCheckPct =
      totalChecks > 0 ? Math.round((totalProfitPool / totalChecks) * 1000) / 10 : 0;

    return {
      totalChecks,
      totalCost,
      totalMargin,
      totalProfitPool,
      effectiveCheckPct,
      perOwner: Object.values(perOwner),
    };
  }, [filteredChecks, owners]);

  const filteredRegisters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return distributions.filter((d) => {
      if (!periodFilter.matchesDate(d.at)) {
        return false;
      }
      if (methodFilter !== "all" && d.paymentMethod !== methodFilter) {
        return false;
      }
      if (q) {
        const matchReg = d.registerName.toLowerCase().includes(q);
        const matchAuthor = d.createdByName.toLowerCase().includes(q);
        const matchDesc = (d.description ?? "").toLowerCase().includes(q);
        const matchAmt = String(d.totalFromRegister).includes(q);
        if (!matchReg && !matchAuthor && !matchDesc && !matchAmt) {
          return false;
        }
      }
      return true;
    });
  }, [periodFilter, distributions, methodFilter, search]);

  const registerStats = useMemo(() => {
    let totalFromRegisters = 0;
    let totalProfitPool = 0;
    const perOwner: Record<string, { id: string; name: string; isMe: boolean; total: number }> = {};

    for (const o of owners) {
      perOwner[o.id] = { id: o.id, name: o.name, isMe: o.isMe, total: 0 };
    }

    for (const d of filteredRegisters) {
      totalFromRegisters += d.totalFromRegister;
      if (d.profitAmount !== null) {
        totalProfitPool += d.profitAmount;
      }
      for (const s of d.ownerShares) {
        if (!perOwner[s.ownerId]) {
          perOwner[s.ownerId] = { id: s.ownerId, name: s.ownerName, isMe: s.isMe, total: 0 };
        }
        perOwner[s.ownerId].total += s.shareAmount;
      }
    }

    return {
      totalFromRegisters,
      totalProfitPool,
      perOwner: Object.values(perOwner),
    };
  }, [filteredRegisters, owners]);

  const activeTotalCount = tab === "checks" ? filteredChecks.length : filteredRegisters.length;
  const totalPages = Math.max(1, Math.ceil(activeTotalCount / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;

  const pagedChecks = useMemo(
    () => filteredChecks.slice(pageStart, pageStart + PAGE_SIZE),
    [filteredChecks, pageStart],
  );
  const pagedRegisters = useMemo(
    () => filteredRegisters.slice(pageStart, pageStart + PAGE_SIZE),
    [filteredRegisters, pageStart],
  );

  const handleTabChange = (next: HistoryTab) => {
    setTab(next);
    setPage(1);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Історія розподілу коштів"
      description={`Скільки йде в касу прибутку з обсягу кожного чеку (${distributionRates.profitPercent}% маржі) та частки власників 50/50`}
      size="lg"
    >
      <div className="space-y-4">
        {/* Перемикач вкладок + єдиний перемикач днів/тижнів/місяців */}
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-1 text-xs">
            <button
              type="button"
              onClick={() => handleTabChange("checks")}
              className={cn(
                "rounded px-3 py-1.5 font-medium transition-colors cursor-pointer",
                tab === "checks"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-muted hover:text-ink",
              )}
            >
              По чеках ({checkDistributions.length})
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("registers")}
              className={cn(
                "rounded px-3 py-1.5 font-medium transition-colors cursor-pointer",
                tab === "registers"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-muted hover:text-ink",
              )}
            >
              Розподіли кас ({distributions.length})
            </button>
          </div>

          <PeriodFilterBar filter={periodFilter} compact />
        </div>

        {/* Зведення за обраний період */}
        {tab === "checks" ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-3">
              <span className="block text-[11px] text-muted">Обсяг чеків</span>
              <span className="mt-1 block font-display text-base font-semibold tabular text-ink">
                {uah(checkStats.totalChecks)}
              </span>
            </div>

            <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-3">
              <span className="block text-[11px] text-muted">
                В касу прибутку ({checkStats.effectiveCheckPct}%)
              </span>
              <span className="mt-1 block font-display text-base font-semibold tabular text-success">
                {uah(checkStats.totalProfitPool)}
              </span>
            </div>

            {checkStats.perOwner.map((o) => (
              <div
                key={o.id}
                className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-3"
              >
                <span className="block truncate text-[11px] text-muted">
                  Частка {shortName(o.name)}
                  {o.isMe ? " (ти)" : ""}
                </span>
                <span className="mt-1 block font-display text-base font-semibold tabular text-ink">
                  {uah(o.total)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-3">
              <span className="block text-[11px] text-muted">Із загальних кас</span>
              <span className="mt-1 block font-display text-base font-semibold tabular text-ink">
                {uah(registerStats.totalFromRegisters)}
              </span>
            </div>

            <div className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-3">
              <span className="block text-[11px] text-muted">У касу прибутку</span>
              <span className="mt-1 block font-display text-base font-semibold tabular text-success">
                {uah(registerStats.totalProfitPool)}
              </span>
            </div>

            {registerStats.perOwner.map((o) => (
              <div
                key={o.id}
                className="rounded-[var(--radius-md)] border border-border-subtle bg-surface-elevated p-3"
              >
                <span className="block truncate text-[11px] text-muted">
                  Частка {shortName(o.name)}
                  {o.isMe ? " (ти)" : ""}
                </span>
                <span className="mt-1 block font-display text-base font-semibold tabular text-ink">
                  {uah(o.total)}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Пошук і додаткові фільтри */}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={
              tab === "checks"
                ? "Пошук за сумою чеку або типом (продаж / ремонт)..."
                : "Пошук за касою, сумою чи описом..."
            }
            className="flex-1 rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-xs text-ink placeholder:text-muted focus:border-ink focus:outline-none"
          />

          {tab === "checks" ? (
            <div className="flex items-center gap-1 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-1 text-xs">
              {(
                [
                  { id: "all", label: "Усі" },
                  { id: "sale", label: "Продажі" },
                  { id: "repair", label: "Ремонти" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setKindFilter(opt.id);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    kindFilter === opt.id
                      ? "bg-surface text-ink shadow-xs"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1 rounded-[var(--radius-md)] border border-border bg-surface-elevated p-1 text-xs">
              {(
                [
                  { id: "all", label: "Усі" },
                  { id: "cash", label: "Готівка" },
                  { id: "cashless", label: "Безготівка" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setMethodFilter(opt.id);
                    setPage(1);
                  }}
                  className={cn(
                    "rounded px-2.5 py-1 font-medium transition-colors cursor-pointer",
                    methodFilter === opt.id
                      ? "bg-surface text-ink shadow-xs"
                      : "text-muted hover:text-ink",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Контент списку */}
        {tab === "checks" ? (
          pagedChecks.length === 0 ? (
            <EmptyState
              title="Чеків за обраний період не знайдено"
              description="Спробуйте обрати інший період (Тиждень, Місяць, Весь час) або скинути фільтр."
            />
          ) : (
            <div className="space-y-2.5">
              {pagedChecks.map((item) => {
                const { date, time } = formatDateTime(item.at);
                return (
                  <div
                    key={item.id}
                    className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-elevated p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <Badge tone={item.kind === "sale" ? "success" : "neutral"}>
                            {item.kind === "sale" ? "Продаж" : "Ремонт"}
                          </Badge>
                          <Link
                            href={item.href}
                            className="font-semibold text-ink hover:underline"
                          >
                            Чек на {uah(item.checkAmount)} →
                          </Link>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          <span className="tabular">{date}</span> ·{" "}
                          <span className="tabular">{time}</span>
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="block text-[10px] uppercase tracking-wider text-muted">
                          В касу прибутку ({item.profitShareOfCheckPct}% від чеку)
                        </span>
                        <span className="font-display text-base font-semibold tabular text-success">
                          +{uah(item.profitPoolAmount)}
                        </span>
                      </div>
                    </div>

                    {/* Розбивка економіки чеку */}
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                      <span className="rounded bg-surface border border-border-subtle px-2 py-0.5 tabular">
                        Собівартість: <strong className="text-ink">{uah(item.costAmount)}</strong>
                      </span>
                      <span className="rounded bg-surface border border-border-subtle px-2 py-0.5 tabular">
                        Маржа: <strong className="text-ink">{uah(item.marginAmount)}</strong>
                      </span>
                      <span className="rounded bg-surface border border-border-subtle px-2 py-0.5 tabular">
                        Реінвест: <strong className="text-ink">{uah(item.reinvestAmount)}</strong>
                      </span>
                      <span className="rounded bg-surface border border-border-subtle px-2 py-0.5 tabular">
                        У ЧП ({item.profitShareOfMarginPct}% маржі):{" "}
                        <strong className="text-success">{uah(item.profitPoolAmount)}</strong>
                      </span>
                    </div>

                    {/* Частки власників */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-border-subtle pt-2.5">
                      {item.ownerShares.map((share) => (
                        <div
                          key={share.ownerId}
                          className="flex items-center justify-between rounded-[var(--radius-sm)] border border-border-subtle bg-surface px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate text-muted">
                            <span className={cn(share.isMe && "font-semibold text-ink")}>
                              {shortName(share.ownerName)}
                            </span>
                            {share.isMe && (
                              <span className="ml-1.5 rounded bg-surface-elevated border border-border-subtle px-1 py-0.5 text-[10px] text-ink">
                                ти
                              </span>
                            )}
                          </span>
                          <span className="font-semibold tabular text-success">
                            +{uah(share.shareAmount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : pagedRegisters.length === 0 ? (
          <EmptyState
            title="Розподілів кас не знайдено"
            description="Спробуйте обрати інший період або скинути фільтр."
          />
        ) : (
          <div className="space-y-2.5">
            {pagedRegisters.map((item) => {
              const { date, time } = formatDateTime(item.at);
              return (
                <div
                  key={item.id}
                  className="rounded-[var(--radius-lg)] border border-border-subtle bg-surface-elevated p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-ink">{item.registerName}</span>
                        {item.paymentMethod && (
                          <Badge tone="neutral">
                            {item.paymentMethod === "cash" ? "Готівка" : "Безготівка"}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted">
                        <span className="tabular">{date}</span> ·{" "}
                        <span className="tabular">{time}</span>
                        {item.createdByName !== "Невідомо" && (
                          <> · провів {shortName(item.createdByName)}</>
                        )}
                      </p>
                    </div>

                    <div className="text-right">
                      <span className="block text-[10px] uppercase tracking-wider text-muted">
                        Розділено з каси
                      </span>
                      <span className="font-display text-base font-semibold tabular text-ink">
                        {uah(item.totalFromRegister)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                    {item.registerBalanceBefore !== null && (
                      <span className="rounded bg-surface border border-border-subtle px-2 py-0.5 tabular">
                        У касі до розподілу:{" "}
                        <strong className="text-ink">{uah(item.registerBalanceBefore)}</strong>
                        {item.registerBalanceAfter !== null && (
                          <> → залишок <strong className="text-ink">{uah(item.registerBalanceAfter)}</strong></>
                        )}
                      </span>
                    )}
                    {item.reinvestAmount !== null && item.reinvestAmount > 0 && (
                      <span className="rounded bg-surface border border-border-subtle px-2 py-0.5 tabular">
                        Реінвест: <strong className="text-ink">{uah(item.reinvestAmount)}</strong>
                      </span>
                    )}
                    {item.profitAmount !== null && (
                      <span className="rounded bg-surface border border-border-subtle px-2 py-0.5 tabular">
                        У касу прибутку:{" "}
                        <strong className="text-success">{uah(item.profitAmount)}</strong>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-border-subtle pt-2.5">
                    {item.ownerShares.map((share) => (
                      <div
                        key={share.ownerId}
                        className="flex items-center justify-between rounded-[var(--radius-sm)] border border-border-subtle bg-surface px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate text-muted">
                          <span className={cn(share.isMe && "font-semibold text-ink")}>
                            {shortName(share.ownerName)}
                          </span>
                          {share.isMe && (
                            <span className="ml-1.5 rounded bg-surface-elevated border border-border-subtle px-1 py-0.5 text-[10px] text-ink">
                              ти
                            </span>
                          )}
                        </span>
                        <span className="font-semibold tabular text-success">
                          {item.profitAmount !== null ? `+${uah(share.shareAmount)}` : "—"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Пагінація */}
        {activeTotalCount > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs">
            <span className="text-muted tabular">
              Сторінка <strong className="text-ink">{safePage}</strong> з{" "}
              <strong className="text-ink">{totalPages}</strong> · усього{" "}
              {activeTotalCount} {pluralUk(activeTotalCount, "запис", "записи", "записів")}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-1.5 font-medium text-ink transition-colors hover:bg-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                ← Назад
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-1.5 font-medium text-ink transition-colors hover:bg-hover disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Далі →
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
