import { labelOf, repairStatusPublic } from "@/lib/domain-labels";

export type TrackLookupTarget =
  | { kind: "empty" }
  | { kind: "receipt"; token: string }
  | { kind: "order_token"; token: string }
  | { kind: "repair_token"; token: string };

/**
 * Повертає можливі варіанти номера квитанції (`tracking_token`) для пошуку,
 * наприклад `#146` -> `["146", "0146"]`, `0146` -> `["0146"]`.
 * Для нечислових або довгих токенів (типу `rv-...`) повертає порожній масив.
 */
export function getReceiptTrackingCandidates(rawToken: string): string[] {
  const trimmed = rawToken.trim();
  const clean = trimmed.startsWith("#") ? trimmed.slice(1).trim() : trimmed;
  if (!/^\d{1,6}$/.test(clean)) {
    return [];
  }

  const candidates = new Set<string>([clean]);
  if (clean.length < 4) {
    candidates.add(clean.padStart(4, "0"));
  }
  return Array.from(candidates);
}

export function isCareRepairToken(value: string): boolean {
  return /^r[A-Za-z0-9_-]{9,127}$/.test(value);
}

export function getCareRepairPath(token: string): string {
  return `/care/repair/${encodeURIComponent(token)}`;
}

export function parseCareRepairLink(value: string): string | null {
  const input = value.trim();
  if (isCareRepairToken(input)) return input;

  try {
    const url = new URL(input);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const token = parts.at(-1);
    const route = parts.slice(0, -1).join("/");
    if ((route === "care/repair" || route === "track") && token && isCareRepairToken(token)) {
      return token;
    }
  } catch {
    return null;
  }

  return null;
}

export type RepairStepKey =
  | "received"
  | "diagnostics"
  | "awaiting_parts"
  | "in_progress"
  | "ready"
  | "handed_over";

export type RepairStepState = "done" | "current" | "upcoming" | "cancelled";

export interface RepairTrackingStep {
  status: string;
  label: string;
  state: RepairStepState;
}

export const REPAIR_TRACKING_FLOW: readonly RepairStepKey[] = [
  "received",
  "diagnostics",
  "awaiting_parts",
  "in_progress",
  "ready",
  "handed_over",
] as const;

// Return only local identifiers, never a submitted URL or a phone number.
export function parseTrackLookupQuery(rawInput: string): TrackLookupTarget {
  let value = rawInput.trim().replace(/^[#№]\s*/, "");
  if (/^https?:\/\//i.test(value)) {
    try {
      const path = new URL(value).pathname;
      const match = /^\/(?:track|care\/repair)\/([^/]+)\/?$/.exec(path);
      if (!match || (path.startsWith("/care/") && !isCareRepairToken(match[1]))) return { kind: "empty" };
      value = match[1];
    } catch {
      return { kind: "empty" };
    }
  }
  if (/^\d{1,6}$/.test(value)) return { kind: "receipt", token: value };
  if (isCareRepairToken(value)) return { kind: "repair_token", token: value };
  if (/^o[A-Za-z0-9_-]{9,127}$/.test(value)) return { kind: "order_token", token: value };
  return { kind: "empty" };
}

export function maskRepairOwner(name: string): string {
  const initial = name.trim().match(/^\p{L}/u)?.[0];
  return initial ? initial + "•••" : "•••";
}

export function maskRepairSerial(serial: string): string {
  const clean = serial.replace(/[^a-z0-9]/gi, "");
  return clean.length > 4 ? "•••• " + clean.slice(-4) : "••••";
}

/**
 * Будує 6-крокову шкалу прогресу ремонту для публічної сторінки `/track/[token]`:
 * Прийнято → Діагностика → Чекає деталь → Ремонтуємо → Готовий до видачі → Отримано.
 */
export function getRepairTrackingSteps(status: string): RepairTrackingStep[] {
  if (status === "cancelled") {
    return REPAIR_TRACKING_FLOW.map((step) => ({
      status: step,
      label: labelOf(repairStatusPublic, step).label,
      state: "cancelled",
    }));
  }

  if (status === "handed_over" || status === "completed") {
    return REPAIR_TRACKING_FLOW.map((step) => ({
      status: step,
      label: labelOf(repairStatusPublic, step).label,
      state: "done",
    }));
  }

  const activeIndex = REPAIR_TRACKING_FLOW.includes(status as RepairStepKey)
    ? REPAIR_TRACKING_FLOW.indexOf(status as RepairStepKey)
    : -1;

  return REPAIR_TRACKING_FLOW.map((step, index) => {
    let state: RepairStepState;
    if (activeIndex === -1) {
      state = "upcoming";
    } else if (index < activeIndex) {
      state = "done";
    } else if (index === activeIndex) {
      state = "current";
    } else {
      state = "upcoming";
    }

    return {
      status: step,
      label: labelOf(repairStatusPublic, step).label,
      state,
    };
  });
}

/**
 * Очищає `repair_status_log.notes` для публічного трекінгу:
 * приховує внутрішні складські логи з вартістю деталей та технічні системні підписи,
 * залишаючи лише реальні повідомлення майстра для клієнта.
 */
export function sanitizePublicRepairLogNote(
  notes: string | null | undefined,
): string | null {
  const trimmed = notes?.trim();
  if (!trimmed) return null;

  if (
    /^Додано деталь зі складу:/i.test(trimmed) ||
    /^Списано деталь зі складу:/i.test(trimmed) ||
    /^Оновлення картки ремонту$/i.test(trimmed) ||
    /(?:^|\s)на суму\s+\d+[\s\d]*(?:грн|₴)/i.test(trimmed)
  ) {
    return null;
  }

  return trimmed;
}

/**
 * Гарантійний строк показується клієнту лише після фактичної видачі відремонтованого пристрою.
 */
export function shouldShowRepairWarranty(
  status: string,
  warrantyMonths: number | null | undefined,
): boolean {
  if (!warrantyMonths || warrantyMonths <= 0) return false;
  return status === "handed_over" || status === "completed";
}
