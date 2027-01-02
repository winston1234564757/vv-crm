"use client";

import { useState, useEffect, useMemo } from "react";
import Drawer from "@/components/ui/Drawer";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { ListPageShell, type Column } from "@/components/list/ListPageShell";
import { useListQuery } from "@/components/list/useListQuery";
import { Toolbar, SearchField } from "@/components/ui/Toolbar";
import { PeriodFilterBar, usePeriodFilter } from "@/components/ui/PeriodFilterBar";
import { Select } from "@/components/ui/Select";
import { SaleDetailView } from "@/components/SaleDetailView";
import { RepairDetailView } from "@/components/RepairDetailView";
import { EditRepairForm } from "@/components/forms/EditRepairForm";
import { PurchaseDetailView } from "@/components/PurchaseDetailView";
import { useRouter } from "next/navigation";
import { IconSpinner, IconDelete, IconBox, IconDevice, IconAccessory, IconWarning } from "@/components/icons";
import { canDeleteManualMovement } from "@/lib/finance-movements";
import { deleteTransactionAction, reverseExpenseAction } from "@/lib/actions/finance";
import { createClient } from "@/lib/supabase/client";

import type { getFinanceData } from "@/lib/data-finance";
import type { SaleWithDetails } from "@/lib/data-sales";
import type { getRepairs } from "@/lib/data-repairs";
import type { getPurchases } from "@/lib/data-purchases";

type TransactionRow = Awaited<ReturnType<typeof getFinanceData>>["transactions"][number];
type RepairRow = Awaited<ReturnType<typeof getRepairs>>[number];
type PurchaseRow = Awaited<ReturnType<typeof getPurchases>>[number];

type RelatedDetails = {
  __resolvedType: string;
  name?: string;
  type?: string;
  model?: string;
  brand?: string;
  description?: string;
  status?: string;
  compatible_with?: string;
  serial_number?: string;
  part_number?: string;
  cost_price?: number;
  price?: number;
  stock?: number;
  min_stock?: number;
  suppliers?: { name?: string };
  expense_categories?: { name?: string };
};

interface FinanceTransactionsTableProps {
  transactions: TransactionRow[];
  sales: SaleWithDetails[];
  repairs: RepairRow[];
  purchases: PurchaseRow[];
}

/* Тони бейджа семантичні, а не декоративні: надходження — гроші прийшли,
   витрата — пішли, розподіл — переклали між своїми рахунками. Раніше тут була
   категоріальна палітра з інлайн-стилями (cyan / rose / violet), яка означала
   те саме, але повз дизайн-систему. */
const typeTones: Record<string, BadgeTone> = {
  sale: "success",
  expense: "danger",
  distribution: "neutral",
};

const typeLabels: Record<string, string> = {
  sale: "Надходження",
  expense: "Витрата",
  distribution: "Розподіл",
};

