/**
 * Клієнтські замовлення "під клієнта".
 *
 * `client_orders` навмисно не входить у згенерований `database.ts` (той файл
 * лишається як є — регенерація зламала б наявні `@ts-expect-error` на RPC).
 * Тому форму рядка тримаємо тут, а доступ до таблиці робимо через локальні
 * касти — той самий прагматичний підхід, що й для RPC у `actions/sales.ts`.
 */

export type OrderItemType = "device" | "accessory" | "part" | "service";

export type OrderStatus =
  | "new"
  | "confirmed"
  | "ordered"
  | "arrived"
  | "ready"
  | "shipped"
  | "at_pickup"
  | "completed"
  | "cancelled";

export type OrderSource = "admin" | "storefront";

export type OrderDeliveryMethod = "pickup" | "nova_poshta" | "berezivka";
export type CourierPayment = "courier_cash" | "manager_link";

export type PreferredMessenger = "telegram" | "viber" | "whatsapp" | "call";

/** Одна позиція замовлення (форма вводу — без id/order_id). */
export interface OrderItemInput {
  item_type: OrderItemType;
  item_name: string;
  item_url: string | null;
  unit_price: number;
  quantity: number;
}

/** Збережена позиція замовлення (`client_order_items`). */
export interface ClientOrderItem extends OrderItemInput {
  id: string;
  order_id: string;
  device_id: string | null;
  accessory_id: string | null;
  service_id: string | null;
}

export interface ClientOrder {
  shop_care_paid?: import("@/lib/care-request").RequestedCare[] | null;
  shop_care_requests?: import("@/lib/care-request").RequestedCare[] | null;
  shop_reservation?: "pickup" | "extended" | "delivery" | null;
  shop_hold_until?: string | null;
  shop_np_free?: boolean | null;
  shop_delivery_threshold?: number | null;
  shop_local_fee?: number | null;
  id: string;
  order_no: string;
  public_token: string;
  customer_id: string;
  /** Узгоджений ПІДСУМОК за все замовлення. */
  agreed_price: number;
  deposit: number;
  deadline: string | null;
  status: OrderStatus;
  source: OrderSource;
  delivery_method: OrderDeliveryMethod;
  delivery_address: string | null;
  payment_note: string | null;
  preferred_messenger: PreferredMessenger | null;
  messenger_contact: string | null;
  promo_code: string | null;
  partner_id: string | null;
  subtotal_amount: number;
  bundle_discount_amount: number;
  discount_amount: number;
  promo_applied_at_sale: boolean;
  /**
   * Чек, яким замовлення видали. `null` — товар ще не проданий, а аванс висить
   * зобов'язанням перед клієнтом. Заповнює його `process_pos_sale`; він же не
   * дає пробити за одним замовленням другий чек.
   */
  sale_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Рядок замовлення з клієнтом і позиціями (для списку/трекера). */
export interface ClientOrderWithCustomer extends ClientOrder {
  customers: { name: string; phone: string } | null;
  client_order_items: ClientOrderItem[];
}

/** Результат RPC `create_client_order`. */
export interface CreatedClientOrder {
  id: string;
  order_no: string;
  public_token: string;
}

/** Результат RPC `create_public_storefront_order`. */
export interface CreatedPublicOrder extends CreatedClientOrder {
  total: number;
  subtotal?: number;
  bundle_discount?: number;
  discount_amount?: number;
  partner_id?: string | null;
}
