import {z} from "zod";
import {careSelection, type RequestedCare} from "./care-request";
import {parts, tiers} from "./care365";

export const approvedCare = z.array(careSelection.extend({
  revision:z.number().int().positive(),
  model:z.string().max(500),
})).min(1).max(40).refine(rows => new Set(rows.map(careKey)).size === rows.length);

export function careKey(item:RequestedCare) {
  return item.device_id + ":" + item.kind;
}

export function careAmount(rows?:readonly {price:number}[] | null) {
  return rows?.reduce((n,r)=>n+r.price,0) ?? 0;
}

type CareOrder = {
  status: string;
  sale_id?: string | null;
  agreed_price: number | null;
  shop_care_requests?: RequestedCare[] | null;
  shop_care_paid?: RequestedCare[] | null;
};

// Before sale the order stores goods + delivery. The till folds accepted Care into agreed_price once.
export function orderWithCare(order: CareOrder) {
  const pending = !order.sale_id && order.shop_care_paid == null &&
    order.status !== "completed" && order.status !== "cancelled";
  const care = careAmount(pending ? order.shop_care_requests : order.shop_care_paid);
  return { care, total: (Number(order.agreed_price) || 0) + (pending ? care : 0) };
}

export function careLine(r:RequestedCare) {
  return "Care 365+ · "+r.model+" · "+parts[r.kind]+" · "+tiers[r.tier];
}

export function careLines(rows?:RequestedCare[] | null) {
  return (rows ?? []).map(r=>({
    name:careLine(r), quantity:1, unit_price:r.price, total_price:r.price, item_type:"service" as const,
  }));
}

export function careEnd(day:string) {
  const end = new Date(day+"T00:00:00Z");
  end.setUTCDate(end.getUTCDate()+364);
  return end.toISOString().slice(0,10);
}
