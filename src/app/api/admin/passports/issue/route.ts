import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import { generateWarrantyToken, sha256Hex } from "@/lib/client-passport";
import type { Json } from "@/types/database";

const issueSchema = z.object({
  sale_id: z.string().uuid(),
  reissue: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Необхідна авторизація" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = issueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Некоректний sale_id" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: sale, error: saleError } = await admin
      .from("sales")
      .select("id, status, warranty_start, warranty_end, created_at")
      .eq("id", parsed.data.sale_id)
      .single();

    if (saleError || !sale) {
      return NextResponse.json({ error: "Продаж не знайдено" }, { status: 404 });
    }

    if (["returned", "cancelled", "refunded"].includes(sale.status)) {
      return NextResponse.json(
        { error: "Неможливо випустити паспорт для поверненого продажу" },
        { status: 400 }
      );
    }

    const { data: saleItems } = await admin
      .from("sale_items")
      .select("id, item_id, item_type, unit_price, total_price")
      .eq("sale_id", sale.id)
      .eq("item_type", "device");

    if (!saleItems || saleItems.length === 0) {
      return NextResponse.json({ passports: [] });
    }

    const passports: Array<{
      passport_id: string;
      sale_item_id: string;
      device_label: string;
      imei: string | null;
      qr_data: string;
      already_activated: boolean;
    }> = [];

    for (const item of saleItems) {
      const { data: device } = await admin
        .from("devices")
        .select("id, brand, model, color, ram, storage, imei, serial_number, warranty_months")
        .eq("id", item.item_id)
        .maybeSingle();

      const deviceLabel =
        [device?.brand, device?.model].filter(Boolean).join(" ") || "Пристрій";

      const { data: existing } = await admin
        .from("device_passports")
        .select("id, activated_at")
        .eq("sale_item_id", item.id)
        .maybeSingle();

      if (existing && existing.activated_at && !parsed.data.reissue) {
        passports.push({
          passport_id: existing.id,
          sale_item_id: item.id,
          device_label: deviceLabel,
          imei: device?.imei ?? null,
          qr_data: "",
          already_activated: true,
        });
        continue;
      }

      const rawToken = generateWarrantyToken();
      const tokenHash = sha256Hex(rawToken);
      const warrantyStart = sale.warranty_start ?? sale.created_at;
      const defaultEnd = new Date(warrantyStart);
      defaultEnd.setMonth(defaultEnd.getMonth() + (device?.warranty_months ?? 12));
      const warrantyEnd = sale.warranty_end ?? defaultEnd.toISOString();

      let diagnosticId: string | null = null;
      if (device?.id) {
        const { data: diag } = await admin
          .from("device_diagnostics")
          .select("id")
          .eq("device_id", device.id)
          .in("overall_status", ["passed", "partial"])
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        diagnosticId = diag?.id ?? null;
      }

      const deviceSnapshot: Json = {
        brand: device?.brand ?? "",
        model: device?.model ?? "",
        color: device?.color ?? null,
        ram: device?.ram ?? null,
        storage: device?.storage ?? null,
        imei: device?.imei ?? null,
        serial_number: device?.serial_number ?? null,
      };

      if (existing) {
        const { data: updated, error: updErr } = await admin
          .from("device_passports")
          .update({
            warranty_token_hash: tokenHash,
            client_session_hash: null,
            installation_id: null,
            activated_at: null,
            activation_count: 0,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .select("id")
          .single();

        if (updErr || !updated) {
          return NextResponse.json(
            { error: parseError(updErr ?? new Error("Failed to reissue passport")) },
            { status: 500 }
          );
        }

        passports.push({
          passport_id: updated.id,
          sale_item_id: item.id,
          device_label: deviceLabel,
          imei: device?.imei ?? null,
          qr_data: `mmcare:${rawToken}`,
          already_activated: false,
        });
      } else {
        const { data: inserted, error: insErr } = await admin
          .from("device_passports")
          .insert({
            sale_id: sale.id,
            sale_item_id: item.id,
            device_id: device?.id ?? null,
            diagnostic_id: diagnosticId,
            warranty_token_hash: tokenHash,
            warranty_start: warrantyStart,
            warranty_end: warrantyEnd,
            purchase_price: item.unit_price,
            device_snapshot: deviceSnapshot,
            warranty_terms_snapshot:
              "Офіційна гарантія MobiMarket. Покриває заводські дефекти та несправності, виявлені при нормальній експлуатації, за винятком механічних пошкоджень і потрапляння вологи.",
          })
          .select("id")
          .single();

        if (insErr || !inserted) {
          return NextResponse.json(
            { error: parseError(insErr ?? new Error("Failed to create passport")) },
            { status: 500 }
          );
        }

        passports.push({
          passport_id: inserted.id,
          sale_item_id: item.id,
          device_label: deviceLabel,
          imei: device?.imei ?? null,
          qr_data: `mmcare:${rawToken}`,
          already_activated: false,
        });
      }
    }

    return NextResponse.json({ passports });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}
