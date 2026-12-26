import {describe, it, expect} from "vitest";
import {careCoverage, careUpgrade, publicCarePrices, type CareOffer} from "../care365";
import {careEstimate} from "../care365-pricing";

describe("Care 365+", () => {
  it("uses the exact repair reference and the correct work bracket", () => {
    expect(careEstimate("phone", "rn-13", "display", "optimal"))
      .toEqual({part:2500, work:1200, recommended:2740});
    expect(careEstimate("phone", "rn-13", "battery", "optimal"))
      .toEqual({part:660, work:700, recommended:800});
  });
  it("keeps battery tiers distinct", () => {
    expect(careEstimate("phone","rn-13","battery","standard")?.part).toBe(520);
    expect(careEstimate("phone","rn-13","battery","original")?.part).toBe(800);
  });
  it("never estimates from another category or a fallback", () => {
    expect(careEstimate("laptop","rn-13","display","optimal")).toBeNull();
    expect(careEstimate("phone","unknown","display","optimal")).toBeNull();
  });
  it("only exposes public fields on current approvals", () => {
    const row: CareOffer = {kind:"display",tier:"original",price:3400,active:true,current:true,
      revision:1,device_id:"device",model_label:"model",model_id:"id",changed_at:"time"};
    expect(publicCarePrices([row,{...row,current:false},{...row,active:false}]))
      .toEqual([{kind:"display",tier:"original",price:3400}]);
  });
  it("absorbs price increases within the agreed tier", () => {
    expect(careUpgrade("optimal","optimal",400,false)).toBe(0);
  });
  it("requires consent and a valid upgrade difference", () => {
    expect(careUpgrade("optimal","original",400,true)).toBe(400);
    expect(careUpgrade("optimal","original",400,false)).toBeNull();
    expect(careUpgrade("optimal","standard",400,true)).toBeNull();
    expect(careUpgrade("optimal","original",-1,true)).toBeNull();
  });
  it("starts at physical handover on the Kyiv calendar", () => {
    const date = new Date("2025-06-01T21:30Z");
    expect(careCoverage(date,new Date(date.getTime()-1)).valid).toBe(false);
    expect(careCoverage(date,date)).toEqual({start:"2025-06-02",lastDay:"2026-06-01",valid:true});
  });
  it("counts leap day and expires at midnight after day 365", () => {
    const date = new Date("2024-01-01T11:00Z");
    expect(careCoverage(date,new Date("2024-12-30T21:59:59Z")).valid).toBe(true);
    expect(careCoverage(date,new Date("2024-12-30T22:00Z")).valid).toBe(false);
  });
});
