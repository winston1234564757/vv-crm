"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Database } from "@/types/database";

import { ListPageShell } from "@/components/list/ListPageShell";
import { useListQuery } from "@/components/list/useListQuery";
import { Tabs, type TabItem } from "@/components/ui/Tabs";
import { Toolbar, SearchField } from "@/components/ui/Toolbar";
import { PeriodFilterBar, usePeriodFilter } from "@/components/ui/PeriodFilterBar";
import { Select } from "@/components/ui/Select";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import Drawer from "@/components/ui/Drawer";
import Modal from "@/components/ui/Modal";
import { InlineError } from "@/components/ui/InlineError";
import { IconRepair, IconCash } from "@/components/icons";

import { RepairFollowupPanel } from "./RepairFollowupPanel";
import { RepairDetailView } from "@/components/RepairDetailView";
import { EditRepairForm } from "@/components/forms/EditRepairForm";
import { CashlessChannelPicker } from "@/components/finance/CashlessChannelPicker";
import { AddRepairButton } from "./AddRepairButton";

import { updateRepairStatus, payRepair, refundRepairExcess } from "@/lib/actions/repairs";
import { CASHLESS_REGISTER_TYPE } from "@/lib/utils/finance";
import { optionsOf, repairStatus, repairSource } from "@/lib/domain-labels";
import {
  repairGroup,
  repairGroupLabels,
  REPAIR_GROUP_ORDER,
  nextStep,
  isUnpaid,
  outstanding,
  hasExcess,
  excessAmount,
  type RepairGroup,
} from "@/lib/repair-flow";

import { repairColumns, repairCard } from "./repair-columns";
import type { RepairRow, RepairWithPayments } from "./repair-types";

type Segment = "all" | RepairGroup | "intake" | "debt";

interface Customer {
  id: string;
  name: string;
  phone: string;
}

interface RepairsClientProps {
  repairs: RepairRow[];
  paidTotals: Record<string, number>;
  customers: Customer[];
  cashRegisters: Database["public"]["Tables"]["cash_registers"]["Row"][];
}

