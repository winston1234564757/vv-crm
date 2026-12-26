import type { PublicShopDiagnosticReport } from "@/types/shop";

type Totals = Pick<PublicShopDiagnosticReport, "passed_count" | "failed_count" | "skipped_count" | "results">;

export function summarizeTests(report: Totals) {
  // Some completed Android reports include pending rows in skipped_count.
  // Count only rows that are not already covered by the reported totals.
  let pending = 0;
  let skipped = 0;
  for (const item of report.results) {
    if (item.status === "pending") pending++;
    if (item.status === "skipped") skipped++;
  }
  return {
    passed: report.passed_count,
    failed: report.failed_count,
    skipped: report.skipped_count,
    pending: Math.max(0, pending - Math.max(0, report.skipped_count - skipped)),
  };
}
