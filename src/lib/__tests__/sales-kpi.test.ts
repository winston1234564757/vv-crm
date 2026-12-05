import { describe, expect, it } from "vitest";
import {
  buildSalesCsv,
  computeDeltaPct,
  computeMarginPct,
  previousPeriodWindow,
} from "../sales-kpi";

describe("sales-kpi helpers", () => {
  it("computes delta percentage rounded to 1 decimal", () => {
    expect(computeDeltaPct(115, 100)).toBe(15);
    expect(computeDeltaPct(90, 100)).toBe(-10);
    expect(computeDeltaPct(100, 0)).toBeNull();
    expect(computeDeltaPct(100, null)).toBeNull();
  });

  it("computes margin percentage", () => {
    expect(computeMarginPct(250, 1000)).toBe(25);
    expect(computeMarginPct(0, 0)).toBe(0);
    expect(computeMarginPct(333, 1000)).toBe(33.3);
  });

  it("computes equal-length previous period window", () => {
    const from = new Date("2026-11-10T00:00:00.000Z");
    const to = new Date("2026-11-17T00:00:00.000Z");
    const prev = previousPeriodWindow(from, to);
    expect(prev).not.toBeNull();
    expect(prev!.prevTo.getTime()).toBe(from.getTime() - 1);
    expect(prev!.prevTo.getTime() - prev!.prevFrom.getTime()).toBe(to.getTime() - from.getTime());
    expect(previousPeriodWindow(null, to)).toBeNull();
  });

  it("builds UTF-8 BOM CSV with semicolon delimiter", () => {
    const csv = buildSalesCsv([
      {
        date: "21.11.2026 15:48",
        kindLabel: "Продаж",
        customer: 'Іван "Тест"',
        itemsSummary: "iPhone 15; Чохол",
        paymentLabel: "Термінал",
        revenue: 2800,
        cost: 2000,
        profit: 800,
      },
    ]);
    expect(csv.startsWith("\uFEFFДата;Тип;")).toBe(true);
    expect(csv).toContain('"Іван ""Тест"""');
    expect(csv).toContain('"iPhone 15; Чохол"');
    expect(csv).toContain("2800;2000;800");
  });
});
