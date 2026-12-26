import type { Database } from "@/types/database";
import { isTerminal } from "@/lib/repair-flow";
export type RepairFollowup = Omit<
  Database["public"]["Tables"]["repair_followups"]["Row"],
  "updated_by" | "updated_at" | "repair_id"
>;

export function kyivContactInput(iso: string | null | undefined) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(new Date(iso))
    .replace(" ", "T");
}

export function contactTime(iso: string) {
  return new Intl.DateTimeFormat("uk-UA", {
    timeZone: "Europe/Kyiv",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
}

export function repairUpdate(
  repair: { status: string; price: number; source?: string | null },
  row: RepairFollowup | null,
  now: number,
) {
  const active = !isTerminal(repair.status);
  const next = active ? row?.next_contact_at : null;
  const booked =
    repair.status === "received" &&
    repair.source === "site_booking" &&
    !row?.received_at;
  const confirmed =
    row?.approved_at &&
    row.approval_channel &&
    row.approved_price === repair.price &&
    repair.price > 0;
  return {
    booked,
    next,
    late: !!next && new Date(next).getTime() <= now,
    part: repair.status === "awaiting_parts" ? row?.waiting_part : null,
    agreement:
      repair.status === "cancelled"
        ? null
        : confirmed
          ? "Суму погоджено " +
            (row.approval_channel === "phone" ? "телефоном" : "у месенджері") +
            " · " +
            contactTime(row.approved_at!)
          : !active || !row
            ? null
            : repair.price > 0
              ? "Погодження суми ще не зафіксовано"
              : null,
  };
}
