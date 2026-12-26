import { matchesAccessoryVariant, matchesShopQuery } from "../shop-query";
import { describe, it, expect } from "vitest";
import { publicPowerFields, wattageConflict, extractFullAccessorySpecs } from "../accessories-specs";
import { repairTiming } from "../repair-price-engine";

describe("public product facts", () => {
  it.each(["22.5W", "22,5 Вт", "22.5W+PD20W"])("withholds a disputed rating %s", label => {
    const row = { type: "powerbank", name: "Hoco J159 " + label + " 10000 mAh", power_watts: 22 };
    expect(wattageConflict(row)).toBe(22.5);
    const projected = publicPowerFields(row);
    expect(projected.name).toBe("Hoco J159 10000 mAh");
    expect(extractFullAccessorySpecs({ ...row, ...projected }).power_watts).toBeNull();
    expect(row.power_watts).toBe(22);
  });
  it.each([20, 22, 22.5])("retains matching ratings %s", watts => {
    const row = { name: "Proove " + watts + "W", power_watts: watts };
    expect(publicPowerFields(row)).toEqual(row);
  });
  it("keeps Bluetooth separate from wireless charging", () => {
    expect(extractFullAccessorySpecs({type: "headphones", name: "Навушники", connector_in: "Bluetooth (Бездротові)"}).connector_in).toBe("Bluetooth");
  });
  it("does not invent a powerbank rating", () => {
    expect(extractFullAccessorySpecs({ type: "powerbank", name: "Proove 10000mAh" }).power_watts).toBeNull();
  });
});

describe("calculator and booking agree", () => {
  it("separates partner and in-house time estimates", () => {
    expect(repairTiming(["board_repair"])).toEqual({duration: "1–3 дні", partner: true, needsPart: false});
    expect(repairTiming(["battery"])).toEqual({duration: "40–60 хв", partner: false, needsPart: true});
    expect(repairTiming(["battery", "board_repair"])).toEqual({duration: "Строк уточнить майстер", partner: true, needsPart: false});
  });
});

describe("model index search", () => {
  it("keeps model suffixes with the correct device", () => {
    expect(matchesShopQuery("redmi 9t", ["Redmi Note 9", "T", "Type-C"])).toBe(false);
    expect(matchesShopQuery("redmi 9t", ["Redmi 9 / Poco M3 / Redmi 9T"])).toBe(true);
    expect(matchesShopQuery("редмі 9", ["Redmi 9T"])).toBe(false);
    expect(matchesShopQuery("redmi note 9 4g", ["Redmi Note 9 5G"])).toBe(false);
  });
});

describe("variant-specific glass and cases", () => {
  it.each([
    ["Redmi Note 13", "Redmi Note 13 Pro", false],
    ["rn13pro", "Redmi Note 13 Pro+", false],
    ["Poco M3", "Poco M3 Pro", false],
    ["OnePlus 10R", "OnePlus 10 Pro", false],
    ["скло Samsung Galaxy S24", "Samsung S24 Ultra", false],
    ["самсунг а54", "Galaxy A54 5G", true],
    ["S24+", "Galaxy S24 Plus", true],
    ["Redmi Note 13 4G", "Redmi Note 13 5G / Redmi Note 12 4G", false],
    ["iPhone 13 Pro", "iPhone 13 / 13 Pro", true],
    ["редмі 9т", "Redmi 9T", true],
  ] as const)("checks %s against %s", (query, models, expected) => {
    expect(matchesAccessoryVariant(query, models)).toBe(expected);
  });
});
