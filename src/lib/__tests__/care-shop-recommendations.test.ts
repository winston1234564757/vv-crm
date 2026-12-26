import { describe, expect, it } from "vitest";
import { buildMarketingOffers, type PhoneModuleNode } from "@/lib/repair-modules";

describe("Care shop recommendations", () => {
  const cases: { passportType: "sale" | "repair"; replacedNodes: PhoneModuleNode[] }[] = [
    { passportType: "sale", replacedNodes: [] },
    { passportType: "repair", replacedNodes: [] },
    { passportType: "repair", replacedNodes: ["display"] },
    { passportType: "repair", replacedNodes: ["battery"] },
    { passportType: "repair", replacedNodes: ["charging_port"] },
  ];

  it.each(cases)("leaves promotions to the storefront for %o", (context) => {
    const offer = buildMarketingOffers({ ...context, deviceTitle: "Pixel 8" });

    expect(offer).toMatchObject({ content_version: 2, promo_code: "", promo_badge: "" });
    expect(offer.subcopy).toContain("Pixel 8");
    expect(JSON.stringify(offer)).not.toMatch(/CARE10|MOBI5|\d%/);
    expect(offer.shop_url).toMatch(/\/shop\/accessories$/);
    expect(offer.items.map((item) => item.category)).toEqual(["phones", "trade-in"]);
  });

  it("focuses charging repairs on the connector and screen repairs on protection", () => {
    const forRepair = (node: PhoneModuleNode) => buildMarketingOffers({
      passportType: "repair",
      deviceTitle: "",
      replacedNodes: [node],
    });

    expect(forRepair("charging_port").subcopy).toContain("за роз’ємом");
    expect(forRepair("display").headline).toBe("Захистіть новий екран");
  });
});
