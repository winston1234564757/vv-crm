import { describe, expect, it } from "vitest";
import { getOrderTrackingSteps } from "@/lib/data-tracker";
import {
  ACTIVE_ORDER_STATUSES,
  getOrderStatusDisplay,
  getOrderStatusOptions,
  resolveOrderWorkflowKind,
} from "@/lib/order-statuses";

describe("order-statuses helper", () => {
  it("names the local courier handover separately from carrier delivery",()=>{
    const order={source:"storefront" as const,delivery_method:"berezivka" as const,status:"shipped" as const};
    expect(getOrderStatusDisplay(order).label).toBe("У кур’єра");
    expect(getOrderStatusOptions(order).map(s=>s.value)).not.toContain("at_pickup");
  });
  it("resolves workflow kind for storefront Nova Poshta, pickup, service, and custom orders", () => {
    expect(
      resolveOrderWorkflowKind({
        source: "storefront",
        delivery_method: "nova_poshta",
        client_order_items: [{ item_type: "device" }],
      }),
    ).toBe("nova_poshta");

    expect(
      resolveOrderWorkflowKind({
        source: "storefront",
        delivery_method: "pickup",
        client_order_items: [{ item_type: "accessory" }],
      }),
    ).toBe("pickup");

    expect(
      resolveOrderWorkflowKind({
        source: "storefront",
        delivery_method: "pickup",
        client_order_items: [{ item_type: "service" }],
      }),
    ).toBe("service");

    expect(
      resolveOrderWorkflowKind({
        source: "admin",
        delivery_method: "pickup",
        client_order_items: [{ item_type: "device" }],
      }),
    ).toBe("custom_order");
  });

  it("returns tailored status options for Nova Poshta storefront orders", () => {
    const options = getOrderStatusOptions({
      status: "new",
      source: "storefront",
      delivery_method: "nova_poshta",
      client_order_items: [{ item_type: "device" }],
    });

    expect(options.map((o) => o.value)).toEqual([
      "new",
      "confirmed",
      "ready",
      "shipped",
      "at_pickup",
      "completed",
      "cancelled",
    ]);
    expect(options.find((o) => o.value === "shipped")?.label).toBe("Відправлено (НП)");
  });

  it("preserves legacy status in options if an order holds a status from another flow", () => {
    const options = getOrderStatusOptions({
      status: "ordered",
      source: "storefront",
      delivery_method: "nova_poshta",
    });

    expect(options[0].value).toBe("ordered");
  });

  it("returns context-aware display label and tone", () => {
    const display = getOrderStatusDisplay({
      status: "confirmed",
      source: "storefront",
      delivery_method: "pickup",
    });
    expect(display).toEqual({
      label: "Підтверджено / Бронь",
      tone: "accent",
    });
  });

  it("includes new active statuses in ACTIVE_ORDER_STATUSES", () => {
    expect(ACTIVE_ORDER_STATUSES).toContain("confirmed");
    expect(ACTIVE_ORDER_STATUSES).toContain("shipped");
    expect(ACTIVE_ORDER_STATUSES).toContain("at_pickup");
    expect(ACTIVE_ORDER_STATUSES).not.toContain("completed");
    expect(ACTIVE_ORDER_STATUSES).not.toContain("cancelled");
  });

  it("maps confirmed, shipped, and at_pickup smoothly in public tracking steps", () => {
    expect(getOrderTrackingSteps("confirmed").map((s) => s.state)).toEqual([
      "done",
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(getOrderTrackingSteps("shipped").map((s) => s.state)).toEqual([
      "done",
      "done",
      "done",
      "current",
      "upcoming",
    ]);
    expect(getOrderTrackingSteps("at_pickup").map((s) => s.state)).toEqual([
      "done",
      "done",
      "done",
      "current",
      "upcoming",
    ]);
  });
});
