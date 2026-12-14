import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

type AdminSupabase = SupabaseClient<Database>;

const CATEGORY_LABELS: Record<string, string> = {
  battery: "Батарея",
  screen: "Екран",
  touch: "Сенсор",
  audio: "Звук",
  camera: "Камера",
  connectivity: "Зв'язок",
  other: "Інше",
};

function normalizePhoneTail(phone: string | null | undefined): string {
  if (!phone) return "";
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

export async function findOrCreateCustomerByPhone(
  admin: AdminSupabase,
  opts: { name: string; phone: string | null | undefined },
): Promise<string | null> {
  const cleanPhone = opts.phone?.trim() || "";
  const tail = normalizePhoneTail(cleanPhone);

  if (tail.length >= 9) {
    const { data: existing } = await admin
      .from("customers")
      .select("id")
      .ilike("phone", `%${tail}`)
      .limit(1)
      .maybeSingle();

    if (existing?.id) return existing.id;
  }

  if (!cleanPhone && !opts.name.trim()) return null;

  const { data: created } = await admin
    .from("customers")
    .insert({
      name: opts.name.trim() || "Клієнт MobiMarket",
      phone: cleanPhone || "—",
    })
    .select("id")
    .single();

  return created?.id ?? null;
}

export async function createSiteRepairFromOrder(
  admin: AdminSupabase,
  opts: {
    orderId: string;
    orderNumber?: string | number | null;
    customerName: string;
    customerPhone: string;
    serviceNames: string[];
    notes?: string | null;
    messenger?: string | null;
    messengerContact?: string | null;
    estimatedPrice?: number;
  },
): Promise<void> {
  if (opts.serviceNames.length === 0) return;

  const { data: existing } = await admin
    .from("repairs")
    .select("id")
    .eq("client_order_id", opts.orderId)
    .limit(1)
    .maybeSingle();

  if (existing?.id) return;

  const customerId = await findOrCreateCustomerByPhone(admin, {
    name: opts.customerName,
    phone: opts.customerPhone,
  });

  const cleanNotes = opts.notes?.trim() || "";
  const deviceMatch = cleanNotes.match(/Пристрій:\s*([^\n|]+)/i);
  const deviceName = deviceMatch?.[1]?.trim() || "Пристрій із сайту";

  const orderTag = opts.orderNumber ? `#${opts.orderNumber}` : opts.orderId.slice(0, 8);
  const messengerLine = opts.messenger
    ? `Зв'язок: ${opts.messenger}${opts.messengerContact ? ` (${opts.messengerContact})` : ""}`
    : null;

  const noteParts = [
    `Запис на ремонт із сайту (замовлення ${orderTag})`,
    messengerLine,
    cleanNotes || null,
  ].filter(Boolean);

  await admin.from("repairs").insert({
    customer_id: customerId,
    device_name: deviceName,
    issue: opts.serviceNames.join(", "),
    notes: noteParts.join("\n"),
    price: Math.max(0, Math.round(opts.estimatedPrice ?? 0)),
    source: "site_booking",
    status: "received",
    is_warranty: false,
    client_order_id: opts.orderId,
  });
}

export async function createCareRepairFromRequest(
  admin: AdminSupabase,
  opts: {
    requestId: string;
    saleId: string | null;
    repairId?: string | null;
    deviceSnapshot: unknown;
    category: string;
    description: string;
    customerName?: string | null;
    contactPhone?: string | null;
    selfCheckSummary?: Record<string, unknown> | null;
    isWarranty?: boolean;
  },
): Promise<void> {
  const { data: existing } = await admin
    .from("repairs")
    .select("id")
    .eq("passport_request_id", opts.requestId)
    .limit(1)
    .maybeSingle();

  if (existing?.id) return;

  let customerId: string | null = null;
  if (opts.saleId) {
    const { data: sale } = await admin
      .from("sales")
      .select("customer_id")
      .eq("id", opts.saleId)
      .maybeSingle();
    if (sale?.customer_id) {
      customerId = sale.customer_id;
    }
  } else if (opts.repairId) {
    const { data: origRepair } = await admin
      .from("repairs")
      .select("customer_id")
      .eq("id", opts.repairId)
      .maybeSingle();
    if (origRepair?.customer_id) {
      customerId = origRepair.customer_id;
    }
  }

  if (!customerId && opts.contactPhone) {
    customerId = await findOrCreateCustomerByPhone(admin, {
      name: opts.customerName?.trim() || "Клієнт MobiMarket Care",
      phone: opts.contactPhone,
    });
    if (customerId && opts.saleId) {
      await admin
        .from("sales")
        .update({ customer_id: customerId })
        .eq("id", opts.saleId)
        .is("customer_id", null);
    }
  }

  const snap =
    typeof opts.deviceSnapshot === "object" && opts.deviceSnapshot !== null
      ? (opts.deviceSnapshot as Record<string, unknown>)
      : {};

  const deviceName =
    [snap.brand, snap.model].filter(Boolean).join(" ").trim() || "Пристрій MobiMarket";
  const deviceImei = snap.imei ? String(snap.imei) : null;

  const categoryLabel = CATEGORY_LABELS[opts.category] ?? "Інше";
  const selfCheckNotes =
    opts.selfCheckSummary && typeof opts.selfCheckSummary.notes === "string"
      ? opts.selfCheckSummary.notes
      : null;

  const isWarranty = opts.isWarranty ?? true;
  const noteParts = [
    isWarranty
      ? "Звернення з додатку MobiMarket Care (гарантія)"
      : "Звернення з додатку MobiMarket Care (постгарантійне)",
    opts.contactPhone ? `Контактний телефон: ${opts.contactPhone}` : null,
    selfCheckNotes ? `Самоперевірка: ${selfCheckNotes}` : null,
  ].filter(Boolean);

  const { error: insertError } = await admin.from("repairs").insert({
    customer_id: customerId,
    device_name: deviceName,
    device_imei: deviceImei,
    issue: `[${categoryLabel}] ${opts.description}`,
    notes: noteParts.join("\n"),
    price: 0,
    source: "care_app",
    status: "received",
    is_warranty: isWarranty,
    passport_request_id: opts.requestId,
    warranty_for_repair_id: opts.repairId ?? null,
  });

  if (insertError) {
    throw insertError;
  }
}
