import { customerReservation } from "@/lib/shop-reservation";
import { describe, it, expect } from "vitest";
import {
  ORDER_TRACKING_FLOW,
  getOrderTrackingSteps,
  sanitizePublicOrderTracking,
  type RawPublicOrderRow,
} from "@/lib/data-tracker";
import { labelOf, orderStatusPublic } from "@/lib/domain-labels";
import type { OrderStatus } from "@/types/orders";

describe("orderStatusPublic", () => {
  it("exposes customer-friendly Ukrainian labels for every order status", () => {
    expect(labelOf(orderStatusPublic, "new").label).toBe(
      "Прийнято / Очікує підтвердження",
    );
    expect(labelOf(orderStatusPublic, "ordered").label).toBe(
      "Підтверджено / В роботі",
    );
    expect(labelOf(orderStatusPublic, "arrived").label).toBe(
      "Доставлено / На складі",
    );
    expect(labelOf(orderStatusPublic, "ready").label).toBe(
      "Готово до видачі / Відправки",
    );
    expect(labelOf(orderStatusPublic, "completed").label).toBe("Виконано");
    expect(labelOf(orderStatusPublic, "cancelled").label).toBe("Скасовано");
  });

  it("assigns distinct semantic tones to active, completed, and cancelled statuses", () => {
    expect(orderStatusPublic.new.tone).toBe("info");
    expect(orderStatusPublic.ordered.tone).toBe("accent");
    expect(orderStatusPublic.arrived.tone).toBe("warning");
    expect(orderStatusPublic.ready.tone).toBe("success");
    expect(orderStatusPublic.completed.tone).toBe("success");
    expect(orderStatusPublic.cancelled.tone).toBe("danger");
  });
});

describe("getOrderTrackingSteps", () => {
  it("always returns the 5-step order flow in workflow order with localized labels", () => {
    const steps = getOrderTrackingSteps("new");
    expect(steps.map((step) => step.status)).toEqual([...ORDER_TRACKING_FLOW]);
    for (const step of steps) {
      expect(step.label).toBe(orderStatusPublic[step.status].label);
    }
  });

  it("marks step 0 as current and remaining steps as upcoming for new orders", () => {
    const steps = getOrderTrackingSteps("new");
    expect(steps.map((s) => s.state)).toEqual([
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
  });

  it("advances done/current/upcoming states cleanly through ordered, arrived, and ready", () => {
    expect(getOrderTrackingSteps("ordered").map((s) => s.state)).toEqual([
      "done",
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(getOrderTrackingSteps("arrived").map((s) => s.state)).toEqual([
      "done",
      "done",
      "current",
      "upcoming",
      "upcoming",
    ]);
    expect(getOrderTrackingSteps("ready").map((s) => s.state)).toEqual([
      "done",
      "done",
      "done",
      "current",
      "upcoming",
    ]);
  });

  it("marks all 5 steps as done when the order is completed", () => {
    const steps = getOrderTrackingSteps("completed");
    expect(steps.every((s) => s.state === "done")).toBe(true);
  });

  it("marks all steps as cancelled when the order is cancelled", () => {
    const steps = getOrderTrackingSteps("cancelled");
    expect(steps.every((s) => s.state === "cancelled")).toBe(true);
  });

  it("handles all defined OrderStatus values without throwing", () => {
    const statuses: OrderStatus[] = [
      "new",
      "ordered",
      "arrived",
      "ready",
      "completed",
      "cancelled",
    ];
    for (const status of statuses) {
      const steps = getOrderTrackingSteps(status);
      expect(steps).toHaveLength(5);
    }
  });
});

describe("sanitizePublicOrderTracking", () => {
  it("strips any unexpected PII fields and preserves only safe public order info", () => {
    const rowWithPii = {
      id: "ord-123",
      order_no: "0042",
      public_token: "oSecretToken42",
      status: "ready" as const,
      agreed_price: 25900,
      delivery_method: "nova_poshta" as const,
      payment_note: "cod",
      preferred_messenger: "telegram" as const,
      created_at: "2026-11-15T12:00:00Z",
      client_order_items: [
        {
          id: "item-1",
          item_type: "device" as const,
          item_name: "iPhone 14 Pro 128GB",
          unit_price: 25900,
          quantity: 1,
        },
      ],
      // Simulated leaked PII properties that must NEVER survive projection:
      customers: { name: "Іван Петренко", phone: "+380991112233" },
      delivery_address: "м. Київ, Відділення №5",
      messenger_contact: "@ivan_secret",
      notes: "Внутрішня примітка менеджера",
    } as RawPublicOrderRow & Record<string, unknown>;

    const result = sanitizePublicOrderTracking(rowWithPii, [
      {
        id: "log-1",
        from_status: "new",
        to_status: "ready",
        notes: "Готово до відправки",
        created_at: "2026-11-15T13:00:00Z",
      },
    ]);

    expect(result).toEqual({
      order_no: "0042",
      public_token: "oSecretToken42",
      status: "ready",
      agreed_price: 25900,
      delivery_method: "nova_poshta",
      payment_note: "cod",
      preferred_messenger: "telegram",
      created_at: "2026-11-15T12:00:00Z",
      items: [
        {
          id: "item-1",
          item_type: "device",
          item_name: "iPhone 14 Pro 128GB",
          unit_price: 25900,
          quantity: 1,
        },
      ],
      status_log: [
        {
          id: "log-1",
          from_status: "new",
          to_status: "ready",
          notes: "Готово до відправки",
          created_at: "2026-11-15T13:00:00Z",
        },
      ],
    });

    const keys = Object.keys(result);
    expect(keys).not.toContain("id");
    expect(keys).not.toContain("customers");
    expect(keys).not.toContain("delivery_address");
    expect(keys).not.toContain("messenger_contact");
    expect(keys).not.toContain("notes");
  });
});

describe("Customer reservation summary", () => {
  const order = {
    status: "confirmed" as const,
    shop_reservation: "extended" as const,
    agreed_price: 5400,
    deposit: 1000,
    shop_hold_until: "2026-12-15T12:00:00Z",
  };
  it("credits a deposit once and shows the Kyiv deadline", () => {
    expect(customerReservation(order, 0)).toMatchObject({
      deposit: 1000,
      balance: 4400,
      message: expect.stringContaining("14:00"),
    });
  });
  it("does not promise a held device until confirmation and payment", () => {
    expect(
      customerReservation({ ...order, shop_hold_until: null, deposit: 0 }, 0)
        ?.message,
    ).toContain("внеску");
    expect(
      customerReservation({ ...order, shop_hold_until: null }, 0)?.message,
    ).toContain("підтвердження");
  });
  it("leaves the decision with staff after the deadline", () => {
    expect(
      customerReservation(order, Date.parse(order.shop_hold_until))?.message,
    ).toContain("Менеджер");
    for (const status of ["completed", "cancelled"] as const)
      expect(customerReservation({ ...order, status }, 0)).toBeNull();
  });
  it("does not expose free text in the payment field", () => {
    const row = {
      ...order,
      payment_note: "internal reference",
      order_no: "2",
      public_token: "oExample01234",
      id: "3",
      preferred_messenger: null,
      delivery_method: "pickup" as const,
      created_at: "2026-12-13",
      client_order_items: null,
    };
    expect(sanitizePublicOrderTracking(row, [])).toMatchObject({
      payment_note: null,
      deposit: 1000,
      shop_reservation: "extended",
    });
  });
});
