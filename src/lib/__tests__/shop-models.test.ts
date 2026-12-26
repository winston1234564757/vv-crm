import { describe, expect, it } from "vitest";
import { compatibilityModels, matchesListedModel } from "../shop-models";

describe("exact accessory model identity", () => {
  it.each([
    ["Redmi Note 13", "Redmi Note 13 Pro"],
    ["Redmi Note 13 Pro", "Redmi Note 13 Pro+"],
    ["Redmi Note 13 4G", "Redmi Note 13 5G"],
    ["Samsung Galaxy S24", "Samsung S24 Ultra"],
    ["Samsung Galaxy S24", "Samsung Galaxy S24+"],
    ["iPhone 15 Pro", "iPhone 15 Pro Max"],
    ["Xiaomi 13", "Xiaomi 13 Lite"],
    ["Redmi 7", "Redmi 7A"],
    ["Samsung", "Samsung"],
    ["13", "13"],
  ])("rejects %s for %s in both directions", (a, b) => {
    expect(matchesListedModel(a,b)).toBe(false);
    expect(matchesListedModel(b,a)).toBe(false);
  });
  it("handles known manufacturer prefixes and explicit legacy lists", () => {
    expect(matchesListedModel("Samsung Galaxy S24+", "Galaxy S24 Plus")).toBe(true);
    expect(matchesListedModel("Xiaomi Redmi 14C", "Poco C75 / Redmi 14C")).toBe(true);
    expect(matchesListedModel("Apple iPhone 13 Pro", "iPhone 13 / 13 Pro")).toBe(true);
    expect(compatibilityModels("Redmi 14C\nPoco C75 / Redmi 14C")).toEqual(["Redmi 14C", "Poco C75"]);
  });
});
