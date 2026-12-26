import { orderWithCare } from "./care-sale";
import type { RequestedCare } from "./care-request";
import { createAdminClient } from "@/lib/supabase/admin";
import { labelOf, orderStatusPublic } from "@/lib/domain-labels";
import type {
  OrderDeliveryMethod,
  OrderItemType,
  OrderStatus,
  PreferredMessenger,
} from "@/types/orders";

export interface PublicOrderItem {
  id: string;
  item_type: OrderItemType;
  item_name: string;
  unit_price: number;
  quantity: number;
}

export interface PublicOrderStatusLogEntry {
  id: string;
  from_status: string | null;
  to_status: string;
  notes: string | null;
  created_at: string;
}

/**
 * Публічна проєкція клієнтського замовлення для `/track/[token]`.
 * Не містить жодних персональних даних клієнта (телефону, імені, адреси
 * доставки, контакту в месенджері чи службових нотаток).
 */
export interface PublicOrderTracking {
  order_no: string;
  public_token: string;
  status: OrderStatus;
  agreed_price: number;
  care_total?: number;
  deposit?: number;
  shop_reservation?: "extended" | "pickup" | "delivery" | null;
  shop_hold_until?: string | null;
  shop_np_free?: boolean | null;
  shop_local_fee?: number | null;
  delivery_method: OrderDeliveryMethod;
  payment_note: string | null;
  preferred_messenger: PreferredMessenger | null;
  created_at: string;
  items: PublicOrderItem[];
  status_log: PublicOrderStatusLogEntry[];
}

export type OrderStepKey =
  "new" | "ordered" | "arrived" | "ready" | "completed";
export type OrderStepState = "done" | "current" | "upcoming" | "cancelled";

export interface OrderTrackingStep {
  status: OrderStepKey;
  label: string;
  state: OrderStepState;
}

export const ORDER_TRACKING_FLOW: readonly OrderStepKey[] = [
  "new",
  "ordered",
  "arrived",
  "ready",
  "completed",
] as const;

interface QueryErrorLike {
  message: string;
  code?: string;
}

interface RawOrderItemRow {
  id: string;
  item_type: OrderItemType;
  item_name: string;
  unit_price: number;
  quantity: number;
}

export interface RawPublicOrderRow {
  sale_id?: string | null;
  shop_care_requests?: RequestedCare[] | null;
  shop_care_paid?: RequestedCare[] | null;
  id: string;
  order_no: string;
  public_token: string;
  status: OrderStatus;
  agreed_price: number;
  deposit?: number;
  shop_reservation?: "extended" | "pickup" | "delivery" | null;
  shop_hold_until?: string | null;
  shop_np_free?: boolean | null;
  shop_local_fee?: number | null;
  delivery_method: OrderDeliveryMethod;
  payment_note: string | null;
  preferred_messenger: PreferredMessenger | null;
  created_at: string;
  client_order_items: RawOrderItemRow[] | null;
}

export interface RawPublicOrderLogRow {
  id: string;
  from_status: string | null;
  to_status: string;
  notes: string | null;
  created_at: string;
}

interface TrackerOrderQueryClient {
  from(table: "client_orders"): {
    select(columns: string): {
      eq(
        column: "public_token",
        value: string,
      ): {
        maybeSingle(): Promise<{
          data: RawPublicOrderRow | null;
          error: QueryErrorLike | null;
        }>;
      };
    };
  };
  from(table: "client_order_status_log"): {
    select(columns: string): {
      eq(
        column: "order_id",
        value: string,
      ): {
        eq(
          column: "is_customer_visible",
          value: boolean,
        ): {
          order(
            column: "created_at",
            options: { ascending: boolean },
          ): Promise<{
            data: RawPublicOrderLogRow[] | null;
            error: QueryErrorLike | null;
          }>;
        };
      };
    };
  };
}

const PUBLIC_ORDER_SELECT =
  "id, order_no, public_token, status, agreed_price, deposit, delivery_method, payment_note, preferred_messenger, created_at, client_order_items(id, item_type, item_name, unit_price, quantity)" as const;

const PUBLIC_ORDER_LOG_SELECT =
  "id, from_status, to_status, notes, created_at" as const;

/**
 * Повертає кроки прогресу замовлення для публічної шкали статусів.
 * Чиста функція, узгоджена з `orderStatusPublic`.
 */
export function getOrderTrackingSteps(
  status: OrderStatus,
): OrderTrackingStep[] {
  if (status === "cancelled") {
    return ORDER_TRACKING_FLOW.map((step) => ({
      status: step,
      label: labelOf(orderStatusPublic, step).label,
      state: "cancelled",
    }));
  }

  if (status === "completed") {
    return ORDER_TRACKING_FLOW.map((step) => ({
      status: step,
      label: labelOf(orderStatusPublic, step).label,
      state: "done",
    }));
  }

  const normalizedStepStatus: OrderStepKey | null =
    status === "confirmed"
      ? "ordered"
      : status === "shipped" || status === "at_pickup"
        ? "ready"
        : ORDER_TRACKING_FLOW.includes(status as OrderStepKey)
          ? (status as OrderStepKey)
          : null;

  const activeIndex = normalizedStepStatus
    ? ORDER_TRACKING_FLOW.indexOf(normalizedStepStatus)
    : -1;

  return ORDER_TRACKING_FLOW.map((step, index) => {
    let state: OrderStepState;
    if (activeIndex === -1) {
      state = "upcoming";
    } else if (index < activeIndex) {
      state = "done";
    } else if (index === activeIndex) {
      state = "current";
    } else {
      state = "upcoming";
    }

    return {
      status: step,
      label: labelOf(orderStatusPublic, step).label,
      state,
    };
  });
}

