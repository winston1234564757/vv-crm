import { orderStatus, type LabelSpec } from "@/lib/domain-labels";
import type {
  OrderDeliveryMethod,
  OrderItemType,
  OrderSource,
  OrderStatus,
} from "@/types/orders";

export type OrderWorkflowKind =
  | "berezivka"
  | "nova_poshta"
  | "pickup"
  | "service"
  | "custom_order";

export interface OrderStatusContext {
  status: OrderStatus;
  source?: OrderSource | null;
  delivery_method?: OrderDeliveryMethod | null;
  client_order_items?: ReadonlyArray<{ item_type: OrderItemType }> | null;
}

export interface OrderStatusOption {
  value: OrderStatus;
  label: string;
}

/**
 * Усі активні (нефінальні) статуси замовлень — спільний список для
 * `/admin/orders` та операційних карток дашборда.
 */
export const ACTIVE_ORDER_STATUSES: readonly OrderStatus[] = [
  "new",
  "confirmed",
  "ordered",
  "arrived",
  "ready",
  "shipped",
  "at_pickup",
] as const;

const WORKFLOW_OPTIONS: Record<OrderWorkflowKind, ReadonlyArray<OrderStatusOption>> = {
  berezivka: [
    {value:"new",label:"Нове"},
    {value:"confirmed",label:"Підтверджено"},
    {value:"ready",label:"Готове до доставки"},
    {value:"shipped",label:"У кур’єра"},
    {value:"completed",label:"Доставлено"},
    {value:"cancelled",label:"Скасовано"},
  ],
  nova_poshta: [
    { value: "new", label: "Нове" },
    { value: "confirmed", label: "Підтверджено / Збирається" },
    { value: "ready", label: "Готове до відправки" },
    { value: "shipped", label: "Відправлено (НП)" },
    { value: "at_pickup", label: "Прибуло у відділення НП" },
    { value: "completed", label: "Отримано / Виконано" },
    { value: "cancelled", label: "Скасовано" },
  ],
  pickup: [
    { value: "new", label: "Нове" },
    { value: "confirmed", label: "Підтверджено / Бронь" },
    { value: "ready", label: "Готове до видачі" },
    { value: "completed", label: "Видано" },
    { value: "cancelled", label: "Скасовано" },
  ],
  service: [
    { value: "new", label: "Нове звернення" },
    { value: "confirmed", label: "Підтверджено / В роботі" },
    { value: "ready", label: "Готово" },
    { value: "completed", label: "Виконано" },
    { value: "cancelled", label: "Скасовано" },
  ],
  custom_order: [
    { value: "new", label: "Нове" },
    { value: "confirmed", label: "Підтверджено" },
    { value: "ordered", label: "Замовлено у постачальника" },
    { value: "arrived", label: "Прибуло на склад" },
    { value: "ready", label: "Готове до видачі" },
    { value: "shipped", label: "Відправлено (НП)" },
    { value: "completed", label: "Видано" },
    { value: "cancelled", label: "Скасовано" },
  ],
};

/**
 * Визначає сценарій обробки замовлення/звернення для підбору релевантних статусів.
 */
export function resolveOrderWorkflowKind(
  context: Pick<
    OrderStatusContext,
    "source" | "delivery_method" | "client_order_items"
  >,
): OrderWorkflowKind {
  if (context.delivery_method === "berezivka") return "berezivka";
  if (context.delivery_method === "nova_poshta") {
    return "nova_poshta";
  }

  const items = context.client_order_items ?? [];
  const hasOnlyServiceItems =
    items.length > 0 && items.every((item) => item.item_type === "service");

  if (hasOnlyServiceItems) {
    return "service";
  }

  if (context.source === "storefront") {
    return "pickup";
  }

  return "custom_order";
}

/**
 * Повертає список опцій статусу для `<Select>` з урахуванням типу замовлення.
 * Якщо поточний статус не входить до типового списку (напр. історичне замовлення),
 * додає його, щоб у селекті не зникало вибране значення.
 */
export function getOrderStatusOptions(
  context: OrderStatusContext,
): OrderStatusOption[] {
  const kind = resolveOrderWorkflowKind(context);
  const baseOptions = [...WORKFLOW_OPTIONS[kind]];

  if (!baseOptions.some((opt) => opt.value === context.status)) {
    const fallbackSpec = orderStatus[context.status];
    baseOptions.unshift({
      value: context.status,
      label: fallbackSpec?.label ?? context.status,
    });
  }

  return baseOptions;
}

/**
 * Повертає контекстний підпис та тон статусу для бейджів (`StatusPill`)
 * у таблиці та картці деталей замовлення.
 */
export function getOrderStatusDisplay(context: OrderStatusContext): LabelSpec {
  const kind = resolveOrderWorkflowKind(context);
  const match = WORKFLOW_OPTIONS[kind].find(
    (opt) => opt.value === context.status,
  );
  const base = orderStatus[context.status] ?? {
    label: context.status,
    tone: "neutral" as const,
  };

  if (match) {
    return {
      label: match.label,
      tone: base.tone,
    };
  }

  return base;
}