export function FinanceTransactionsTable({
  transactions,
  sales,
  repairs,
  purchases,
}: FinanceTransactionsTableProps) {
  const router = useRouter();

  const [selectedSale, setSelectedSale] = useState<SaleWithDetails | null>(null);
  const [selectedRepair, setSelectedRepair] = useState<RepairRow | null>(null);
  const [isEditingRepair, setIsEditingRepair] = useState(false);
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseRow | null>(null);
  const [selectedTransaction, setSelectedTransaction] = useState<TransactionRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [relatedResult, setRelatedResult] = useState<{
    transactionId: string;
    data: RelatedDetails | null;
    error: string | null;
  } | null>(null);
  const relatedEntity = relatedResult?.transactionId === selectedTransaction?.id
    ? relatedResult : null;

  useEffect(() => {
    if (!selectedTransaction?.reference_type || !selectedTransaction.reference_id) return;
    const transactionId = selectedTransaction.id;
    const refType = selectedTransaction.reference_type;
    const refId = selectedTransaction.reference_id;
    const allowedTypes = ["device", "accessory", "part", "expense", "inventory"];

    if (!allowedTypes.includes(refType)) return;
    let isMounted = true;
    const supabase = createClient();
    const txDesc = (selectedTransaction.description || "").toLowerCase();

    async function fetchRelated() {
      try {
        let resolvedType = refType;
        if (refType === "inventory") {
          if (txDesc.includes("технік") || txDesc.includes("пристр")) {
            resolvedType = "device";
          } else if (txDesc.includes("детал") || txDesc.includes("запчаст")) {
            resolvedType = "part";
          } else if (txDesc.includes("аксесуар")) {
            resolvedType = "accessory";
          } else {
            resolvedType = "part";
          }
        }

        let table: "devices" | "accessories" | "parts" | "expenses" | undefined;
        let selectStr = "*";
        if (resolvedType === "device") {
          table = "devices";
        } else if (resolvedType === "accessory") {
          table = "accessories";
        } else if (resolvedType === "part") {
          table = "parts";
          selectStr = "*, suppliers(name)";
        } else if (resolvedType === "expense") {
          table = "expenses";
          selectStr = "*, expense_categories(name)";
        }

        if (!table) return;

        const { data, error } = await supabase
          .from(table)
          .select(selectStr)
          .eq("id", refId)
          .single();

        if (error) throw error;

        if (isMounted) {
          const obj = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
          setRelatedResult({ transactionId, data: { ...obj, __resolvedType: resolvedType }, error: null });
        }
      } catch (err) {
        console.error("Error fetching related entity:", err);
        if (isMounted) {
          setRelatedResult({
            transactionId,
            data: null,
            error: err instanceof Error ? err.message : "Не вдалося завантажити деталі"
          });
        }
      }
    }

    fetchRelated();

    return () => {
      isMounted = false;
    };
  }, [selectedTransaction]);

  async function handleDeleteTransaction(id: string) {
    const confirmed = window.confirm(
      "Ви впевнені, що хочете видалити цю транзакцію/переказ? Грошовий рух буде скасовано, а баланси кас та фондів скориговані."
    );
    if (!confirmed) return;

    setDeletingId(id);

    try {
      const res = await deleteTransactionAction(id);
      if (res.success) {
        setSelectedTransaction(null); // Close drawer if deleting from inside it
        router.refresh();
      } else {
        alert(res.error || "Не вдалося видалити транзакцію.");
      }
    } catch (err) {
      console.error("Failed to delete transaction:", err);
      alert("Сталася неочікувана помилка при видаленні.");
    } finally {
      setDeletingId(null);
    }
  }

  function handleRowClick(t: TransactionRow) {
    if (!t.reference_type || !t.reference_id) {
      setSelectedTransaction(t);
      return;
    }

    if (t.reference_type === "sale") {
      const sale = sales.find((s) => s.id === t.reference_id);
      if (sale) {
        setSelectedSale(sale);
        return;
      }
    } else if (t.reference_type === "repair_payment") {
      const repair = repairs.find((r) => r.id === t.reference_id);
      if (repair) {
        setSelectedRepair(repair);
        return;
      }
    } else if (t.reference_type === "purchase") {
      const purchase = purchases.find((p) => p.id === t.reference_id);
      if (purchase) {
        setSelectedPurchase(purchase);
        return;
      }
    }

    setSelectedTransaction(t);
  }

  async function reverseExpense(t: TransactionRow, reason: string) {
    if (!t.canReverseExpense || deletingId) return;
    setDeletingId(t.id);
    try {
      const result = await reverseExpenseAction(t.id, reason);
      if (!result.success) {
        alert(result.error ?? "Сторно не підтверджено. Перевірте журнал.");
        return;
      }
      setSelectedTransaction(null);
      router.refresh();
    } catch {
      alert("Не отримано підтвердження. Перевірте журнал перед повтором.");
    } finally {
      setDeletingId(null);
    }
  }

  const hasRef = (t: TransactionRow) => !!t.reference_type && !!t.reference_id;

  const periodFilter = usePeriodFilter("month");
  const query = useListQuery({
    mode: "client",
    filters: { type: "all", method: "all" },
  });

  const visible = useMemo(() => {
    const needle = query.search.trim().toLowerCase();
    const type = query.filters.type;
    const method = query.filters.method || "all";

    return transactions.filter((t) => {
      if (!periodFilter.matchesDate(t.created_at)) return false;
      if (type !== "all" && t.type !== type) return false;
      if (method !== "all") {
        const txMethod = t.payment_method === "cashless" ? "cashless" : "cash";
        if (txMethod !== method) return false;
      }

      if (!needle) return true;
      return [t.from, t.to, t.description, String(t.amount)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle));
    });
  }, [
    transactions,
    query.search,
    query.filters.type,
    query.filters.method,
    periodFilter,
  ]);

  const filterSummary = useMemo(() => {
    let inflow = 0;
    let outflow = 0;
    for (const t of visible) {
      if (t.type === "sale") inflow += t.amount;
      else if (t.type === "expense") outflow += t.amount;
    }
    return {
      inflow,
      outflow,
      net: inflow - outflow,
      count: visible.length,
    };
  }, [visible]);

  function DeleteCell({ t }: { t: TransactionRow }) {
    if (t.canReverseExpense) {
      return <button type="button" className="text-xs text-accent-ink underline"
        onClick={() => setSelectedTransaction(t)}>Сторнувати</button>;
    }
    if (!canDeleteManualMovement(t.reference_type)) {
      return <span className="text-xs text-muted">
        {t.reversedExpense ? "Сторновано" : t.reversalOf ? "Сторно" : t.reference_type === "expense" ? "Для звірки" : "Системна"}
      </span>;
    }
    return (
      <button
        disabled={deletingId === t.id}
        onClick={() => handleDeleteTransaction(t.id)}
        className="btn-press inline-flex cursor-pointer items-center justify-center rounded-[var(--radius-md)] p-1.5 text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
        title="Видалити"
      >
        {deletingId === t.id ? (
          <IconSpinner size={14} className="animate-spin" />
        ) : (
          <IconDelete size={14} />
        )}
      </button>
    );
  }

  const columns: Column<TransactionRow>[] = [
    {
      key: "date",
      header: "Дата",
      cell: (t) => (
        <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-muted">
          {t.date}
          {hasRef(t) && (
            <span
              className="inline-block h-1.5 w-1.5 rounded-full bg-accent"
              title="Пов'язана сума"
            />
          )}
        </span>
      ),
    },
    { key: "from", header: "Від", cell: (t) => <span className="text-muted">{t.from || "—"}</span> },
    { key: "to", header: "До", cell: (t) => <span className="font-medium">{t.to}</span> },
    {
      key: "type",
      header: "Тип",
      cell: (t) => (
        <Badge tone={typeTones[t.type] ?? "neutral"}>{typeLabels[t.type] ?? t.type}</Badge>
      ),
    },
    {
      key: "method",
      header: "Оплата",
      hideBelow: "md",
      cell: (t) => {
        const isCard = t.payment_method === "cashless";
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium ${isCard ? "bg-accent/10 text-accent-ink" : "bg-hover text-ink"
              }`}
          >
            {isCard ? "💳 Картка" : "💵 Готівка"}
          </span>
        );
      },
    },
    {
      key: "description",
      header: "Опис",
      hideBelow: "lg",
      cell: (t) => (
        <span className="block max-w-[200px] truncate text-xs text-muted" title={t.description}>
          {t.description}
        </span>
      ),
    },
    {
      key: "amount",
      header: "Сума · Залишок",
      align: "right",
      cell: (t) => {
        const balanceAfter =
          t.type === "sale"
            ? t.to_balance_after
            : t.type === "expense"
              ? t.from_balance_after
              : t.to_balance_after ?? t.from_balance_after;
        return (
          <div className="text-right">
            <span
              className={`whitespace-nowrap font-semibold tabular ${t.type === "sale"
                ? "text-success"
                : t.type === "expense"
                  ? "text-danger"
                  : "text-ink"
                }`}
            >
              {t.type === "sale" ? "+" : t.type === "expense" ? "−" : ""}
              {t.amount.toLocaleString()} ₴
            </span>
            {balanceAfter != null && (
              <p className="text-[10px] tabular text-faint">
                → {balanceAfter.toLocaleString()} ₴
              </p>
            )}
          </div>
        );
      },
    },
    // `interactive` — оболонка сама ізолює клік, тож `stopPropagation` руками
    // тут більше не пишеться і рядок не відкриє шухляду замість видалення.
    { key: "actions", header: "", align: "right", interactive: true, cell: (t) => <DeleteCell t={t} /> },
  ];

  return (
    <>
      <div className="card p-3.5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
          <div>
            <h2 className="text-sm font-semibold text-ink text-balance tracking-tight">
              Рух коштів (Банківська та касова виписка)
            </h2>
            <p className="text-[11px] text-muted mt-0.5">
              Усі проводки з відображенням способу оплати та залишку на рахунку після операції
            </p>
          </div>
          <div className="grid w-full grid-cols-3 gap-1.5 rounded-xl bg-hover/60 p-2 text-center text-[11px] sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-3 sm:px-3 sm:py-1.5 sm:text-left sm:text-xs">
            <span className="flex flex-col sm:block text-muted">
              <span>Надійшло: </span>
              <strong className="tabular text-success">+{filterSummary.inflow.toLocaleString()} ₴</strong>
            </span>
            <span className="hidden text-border sm:inline">|</span>
            <span className="flex flex-col sm:block text-muted border-x border-border/60 sm:border-0 px-1 sm:px-0">
              <span>Витрачено: </span>
              <strong className="tabular text-danger">−{filterSummary.outflow.toLocaleString()} ₴</strong>
            </span>
            <span className="hidden text-border sm:inline">|</span>
            <span className="flex flex-col sm:block text-muted">
              <span>Сальдо: </span>
              <strong
                className={`tabular ${filterSummary.net >= 0 ? "text-success" : "text-danger"
                  }`}
              >
                {filterSummary.net >= 0 ? "+" : ""}
                {filterSummary.net.toLocaleString()} ₴
              </strong>
            </span>
          </div>
        </div>
        <div className="mt-3">
          <PeriodFilterBar filter={periodFilter} />
        </div>
        <div className="mt-4">
          <ListPageShell
            query={query}
            rows={visible}
            getRowId={(t) => t.id}
            columns={columns}
            onRowClick={handleRowClick}
            itemLabel="рухів"
            /* Пов'язаний рух підсвічується: по ньому є що відкрити. Раніше та
               сама умова була переписана окремо для таблиці й для картки. */
            rowClassName={(t) => (hasRef(t) ? "bg-accent/[0.03]" : undefined)}
            card={(t) => {
              const isCard = t.payment_method === "cashless";
              const isSale = t.type === "sale";
              const isExpense = t.type === "expense";
              const balanceAfter = isSale
                ? t.to_balance_after
                : isExpense
                  ? t.from_balance_after
                  : t.to_balance_after ?? t.from_balance_after;

              return {
                title: t.to,
                subtitle: t.from ? `від ${t.from}` : undefined,
                state: (
                  <Badge tone={typeTones[t.type] ?? "neutral"}>
                    {typeLabels[t.type] ?? t.type}
                  </Badge>
                ),
                rows: [
                  { label: "Дата", value: t.date },
                  {
                    label: "Оплата",
                    value: (
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${isCard
                          ? "bg-accent/10 text-accent-ink"
                          : "bg-hover text-ink"
                          }`}
                      >
                        {isCard ? "💳 Картка" : "💵 Готівка"}
                      </span>
                    ),
                  },
                  {
                    label: "Сума",
                    value: (
                      <div className="text-right">
                        <span
                          className={`font-semibold tabular ${isSale ? "text-success" : isExpense ? "text-danger" : "text-ink"
                            }`}
                        >
                          {isSale ? "+" : isExpense ? "−" : ""}
                          {t.amount.toLocaleString()} ₴
                        </span>
                        {balanceAfter != null && (
                          <span className="ml-2 text-[11px] text-faint tabular">
                            (→ {balanceAfter.toLocaleString()} ₴)
                          </span>
                        )}
                      </div>
                    ),
                  },
                  ...(t.description ? [{ label: "Опис", value: t.description }] : []),
                ],
                footer: <DeleteCell t={t} />,
              };
            }}
            toolbar={
              <Toolbar
                search={
                  <SearchField
                    value={query.draftSearch}
                    onChange={(e) => query.setDraftSearch(e.target.value)}
                    onClear={query.clearSearch}
                    placeholder="Пошук за рахунком, описом, сумою"
                  />
                }
              >
                <Select
                  value={query.filters.type}
                  onChange={(e) => query.setFilter("type", e.target.value)}
                  inline
                  aria-label="Тип руху"
                >
                  <option value="all">Усі типи</option>
                  <option value="sale">Надходження</option>
                  <option value="expense">Витрата</option>
                  <option value="distribution">Розподіл</option>
                </Select>

                <Select
                  value={query.filters.method || "all"}
                  onChange={(e) => query.setFilter("method", e.target.value)}
                  inline
                  aria-label="Спосіб оплати"
                >
                  <option value="all">Усі способи</option>
                  <option value="cash">💵 Готівка</option>
                  <option value="cashless">💳 Картка</option>
                </Select>
              </Toolbar>
            }
            empty={{
              title: "Рухів коштів немає",
              description:
                "Тут з'являться продажі, витрати й розподіли — щойно перший рух пройде через касу або рахунок.",
            }}
            noResults={{
              title: "Нічого не знайдено",
              description: "Спробуйте інший запит або зніміть фільтр типу.",
            }}
          />

        </div>
      </div>

      {/* Sale Detail Drawer */}
      <Drawer isOpen={!!selectedSale} onClose={() => setSelectedSale(null)} title="Деталі продажу" size="half">
        {selectedSale && <SaleDetailView sale={selectedSale} onClose={() => setSelectedSale(null)} />}
      </Drawer>

      {/* Repair Detail/Edit Drawer */}
      <Drawer
        isOpen={!!selectedRepair}
        onClose={() => {
          setSelectedRepair(null);
          setIsEditingRepair(false);
        }}
        title={isEditingRepair ? "Редагувати ремонт" : "Деталі ремонту"}
        size="half"
      >
        {selectedRepair &&
          (isEditingRepair ? (
            <EditRepairForm
              onSuccess={() => {
                setSelectedRepair(null);
                setIsEditingRepair(false);
                router.refresh();
              }}
              repair={selectedRepair as unknown as Parameters<typeof EditRepairForm>[0]["repair"]}
            />
          ) : (
            <RepairDetailView
              repair={selectedRepair as unknown as Parameters<typeof RepairDetailView>[0]["repair"]}
              onEdit={() => setIsEditingRepair(true)}
              onClose={() => setSelectedRepair(null)}
            />
          ))}
      </Drawer>

      {/* Purchase Detail Drawer */}
      <Drawer isOpen={!!selectedPurchase} onClose={() => setSelectedPurchase(null)} title="Деталі закупівлі" size="half">
        {selectedPurchase && (
          <PurchaseDetailView
            purchase={selectedPurchase}
            onStatusUpdated={() => {
              setSelectedPurchase(null);
              router.refresh();
            }}
            onClose={() => setSelectedPurchase(null)}
          />
        )}
      </Drawer>

      {/* Transaction Detail Drawer */}
      <Drawer isOpen={!!selectedTransaction} onClose={() => setSelectedTransaction(null)} title="Деталі фінансової операції" size="default">
        {selectedTransaction && (
          <div className="space-y-6 text-xs p-1">
            {/* Top Summary Card */}
            <div className="rounded-2xl bg-accent/5 border border-accent/10 p-5 flex justify-between items-center">
              <div>
                <p className="text-muted">Транзакція</p>
                <p className="text-sm font-semibold tabular text-ink mt-1">#{selectedTransaction.id.substring(0, 8)}</p>
              </div>
              <div className="text-right">
                <p className="text-muted">Сума операції</p>
                <p className="text-lg font-extrabold text-accent-ink mt-1">{selectedTransaction.amount.toLocaleString()} ₴</p>
              </div>
            </div>

            {/* Details Bento Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              {/* Main Info */}
              <div className="card p-5 space-y-3">
                <h4 className="font-semibold text-ink border-b border-border pb-2 font-medium">Загальна інформація</h4>
                <div className="space-y-2">
                  <div className="flex justify-between py-1">
                    <span className="text-muted">Тип:</span>
                    <Badge tone={typeTones[selectedTransaction.type] ?? "neutral"}>
                      {typeLabels[selectedTransaction.type] ?? selectedTransaction.type}
                    </Badge>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-muted">Дата створення:</span>
                    <span className="font-medium text-ink">{selectedTransaction.date}</span>
                  </div>
                </div>
              </div>

              {/* Route of Funds */}
              <div className="card p-5 space-y-3">
                <h4 className="font-semibold text-ink border-b border-border pb-2 font-medium">Маршрут коштів</h4>
                <div className="space-y-2">
                  <div className="flex justify-between py-1">
                    <span className="text-muted">Звідки (Відправник):</span>
                    <span className="font-semibold text-ink">{selectedTransaction.from}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-muted">Куди (Отримувач):</span>
                    <span className="font-semibold text-ink">{selectedTransaction.to}</span>
                  </div>
                </div>
              </div>


              {/* Balance Snapshots — Стан рахунків */}
              {(selectedTransaction.from_balance_before != null ||
                selectedTransaction.to_balance_before != null) && (
                  <div className="card p-5 space-y-3 md:col-span-2">
                    <h4 className="font-semibold text-ink border-b border-border pb-2 font-medium">
                      Стан рахунків
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* From account snapshot */}
                      {selectedTransaction.from_balance_before != null &&
                        selectedTransaction.from_type !== "customer" &&
                        selectedTransaction.from_type !== "external" && (
                          <div className="rounded-xl bg-danger/5 border border-danger/15 p-4 space-y-2">
                            <p className="text-[10px] font-semibold uppercase tracking-widest text-danger/70">
                              Рахунок-джерело
                            </p>
                            <p className="font-semibold text-ink text-xs truncate">
                              {selectedTransaction.from}
                            </p>
                            <div className="flex items-center gap-2 text-xs mt-1">
                              <span className="text-muted tabular">
                                {(selectedTransaction.from_balance_before).toLocaleString()} ₴
                              </span>
                              <span className="text-muted">→</span>
                              <span className="font-bold tabular text-ink">
                                {(selectedTransaction.from_balance_after ?? selectedTransaction.from_balance_before - selectedTransaction.amount).toLocaleString()} ₴
                              </span>
                            </div>
                            <p className="text-[11px] text-danger font-medium tabular">
                              ▼ −{selectedTransaction.amount.toLocaleString()} ₴
                            </p>
                          </div>
                        )}
                      {/* To account snapshot */}
                      {selectedTransaction.to_balance_before != null &&
                        selectedTransaction.to_type !== "external" &&
                        selectedTransaction.to_type !== "supplier" && (
                          <div className="rounded-xl bg-success/5 border border-success/15 p-4 space-y-2">
                            <p className="text-[10px] font-semibold uppercase tracking-widest text-success/70">
                              Рахунок-одержувач
                            </p>
                            <p className="font-semibold text-ink text-xs truncate">
                              {selectedTransaction.to}
                            </p>
                            <div className="flex items-center gap-2 text-xs mt-1">
                              <span className="text-muted tabular">
                                {(selectedTransaction.to_balance_before).toLocaleString()} ₴
                              </span>
                              <span className="text-muted">→</span>
                              <span className="font-bold tabular text-ink">
                                {(selectedTransaction.to_balance_after ?? selectedTransaction.to_balance_before + selectedTransaction.amount).toLocaleString()} ₴
                              </span>
                            </div>
                            <p className="text-[11px] text-success font-medium tabular">
                              ▲ +{selectedTransaction.amount.toLocaleString()} ₴
                            </p>
                          </div>
                        )}
                    </div>
                  </div>
                )}

              {/* Description Card */}
              {selectedTransaction.description && (
                <div className="card p-5 space-y-3 md:col-span-2">
                  <h4 className="font-semibold text-ink border-b border-border pb-2 font-medium">Опис операції</h4>
                  <p className="text-muted leading-relaxed bg-hover rounded-xl p-3 border border-border/50 text-xs">
                    {selectedTransaction.description}
                  </p>
                </div>
              )}

              {/* Related Entity Details */}
              {selectedTransaction.reference_type && ["device", "accessory", "part", "expense", "inventory"].includes(selectedTransaction.reference_type) && selectedTransaction.reference_id && (
                <div className="md:col-span-2">
                  {!relatedEntity ? (
                    <div className="card p-5 flex items-center justify-center gap-2 text-muted">
                      <IconSpinner size={16} className="animate-spin text-accent-ink" />
                      <span>Завантаження деталей об’єкта...</span>
                    </div>
                  ) : relatedEntity.error ? (
                    <div className="card p-5 border border-danger/20 bg-danger/[0.01] text-danger flex items-center gap-2">
                      <IconWarning size={16} />
                      <span>{relatedEntity.error}</span>
                    </div>
                  ) : relatedEntity.data ? (
                    renderRelatedEntityCard(relatedEntity.data.__resolvedType || selectedTransaction.reference_type, relatedEntity.data)
                  ) : null}
                </div>
              )}
            </div>

            {selectedTransaction.canReverseExpense ? (
              <form key={selectedTransaction.id} className="card space-y-3 p-5" onSubmit={event => {
                event.preventDefault();
                const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
                if (reason.length < 3) return alert("Опишіть причину сторно.");
                void reverseExpense(selectedTransaction, reason);
              }}>
                <p>Сторно поверне {selectedTransaction.amount.toLocaleString("uk-UA")} ₴ на рахунок «{selectedTransaction.from}» і в операційний фонд. Обидва записи залишаться в журналі.</p>
                <label className="block">Причина сторно
                  <input name="reason" required minLength={3} maxLength={500} disabled={!!deletingId}
                    className="mt-1 w-full rounded-lg border border-border bg-surface p-3" />
                </label>
                <button disabled={!!deletingId} className="rounded-xl bg-danger px-4 py-3 text-white disabled:opacity-50">
                  {deletingId ? "Проведення…" : "Підтвердити сторно"}
                </button>
              </form>
            ) : selectedTransaction.reference_type === "expense" ? (
              <p className="card p-4 text-sm">
                {selectedTransaction.reversedExpense ? "Витрату вже сторновано."
                  : selectedTransaction.reversalOf ? "Зворотний рух за витратою #" + selectedTransaction.reversalOf.slice(0, 8)
                  : "Історичний запис. Перед корекцією потрібна ручна звірка з документом витрати."}
              </p>
            ) : canDeleteManualMovement(selectedTransaction.reference_type) && (
              <button disabled={!!deletingId} onClick={() => handleDeleteTransaction(selectedTransaction.id)}
                className="rounded-xl border border-danger/30 px-4 py-3 text-sm text-danger">Видалити транзакцію</button>
            )}
          </div>
        )}
      </Drawer>
    </>
  );
}

