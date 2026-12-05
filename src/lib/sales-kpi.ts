export function computeDeltaPct(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

export function computeMarginPct(profit: number, revenue: number): number {
  if (revenue <= 0) return 0;
  return Math.round((profit / revenue) * 1000) / 10;
}

export function computeSaleProfit(
  saleTotal: number,
  items: ReadonlyArray<{ quantity: number; unit_price: number; unit_cost?: number | null }>,
): { itemsGross: number; discountAmount: number; costTotal: number; profit: number } {
  let itemsGross = 0;
  let costTotal = 0;
  for (const it of items) {
    itemsGross += it.unit_price * it.quantity;
    costTotal += Number(it.unit_cost ?? 0) * it.quantity;
  }
  const discountAmount = itemsGross > saleTotal ? itemsGross - saleTotal : 0;
  return {
    itemsGross,
    discountAmount,
    costTotal,
    profit: saleTotal - costTotal,
  };
}

export function previousPeriodWindow(
  from: Date | null,
  to: Date | null,
): { prevFrom: Date; prevTo: Date } | null {
  if (!from || !to) return null;
  const spanMs = to.getTime() - from.getTime();
  if (spanMs <= 0) return null;
  const prevTo = new Date(from.getTime() - 1);
  const prevFrom = new Date(prevTo.getTime() - spanMs);
  return { prevFrom, prevTo };
}

export interface SalesCsvRow {
  date: string;
  kindLabel: string;
  customer: string;
  itemsSummary: string;
  paymentLabel: string;
  revenue: number;
  cost: number;
  profit: number;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? "");
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Формує CSV з UTF-8 BOM та роздільником `;`, щоб Excel одразу коректно відкривав кирилицю.
 */
export function buildSalesCsv(rows: SalesCsvRow[]): string {
  const header = ["Дата", "Тип", "Клієнт", "Позиції", "Оплата", "Сума (грн)", "Собівартість (грн)", "Прибуток (грн)"];
  const lines = [
    header.join(";"),
    ...rows.map((r) =>
      [
        r.date,
        r.kindLabel,
        r.customer,
        r.itemsSummary,
        r.paymentLabel,
        r.revenue,
        r.cost,
        r.profit,
      ]
        .map(escapeCsvCell)
        .join(";"),
    ),
  ];
  return `\uFEFF${lines.join("\r\n")}`;
}