/**
 * Явно проєктує лише дозволені публічні поля замовлення без жодного spread,
 * щоб персональні дані клієнта не могли потрапити в публічний трекер.
 */
export function sanitizePublicOrderTracking(
  orderRow: RawPublicOrderRow,
  logRows: ReadonlyArray<RawPublicOrderLogRow>,
): PublicOrderTracking {
  const items: PublicOrderItem[] = Array.isArray(orderRow.client_order_items)
    ? orderRow.client_order_items.map((item) => ({
        id: item.id,
        item_type: item.item_type,
        item_name: item.item_name,
        unit_price: Number(item.unit_price) || 0,
        quantity: Number(item.quantity) || 1,
      }))
    : [];

  const statusLog: PublicOrderStatusLogEntry[] = logRows.map((entry) => ({
    id: entry.id,
    from_status: entry.from_status ?? null,
    to_status: entry.to_status,
    notes: entry.notes ?? null,
    created_at: entry.created_at,
  }));

  const { care, total } = orderWithCare(orderRow);
  return {
    order_no: orderRow.order_no,
    public_token: orderRow.public_token,
    status: orderRow.status,
    agreed_price: total,
    ...(care ? { care_total: care } : {}),
    delivery_method:
      orderRow.delivery_method === "berezivka"
        ? "berezivka"
        : orderRow.delivery_method === "nova_poshta"
          ? "nova_poshta"
          : "pickup",
    ...(orderRow.delivery_method === "berezivka" &&
    typeof orderRow.shop_local_fee === "number"
      ? { shop_local_fee: orderRow.shop_local_fee }
      : {}),
    payment_note: ["courier_cash", "manager_link", "cod", "in_store"].includes(
      orderRow.payment_note ?? "",
    )
      ? orderRow.payment_note
      : null,
    ...(orderRow.deposit && Number(orderRow.deposit) > 0
      ? { deposit: Number(orderRow.deposit) }
      : {}),
    ...(orderRow.delivery_method === "nova_poshta" &&
    typeof orderRow.shop_np_free === "boolean"
      ? { shop_np_free: orderRow.shop_np_free }
      : {}),
    ...(orderRow.shop_reservation
      ? {
          shop_reservation: orderRow.shop_reservation,
          shop_hold_until: orderRow.shop_hold_until ?? null,
        }
      : {}),
    preferred_messenger: orderRow.preferred_messenger ?? null,
    created_at: orderRow.created_at,
    items,
    status_log: statusLog,
  };
}

/**
 * Шукає замовлення за незгадуваним `public_token` (`o...`).
 * Послідовні номери `#0001` тут навмисно не підтримуються для захисту від перебору.
 */
export async function getPublicOrderByToken(
  rawToken: string,
): Promise<PublicOrderTracking | null> {
  const token = rawToken.trim();
  if (!token) return null;

  const adminClient = createAdminClient() as unknown as TrackerOrderQueryClient;

  const getOrder = (columns: string) =>
    adminClient
      .from("client_orders")
      .select(columns)
      .eq("public_token", token)
      .maybeSingle();

  const withHold = "shop_reservation, shop_hold_until, " + PUBLIC_ORDER_SELECT;
  const withDelivery = "shop_np_free, shop_local_fee, " + withHold;
  let result = await getOrder("sale_id, shop_care_requests, shop_care_paid, " + withDelivery);
  if (result.error?.code === "42703" || result.error?.code === "PGRST204") {
    result = await getOrder(withDelivery);
  }
  if (result.error?.code === "42703" || result.error?.code === "PGRST204") {
    result = await getOrder(withHold);
  }
  // Keep existing printed links usable while the hold migration is rolling out.
  if (result.error?.code === "42703" || result.error?.code === "PGRST204") {
    result = await getOrder(PUBLIC_ORDER_SELECT);
  }
  const { data: orderRow, error: orderError } = result;

  if (orderError) {
    console.error(
      "Error in getPublicOrderByToken (order):",
      orderError.message,
    );
    return null;
  }

  if (!orderRow) return null;

  const { data: logRows, error: logError } = await adminClient
    .from("client_order_status_log")
    .select(PUBLIC_ORDER_LOG_SELECT)
    .eq("order_id", orderRow.id)
    .eq("is_customer_visible", true)
    .order("created_at", { ascending: true });

  if (logError) {
    console.error("Error in getPublicOrderByToken (log):", logError.message);
  }

  return sanitizePublicOrderTracking(orderRow, logRows ?? []);
}
