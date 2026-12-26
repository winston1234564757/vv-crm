import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRole } from "@/lib/utils/rbac";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import {
  addMonthsSafe,
  generateWarrantyToken,
  PRIVATE_NO_STORE_HEADERS,
  sha256Hex,
} from "@/lib/client-passport";
import { getSiteUrl } from "@/lib/site-url";
import type { Json } from "@/types/database";

function buildCareReceiptQrUrl(rawToken: string): string {
  return `${getSiteUrl().origin}/care?t=${rawToken}`;
}

const issueSchema = z.object({
  sale_id: z.string().uuid(),
  reissue: z.boolean().optional().default(false),
  sale_item_id: z.string().uuid().optional(),
}).refine((value) => !value.reissue || Boolean(value.sale_item_id));

export async function POST(request: NextRequest) {
  try {
    const access = await checkRole(["owner", "manager", "sales"]);
    if (!access.ok) {
      return NextResponse.json({ error: access.error }, { status: access.status });
    }

    const body = await request.json().catch(() => null);
    const parsed = issueSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Вкажіть продаж і позицію для повторної видачі QR." }, { status: 400 });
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

    if (parsed.data.reissue && sale.status !== "completed") {
      return NextResponse.json({ error: "Новий QR доступний після проведення продажу." }, { status: 409 });
    }

    const itemsQuery = admin
      .from("sale_items")
      .select("id, item_id, item_type, unit_price, total_price")
      .eq("sale_id", sale.id)
      .eq("item_type", "device");

    if (parsed.data.sale_item_id) itemsQuery.eq("id", parsed.data.sale_item_id);
    const { data: saleItems, error: itemsError } = await itemsQuery;
    if (itemsError) throw itemsError;
    if (parsed.data.sale_item_id && saleItems.length === 0) {
      return NextResponse.json({ error: "Телефон у цьому чеку не знайдено." }, { status: 404 });
    }

    const passports: Array<{
      passport_id: string;
      sale_item_id: string;
      device_label: string;
      imei: string | null;
      qr_data: string;
      already_activated: boolean;
      can_reissue: boolean;
    }> = [];

    for (const item of saleItems) {
      const { data: device } = await admin
        .from("devices")
        .select("id, brand, model, color, ram, storage, imei, serial_number, warranty_months")
        .eq("id", item.item_id)
        .maybeSingle();

      const deviceLabel =
        [device?.brand, device?.model].filter(Boolean).join(" ") || "Пристрій";

      const { data: existing, error: passportError } = await admin
        .from("device_passports")
        .select("id, activated_at, status, activation_count, max_activations, warranty_token_hash")
        .eq("sale_item_id", item.id)
        .maybeSingle();

      if (passportError) throw passportError;
      if (existing && (!parsed.data.reissue || existing.status === "revoked")) {
        passports.push({
          passport_id: existing.id,
          sale_item_id: item.id,
          device_label: deviceLabel,
          imei: device?.imei ?? null,
          qr_data: "",
          already_activated: Boolean(existing.activated_at),
          can_reissue: existing.status !== "revoked" && sale.status === "completed",
        });
        continue;
      }

      const rawToken = generateWarrantyToken();
      const tokenHash = sha256Hex(rawToken);
      if (existing) {
        const { data: updated, error: updErr } = await admin
          .from("device_passports")
          .update({
            warranty_token_hash: tokenHash,
            activation_count: Math.min(existing.activation_count, Math.max(0, existing.max_activations - 1)),
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id)
          .eq("warranty_token_hash", existing.warranty_token_hash)
          .neq("status", "revoked")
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
          qr_data: buildCareReceiptQrUrl(rawToken),
          already_activated: Boolean(existing.activated_at),
          can_reissue: true,
        });
        continue;
      }

      const warrantyStart = sale.warranty_start ?? sale.created_at;
      const defaultEnd = addMonthsSafe(new Date(warrantyStart), device?.warranty_months ?? 12);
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
        qr_data: buildCareReceiptQrUrl(rawToken),
        already_activated: false,
        can_reissue: sale.status === "completed",
      });
    }

    return NextResponse.json({ passports }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}
