export const dynamic = "force-dynamic";

import { createAdminClient } from "@/lib/supabase/admin";
import { availableAccessory, isHeld, readShopHolds } from "@/lib/shop-holds";
import { getCustomers } from "@/lib/data-customers";
import { getCashRegisters } from "@/lib/data-finance";
import { getDevices } from "@/lib/data-devices";
import { getAccessories } from "@/lib/data-accessories";
import { getServices } from "@/lib/data-services";
import { getParts } from "@/lib/data-parts";
import { getOrderForCheckout } from "@/lib/data-orders";
import { POSClient } from "./POSClient";
import type { CheckoutOrder } from "./order-prefill";
import type { CartItemType } from "./pos-cart-item";

export default async function POSPage({
  searchParams,
}: {
  /** `?order=<id>` — каса відкривається як видача клієнтського замовлення. */
  searchParams: Promise<{ order?: string }>;
}) {
  const { order: orderId } = await searchParams;

  const [customers, cashRegisters, devices, accessories, parts, services, order, holds] = await Promise.all([
    getCustomers(),
    getCashRegisters(),
    getDevices(),
    getAccessories(),
    getParts(),
    getServices(),
    orderId ? getOrderForCheckout(orderId) : Promise.resolve(null),
    readShopHolds(createAdminClient()),
  ]);

  /* Замовлення, за яким уже пробили чек, `getOrderForCheckout` не поверне —
     каса відкриється звичайною, а не з обіцянкою зарахувати аванс удруге. */
  const checkoutOrder: CheckoutOrder | null = order
    ? {
        id: order.id,
        care: order.shop_care_requests,
        order_no: order.order_no,
        customer_id: order.customer_id,
        customer_name: order.customers?.name ?? null,
        deposit: order.deposit ?? 0,
        partner_id: order.partner_id ?? null,
        promo_code: order.promo_code ?? null,
        bundle_discount_amount: order.bundle_discount_amount ?? 0,
        discount_amount: order.discount_amount ?? 0,
        agreed_price: order.agreed_price,
        courier: order.delivery_method === "berezivka" ? {
          fee: order.shop_local_fee ?? 0,
          payment: order.payment_note === "manager_link" ? "manager_link" : "courier_cash",
          address: order.delivery_address ?? "",
        } : undefined,
        items: (order.client_order_items ?? []).map((it) => ({
          item_id: it.item_type === "device" ? it.device_id : it.item_type === "accessory" ? it.accessory_id : it.service_id,
          item_type: it.item_type as CartItemType,
          item_name: it.item_name,
          unit_price: it.unit_price,
          quantity: it.quantity,
        })),
      }
    : null;

  // This checkout alone can consume its reserved units. The DB verifies them again on sale.
  const otherHolds = { ...holds };
  if (order?.shop_reservation) {
    for (const line of checkoutOrder?.items ?? []) {
      if (!line.item_id) continue;
      const key = line.item_type + ":" + line.item_id;
      otherHolds[key] = Math.max(0, (otherHolds[key] ?? 0) - line.quantity);
    }
  }
  return (
    <POSClient
      key={order?.id ?? "pos"}
      customers={customers}
      cashRegisters={cashRegisters}
      devices={devices.filter(device => !isHeld(device.id, otherHolds))}
      accessories={accessories.map(item => availableAccessory(item, otherHolds))}
      parts={parts}
      services={services}
      order={checkoutOrder}
    />
  );
}
