import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

export type StaffNotificationType =
  | "shop_order"
  | "trade_in"
  | "shop_repair"
  | "care_request"
  | "new_repair"
  | "low_stock";

export interface CreateStaffNotificationParams {
  type: StaffNotificationType;
  title: string;
  body: string;
  href: string;
  entityType?: string | null;
  entityId?: string | null;
  metadata?: Record<string, Json>;
}

/**
 * Створює in-app сповіщення для персоналу CRM у таблиці `staff_notifications`.
 * Виконується best-effort: помилка запису логується, але не зриває основну бізнес-операцію
 * (оформлення замовлення, заявку на Trade-In чи ремонт).
 */
export async function createStaffNotification(
  params: CreateStaffNotificationParams
): Promise<void> {
  try {
    const admin = createAdminClient();
    const { error } = await admin.from("staff_notifications").insert({
      type: params.type,
      title: params.title,
      body: params.body,
      href: params.href,
      entity_type: params.entityType ?? null,
      entity_id: params.entityId ?? null,
      metadata: (params.metadata ?? {}) as Json,
    });

    if (error) {
      console.error("Помилка створення in-app сповіщення:", error.message);
    }
  } catch (err) {
    console.error("Несподівана помилка in-app сповіщення:", err);
  }
}
