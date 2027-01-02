// System movements can only be corrected through their owning document.
export function canDeleteManualMovement(kind: string | null): boolean {
  return kind === "top_up" || kind === "convert";
}

// Exclude both sides of one-off purchases from the operational run rate.
export function isRegularExpense(amount: number, safeId: string | null, profitSafe: string | null): boolean {
  return Math.abs(amount) < 50_000 && (!profitSafe || safeId !== profitSafe);
}

export function requireReportData(...results: { data: unknown; error?: unknown }[]) {
  if (results.some(result => result.error || !Array.isArray(result.data))) {
    throw new Error("Фінансові дані неповні. Оновіть звіт пізніше.");
  }
}
