import {careAmount} from "./care-sale";
import type { SaleWithDetails } from "./data-sales";

type Snapshot = Pick<SaleWithDetails,"total_amount"|"shop_local_fee"|"shop_care_paid"|"status"|"delivery_needed"> & {
  items: Pick<SaleWithDetails["items"][number],"item_type"|"quantity"|"unit_price">[];
  payments: Pick<SaleWithDetails["payments"][number],"amount"|"is_prepaid"|"fee_amount">[];
};

const money = (value:number) => Number.isSafeInteger(value) && value >= 0;

/** Read-only. A prepaid split is a receipt reference, not another cash movement. */
export function reconcileSale(sale: Snapshot) {
  const fee = sale.shop_local_fee ?? 0;
  const care = careAmount(sale.shop_care_paid);
  const total = sale.total_amount;
  const payments = sale.payments;
  if(!money(total) || ![0,100].includes(fee) || !money(care) || fee+care>total ||
    payments.some(p=>!money(p.amount)||!money(p.fee_amount)||p.fee_amount>p.amount))
    return {error:"Перевірте суми чека, оплат і доставки."} as const;
  const prepaid = payments.reduce((sum,p)=>sum+(p.is_prepaid?p.amount:0),0);
  const received = payments.reduce((sum,p)=>sum+(p.is_prepaid?0:p.amount),0);
  const commission = payments.reduce((sum,p)=>sum+(p.is_prepaid?0:p.fee_amount),0);
  const balance = total - prepaid - received;
  const goodsOnly = sale.items.length>0 && sale.items.every(i=>
    (i.item_type==="device"||i.item_type==="accessory") && money(i.unit_price) && money(i.quantity) && i.quantity>0);
  const subtotal = sale.items.reduce((sum,i)=>sum+i.unit_price*i.quantity,0);
  const explain = sale.status !== "completed" ? "Продаж не активний."
    : !payments.length || balance !== 0 ? "Спершу звірте всі платежі."
    : !goodsOnly || subtotal < total-fee-care ? "Звірте товари та послуги окремо."
    : sale.delivery_needed && sale.shop_local_fee == null ? "Уточніть спосіб і тариф доставки за замовленням."
    : null;
  return {error:null, prepaid, received, commission, net:received-commission, balance,
    fee, care, exchange:explain ? null : total-fee-care, explain} as const;
}
