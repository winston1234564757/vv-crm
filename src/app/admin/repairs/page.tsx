export const dynamic = "force-dynamic";

import { getAllRepairs, getRepairPaidTotals } from "@/lib/data-repairs";
import { getCustomers } from "@/lib/data-customers";
import { getCashRegisters } from "@/lib/data-finance";

import { RepairsClient } from "./RepairsClient";
import { AddRepairButton } from "./AddRepairButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import StandardCard from "@/components/ui/StandardCard";
import { pluralUk } from "@/lib/utils/plural";
import { repairGroup, isUnpaid, outstanding } from "@/lib/repair-flow";
import { isOverdue, type RepairRow } from "./repair-types";

import { requireRole } from "@/lib/utils/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { isTerminal } from "@/lib/repair-flow";

async function withFollowups(rows: RepairRow[]) {
  const active = rows.filter((r) => !isTerminal(r.status));
  if (!active.length) return rows;
  try {
    await requireRole(["owner", "manager", "technician"]);
  } catch {
    return rows;
  }
  const admin = createAdminClient();
  const updates = new Map<string, NonNullable<RepairRow["followup"]>>();
  for (let start = 0; start < active.length; start += 100) {
    const { data, error } = await admin
      .from("repair_followups")
      .select(
        "repair_id,revision,next_contact_at,waiting_part,approval_channel,approved_price,approved_at,received_at",
      )
      .in(
        "repair_id",
        active.slice(start, start + 100).map((r) => r.id),
      );
    if (error) return rows;
    for (const { repair_id, ...entry } of data) updates.set(repair_id, entry);
  }
  const now = Date.now();
  return rows.map((r) => {
    const followup = updates.get(r.id) ?? null;
    const contactOverdue =
      !!followup?.next_contact_at &&
      new Date(followup.next_contact_at).getTime() <= now;
    return { ...r, followup, contactOverdue };
  });
}

export default async function RepairsPage() {
  // Devices are no longer loaded here: warehouse repairs are started from the
  // device itself on Техніка, not from this page's intake form.
  const [allRepairs, paidTotals, customers, cashRegisters] = await Promise.all([
    getAllRepairs(),
    getRepairPaidTotals(),
    getCustomers(),
    getCashRegisters(),
  ]);

  const repairs = await withFollowups(allRepairs as unknown as RepairRow[]);

  const active = repairs.filter(
    (r) => repairGroup(r.status) === "active",
  ).length;
  const ready = repairs.filter((r) => repairGroup(r.status) === "ready").length;
  const overdue = repairs.filter(isOverdue).length;

  // Debt is read off the ledger, not off the label — that distinction is the
  // whole point of this slice.
  const debt = repairs.reduce(
    (sum, r) => sum + (isUnpaid(r) ? outstanding(r, paidTotals[r.id] ?? 0) : 0),
    0,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ремонти"
        subtitle={`${repairs.length} ${pluralUk(repairs.length, "заявка", "заявки", "заявок")} · ${active} в роботі`}
        actions={<AddRepairButton customers={customers} />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="В роботі"
          value={active}
          tone="accent"
          sub="прийнято, діагностика, ремонт"
          className="animate-entry-stagger delay-0"
        />
        <StatCard
          label="Готові до видачі"
          value={ready}
          tone="success"
          sub="можна забирати"
          className="animate-entry-stagger delay-1"
        />
        <StatCard
          label="Прострочено"
          value={overdue}
          tone={overdue > 0 ? "danger" : "default"}
          sub="дедлайн минув"
          className="animate-entry-stagger delay-2"
        />
        <StatCard
          label="Не отримано"
          value={`${debt.toLocaleString()} ₴`}
          tone={debt > 0 ? "warning" : "default"}
          sub="борг за виконані роботи"
          className="animate-entry-stagger delay-3"
        />
      </div>

      <StandardCard>
        <RepairsClient
          repairs={repairs}
          paidTotals={paidTotals}
          customers={customers}
          cashRegisters={cashRegisters}
        />
      </StandardCard>
    </div>
  );
}
