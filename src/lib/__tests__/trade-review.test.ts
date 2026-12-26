import { describe, expect, it } from "vitest";
import { tradeReviewSchema, tradeHistory, tradeBalance } from "../trade-review";

const id = "c66e1408-0a50-4bbf-88e2-d6b9b7ce4185";
const base = { id, version: 3 };
const offer = {
  ...base,
  action: "save",
  operation: "exchange",
  status: "reviewed",
  estimated_price: 9000,
  final_price: 8000,
  reason: "Подряпини",
  target_price: 12000,
  target_id: id,
  bonus: 500,
  manager_note: null,
};

describe("Trade review", () => {
  it("validates the target, bonus and amounts together", () => {
    expect(tradeReviewSchema.safeParse(offer).success).toBe(true);
    for (const change of [
      { operation: "buyout" },
      { target_price: null },
      { target_id: null },
      { bonus: -1 },
      { bonus: 1.5 },
      { final_price: 2147483648 },
      { version: undefined },
    ]) {
      expect(tradeReviewSchema.safeParse({ ...offer, ...change }).success).toBe(
        false,
      );
    }
  });
  it("does not send a fresh price as part of approval", () => {
    const command = { ...base, action: "approve", channel: "store" };
    expect(tradeReviewSchema.parse({ ...command, final_price: 1 })).toEqual(
      command,
    );
    expect(
      tradeReviewSchema.safeParse({ ...command, channel: "" }).success,
    ).toBe(false);
  });
  it("records a separate agreement only for a specific amount, draft and channel", () => {
    const command = {
      ...base,
      action: "difference",
      draft_id: id,
      agreed_amount: 500,
      agreement: "Умови узгоджено",
      channel: "store",
    };
    expect(tradeReviewSchema.safeParse(command).success).toBe(true);
    for (const change of [
      { agreement: " " },
      { channel: "" },
      { agreed_amount: 0 },
      { draft_id: null },
    ]) {
      expect(
        tradeReviewSchema.safeParse({ ...command, ...change }).success,
      ).toBe(false);
    }
  });
  it("requires confirmation and the actual draft for receipt or withdrawal", () => {
    const receive = {
      ...base,
      action: "receive",
      draft_id: id,
      category: "phone",
      brand: "Redmi",
      model: "Note 13",
      received: true,
    };
    expect(tradeReviewSchema.safeParse(receive).success).toBe(true);
    for (const change of [
      { received: false },
      { draft_id: null },
      { brand: "   " },
      { category: "tv" },
    ]) {
      expect(
        tradeReviewSchema.safeParse({ ...receive, ...change }).success,
      ).toBe(false);
    }
    expect(
      tradeReviewSchema.safeParse({
        ...base,
        action: "withdraw",
        draft_id: id,
        reason: " ",
      }).success,
    ).toBe(false);
  });
  it("keeps a signed result and reads old rows without invented amounts", () => {
    expect(tradeBalance(3500)).toContain("Доплата клієнта");
    expect(tradeBalance(-500)).toContain("на користь клієнта");
    expect(tradeBalance(0)).toBe("Обмін без доплати");
    expect(tradeHistory(null)).toEqual([]);
    const event = {
      ...offer,
      at: "2026-12-14T12:00:00Z",
      by: id,
      name: "QA",
      channel: null,
      estimate: 9000,
      prior_estimate: null,
      target_label: "Redmi",
      balance: 3500,
    };
    expect(tradeHistory([{}, event])).toMatchObject([
      { balance: 3500, prior_estimate: null },
    ]);
  });
});
