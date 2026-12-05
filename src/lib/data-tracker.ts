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
  delivery_method: OrderDeliveryMethod;
  payment_note: string | null;
  preferred_messenger: PreferredMessenger | null;
  created_at: string;
  items: PublicOrderItem[];
  status_log: PublicOrderStatusLogEntry[];
}

export type OrderStepKey = "new" | "ordered" | "arrived" | "ready" | "completed";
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
  id: string;
  order_no: string;
  public_token: string;
  status: OrderStatus;
  agreed_price: number;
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
      eq(column: "public_token", value: string): {
        maybeSingle(): Promise<{
          data: RawPublicOrderRow | null;
          error: QueryErrorLike | null;
        }>;
      };
    };
  };
  from(table: "client_order_status_log"): {
    select(columns: string): {
      eq(column: "order_id", value: string): {
        eq(column: "is_customer_visible", value: boolean): {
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
  "id, order_no, public_token, status, agreed_price, delivery_method, payment_note, preferred_messenger, created_at, client_order_items(id, item_type, item_name, unit_price, quantity)" as const;

const PUBLIC_ORDER_LOG_SELECT =
  "id, from_status, to_status, notes, created_at" as const;

/**
 * Повертає кроки прогресу замовлення для публічної шкали статусів.
 * Чиста функція, узгоджена з `orderStatusPublic`.
 */
export function getOrderTrackingSteps(status: OrderStatus): OrderTrackingStep[] {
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

  const activeIndex = ORDER_TRACKING_FLOW.indexOf(status);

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

  return {
    order_no: orderRow.order_no,
    public_token: orderRow.public_token,
    status: orderRow.status,
    agreed_price: Number(orderRow.agreed_price) || 0,
    delivery_method: orderRow.delivery_method === "nova_poshta" ? "nova_poshta" : "pickup",
    payment_note: orderRow.payment_note ?? null,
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

  const { data: orderRow, error: orderError } = await adminClient
    .from("client_orders")
    .select(PUBLIC_ORDER_SELECT)
    .eq("public_token", token)
    .maybeSingle();

  if (orderError) {
    console.error("Error in getPublicOrderByToken (order):", orderError.message);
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
