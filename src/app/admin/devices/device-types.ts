import type { Database } from "@/types/database";
import type { StageRepairInput } from "@/lib/device-stage";
import { deviceCondition } from "@/lib/domain-labels";

type DbDeviceRow = Database["public"]["Tables"]["devices"]["Row"];

/**
 * `repair_parts_replaced` is `jsonb` in the database, so the generated type is
 * `Json`. The shape the app actually writes is narrowed here.
 */
export type DeviceRow = Omit<DbDeviceRow, "repair_parts_replaced"> & {
  repair_parts_replaced: { name: string; cost: number; origin: string }[] | null;
};

/** A device with its `repairs` rows resolved, ready for `deviceStage`. */
export interface DeviceWithRepairs extends DeviceRow {
  repairs: StageRepairInput[];
}

export type AgingBucket = "fresh" | "normal" | "stale";

export function totalCostOf(d: Pick<DeviceRow, "cost_price" | "repair_cost">) {
  return d.cost_price + (d.repair_cost || 0);
}

export function profitOf(d: Pick<DeviceRow, "price" | "cost_price" | "repair_cost">) {
  return d.price - totalCostOf(d);
}

/** Return on Invested Capital (ROI %): net profit divided by total cost. */
export function roiOf(d: Pick<DeviceRow, "price" | "cost_price" | "repair_cost">): number {
  const cost = totalCostOf(d);
  const profit = profitOf(d);
  if (cost <= 0) return profit > 0 ? 100 : 0;
  return Math.round((profit / cost) * 100);
}

/** Return on Sales (Margin %): net profit divided by retail price. */
export function rosOf(d: Pick<DeviceRow, "price" | "cost_price" | "repair_cost">): number {
  if (d.price <= 0) return 0;
  return Math.round((profitOf(d) / d.price) * 100);
}

/**
 * Days on shelf:
 * - For active devices: days since `created_at` until now.
 * - For sold/archived devices: days between `created_at` and `updated_at` (time-to-sell).
 */
export function daysOnShelf(
  d: Pick<DeviceRow, "created_at" | "updated_at" | "status">,
  nowMs: number = Date.now(),
): number {
  const createdMs = new Date(d.created_at).getTime();
  if (!Number.isFinite(createdMs)) return 0;
  const isClosed = d.status === "sold" || d.status === "returned" || d.status === "archived";
  const endMs = isClosed ? new Date(d.updated_at).getTime() : nowMs;
  const diffDays = Math.floor(Math.max(0, endMs - createdMs) / (1000 * 60 * 60 * 24));
  return diffDays;
}

export function agingBucketOf(days: number): AgingBucket {
  if (days <= 14) return "fresh";
  if (days < 45) return "normal";
  return "stale";
}

export function formatDeviceListingText(d: DeviceRow): string {
  const icon =
    d.type === "laptop" ? "💻" : d.type === "tablet" ? "📟" : d.type === "watch" ? "⌚" : "📱";
  const title = [d.brand, d.model, d.storage, d.color].filter(Boolean).join(" ");
  const condLabel = d.condition_grade
    ? deviceCondition[d.condition_grade]?.label ?? d.condition_grade
    : "Добрий";

  const specs: string[] = [];
  if (d.ram) specs.push(`ОЗП: ${d.ram}`);
  if (d.storage) specs.push(`Пам'ять: ${d.storage}`);
  if (d.battery_health) specs.push(`АКБ: ${d.battery_health}%`);
  if (d.cpu) specs.push(`Процесор: ${d.cpu}`);
  if (d.gpu) specs.push(`Відео: ${d.gpu}`);
  if (d.screen_size) specs.push(`Екран: ${d.screen_size}`);

  const lines = [
    `${icon} ${title}`,
    `✅ Стан: ${condLabel}`,
    ...(specs.length > 0 ? [`⚙️ Характеристики: ${specs.join(" · ")}`] : []),
    ...(d.description ? [`📝 ${d.description}`] : []),
    ...(d.accessories_included ? [`📦 Комплект: ${d.accessories_included}`] : []),
    `💰 Ціна: ${d.price.toLocaleString("uk-UA")} ₴`,
    `🛡️ Перевірений у сервісі · Гарантія від магазину V&V`,
  ];
  return lines.join("\n");
}