export function RepairsClient({
  repairs,
  paidTotals,
  customers,
  cashRegisters,
}: RepairsClientProps) {
  const router = useRouter();
  const periodFilter = usePeriodFilter("month");
  const query = useListQuery({
    mode: "client",
    filters: { seg: "all", status: "all", source: "all" },
  });

  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const [selection, setSelected] = useState<RepairWithPayments | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [paying, setPaying] = useState<RepairWithPayments | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const repairsRegisterId = cashRegisters.find((c) => c.type === "repairs")?.id ?? "";
  const [payRegister, setPayRegister] = useState(repairsRegisterId);
  const [payCashlessChannel, setPayCashlessChannel] = useState<"terminal" | "transfer">("terminal");
  const [refunding, setRefunding] = useState<RepairWithPayments | null>(null);
  const [refundAmount, setRefundAmount] = useState("");
  const [refundRegister, setRefundRegister] = useState(repairsRegisterId);
  const [handover, setHandover] = useState<RepairWithPayments | null>(null);

  const rows: RepairWithPayments[] = useMemo(
    () => repairs.map((r) => ({ ...r, paid_amount: paidTotals[r.id] ?? 0 })),
    [repairs, paidTotals],
  );

  const selected = selection && rows.find(r=>r.id===selection.id);
  const segment = (query.filters.seg ?? "all") as Segment;

  /** Everything except the segment — the segment counts are derived from this. */
  const base = useMemo(() => {
    const q = query.search.trim().toLowerCase();
    return rows.filter((r) => {
      if (!periodFilter.matchesDate(r.completed_at ?? r.created_at)) return false;
      if (q) {
        const hay = [r.customer_name, r.customer_phone, r.device_name, r.issue, r.id]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (query.filters.status !== "all" && r.status !== query.filters.status) return false;
      if (query.filters.source !== "all" && r.source !== query.filters.source) return false;
      return true;
    });
  }, [rows, query.search, query.filters, periodFilter]);

  const counts = useMemo(() => {
    const c: Record<Segment, number> = {
      all: base.length,
      active: 0,
      ready: 0,
      done: 0,
      cancelled: 0,
      intake: 0,
      debt: 0,
    };
    for (const r of base) {
      c[repairGroup(r.status)] += 1;
      if (r.source === "site_booking" || r.source === "care_app") c.intake += 1;
      if (isUnpaid(r, r.paid_amount)) c.debt += 1;
    }
    return c;
  }, [base]);

  const visible = useMemo(() => {
    if (segment === "all") return base;
    if (segment === "intake") {
      return base.filter((r) => r.source === "site_booking" || r.source === "care_app");
    }
    if (segment === "debt") return base.filter((r) => isUnpaid(r, r.paid_amount));
    return base.filter((r) => repairGroup(r.status) === segment);
  }, [base, segment]);

  const tabs: TabItem<Segment>[] = [
    { value: "all", label: "Усі", count: counts.all },
    ...(counts.intake > 0
      ? [{ value: "intake" as Segment, label: "Онлайн-заявки", count: counts.intake }]
      : []),
    ...REPAIR_GROUP_ORDER.map((g) => ({
      value: g as Segment,
      label: repairGroupLabels[g],
      count: counts[g],
    })),
    // Only a tab when there is money to chase.
    ...(counts.debt > 0
      ? [{ value: "debt" as Segment, label: "Борг", count: counts.debt }]
      : []),
  ];

  function run(fn: () => Promise<{ success: boolean; error?: string | null }>, onOk?: () => void) {
    setError("");
    startTransition(async () => {
      const res = await fn();
      if (res.success) {
        onOk?.();
        router.refresh();
      } else {
        setError(res.error || "Не вдалося виконати дію");
      }
    });
  }

  function advance(r: RepairWithPayments) {
    const step = nextStep(r.status);
    if (!step) return;
    // Handing a device back while the customer still owes for it is allowed —
    // warranty work is free and people do pay later — but it should be a
    // decision, not an accident. It has already happened once unnoticed.
    if (step.target === "handed_over" && isUnpaid(r, r.paid_amount)) {
      setHandover(r);
      return;
    }
    run(() => updateRepairStatus(r.id, step.target));
  }

  function openPayment(r: RepairWithPayments) {
    setPaying(r);
    setPayAmount(String(outstanding(r, r.paid_amount)));
    setPayRegister(cashRegisters.find((c) => c.type === "repairs")?.id ?? "");
    setPayCashlessChannel("terminal");
  }

  function openRefund(r: RepairWithPayments) {
    setRefunding(r);
    setRefundAmount(String(excessAmount(r, r.paid_amount)));
    setRefundRegister(cashRegisters.find((c) => c.type === "repairs")?.id ?? "");
  }

  const actionColumn = {
    key: "actions",
    header: "",
    align: "right" as const,
    interactive: true,
    cell: (r: RepairWithPayments) => {
      const step = nextStep(r.status);
      const isOwed = isUnpaid(r, r.paid_amount);
      const isOverpaid = hasExcess(r, r.paid_amount);

      return (
        <div className="flex items-center justify-end gap-1.5">
          {isOverpaid && (
            <Button
              size="sm"
              variant="secondary"
              className="text-warning border-warning/30 hover:bg-warning/10"
              onClick={() => openRefund(r)}
            >
              Повернути {excessAmount(r, r.paid_amount).toLocaleString()} ₴
            </Button>
          )}
          {isOwed && (
            <Button
              size="sm"
              variant="secondary"
              leadingIcon={<IconCash size={13} />}
              onClick={() => openPayment(r)}
            >
              Оплата
            </Button>
          )}
          {step && (
            <Button size="sm" disabled={isPending} onClick={() => advance(r)}>
              {step.label}
            </Button>
          )}
        </div>
      );
    },
  };

  const owed = paying ? outstanding(paying, paying.paid_amount) : 0;
  const amountNum = Number(payAmount);
  const amountInvalid = !Number.isFinite(amountNum) || amountNum <= 0 || amountNum > owed;

  return (
    <>
      <InlineError message={error} onClose={() => setError("")} />

      <PeriodFilterBar filter={periodFilter} className="mb-3" />

      <Tabs
        tabs={tabs}
        value={segment}
        onValueChange={(v) => query.setFilter("seg", v)}
        aria-label="Стан ремонтів"
        className="mb-4"
      />

      <ListPageShell
        query={query}
        rows={visible}
        getRowId={(r) => r.id}
        columns={[...repairColumns(), actionColumn]}
        card={repairCard}
        onRowClick={(r) => {
          setSelected(r);
          setIsEditing(false);
        }}
        itemLabel="ремонтів"
        toolbar={
          <Toolbar
            search={
              <SearchField
                value={query.draftSearch}
                onChange={(e) => query.setDraftSearch(e.target.value)}
                onClear={query.clearSearch}
                placeholder="Клієнт, телефон, пристрій, несправність..."
              />
            }
          >
            <Select
              value={query.filters.status}
              onChange={(e) => query.setFilter("status", e.target.value)}
              inline
              aria-label="Статус"
            >
              <option value="all">Усі статуси</option>
              {optionsOf(repairStatus).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Select
              value={query.filters.source}
              onChange={(e) => query.setFilter("source", e.target.value)}
              inline
              aria-label="Джерело"
            >
              <option value="all">Усі джерела</option>
              {optionsOf(repairSource).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </Toolbar>
        }
        empty={{
          title:
            segment === "debt"
              ? "Боргів немає"
              : segment === "all"
                ? "Ремонтів ще немає"
                : `У групі «${repairGroupLabels[segment as RepairGroup] ?? ""}» порожньо`,
          description:
            segment === "debt"
              ? "Усі виконані ремонти оплачені."
              : "Прийміть перший апарат — він одразу стане в чергу.",
          icon: <IconRepair size={20} />,
          action:
            segment === "all" ? (
              <AddRepairButton customers={customers} />
            ) : undefined,
        }}
        noResults={{
          title: "Нічого не знайдено",
          description: "Подивіться на лічильники груп — можливо, ремонт в іншій.",
        }}
      />

      {/* Деталі та редагування */}
      <Drawer
        isOpen={!!selected}
        onClose={() => {
          setSelected(null);
          setIsEditing(false);
        }}
        title={isEditing ? "Редагувати ремонт" : "Деталі ремонту"}
        size="half"
      >
        {selected &&
          (isEditing ? (
            <EditRepairForm
              repair={selected}
              onSuccess={() => {
                setSelected(null);
                setIsEditing(false);
                router.refresh();
              }}
            />
          ) : (
            <div className="space-y-4">
            <RepairFollowupPanel key={[selected.id, selected.followup?.revision,selected.status,selected.price].join("-")} repair={selected} />
            <RepairDetailView
              repair={selected}
              onEdit={() => setIsEditing(true)}
              onClose={() => setSelected(null)}
              onPay={isUnpaid(selected) ? () => {
                openPayment(selected);
                setSelected(null);
              } : undefined}
            />
            </div>
          ))}
      </Drawer>

      {/* Прийом оплати — рухає гроші в касу */}
      <Modal
        isOpen={!!paying}
        onClose={() => setPaying(null)}
        title="Прийняти оплату"
        description={
          paying ? `${paying.device_name} · до сплати ${owed.toLocaleString()} ₴` : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPaying(null)}>
              Скасувати
            </Button>
            <Button
              isLoading={isPending}
              disabled={amountInvalid || !payRegister}
              onClick={() =>
                paying &&
                run(() => payRepair(paying.id, payRegister, amountNum, payCashlessChannel), () => setPaying(null))
              }
            >
              Прийняти {Number.isFinite(amountNum) ? `${amountNum.toLocaleString()} ₴` : ""}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Сума"
            type="number"
            inputMode="numeric"
            min={1}
            max={owed}
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            error={
              amountInvalid && payAmount !== ""
                ? `Введіть суму від 1 до ${owed.toLocaleString()} ₴`
                : undefined
            }
            hint={`Залишок за ремонтом — ${owed.toLocaleString()} ₴. Часткову оплату можна прийняти кілька разів.`}
          />
          {/*
            Замість списку кас — спосіб оплати. Каса виводиться з нього сама:
            готівка йде в касу ремонтів, картка — на рахунок безготівки.
            Кліків не більшає, а спосіб оплати нарешті фіксується: раніше
            `pay_repair` не знав його взагалі.
          */}
          <div>
            <p className="mb-1.5 block text-xs font-medium text-muted">Спосіб оплати</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Спосіб оплати">
              {([
                { key: "cash", label: "Готівкою", type: "repairs" },
                { key: "card", label: "Карткою", type: CASHLESS_REGISTER_TYPE },
              ] as const).map((opt) => {
                const target = cashRegisters.find((c) => c.type === opt.type);
                const selected = payRegister === target?.id;
                return (
                  <Button
                    key={opt.key}
                    type="button"
                    variant={selected ? "primary" : "secondary"}
                    disabled={!target}
                    aria-pressed={selected}
                    onClick={() => target && setPayRegister(target.id)}
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
            {cashRegisters.find((c) => c.id === payRegister)?.type === CASHLESS_REGISTER_TYPE && (
              <div className="mt-2.5">
                <CashlessChannelPicker
                  value={payCashlessChannel}
                  onChange={setPayCashlessChannel}
                  amount={Number.isFinite(amountNum) ? amountNum : 0}
                  compact
                />
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Повернення переплати / решти клієнту — коли ціну знизили */}
      <Modal
        isOpen={!!refunding}
        onClose={() => setRefunding(null)}
        title="Повернути переплату клієнту"
        description={
          refunding
            ? `${refunding.device_name} · сума переплати ${excessAmount(refunding, refunding.paid_amount).toLocaleString()} ₴`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setRefunding(null)}>
              Скасувати
            </Button>
            <Button
              isLoading={isPending}
              variant="danger"
              disabled={
                !Number.isFinite(Number(refundAmount)) ||
                Number(refundAmount) <= 0 ||
                Number(refundAmount) > (refunding ? excessAmount(refunding, refunding.paid_amount) : 0) ||
                !refundRegister
              }
              onClick={() =>
                refunding &&
                run(
                  () => refundRepairExcess(refunding.id, refundRegister, Number(refundAmount)),
                  () => setRefunding(null)
                )
              }
            >
              Видати з каси {Number.isFinite(Number(refundAmount)) ? `${Number(refundAmount).toLocaleString()} ₴` : ""}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Сума повернення"
            type="number"
            inputMode="numeric"
            min={1}
            max={refunding ? excessAmount(refunding, refunding.paid_amount) : undefined}
            value={refundAmount}
            onChange={(e) => setRefundAmount(e.target.value)}
            hint={
              refunding
                ? `Клієнт сплатив ${refunding.paid_amount.toLocaleString()} ₴, а нова ціна — ${refunding.price.toLocaleString()} ₴. Різниця: ${excessAmount(refunding, refunding.paid_amount).toLocaleString()} ₴.`
                : undefined
            }
          />
          <div>
            <p className="mb-1.5 block text-xs font-medium text-muted">З якої каси видати</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Каса повернення">
              {([
                { key: "cash", label: "Готівкою", type: "repairs" },
                { key: "card", label: "Карткою/Переказом", type: CASHLESS_REGISTER_TYPE },
              ] as const).map((opt) => {
                const target = cashRegisters.find((c) => c.type === opt.type);
                const selected = refundRegister === target?.id;
                return (
                  <Button
                    key={opt.key}
                    type="button"
                    variant={selected ? "primary" : "secondary"}
                    disabled={!target}
                    aria-pressed={selected}
                    onClick={() => target && setRefundRegister(target.id)}
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </div>
      </Modal>

      {/* Видача неоплаченого — рішення, а не випадковість */}
      <Modal
        isOpen={!!handover}
        onClose={() => setHandover(null)}
        title="Видати без оплати?"
        description={
          handover
            ? `За ремонтом «${handover.device_name}» не сплачено ${outstanding(handover, handover.paid_amount).toLocaleString()} ₴.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setHandover(null)}>
              Скасувати
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                const r = handover;
                setHandover(null);
                if (r) openPayment(r);
              }}
            >
              Спершу оплата
            </Button>
            <Button
              variant="danger"
              isLoading={isPending}
              onClick={() =>
                handover &&
                run(() => updateRepairStatus(handover.id, "handed_over"), () => setHandover(null))
              }
            >
              Видати
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted">
          Ремонт залишиться в групі «Борг», доки оплату не буде внесено.
        </p>
      </Modal>
    </>
  );
}
