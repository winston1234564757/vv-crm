import { labelOf, repairStatusPublic } from "@/lib/domain-labels";

export type TrackLookupTarget =
  | { kind: "empty" }
  | { kind: "phone"; phoneLast9: string }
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

/**
 * Класифікує введений користувачем рядок у `/track` або `/track/[token]`:
 * - телефон (мінімум 9 цифр, без літер) -> останні 9 цифр для пошуку
 * - токен замовлення (`o...`)
 * - секретний публічний токен ремонту (`r...` або інший незгадуваний токен)
 */
export function parseTrackLookupQuery(rawInput: string): TrackLookupTarget {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { kind: "empty" };
  }

  const withoutHash = trimmed.startsWith("#") ? trimmed.slice(1).trim() : trimmed;
  if (!withoutHash) {
    return { kind: "empty" };
  }

  const isPhoneShape = /^\+?[\d\s\-()]+$/.test(withoutHash);
  const digits = withoutHash.replace(/\D/g, "");
  if (isPhoneShape && digits.length >= 9) {
    return {
      kind: "phone",
      phoneLast9: digits.slice(-9),
    };
  }

  if (withoutHash.startsWith("o")) {
    return { kind: "order_token", token: withoutHash };
  }

  return { kind: "repair_token", token: withoutHash };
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
