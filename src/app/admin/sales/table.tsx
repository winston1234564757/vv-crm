"use client";

import { Fragment, useState, useEffect, useTransition, useCallback } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { format, isToday, isYesterday } from "date-fns";
import { uk } from "date-fns/locale";
import { IconSearch, IconChevronDown } from "@/components/icons";
import { SaleDetailView } from "@/components/SaleDetailView";
import Drawer from "@/components/ui/Drawer";
import { Badge } from "@/components/ui/Badge";
import { Pagination } from "@/components/ui/Pagination";
import { cn } from "@/lib/utils/cn";
import type { SalesSort, SalesDir, SalesScope } from "@/lib/sales-list-params";
import type { SaleWithDetails, SalesRow, SoldRepair } from "@/lib/data-sales";
import { labelOf, paymentStatus as domainPaymentStatus } from "@/lib/domain-labels";
import { paymentMethodLabel } from "@/lib/utils/finance";
import { buildSalesCsv, computeMarginPct } from "@/lib/sales-kpi";
import Link from "next/link";

/* Оплата ремонту пишеться в касу без поділу на готівку/картку, тож у колонці
   «Метод оплати» для нього стоїть стан розрахунку — єдине, що дані знають. */
function paymentStatusLabel(status: string | null) {
  return labelOf(domainPaymentStatus, status).label;
}

const selectClass =
  "rounded-[var(--radius-md)] border border-border bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors focus:border-accent cursor-pointer";

interface SalesTableProps {
  rows: SalesRow[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  query: string;
  category: string;
  payment: string;
  sort: SalesSort;
  dir: SalesDir;
  scope: SalesScope;
}

/**
 * Порожній результат при обмеженій вибірці — це найчастіше не «нічого немає», а
 * «шукане не проходить межу»: чек старший за відкриття магазину. Без цієї
 * підказки залишається думати, що він загубився.
 */
function EmptyHint({ scope }: { scope: SalesScope }) {
  if (scope !== "since_open") return null;
  return (
    <span className="mt-1 block text-xs text-faint">
      Показані лише від відкриття магазину — послаб межу, якщо чек має бути тут
    </span>
  );
}

/**
 * Наступний стан сортування за кліком по «Сумі»: спадання → зростання →
 * назад до дати.
 *
 * Третій крок обов'язковий. Без нього дата — стан, у який уже не повернутись
 * кліком, і щоб побачити свіжі чеки треба чистити URL руками.
 */
function nextSort(sort: SalesSort, dir: SalesDir): { sort: SalesSort | null; dir: SalesDir | null } {
  if (sort !== "amount") return { sort: "amount", dir: "desc" };
  if (dir === "desc") return { sort: "amount", dir: "asc" };
  return { sort: null, dir: null };
}

/** Ключ рядка. Id продажу й id ремонту живуть у різних таблицях — префікс розводить їх. */
function rowKey(row: SalesRow) {
  return row.kind === "sale" ? `s-${row.sale.id}` : `r-${row.repair.id}`;
}

function rowDate(row: SalesRow) {
  return row.kind === "sale" ? row.sale.created_at : row.repair.completed_at;
}

function rowDayKey(row: SalesRow) {
  return format(new Date(rowDate(row)), "yyyy-MM-dd");
}

function dayHeadingLabel(iso: string) {
  const d = new Date(iso);
  if (isToday(d)) return `Сьогодні · ${format(d, "d MMMM", { locale: uk })}`;
  if (isYesterday(d)) return `Вчора · ${format(d, "d MMMM", { locale: uk })}`;
  return format(d, "d MMMM yyyy, EEE", { locale: uk });
}

export function SalesTable({ rows, total, page, pageSize, pageCount, query, category, payment, sort, dir, scope }: SalesTableProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [selectedSale, setSelectedSale] = useState<SaleWithDetails | null>(null);
  const [selectedRepair, setSelectedRepair] = useState<SoldRepair | null>(null);
  const [quickChip, setQuickChip] = useState<"all" | "discounted" | "high_margin" | "warranty">("all");

  /* Локальне дзеркало пропса: без нього кожне натискання клавіші їхало б у базу
     окремим запитом, а поле перемальовувалось би з сервера посеред набору.

     Синхронізація зі пропсом — присвоєнням під час рендера, а не в `useEffect`.
     Так React радить «підганяти стан під зміну пропса»: він перерендерює
     одразу, без зайвого проходу з промальовкою, і саме цю різницю ловить
     react-hooks («Avoid calling setState directly within an effect»). Побічний
     бонус: дебаунс нижче бачить уже синхронізовану чернетку, тож не встигає
     запланувати запит на значення, яке щойно приїхало з сервера. */
  const [draftQuery, setDraftQuery] = useState(query);
  const [applied, setApplied] = useState(query);
  if (applied !== query) {
    setApplied(query);
    setDraftQuery(query);
  }

  const push = useCallback(
    (patch: Record<string, string | null>) => {
      const p = new URLSearchParams(searchParams.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "" || v === "all") p.delete(k);
        else p.set(k, v);
      }
      // Any change to search/filters/page size returns to the first page.
      if (!("page" in patch)) p.delete("page");
      startTransition(() => router.replace(`${pathname}?${p.toString()}`, { scroll: false }));
    },
    [router, pathname, searchParams],
  );

