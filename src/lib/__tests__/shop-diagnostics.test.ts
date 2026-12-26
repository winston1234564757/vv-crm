import { describe, expect, it } from "vitest";
import { summarizeTests } from "../shop-diagnostics";
import type { PublicShopDiagnosticTestItem } from "@/types/shop";

function rows(status: PublicShopDiagnosticTestItem["status"], count: number) {
  return Array.from({ length: count }, (_, i) => ({ id: String(i), status, name: "Test", category: "", details: null }));
}

describe("public Diag summary", () => {
  it("does not count pending rows again in a completed report", () => {
    expect(summarizeTests({ passed_count: 2, failed_count: 0, skipped_count: 11,
      results: [...rows("pending", 11), ...rows("passed", 2)] }))
      .toEqual({ passed: 2, failed: 0, skipped: 11, pending: 0 });
  });
  it("keeps genuine pending items separate from explicit skips and failures", () => {
    expect(summarizeTests({ passed_count: 0, failed_count: 1, skipped_count: 1,
      results: [...rows("pending", 2), ...rows("skipped", 1), ...rows("failed", 1)] }))
      .toEqual({ passed: 0, failed: 1, skipped: 1, pending: 2 });
  });
});
