import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildClientPassportPayload,
  checkAppVersion,
  enforceRateLimit,
  getClientIp,
  CareAccessError,
  issueOrLoadRepairPassport,
  PRIVATE_NO_STORE_HEADERS,
  READY_REPAIR_STATUSES,
  resolveRepairForCare,
  verifiedStockBinding,
} from "@/lib/client-passport";

const autoBindSchema = z.object({
  installation_id: z.string().trim().min(8).max(128),
  care_mode: z.enum(["sale", "repair"]).optional().default("sale"),
  repair_number: z.string().trim().max(512).optional().nullable(),
  phone_last4: z.string().trim().max(16).optional().nullable(),
  imei: z.string().trim().max(32).optional().nullable(),
});

async function respondWithRepairMatch(
  request: NextRequest,
  admin: ReturnType<typeof createAdminClient>,
  repair: {
    id: string;
    tracking_token: string | null;
    public_token: string;
    device_name: string;
    device_imei: string | null;
    inventory_device_id: string | null;
    issue: string;
    status: string;
    price: number;
    warranty_months: number;
    completed_at: string | null;
    updated_at: string;
    created_at: string;
  },
  installationId: string
) {
  if (READY_REPAIR_STATUSES.has(repair.status)) {
    const { sessionToken, passport } = await issueOrLoadRepairPassport(
      admin,
      repair,
      installationId
    );
    const versionInfo = checkAppVersion(request);
    const payload = await buildClientPassportPayload(admin, passport, versionInfo);
    return NextResponse.json({
      state: "repair_ready",
      repair: {
        id: repair.id,
        tracking_token: repair.tracking_token,
        device_name: repair.device_name,
        device_imei: repair.device_imei,
        issue: repair.issue,
        status: repair.status,
        price: repair.price,
        warranty_months: repair.warranty_months,
      },
      session_token: sessionToken,
      passport: payload,
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  }

  const { error: clearErr } = await admin
    .from("repairs")
    .update({ care_installation_id: null })
    .eq("care_installation_id", installationId)
    .neq("id", repair.id);
  if (clearErr) throw clearErr;

  const { error } = await admin
    .from("repairs")
    .update({ care_installation_id: installationId })
    .eq("id", repair.id)
    .neq("status", "cancelled");
  if (error) throw error;

  return NextResponse.json({
    state: "repair_in_progress",
    repair: {
      id: repair.id,
      tracking_token: repair.tracking_token,
      device_name: repair.device_name,
      device_imei: repair.device_imei,
      issue: repair.issue,
      status: repair.status,
      price: repair.price,
      warranty_months: repair.warranty_months,
    },
    repairs: [],
  });
}

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();
    const ip = getClientIp(request);
    const allowed = await enforceRateLimit(admin, `client_autobind:${ip}`, 25, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато запитів. Спробуйте за хвилину." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = autoBindSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Некоректні дані пристрою." }, { status: 400 });
    }

    const { installation_id, care_mode, repair_number, phone_last4, imei } =
      parsed.data;

    // ───────────────────────────────────────────────────────────────────────────
    // MODE: REPAIR (Phones after or during service)
    // ───────────────────────────────────────────────────────────────────────────
    if (care_mode === "repair") {
      if (!repair_number?.trim()) return NextResponse.json({ state: "not_found" });

      const resolved = await resolveRepairForCare(admin, {
        rawInput: repair_number,
        phoneLast4: phone_last4,
      });
      if (!resolved.ok) {
        return NextResponse.json(
          {
            error: resolved.error,
            ...(resolved.needsPhoneLast4 ? { needs_phone_last4: true } : {}),
          },
          { status: resolved.status }
        );
      }
      return await respondWithRepairMatch(request, admin, resolved.repair, installation_id);
    }

    // ───────────────────────────────────────────────────────────────────────────
    const deviceImei = imei?.replace(/\s+/g, "") ?? "";
    if (!deviceImei) {
      return NextResponse.json({ state: "verification_required" });
    }
    if (!/^\d{15}$/.test(deviceImei)) {
      return NextResponse.json({ error: "Введіть 15 цифр IMEI з коробки." }, { status: 400 });
    }

    const { data: inventory, error: searchError } = await admin
      .from("devices")
      .select("id")
      .eq("type", "phone")
      .eq("status", "in_stock")
      .eq("imei", deviceImei)
      .limit(2);

    if (searchError) throw searchError;
    if (inventory.length !== 1) {
      return NextResponse.json({
        state: "verification_required",
        message: "Телефону з цим IMEI немає серед доступних на складі. Для покупки скористайтеся QR гарантії з чека.",
      });
    }

    const binding = verifiedStockBinding(installation_id);
    const { data: device, error: updateError } = await admin
      .from("devices")
      .update({ care_installation_id: binding })
      .eq("id", inventory[0].id)
      .eq("status", "in_stock")
      .eq("imei", deviceImei)
      .select("id, brand, model, color, ram, storage, imei, price, warranty_months, status")
      .maybeSingle();

    if (updateError) throw updateError;
    if (!device) {
      return NextResponse.json({
        state: "verification_required",
        message: "Статус телефона змінився. Для покупки скористайтеся QR гарантії з чека.",
      });
    }

    const { error: clearError } = await admin
      .from("devices")
      .update({ care_installation_id: null })
      .eq("care_installation_id", binding)
      .neq("id", device.id);
    if (clearError) throw clearError;

    return NextResponse.json({ state: "in_stock", device });
  } catch (err) {
    if (err instanceof CareAccessError) return NextResponse.json({ error: err.message }, { status: 403 });
    return NextResponse.json({ error: "Перевірка тимчасово недоступна." }, { status: 500 });
  }
}
