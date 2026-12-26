import { describe, expect, it } from "vitest";
import { getCareRepairPath, isCareRepairToken, parseCareRepairLink } from "@/lib/repair-tracking";

describe("Care repair links", () => {
  const token = "rTest-Report_12";

  it("opens existing repair links at the new Care path", () => {
    expect(parseCareRepairLink(`https://mobimarket-ua.vercel.app/track/${token}`)).toBe(token);
    expect(parseCareRepairLink(`https://mobimarket-ua.vercel.app${getCareRepairPath(token)}`)).toBe(token);
    expect(parseCareRepairLink(token)).toBe(token);
  });

  it("keeps public receipt numbers and order codes out of Care reports", () => {
    expect(isCareRepairToken("0146")).toBe(false);
    expect(parseCareRepairLink("https://mobimarket-ua.vercel.app/track/0146")).toBeNull();
    expect(parseCareRepairLink("oTest-Order1234")).toBeNull();
    expect(parseCareRepairLink(`https://mobimarket-ua.vercel.app/unrelated/${token}`)).toBeNull();
  });
});
