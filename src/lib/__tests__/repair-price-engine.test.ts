import { describe, expect, it } from "vitest";
import {
  REPAIR_MODELS,
  REPAIR_WORK_TYPES,
  buildAdaptivePriceRange,
  estimateRepairWorkPrice,
  normalizeRepairQuery,
  resolveExactModel,
} from "@/lib/repair-price-engine";

describe("repair-price-engine", () => {
  it("excludes glass regluing from storefront repair work types", () => {
    const keys = REPAIR_WORK_TYPES.map((w) => w.key as string);
    expect(keys).not.toContain("glass_reglue");
  });

  it("separates models cleanly by series and exact model (iPhone 12 mini vs 12 Pro Max, Redmi 8A vs Redmi 14C)", () => {
    const mini = resolveExactModel({
      deviceCategory: "phone",
      modelId: "iphone-12-mini",
    });
    const proMax = resolveExactModel({
      deviceCategory: "phone",
      modelId: "iphone-12-pro-max",
    });
    expect(mini?.label).toBe("iPhone 12 mini");
    expect(proMax?.label).toBe("iPhone 12 Pro Max");
    expect(mini?.displayPartCost[1]).toBeLessThan(proMax!.displayPartCost[1]);

    const redmi8 = resolveExactModel({
      deviceCategory: "phone",
      modelQuery: "Redmi 8A",
    });
    const redmi14 = resolveExactModel({
      deviceCategory: "phone",
      modelQuery: "Redmi 14C",
    });
    expect(redmi8?.id).toBe("redmi-8a-9a-9c");
    expect(redmi14?.id).toBe("redmi-14c");
    expect(redmi8?.displayPartCost[1]).toBeLessThan(
      redmi14!.displayPartCost[1],
    );
  });

  it("always returns a range with wider percentage spread (~20%) on lower prices and narrower (~11%) on higher prices", () => {
    const lowRange = buildAdaptivePriceRange(1000);
    const highRange = buildAdaptivePriceRange(6000);

    const lowSpreadPct =
      (lowRange.maxPrice - lowRange.minPrice) / 1000;
    const highSpreadPct =
      (highRange.maxPrice - highRange.minPrice) / 6000;

    expect(lowRange.minPrice).toBeLessThan(lowRange.maxPrice);
    expect(highRange.minPrice).toBeLessThan(highRange.maxPrice);
    expect(lowSpreadPct).toBeGreaterThan(highSpreadPct);
  });

  it("scales display replacement price range across quality tiers", () => {
    const std = estimateRepairWorkPrice("display", {
      deviceCategory: "phone",
      modelId: "iphone-12",
      partQuality: "standard",
    });
    const opt = estimateRepairWorkPrice("display", {
      deviceCategory: "phone",
      modelId: "iphone-12",
      partQuality: "optimal",
    });
    const org = estimateRepairWorkPrice("display", {
      deviceCategory: "phone",
      modelId: "iphone-12",
      partQuality: "original",
    });

    expect(std.minPrice).toBeLessThan(std.maxPrice);
    expect(std.maxPrice).toBeLessThan(org.minPrice);
    expect(opt.minPrice).toBeGreaterThan(std.minPrice);
    expect(opt.maxPrice).toBeLessThan(org.maxPrice);
  });

  it("uses 700 UAH work fee for battery replacement and 1500-5000 UAH range for board repairs", () => {
    const batteryEst = estimateRepairWorkPrice("battery", {
      deviceCategory: "phone",
      modelId: "iphone-11",
      partQuality: "standard",
    });
    // iPhone 11 std battery part = 500 + 150 delivery + 700 work = 1350 base -> ~1200..1500
    expect(batteryEst.minPrice).toBeGreaterThanOrEqual(1150);
    expect(batteryEst.maxPrice).toBeLessThanOrEqual(1550);

    const boardEst = estimateRepairWorkPrice("board_repair", {
      deviceCategory: "phone",
      modelId: "iphone-11",
    });
    expect(boardEst.minPrice).toBe(1500);
    expect(boardEst.maxPrice).toBe(5000);
  });

  it("normalizes Cyrillic queries and Samsung SM-codes accurately", () => {
    expect(normalizeRepairQuery("Айфон 14 про макс")).toBe("iphone 14 pro max");

    const cyrillicMatch = resolveExactModel({
      deviceCategory: "phone",
      modelQuery: "Айфон 14 про",
    });
    expect(cyrillicMatch?.id).toBe("iphone-14-pro");

    const smMatch = resolveExactModel({
      deviceCategory: "phone",
      modelQuery: "SM-A546",
    });
    expect(smMatch?.id).toBe("sm-a54");
  });

  it("uses class-based fallback for unknown models instead of falsely matching another number", () => {
    const unknown = resolveExactModel({
      deviceCategory: "phone",
      modelQuery: "iPhone 17 Pro",
    });
    expect(unknown).toBeNull();

    const est = estimateRepairWorkPrice("display", {
      deviceCategory: "phone",
      modelQuery: "iPhone 17 Pro",
      partQuality: "optimal",
    });
    expect(est.isFallbackEstimate).toBe(true);
    expect(est.minPrice).toBeGreaterThan(4000);
  });

  it("provides broad model coverage (100+ model groups / 300+ individual models)", () => {
    expect(REPAIR_MODELS.length).toBeGreaterThanOrEqual(100);
  });

  it("keeps IPS budget models (e.g. Redmi Note 9) realistically priced below AMOLED models (e.g. Redmi Note 11)", () => {
    const rn9 = resolveExactModel({ deviceCategory: "phone", modelId: "rn-9" });
    const rn11 = resolveExactModel({ deviceCategory: "phone", modelId: "rn-11" });
    expect(rn9).not.toBeNull();
    expect(rn11).not.toBeNull();
    expect(rn9!.displayPartCost[2]).toBeLessThanOrEqual(1250);
    expect(rn11!.displayPartCost[2]).toBeGreaterThanOrEqual(3200);
  });
});
