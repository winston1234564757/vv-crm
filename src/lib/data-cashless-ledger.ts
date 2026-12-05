import { createClient } from "@/lib/supabase/server";
import { CASHLESS_REGISTER_TYPE } from "@/lib/utils/finance";
import type { CashlessChannel } from "@/lib/utils/cashless-fee";

export interface CashlessLedgerRow {
  id: string;
  createdAt: string;
  direction: "in" | "out";
  fromType: string;
  toType: string;
  referenceType: string | null;
  referenceId: string | null;
  description: string;
  channel: CashlessChannel | null;
  grossAmount: number;
  feeAmount: number;
  netAmount: number;
  balanceBefore: number | null;
  balanceAfter: number | null;
  createdByName: string | null;
}

export interface CashlessLedgerSummary {
  registerId: string;
  registerName: string;
  currentBalance: number;
  terminalGrossTotal: number;
  terminalFeeTotal: number;
  terminalNetTotal: number;
  transferTotal: number;
  outflowTotal: number;
  txCount: number;
}

export interface CashlessLedgerData {
  summary: CashlessLedgerSummary;
  rows: CashlessLedgerRow[];
}

/**
 * Завантажує повну історію змін балансу безготівкового рахунку (`type = 'cashless'`)
 * з розбивкою на канал оплати (Термінал -1.3% vs Переказ 0%), повну суму,
 * комісію та чисте зарахування на рахунок.
 */
export async function getCashlessLedger(): Promise<CashlessLedgerData | null> {
  const supabase = await createClient();

  const { data: reg, error: regErr } = await supabase
    .from("cash_registers")
    .select("id, name, type, balance")
    .eq("type", CASHLESS_REGISTER_TYPE)
    .maybeSingle();

  if (regErr || !reg) return null;

  const { data: txRows, error: txErr } = await supabase
    .from("transactions")
    .select(
      "id, created_at, created_by, amount, gross_amount, fee_amount, cashless_channel, from_type, from_id, to_type, to_id, reference_type, reference_id, description, from_balance_before, from_balance_after, to_balance_before, to_balance_after",
    )
    .or(`to_id.eq.${reg.id},from_id.eq.${reg.id}`)
    .order("created_at", { ascending: false })
    .limit(2000);

  if (txErr) throw txErr;

  const creatorIds = Array.from(
    new Set(
      (txRows ?? [])
        .map((t) => t.created_by)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  );

  const profileMap = new Map<string, string>();
  if (creatorIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", creatorIds);
    for (const p of profiles ?? []) {
      if (p.full_name) profileMap.set(p.id, p.full_name);
    }
  }

  let terminalGrossTotal = 0;
  let terminalFeeTotal = 0;
  let terminalNetTotal = 0;
  let transferTotal = 0;
  let outflowTotal = 0;

  const rows: CashlessLedgerRow[] = [];

  for (const t of txRows ?? []) {
    const isIncoming = t.to_type === "cash_register" && t.to_id === reg.id;
    const isOutgoing = t.from_type === "cash_register" && t.from_id === reg.id;
    if (!isIncoming && !isOutgoing) continue;

    const direction: "in" | "out" = isIncoming ? "in" : "out";
    const channel: CashlessChannel | null =
      t.cashless_channel === "terminal" || t.cashless_channel === "transfer"
        ? t.cashless_channel
        : null;

    const feeAmount = t.fee_amount ?? 0;
    const grossAmount = t.gross_amount ?? t.amount;
    const netAmount = t.amount;

    if (direction === "in") {
      if (channel === "terminal") {
        terminalGrossTotal += grossAmount;
        terminalFeeTotal += feeAmount;
        terminalNetTotal += grossAmount - feeAmount;
      } else if (channel === "transfer") {
        transferTotal += netAmount;
      }
    } else {
      outflowTotal += netAmount;
    }

    rows.push({
      id: t.id,
      createdAt: t.created_at,
      direction,
      fromType: t.from_type,
      toType: t.to_type,
      referenceType: t.reference_type,
      referenceId: t.reference_id,
      description: t.description || "Операція без опису",
      channel,
      grossAmount,
      feeAmount,
      netAmount,
      balanceBefore: isIncoming ? t.to_balance_before : t.from_balance_before,
      balanceAfter: isIncoming ? t.to_balance_after : t.from_balance_after,
      createdByName: t.created_by ? profileMap.get(t.created_by) ?? null : null,
    });
  }

  return {
    summary: {
      registerId: reg.id,
      registerName: reg.name,
      currentBalance: reg.balance,
      terminalGrossTotal,
      terminalFeeTotal,
      terminalNetTotal,
      transferTotal,
      outflowTotal,
      txCount: rows.length,
    },
    rows,
  };
}
