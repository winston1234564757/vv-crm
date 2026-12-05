import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { enforceRateLimit, getClientIp } from "@/lib/client-passport";
import { parseError } from "@/lib/utils/errors";

const autoBindSchema = z.object({
  brand: z.string().trim().min(1).max(64),
  model: z.string().trim().min(1).max(100),
  installation_id: z.string().trim().min(8).max(128),
  device_id: z.string().uuid().optional(),
  imei: z.string().trim().max(32).optional().nullable(),
});

function matchesPhone(
  deviceBrand: string | null,
  deviceModel: string | null,
  phoneBrand: string,
  phoneModel: string
): boolean {
  const b = (deviceBrand ?? "").toLowerCase();
  const m = (deviceModel ?? "").toLowerCase();
  const tb = phoneBrand.toLowerCase();
  const tm = phoneModel.toLowerCase();
  const tokens = tm.split(/[\s\-_]+/).filter((t) => t.length >= 2);

  const brandOk = !tb || !b || b.includes(tb) || tb.includes(b);
  const modelOk =
    m.includes(tm) || tm.includes(m) || tokens.some((tok) => m.includes(tok));
  return brandOk && modelOk;
}

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();
    const ip = getClientIp(request);
    const allowed = await enforceRateLimit(admin, `client_autobind:${ip}`, 20, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато запитів. Спробуйте за хвилину." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = autoBindSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Некоректні дані пристрою." }, { status: 400 });
    }

    const { brand, model, installation_id, device_id, imei } = parsed.data;

    // 1. If user explicitly picked a device_id or scanned IMEI from the matching list
    if (device_id || (imei && imei.trim().length >= 8)) {
      let q = admin
        .from("devices")
        .select("id, brand, model, color, ram, storage, imei, price, warranty_months, status")
        .eq("status", "in_stock");

      if (device_id) {
        q = q.eq("id", device_id);
      } else if (imei) {
        q = q.eq("imei", imei.replace(/\s+/g, ""));
      }

      const { data: picked } = await q.limit(1).maybeSingle();
      if (!picked) {
        return NextResponse.json(
          { error: "Пристрій не знайдено на складі (in_stock)." },
          { status: 404 }
        );
      }

      if (!matchesPhone(picked.brand, picked.model, brand, model)) {
        return NextResponse.json(
          {
            error: `Цей пристрій (${picked.brand ?? ""} ${picked.model ?? ""}) не відповідає моделі вашого телефону (${brand} ${model}).`,
          },
          { status: 403 }
        );
      }

      await admin
        .from("devices")
        .update({ care_installation_id: installation_id })
        .eq("id", picked.id);

      return NextResponse.json({
        state: "in_stock",
        device: picked,
        devices: [picked],
      });
    }

    // 2. Auto-detect matching in_stock devices by brand + model
    const { data: inStock, error } = await admin
      .from("devices")
      .select("id, brand, model, color, ram, storage, imei, price, warranty_months, status")
      .eq("status", "in_stock")
      .order("updated_at", { ascending: false })
      .limit(100);

    if (error) {
      return NextResponse.json({ error: parseError(error) }, { status: 500 });
    }

    const matches = (inStock ?? []).filter((d) =>
      matchesPhone(d.brand, d.model, brand, model)
    );

    if (matches.length === 0) {
      return NextResponse.json({
        state: "not_found",
        device: null,
        devices: [],
      });
    }

    if (matches.length === 1) {
      const single = matches[0];
      await admin
        .from("devices")
        .update({ care_installation_id: installation_id })
        .eq("id", single.id);

      return NextResponse.json({
        state: "in_stock",
        device: single,
        devices: [single],
      });
    }

    return NextResponse.json({
      state: "multiple",
      device: null,
      devices: matches.slice(0, 20),
    });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}
