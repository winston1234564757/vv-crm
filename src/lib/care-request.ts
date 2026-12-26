import { z } from "zod";
import { kindSchema, tierSchema, priceSchema } from "./care365";

export const careSelection = z.object({
  device_id: z.string().uuid(),
  kind: kindSchema,
  tier: tierSchema,
  price: priceSchema,
}).strict();

export type CareSelection = z.infer<typeof careSelection>;
export type RequestedCare = CareSelection & { revision: number; model: string };
export type CareItem = { item_id: string; item_type: string };

export const careSelections = z.array(careSelection).max(40).refine(
  rows => new Set(rows.map(r => r.device_id + ":" + r.kind)).size === rows.length,
);

export function readSelections(raw: string): CareSelection[] {
  try {
    const parsed = careSelections.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function careForItems(rows: CareSelection[], items: CareItem[]) {
  const devices = new Set(items.filter(i => i.item_type === "device").map(i => i.item_id));
  return rows.filter(r => devices.has(r.device_id));
}