function renderRelatedEntityCard(type: string, data: RelatedDetails) {
  if (type === "part") {
    const isLowStock = (data.stock ?? 0) <= (data.min_stock ?? 0);
    return (
      <div className="card border border-border bg-surface p-5 space-y-3">
        <h4 className="font-semibold text-ink border-b border-border pb-2 flex items-center gap-1.5 font-medium">
          <span className="text-info flex items-center"><IconBox size={14} /></span>
          Закуплена деталь (Інвентар)
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
          <div>
            <p className="text-muted">Назва деталі:</p>
            <p className="font-bold text-ink text-sm mt-0.5">{data.name}</p>
          </div>
          {data.compatible_with && (
            <div>
              <p className="text-muted">Сумісність:</p>
              <p className="font-medium text-ink mt-0.5">{data.compatible_with}</p>
            </div>
          )}
          <div>
            <p className="text-muted">Собівартість:</p>
            <p className="font-semibold text-ink mt-0.5">{(data.cost_price ?? 0).toLocaleString()} ₴</p>
          </div>
          <div>
            <p className="text-muted">Поточний склад:</p>
            <p className={`font-semibold mt-0.5 flex items-center gap-1.5 ${isLowStock ? 'text-danger' : 'text-success'}`}>
              {isLowStock && <IconWarning size={12} />}
              {data.stock} шт. (мін: {data.min_stock} шт.)
            </p>
          </div>
          {data.suppliers?.name && (
            <div>
              <p className="text-muted">Постачальник:</p>
              <p className="font-medium text-ink mt-0.5">{data.suppliers.name}</p>
            </div>
          )}
          {data.part_number && (
            <div>
              <p className="text-muted">Артикул:</p>
              <p className="tabular text-ink mt-0.5">{data.part_number}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  if (type === "device") {
    return (
      <div className="card border border-border bg-surface p-5 space-y-3">
        <h4 className="font-semibold text-ink border-b border-border pb-2 flex items-center gap-1.5 font-medium">
          <span className="text-accent-ink flex items-center"><IconDevice size={14} /></span>
          Закуплений пристрій (Інвентар)
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
          <div>
            <p className="text-muted">Модель пристрою:</p>
            <p className="font-bold text-ink text-sm mt-0.5">
              {data.brand ? `${data.brand} ${data.model ?? ""}`.trim() : data.name || "Пристрій"}
            </p>
          </div>
          {data.serial_number && (
            <div>
              <p className="text-muted">Серійний номер (S/N):</p>
              <p className="tabular text-ink mt-0.5">{data.serial_number}</p>
            </div>
          )}
          <div>
            <p className="text-muted">Собівартість:</p>
            <p className="font-semibold text-ink mt-0.5">{(data.cost_price ?? 0).toLocaleString()} ₴</p>
          </div>
          {data.price && (
            <div>
              <p className="text-muted">Ціна продажу:</p>
              <p className="font-semibold text-ink mt-0.5">{(data.price ?? 0).toLocaleString()} ₴</p>
            </div>
          )}
          <div>
            <p className="text-muted">Статус:</p>
            <span className="inline-block mt-1 rounded bg-accent/5 px-2 py-0.5 text-[10px] text-accent-ink font-semibold uppercase">
              {data.status}
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (type === "accessory") {
    const isLowStock = (data.stock ?? 0) <= (data.min_stock ?? 0);
    return (
      <div className="card border border-border bg-surface p-5 space-y-3">
        <h4 className="font-semibold text-ink border-b border-border pb-2 flex items-center gap-1.5 font-medium">
          <span className="text-warning flex items-center"><IconAccessory size={14} /></span>
          Закуплений аксесуар (Інвентар)
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
          <div>
            <p className="text-muted">Назва аксесуару:</p>
            <p className="font-bold text-ink text-sm mt-0.5">{data.name}</p>
          </div>
          {data.type && (
            <div>
              <p className="text-muted">Тип:</p>
              <p className="font-medium text-ink mt-0.5">{data.type}</p>
            </div>
          )}
          <div>
            <p className="text-muted">Собівартість:</p>
            <p className="font-semibold text-ink mt-0.5">{(data.cost_price ?? 0).toLocaleString()} ₴</p>
          </div>
          <div>
            <p className="text-muted">Ціна продажу:</p>
            <p className="font-semibold text-ink mt-0.5">{(data.price ?? 0).toLocaleString()} ₴</p>
          </div>
          <div>
            <p className="text-muted">Поточний склад:</p>
            <p className={`font-semibold mt-0.5 flex items-center gap-1.5 ${isLowStock ? 'text-danger' : 'text-success'}`}>
              {isLowStock && <IconWarning size={12} />}
              {data.stock} шт. (мін: {data.min_stock} шт.)
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (type === "expense") {
    return (
      <div className="card border border-border bg-surface p-5 space-y-3">
        <h4 className="font-semibold text-ink border-b border-border pb-2 flex items-center gap-1.5 font-medium">
          📊 Деталі операційних витрат
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-1">
          <div>
            <p className="text-muted">Категорія витрати:</p>
            <p className="font-bold text-ink text-sm mt-0.5">
              {data.expense_categories?.name || "Невідомо"}
            </p>
          </div>
          {data.description && (
            <div className="sm:col-span-2">
              <p className="text-muted">Опис витрати:</p>
              <p className="font-medium text-ink mt-0.5">{data.description}</p>
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
}
