import { describe, expect, it } from "vitest";
import {
  getOrderTrackingSteps,
  sanitizePublicOrderTracking,
  type RawPublicOrderLogRow,
  type RawPublicOrderRow,
} from "@/lib/data-tracker";
import {
  getReceiptTrackingCandidates,
  getRepairTrackingSteps,
  parseTrackLookupQuery,
  sanitizePublicRepairLogNote,
  shouldShowRepairWarranty,
} from "@/lib/repair-tracking";

describe("repair-tracking logic", () => {
  describe("parseTrackLookupQuery", () => {
    it("returns empty for blank or hash-only strings", () => {
      expect(parseTrackLookupQuery("")).toEqual({ kind: "empty" });
      expect(parseTrackLookupQuery("   ")).toEqual({ kind: "empty" });
      expect(parseTrackLookupQuery("#")).toEqual({ kind: "empty" });
    });

    it.each(["+380991234567","099 123-45-67","(067) 555 44 33","o123","r...", "https://example.com/bad/r9f8a7b6c5d"])("rejects unsafe input %s", raw=>{
      expect(parseTrackLookupQuery(raw)).toEqual({kind:"empty"});
    });

    it("keeps only the local route token from QR links",()=>{
      expect(parseTrackLookupQuery("https://example.org/track/o7b12e8f9a1/?q=1")).toEqual({kind:"order_token",token:"o7b12e8f9a1"});
      expect(parseTrackLookupQuery("https://example.org/care/repair/r9f8a7b6c5d")).toEqual({kind:"repair_token",token:"r9f8a7b6c5d"});
    });

    it("does not misclassify short numbers or tokens with letters as phone", () => {
      expect(parseTrackLookupQuery("1234")).toEqual({
        kind: "receipt",
        token: "1234",
      });
      expect(parseTrackLookupQuery("#0042")).toEqual({
        kind: "receipt",
        token: "0042",
      });
      expect(parseTrackLookupQuery("r9f8a7b6c5d")).toEqual({
        kind: "repair_token",
        token: "r9f8a7b6c5d",
      });
    });

    it("detects storefront order tokens starting with 'o'", () => {
      expect(parseTrackLookupQuery("o7b12e8f9a1")).toEqual({
        kind: "order_token",
        token: "o7b12e8f9a1",
      });
    });
  });

  describe("getReceiptTrackingCandidates", () => {
    it("returns exact 4-digit receipt code for 0146 and #0146", () => {
      expect(getReceiptTrackingCandidates("0146")).toEqual(["0146"]);
      expect(getReceiptTrackingCandidates("#0146")).toEqual(["0146"]);
    });

    it("adds 4-digit zero-padded candidate for short numeric inputs like 146", () => {
      expect(getReceiptTrackingCandidates("146")).toEqual(["146", "0146"]);
      expect(getReceiptTrackingCandidates("#42")).toEqual(["42", "0042"]);
    });

    it("returns empty array for non-numeric or empty tokens", () => {
      expect(getReceiptTrackingCandidates("rv-ffs86L8Ei2")).toEqual([]);
      expect(getReceiptTrackingCandidates("")).toEqual([]);
    });
  });

  describe("getRepairTrackingSteps", () => {
    it("marks received as current and remaining steps as upcoming", () => {
      const steps = getRepairTrackingSteps("received");
      expect(steps).toHaveLength(6);
      expect(steps.map((s) => s.state)).toEqual([
        "current",
        "upcoming",
        "upcoming",
        "upcoming",
        "upcoming",
        "upcoming",
      ]);
      expect(steps[0].label).toBe("Прийнято");
      expect(steps[5].label).toBe("Отримано");
    });

    it("marks diagnostics as current after received is done", () => {
      const steps = getRepairTrackingSteps("diagnostics");
      expect(steps.map((s) => s.state)).toEqual([
        "done",
        "current",
        "upcoming",
        "upcoming",
        "upcoming",
        "upcoming",
      ]);
    });

    it("shows awaiting_parts as its own step with customer-friendly label", () => {
      const steps = getRepairTrackingSteps("awaiting_parts");
      expect(steps.map((s) => s.state)).toEqual([
        "done",
        "done",
        "current",
        "upcoming",
        "upcoming",
        "upcoming",
      ]);
      expect(steps[2].status).toBe("awaiting_parts");
      expect(steps[2].label).toBe("Чекає деталь");
    });

    it("marks ready as current with previous 4 steps done", () => {
      const steps = getRepairTrackingSteps("ready");
      expect(steps.map((s) => s.state)).toEqual([
        "done",
        "done",
        "done",
        "done",
        "current",
        "upcoming",
      ]);
      expect(steps[4].label).toBe("Готовий до видачі");
    });

    it("marks all 6 steps as done for handed_over and legacy completed", () => {
      const handedOver = getRepairTrackingSteps("handed_over");
      const legacyCompleted = getRepairTrackingSteps("completed");

      expect(handedOver.every((s) => s.state === "done")).toBe(true);
      expect(legacyCompleted.every((s) => s.state === "done")).toBe(true);
    });

    it("marks all steps as cancelled when repair is cancelled", () => {
      const steps = getRepairTrackingSteps("cancelled");
      expect(steps.every((s) => s.state === "cancelled")).toBe(true);
    });
  });

  describe("sanitizePublicRepairLogNote", () => {
    it("hides internal warehouse part-cost logs and generic card-update noise", () => {
      expect(
        sanitizePublicRepairLogNote("Додано деталь зі складу: A055 (1 шт) на суму 800 грн"),
      ).toBeNull();
      expect(
        sanitizePublicRepairLogNote("Списано деталь зі складу: АКБ iPhone 12 (1 шт)"),
      ).toBeNull();
      expect(sanitizePublicRepairLogNote("Оновлення картки ремонту")).toBeNull();
      expect(sanitizePublicRepairLogNote("Запчастина на суму 1200 грн")).toBeNull();
      expect(sanitizePublicRepairLogNote("   ")).toBeNull();
      expect(sanitizePublicRepairLogNote(null)).toBeNull();
    });

    it("preserves real customer-facing workshop comments", () => {
      expect(
        sanitizePublicRepairLogNote("Деталь затримується на 1 день, завтра завершимо"),
      ).toBe("Деталь затримується на 1 день, завтра завершимо");
    });
  });

  describe("shouldShowRepairWarranty", () => {
    it("shows warranty only when handed_over or completed and warrantyMonths > 0", () => {
      expect(shouldShowRepairWarranty("handed_over", 3)).toBe(true);
      expect(shouldShowRepairWarranty("completed", 6)).toBe(true);
      expect(shouldShowRepairWarranty("in_progress", 3)).toBe(false);
      expect(shouldShowRepairWarranty("ready", 3)).toBe(false);
      expect(shouldShowRepairWarranty("handed_over", 0)).toBe(false);
      expect(shouldShowRepairWarranty("handed_over", null)).toBe(false);
    });
  });

  describe("order tracking projection & steps", () => {
    it("computes order steps accurately", () => {
      expect(getOrderTrackingSteps("arrived").map((s) => s.state)).toEqual([
        "done",
        "done",
        "current",
        "upcoming",
        "upcoming",
      ]);
      expect(getOrderTrackingSteps("completed").every((s) => s.state === "done")).toBe(
        true,
      );
      expect(
        getOrderTrackingSteps("cancelled").every((s) => s.state === "cancelled"),
      ).toBe(true);
    });

    it("sanitizes public order projection without leaking PII fields", () => {
      const rawOrder: RawPublicOrderRow & { customer_phone?: string } = {
        id: "ord-1",
        order_no: "MM-0042",
        public_token: "o123456789",
        status: "new",
        agreed_price: 1600,
        delivery_method: "pickup",
        payment_note: "in_store",
        preferred_messenger: "telegram",
        created_at: "2026-11-23T12:00:00Z",
        customer_phone: "+380991234567",
        client_order_items: [
          {
            id: "item-1",
            item_type: "service",
            item_name: "Заміна акумулятора",
            unit_price: 1600,
            quantity: 1,
          },
        ],
      };

      const rawLogs: RawPublicOrderLogRow[] = [
        {
          id: "log-1",
          from_status: null,
          to_status: "new",
          notes: "Заявку прийнято",
          created_at: "2026-11-23T12:00:00Z",
        },
      ];

      const sanitized = sanitizePublicOrderTracking(rawOrder, rawLogs);
      expect(sanitized.order_no).toBe("MM-0042");
      expect(sanitized.items).toHaveLength(1);
      expect(sanitized.status_log).toHaveLength(1);
      expect("customer_phone" in sanitized).toBe(false);
    });
  });
});
