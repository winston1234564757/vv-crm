import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  addMonthsSafe,
  buildClientPassportPayload,
  checkAppVersion,
  enforceRateLimit,
  generateSessionToken,
  generateWarrantyToken,
  getClientIp,
  CareAccessError,
  issueOrLoadRepairPassport,
  PRIVATE_NO_STORE_HEADERS,
  READY_REPAIR_STATUSES,
  sha256Hex,
  verifiedStockBinding,
} from "@/lib/client-passport";
import type { Json } from "@/types/database";

const statusSchema = z.object({
  installation_id: z.string().trim().min(8).max(128),
  care_mode: z.enum(["sale", "repair"]).optional(),
});

async function resolveBoundRepair(
  request: NextRequest,
  admin: ReturnType<typeof createAdminClient>,
  installationId: string
) {
  const { data: repair } = await admin
    .from("repairs")
    .select(
      "id, tracking_token, public_token, device_name, device_imei, inventory_device_id, issue, status, price, warranty_months, completed_at, updated_at, created_at"
    )
    .eq("care_installation_id", installationId)
    .neq("status", "cancelled")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!repair) {
    return null;
  }

  if (!READY_REPAIR_STATUSES.has(repair.status)) {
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
    });
  }

  const { sessionToken, passport } = await issueOrLoadRepairPassport(
    admin,
    repair,
    installationId
  );

  await admin
    .from("repairs")
    .update({ care_installation_id: null })
    .eq("id", repair.id)
    .eq("care_installation_id", installationId);

  const versionInfo = checkAppVersion(request);
  const payload = await buildClientPassportPayload(admin, passport, versionInfo);

  return NextResponse.json({
    state: "repair_ready",
    session_token: sessionToken,
    passport: payload,
  }, { headers: PRIVATE_NO_STORE_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();
    const ip = getClientIp(request);
    const allowed = await enforceRateLimit(admin, `client_device_status:${ip}`, 60, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато запитів. Спробуйте за хвилину." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Некоректний installation_id" }, { status: 400 });
    }

    const { installation_id, care_mode } = parsed.data;

    if (care_mode === "repair") {
      const repairResponse = await resolveBoundRepair(request, admin, installation_id);
      if (repairResponse) return repairResponse;
      return NextResponse.json({ state: "unbound" });
    }

    const binding = verifiedStockBinding(installation_id);
    const { data: devices, error: deviceError } = await admin
      .from("devices")
      .select("id, brand, model, color, ram, storage, imei, serial_number, price, warranty_months, status")
      .eq("care_installation_id", binding)
      .limit(2);

    if (deviceError) throw deviceError;
    if (devices.length !== 1) {
      if (!care_mode) {
        const repairResponse = await resolveBoundRepair(request, admin, installation_id);
        if (repairResponse) return repairResponse;
      }
      return NextResponse.json({ state: "verification_required" });
    }
    const [device] = devices;

    if (device.status === "in_stock") {
      return NextResponse.json({
        state: "in_stock",
        device,
      });
    }

    if (device.status !== "sold") {
      return NextResponse.json({
        state: "verification_required",
        message: "Поточний статус телефона не дозволяє автоматичну активацію. Для покупки скористайтеся QR гарантії з чека.",
      });
    }

    const missingSale = {
      state: "sale_not_found",
      message: "Телефон позначено як проданий. Підтверджений продаж для цього IMEI поки не знайдено.",
    };
    const { data: sItems, error: itemError } = await admin
      .from("sale_items")
      .select("id, sale_id, unit_price")
      .eq("item_id", device.id)
      .eq("item_type", "device");

    if (itemError) throw itemError;
    if (sItems.length === 0) return NextResponse.json(missingSale);

    const { data: latestSale, error: saleError } = await admin
      .from("sales")
      .select("id, status, warranty_start, warranty_end, created_at")
      .in("id", sItems.map((s) => s.sale_id))
      .eq("status", "completed")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (saleError) throw saleError;
    if (!latestSale) return NextResponse.json(missingSale);

    const matchedItem = sItems.find((s) => s.sale_id === latestSale.id)!;
    const sessionToken = generateSessionToken();
    const sessionHash = sha256Hex(sessionToken);
    const nowIso = new Date().toISOString();

    const { data: existingPassport, error: passportError } = await admin
      .from("device_passports")
      .select("*")
      .eq("sale_item_id", matchedItem.id)
      .maybeSingle();

    if (passportError) throw passportError;
    let finalPassport;
    if (existingPassport) {
      if (existingPassport.status === "revoked" ||
          (existingPassport.installation_id && existingPassport.installation_id !== installation_id)) {
        return NextResponse.json({
          state: "verification_required",
          message: "Відскануйте QR гарантії з чека, щоб підтвердити покупку.",
        });
      }

      const { data: upd, error: updErr } = await admin
        .from("device_passports")
        .update({
          client_session_hash: sessionHash,
          installation_id,
          token_version: existingPassport.token_version + 1,
          activation_count: Math.max(1, existingPassport.activation_count),
          activated_at: existingPassport.activated_at ?? nowIso,
          last_seen_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", existingPassport.id)
        .eq("token_version", existingPassport.token_version)
        .neq("status", "revoked")
        .select("*")
        .single();
      if (updErr || !upd) {
        return NextResponse.json({ error: "Не вдалося відкрити паспорт." }, { status: 500 });
      }
      finalPassport = upd;
    } else {
      const warrantyStart = latestSale.warranty_start ?? latestSale.created_at;
      const defaultEnd = addMonthsSafe(new Date(warrantyStart), device.warranty_months ?? 12);
      const warrantyEnd = latestSale.warranty_end ?? defaultEnd.toISOString();

      const { data: diag } = await admin
        .from("device_diagnostics")
        .select("id")
        .eq("device_id", device.id)
        .in("overall_status", ["passed", "partial"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const deviceSnapshot: Json = {
        brand: device.brand ?? "",
        model: device.model ?? "",
        color: device.color ?? null,
        ram: device.ram ?? null,
        storage: device.storage ?? null,
        imei: device.imei ?? null,
        serial_number: device.serial_number ?? null,
      };

      const { data: ins, error: insErr } = await admin
        .from("device_passports")
        .insert({
          sale_id: latestSale.id,
          sale_item_id: matchedItem.id,
          passport_type: "sale",
          device_id: device.id,
          diagnostic_id: diag?.id ?? null,
          warranty_token_hash: sha256Hex(generateWarrantyToken()),
          client_session_hash: sessionHash,
          installation_id,
          activation_count: 1,
          activated_at: nowIso,
          last_seen_at: nowIso,
          warranty_start: warrantyStart,
          warranty_end: warrantyEnd,
          purchase_price: matchedItem.unit_price,
          device_snapshot: deviceSnapshot,
          warranty_terms_snapshot:
            "Офіційна гарантія MobiMarket. Покриває заводські дефекти та несправності, виявлені при нормальній експлуатації, за винятком механічних пошкоджень і потрапляння вологи.",
        })
        .select("*")
        .single();
      if (insErr?.code === "23505") {
        const { data: raced } = await admin
          .from("device_passports")
          .select("*")
          .eq("sale_item_id", matchedItem.id)
          .maybeSingle();
        if (raced && raced.status !== "revoked" && (!raced.installation_id || raced.installation_id === installation_id)) {
          const { data: updRaced } = await admin
            .from("device_passports")
            .update({
              client_session_hash: sessionHash,
              installation_id,
              token_version: raced.token_version + 1,
              activation_count: Math.max(1, raced.activation_count),
              activated_at: raced.activated_at ?? nowIso,
              last_seen_at: nowIso,
              updated_at: nowIso,
            })
            .eq("id", raced.id)
            .eq("token_version", raced.token_version)
            .select("*")
            .maybeSingle();
          if (updRaced) {
            finalPassport = updRaced;
          }
        }
      }
      if (!finalPassport) {
        if (insErr || !ins) {
          return NextResponse.json({ error: "Не вдалося відкрити паспорт." }, { status: 500 });
        }
        finalPassport = ins;
      }
    }

    const versionInfo = checkAppVersion(request);
    const payload = await buildClientPassportPayload(admin, finalPassport, versionInfo);

    await admin
      .from("devices")
      .update({ care_installation_id: null })
      .eq("id", device.id)
      .eq("care_installation_id", binding);

    return NextResponse.json({
      state: "sold",
      session_token: sessionToken,
      passport: payload,
    }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    if (err instanceof CareAccessError) return NextResponse.json({ error: err.message }, { status: 403 });
    return NextResponse.json({ error: "Перевірка тимчасово недоступна." }, { status: 500 });
  }
}