  // Debounce search so each keystroke does not hit the database.
  useEffect(() => {
    if (draftQuery === query) return;
    const t = setTimeout(() => push({ q: draftQuery || null }), 350);
    return () => clearTimeout(t);
  }, [draftQuery, query, push]);

  function summarize(sale: SaleWithDetails) {
    return sale.items.length > 0
      ? sale.items.map((i) => `${i.name} (x${i.quantity})`).join(", ")
      : sale.notes || "Товар / Послуга";
  }

  /* Пристрій і що з ним робили — рівно те, що в товарному продажі дає перелік
     позицій. Опис робіт часто довгий, тож модель попереду: за нею впізнають. */
  function repairSummary(repair: SoldRepair) {
    return repair.issue ? `${repair.device_name} — ${repair.issue}` : repair.device_name;
  }

  const visibleRows = rows.filter((row) => {
    if (quickChip === "all") return true;
    const isRep = row.kind === "repair";
    if (quickChip === "warranty") {
      return isRep ? Boolean(row.repair.is_warranty) : Boolean(row.sale.is_warranty);
    }
    if (quickChip === "discounted") {
      return !isRep && row.sale.discount > 0;
    }
    if (quickChip === "high_margin") {
      const rev = isRep ? row.repair.price : row.sale.total_amount;
      const prof = isRep ? row.repair.profit : row.sale.profit;
      return computeMarginPct(prof, rev) >= 30;
    }
    return true;
  });

  const empty = visibleRows.length === 0;
  const byAmount = sort === "amount";

