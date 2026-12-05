import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import {
  buildClientPassportPayload,
  checkAppVersion,
  generateSessionToken,
  generateWarrantyToken,
  sha256Hex,
} from "@/lib/client-passport";
import type { Json } from "@/types/database";

const statusSchema = z.object({
  installation_id: z.string().trim().min(8).max(128),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = statusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Некоректний installation_id" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { installation_id } = parsed.data;

    const { data: device } = await admin
      .from("devices")
      .select("id, brand, model, color, ram, storage, imei, serial_number, price, warranty_months, status")
      .eq("care_installation_id", installation_id)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!device) {
      return NextResponse.json({ state: "unbound" });
    }

    if (device.status === "in_stock") {
      return NextResponse.json({
        state: "in_stock",
        device,
      });
    }

    if (device.status !== "sold") {
      return NextResponse.json({
        state: "other",
        device_status: device.status,
      });
    }

    // Device was sold in CRM! Find its active sale and activate passport for this phone
    const { data: sItems } = await admin
      .from("sale_items")
      .select("id, sale_id, unit_price")
      .eq("item_id", device.id)
      .eq("item_type", "device");

    if (!sItems || sItems.length === 0) {
      return NextResponse.json({ state: "in_stock", device });
    }

    const { data: latestSale } = await admin
      .from("sales")
      .select("id, status, warranty_start, warranty_end, created_at")
      .in("id", sItems.map((s) => s.sale_id))
      .not("status", "in", '("returned","cancelled","refunded")')
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!latestSale) {
      return NextResponse.json({ state: "unbound" });
    }

    const matchedItem = sItems.find((s) => s.sale_id === latestSale.id)!;
    const sessionToken = generateSessionToken();
    const sessionHash = sha256Hex(sessionToken);
    const nowIso = new Date().toISOString();

    const { data: existingPassport } = await admin
      .from("device_passports")
      .select("*")
      .eq("sale_item_id", matchedItem.id)
      .maybeSingle();

    let finalPassport;
    if (existingPassport) {
      const { data: upd, error: updErr } = await admin
        .from("device_passports")
        .update({
          client_session_hash: sessionHash,
          installation_id,
          token_version: existingPassport.token_version + 1,
          activation_count: existingPassport.activation_count + 1,
          activated_at: existingPassport.activated_at ?? nowIso,
          last_seen_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", existingPassport.id)
        .select("*")
        .single();
      if (updErr || !upd) {
        return NextResponse.json({ error: parseError(updErr) }, { status: 500 });
      }
      finalPassport = upd;
    } else {
      const warrantyStart = latestSale.warranty_start ?? latestSale.created_at;
      const defaultEnd = new Date(warrantyStart);
      defaultEnd.setMonth(defaultEnd.getMonth() + (device.warranty_months ?? 12));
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
      if (insErr || !ins) {
        return NextResponse.json({ error: parseError(insErr) }, { status: 500 });
      }
      finalPassport = ins;
    }

    await admin
      .from("devices")
      .update({ care_installation_id: null })
      .eq("id", device.id);

    const versionInfo = checkAppVersion(request);
    const payload = await buildClientPassportPayload(admin, finalPassport, versionInfo);

    return NextResponse.json({
      state: "sold",
      session_token: sessionToken,
      passport: payload,
    });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}
