import { describe, expect, it } from "vitest";
import { computeCashlessNet, TERMINAL_FEE_RATE } from "../cashless-fee";

describe("computeCashlessNet", () => {
  it("deducts 1.3% rounded to nearest UAH for terminal", () => {
    expect(TERMINAL_FEE_RATE).toBe(0.013);
    expect(computeCashlessNet(1000, "terminal")).toEqual({
      gross: 1000,
      fee: 13,
      net: 987,
    });
    expect(computeCashlessNet(11869, "terminal")).toEqual({
      gross: 11869,
      fee: 154,
      net: 11715,
    });
  });

  it("charges 0% fee for direct card/IBAN transfer", () => {
    expect(computeCashlessNet(1000, "transfer")).toEqual({
      gross: 1000,
      fee: 0,
      net: 1000,
    });
  });
});