  /* Клік по «Сумі» на десктопі й select на мобільному крутять один і той самий
     стан в URL — це не два механізми, а два входи в один. */
  function toggleAmountSort() {
    const next = nextSort(sort, dir);
    push({ sort: next.sort, dir: next.dir });
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div className="relative flex-1 max-w-xs">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted"><IconSearch size={15} /></span>
          <input
            type="text"
            value={draftQuery}
            onChange={(e) => setDraftQuery(e.target.value)}
            placeholder="Пошук за товаром, покупцем..."
            className="w-full rounded-[var(--radius-md)] border border-border bg-surface pl-9 pr-4 py-2 text-base md:text-sm text-ink placeholder-faint outline-none transition-colors focus:border-accent"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          <select value={category} onChange={(e) => push({ cat: e.target.value })} className={selectClass}>
            <option value="all">Всі категорії</option>
            <option value="device">Техніка</option>
            <option value="accessory">Аксесуари</option>
            <option value="service">Послуги</option>
            <option value="part">Запчастини</option>
            <option value="repair">Ремонти</option>
          </select>
          {/* Фільтр методу оплати ховає ремонти: у їхніх платежах методу немає.
              Тому підказка, а не мовчазний порожній список. */}
          <select
            value={payment}
            onChange={(e) => push({ pay: e.target.value })}
            className={selectClass}
            title="Ремонти мають лише стан розрахунку, тож фільтр за методом їх не показує"
          >
            <option value="all">Всі оплати</option>
            <option value="cash">Готівка</option>
            <option value="card">Картка</option>
            <option value="transfer">Переказ</option>
          </select>
          {/* Сортування дублюється селектом, бо на мобільному таблиці з
              заголовками немає взагалі — там картки, і клікати по «Сумі» ніде. */}
          <select
            value={byAmount ? `amount_${dir}` : "date"}
            onChange={(e) => {
              const v = e.target.value;
              push(
                v === "date"
                  ? { sort: null, dir: null }
                  : { sort: "amount", dir: v === "amount_asc" ? "asc" : "desc" },
              );
            }}
            className={selectClass}
            aria-label="Сортування"
          >
            <option value="date">Спочатку свіжі</option>
            <option value="amount_desc">Сума: від найбільшої</option>
            <option value="amount_asc">Сума: від найменшої</option>
          </select>
          {/* Межа вибірки. За замовчуванням — від відкриття магазину: до нього
              чеки писались «з рук», і за сумою вони перебивають справжні, тож
              сортування за сумою підняло б їх у топ. Перемикач видимий, а не
              захований у коді — інакше зникнення старих чеків читалось би як
              втрата даних. */}
          <select
            value={scope}
            onChange={(e) => push({ scope: e.target.value === "ever" ? "ever" : null })}
            className={selectClass}
            aria-label="Період"
            title="До відкриття магазину чеки писались з рук — за замовчуванням вони не показуються"
          >
            <option value="since_open">Від відкриття</option>
            <option value="ever">Увесь час</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const csv = buildSalesCsv(
                visibleRows.map((row) => {
                  const isRep = row.kind === "repair";
                  return {
                    date: format(new Date(rowDate(row)), "dd.MM.yyyy HH:mm"),
                    kindLabel: isRep ? "Ремонт" : "Продаж",
                    customer: isRep ? row.repair.customer_name : row.sale.customer_name,
                    itemsSummary: isRep ? repairSummary(row.repair) : summarize(row.sale),
                    paymentLabel: isRep
                      ? paymentStatusLabel(row.repair.payment_status)
                      : paymentMethodLabel(row.sale.payments),
                    revenue: isRep ? row.repair.price : row.sale.total_amount,
                    cost: isRep ? row.repair.cost_total : row.sale.cost_total,
                    profit: isRep ? row.repair.profit : row.sale.profit,
                  };
                }),
              );
              const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url;
              a.download = `sales-${format(new Date(), "yyyy-MM-dd")}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="rounded-[var(--radius-md)] border border-border bg-elevated px-3 py-2 text-xs font-semibold text-ink hover:bg-hover transition-colors cursor-pointer"
          >
            Експорт CSV
          </button>
        </div>
      </div>

      {/* Швидкі фільтр-чіпси по поточній вибірці */}
      <div className="flex flex-wrap items-center gap-1.5 pb-3">
        {(
          [
            { key: "all", label: "Усі рядки" },
            { key: "discounted", label: "Зі знижкою" },
            { key: "high_margin", label: "Маржа ≥ 30%" },
            { key: "warranty", label: "Гарантійні" },
          ] as const
        ).map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setQuickChip(chip.key)}
            className={cn(
              "rounded-[var(--radius-sm)] border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
              quickChip === chip.key
                ? "border-accent bg-accent-subtle text-accent-ink"
                : "border-border bg-surface text-muted hover:text-ink",
            )}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <div className={cn("transition-opacity", isPending && "opacity-60")}>
        {/* Мобільний список карток */}
        <div className="grid grid-cols-1 gap-3 md:hidden">
          {empty ? (
            <p className="py-12 text-center text-sm text-muted">
              Продажів не знайдено
              <EmptyHint scope={scope} />
            </p>
          ) : (
            visibleRows.map((row) => {
              const isRepair = row.kind === "repair";
              const amount = isRepair ? row.repair.price : row.sale.total_amount;
              return (
                <button
                  key={rowKey(row)}
                  onClick={() =>
                    row.kind === "sale" ? setSelectedSale(row.sale) : setSelectedRepair(row.repair)
                  }
                  className="card card-hover btn-press p-4 flex flex-col gap-2.5 text-left cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="tabular text-xs text-muted">
                        #{(isRepair ? row.repair.id : row.sale.id).substring(0, 8)}
                      </span>
                      <h4 className="font-semibold text-sm text-ink mt-1">
                        {isRepair ? row.repair.customer_name : row.sale.customer_name}
                      </h4>
                    </div>
                    {isRepair ? (
                      <Badge tone="accent">Ремонт</Badge>
                    ) : (
                      <Badge tone="neutral">
                        {paymentMethodLabel(row.sale.payments)}
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted border-t border-border pt-2.5">
                    <span className="text-ink">
                      {isRepair ? repairSummary(row.repair) : summarize(row.sale)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-border pt-2.5 text-xs">
                    <span className="text-muted tabular">{format(new Date(rowDate(row)), "dd.MM.yyyy HH:mm")}</span>
                    {!isRepair && row.sale.is_warranty ? (
                      <Badge tone="accent">Гарантія</Badge>
                    ) : (
                      <span className="font-semibold text-sm text-success tabular">{amount.toLocaleString()} ₴</span>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Десктопна таблиця */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs font-medium text-muted">
                <th className="pb-2 pr-3 font-medium">ID</th>
                <th className="pb-2 pr-3 font-medium">Дата</th>
                <th className="pb-2 pr-3 font-medium">Клієнт</th>
                <th className="pb-2 pr-3 font-medium">Товари</th>
                <th className="pb-2 pr-3 font-medium">Метод оплати</th>
                <th className="pb-2 pr-3 font-medium text-right">Прибуток / Маржа</th>
                <th
                  className="pb-2 pr-3 font-medium text-right"
                  aria-sort={byAmount ? (dir === "desc" ? "descending" : "ascending") : "none"}
                >
                  <button
                    type="button"
                    onClick={toggleAmountSort}
                    className={cn(
                      "ml-auto flex items-center gap-1 font-medium transition-colors cursor-pointer hover:text-ink",
                      byAmount ? "text-ink" : "text-muted",
                    )}
                    title="Сортувати за сумою"
                  >
                    Сума
                    <IconChevronDown
                      size={13}
                      className={cn(
                        "transition-transform",
                        byAmount ? "text-accent" : "text-faint",
                        byAmount && dir === "asc" && "rotate-180",
                      )}
                    />
                  </button>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-muted">
                    Продажів не знайдено
                    <EmptyHint scope={scope} />
                  </td>
                </tr>
              ) : (
                (() => {
                  const dayTotals = new Map<string, { count: number; revenue: number }>();
                  for (const r of visibleRows) {
                    const dk = rowDayKey(r);
                    const prev = dayTotals.get(dk) ?? { count: 0, revenue: 0 };
                    const amt = r.kind === "repair" ? r.repair.price : r.sale.total_amount;
                    dayTotals.set(dk, { count: prev.count + 1, revenue: prev.revenue + amt });
                  }

                  let lastDay = "";
                  let dayBlockIdx = -1;

                  return visibleRows.map((row) => {
                    const isRepair = row.kind === "repair";
                    const id = isRepair ? row.repair.id : row.sale.id;
                    const summary = isRepair ? repairSummary(row.repair) : summarize(row.sale);
                    const rev = isRepair ? row.repair.price : row.sale.total_amount;
                    const prof = isRepair ? row.repair.profit : row.sale.profit;
                    const margin = computeMarginPct(prof, rev);
                    const hasTerminal =
                      !isRepair &&
                      row.sale.payments.some((p) => p.cashless_channel === "terminal");
                    const hasTransfer =
                      !isRepair &&
                      row.sale.payments.some((p) => p.cashless_channel === "transfer");

                    const curDay = rowDayKey(row);
                    const showDayHeader = !byAmount && curDay !== lastDay;
                    if (showDayHeader) {
                      lastDay = curDay;
                      dayBlockIdx += 1;
                    }
                    const dayInfo = dayTotals.get(curDay);

                    return (
                      <Fragment key={rowKey(row)}>
                        {showDayHeader && dayInfo && (
                          <tr className="bg-elevated/80 border-y border-border">
                            <td colSpan={7} className="py-1.5 px-2.5 text-[11px] font-semibold text-muted">
                              <div className="flex items-center justify-between gap-4">
                                <span className="capitalize">{dayHeadingLabel(rowDate(row))}</span>
                                <span className="tabular font-medium">
                                  {dayInfo.count} оп. · {dayInfo.revenue.toLocaleString()} ₴
                                </span>
                              </div>
                            </td>
                          </tr>
                        )}
                        <tr
                          onClick={() =>
                            row.kind === "sale" ? setSelectedSale(row.sale) : setSelectedRepair(row.repair)
                          }
                          className={cn(
                            "border-b border-border-subtle text-ink transition-colors hover:bg-hover cursor-pointer",
                            !byAmount && dayBlockIdx % 2 === 1 && "bg-elevated/25",
                          )}
                        >
                          <td className="py-2 pr-3 pl-2.5 font-mono tabular text-[11px] text-muted">{id.substring(0, 8)}</td>
                          <td className="py-2 pr-3 text-xs text-muted tabular whitespace-nowrap">{format(new Date(rowDate(row)), "dd.MM.yyyy HH:mm")}</td>
                          <td className="py-2 pr-3 font-medium">
                            {isRepair ? row.repair.customer_name : row.sale.customer_name}
                          </td>
                          <td className="py-2 pr-3 max-w-[240px] text-xs" title={summary}>
                            <span className="flex items-center gap-1.5">
                              {isRepair && <Badge tone="accent">Ремонт</Badge>}
                              <span className="truncate">{summary}</span>
                            </span>
                          </td>
                          <td className="py-2 pr-3 text-xs text-muted">
                            <div className="flex flex-wrap items-center gap-1">
                              <span>
                                {isRepair
                                  ? paymentStatusLabel(row.repair.payment_status)
                                  : paymentMethodLabel(row.sale.payments)}
                              </span>
                              {hasTerminal && (
                                <span className="rounded bg-warning-subtle px-1 py-0.5 text-[10px] font-semibold text-warning">
                                  Термінал
                                </span>
                              )}
                              {hasTransfer && (
                                <span className="rounded bg-success-subtle px-1 py-0.5 text-[10px] font-semibold text-success">
                                  Переказ 0%
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 pr-3 text-right text-xs tabular whitespace-nowrap">
                            {!isRepair && row.sale.is_warranty ? (
                              <span className="text-muted">—</span>
                            ) : (
                              <span className={prof >= 0 ? "font-semibold text-success" : "font-semibold text-danger"}>
                                {prof >= 0 ? `+${prof.toLocaleString()}` : prof.toLocaleString()} ₴
                                <span className="ml-1 text-[11px] font-normal text-muted">({margin}%)</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2 pr-2.5 text-right font-semibold tabular whitespace-nowrap">
                            {!isRepair && row.sale.is_warranty
                              ? <Badge tone="accent">Гарантія</Badge>
                              : `${rev.toLocaleString()} ₴`}
                          </td>
                        </tr>
                      </Fragment>
                    );
                  });
                })()
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Pagination
        page={page}
        pageCount={pageCount}
        total={total}
        start={(page - 1) * pageSize}
        shown={rows.length}
        pageSize={pageSize}
        onPageChange={(next) => push({ page: String(next) })}
        onPageSizeChange={(size) => push({ size: String(size) })}
        itemLabel="операцій"
      />

      <Drawer isOpen={!!selectedSale} onClose={() => setSelectedSale(null)} title="Деталі продажу" size="half">
        {selectedSale && <SaleDetailView sale={selectedSale} onClose={() => setSelectedSale(null)} />}
      </Drawer>

      {/* Зведення, а не робоче місце: керувати ремонтом — на сторінці Ремонтів,
          інакше та сама дія жила б у двох розділах і розійшлася б, як розійшлися
          статуси. */}
      <Drawer isOpen={!!selectedRepair} onClose={() => setSelectedRepair(null)} title="Ремонт" size="half">
        {selectedRepair && (
          <div className="space-y-5 p-1">
            <div>
              <p className="tabular text-xs text-muted">#{selectedRepair.id.substring(0, 8)}</p>
              <h3 className="mt-1 text-lg font-semibold text-ink">{selectedRepair.device_name}</h3>
              <p className="mt-0.5 text-sm text-muted">{selectedRepair.customer_name}</p>
            </div>

            {selectedRepair.issue && (
              <div className="rounded-[var(--radius-md)] border border-border p-3">
                <p className="text-xs font-medium text-muted">Виконані роботи</p>
                <p className="mt-1 text-sm text-ink">{selectedRepair.issue}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-xs text-muted">Сума</p>
                <p className="mt-0.5 font-semibold tabular text-ink">
                  {selectedRepair.price.toLocaleString()} ₴
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Розрахунок</p>
                <p className="mt-0.5">
                  <Badge tone={labelOf(domainPaymentStatus, selectedRepair.payment_status).tone}>
                    {paymentStatusLabel(selectedRepair.payment_status)}
                  </Badge>
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Видано</p>
                <p className="mt-0.5 tabular text-ink">
                  {selectedRepair.completed_at
                    ? format(new Date(selectedRepair.completed_at), "dd.MM.yyyy HH:mm")
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted">Гарантія</p>
                <p className="mt-0.5 text-ink">
                  {selectedRepair.warranty_months ? `${selectedRepair.warranty_months} міс.` : "—"}
                </p>
              </div>
            </div>

            {/* Пошук по id, а не перехід у Ремонти: сторінка Ремонтів
                `searchParams` не читає взагалі, тож `?q=` там нікуди не веде.
                `search_transactions` матчить ремонт по `r.id::text`, тож ця
                адреса відкриває саме його. */}
            <Link
              href={`/admin/sales?q=${selectedRepair.id}`}
              className="inline-flex items-center rounded-[var(--radius-md)] border border-border px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-hover"
            >
              Знайти цю операцію
            </Link>
          </div>
        )}
      </Drawer>
    </>
  );
}
