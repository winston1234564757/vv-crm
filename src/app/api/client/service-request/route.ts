import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createCareRepairFromRequest } from "@/lib/repair-intake";
import { escHtml, sendTelegramMessage } from "@/lib/services/telegram";
import { createStaffNotification } from "@/lib/services/notifications";
import { parseError } from "@/lib/utils/errors";
import {
  authenticateClientSession,
  enforceRateLimit,
  PRIVATE_NO_STORE_HEADERS,
} from "@/lib/client-passport";
import type { Json } from "@/types/database";

const createRequestSchema = z.object({
  issue_category: z
    .enum(["battery", "screen", "touch", "audio", "camera", "connectivity", "other"])
    .default("other"),
  description: z.string().trim().min(5).max(1500),
  contact_name: z.string().trim().max(80).optional().nullable(),
  contact_phone: z.string().trim().max(32).optional().nullable(),
  self_check_summary: z.record(z.string(), z.unknown()).optional().nullable(),
});

const updateRequestSchema = z.object({
  description: z.string().trim().min(5).max(1500),
  contact_phone: z.string().trim().min(6).max(32).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const { admin, passport, errorResponse } = await authenticateClientSession(request);
    if (errorResponse || !passport) {
      return errorResponse!;
    }

    if (passport.status === "revoked") {
      return NextResponse.json(
        { error: "Неможливо створити заявку для анульованого паспорта." },
        { status: 403 }
      );
    }

    const allowed = await enforceRateLimit(admin, `client_svc:${passport.id}`, 5, 300);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато запитів. Спробуйте за кілька хвилин." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Будь ласка, опишіть проблему (від 5 символів)." },
        { status: 400 }
      );
    }

    // Check if the sale or original repair already has customer name & phone
    let saleCustomerName: string | null = null;
    let saleCustomerPhone: string | null = null;
    if (passport.sale_id) {
      const { data: saleRow } = await admin
        .from("sales")
        .select("customer_id, customers(name, phone)")
        .eq("id", passport.sale_id)
        .maybeSingle();

      const rawCust = saleRow?.customers;
      const cust = Array.isArray(rawCust) ? rawCust[0] : rawCust;
      if (cust) {
        const cName = cust.name?.trim() || null;
        const cPhone = cust.phone?.trim() || null;
        const cDigits = cPhone ? cPhone.replace(/\D/g, "") : "";
        saleCustomerName = cName && cName !== "—" ? cName : null;
        saleCustomerPhone = cDigits.length >= 9 ? cPhone : null;
      }
    } else if (passport.repair_id) {
      const { data: repairRow } = await admin
        .from("repairs")
        .select("customer_id, customers(name, phone)")
        .eq("id", passport.repair_id)
        .maybeSingle();

      const rawCust = repairRow?.customers;
      const cust = Array.isArray(rawCust) ? rawCust[0] : rawCust;
      if (cust) {
        const cName = cust.name?.trim() || null;
        const cPhone = cust.phone?.trim() || null;
        const cDigits = cPhone ? cPhone.replace(/\D/g, "") : "";
        saleCustomerName = cName && cName !== "—" ? cName : null;
        saleCustomerPhone = cDigits.length >= 9 ? cPhone : null;
      }
    }

    const suppliedPhone = parsed.data.contact_phone?.trim() || null;
    const suppliedDigits = suppliedPhone ? suppliedPhone.replace(/\D/g, "") : "";
    const effectivePhone =
      suppliedDigits.length >= 9 ? suppliedPhone : saleCustomerPhone;

    if (!effectivePhone) {
      return NextResponse.json(
        { error: "Вкажіть ваш контактний номер телефону для зв'язку." },
        { status: 400 }
      );
    }

    const effectiveName =
      parsed.data.contact_name?.trim() || saleCustomerName || "Клієнт MobiMarket Care";

    const { data: created, error } = await admin
      .from("passport_service_requests")
      .insert({
        passport_id: passport.id,
        device_id: passport.device_id,
        status: "open",
        issue_category: parsed.data.issue_category,
        description: parsed.data.description,
        contact_phone: effectivePhone,
        self_check_summary: (parsed.data.self_check_summary as Json) ?? null,
      })
      .select("id, status, issue_category, description, contact_phone, created_at, updated_at")
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "У вас вже є активна заявка. Ви можете доповнити або скасувати її." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: parseError(error) }, { status: 500 });
    }

    const isWarrantyActive =
      passport.status === "active" &&
      Date.now() <= new Date(passport.warranty_end).getTime();

    const snap =
      typeof passport.device_snapshot === "object" && passport.device_snapshot !== null
        ? (passport.device_snapshot as Record<string, unknown>)
        : {};
    const deviceLabel = [snap.brand, snap.model].filter(Boolean).join(" ") || "Пристрій";
    const imeiLabel = snap.imei ? String(snap.imei) : "—";

    await createStaffNotification({
      type: "care_request",
      title: `Звернення MobiMarket Care${isWarrantyActive ? "" : " (постгарантійне)"}`,
      body: `${effectiveName} • ${deviceLabel} — ${parsed.data.issue_category}`,
      href: "/admin/repairs",
      entityType: "passport_service_request",
      entityId: created.id,
      metadata: {
        customer_name: effectiveName,
        customer_phone: effectivePhone,
        device_label: deviceLabel,
        issue_category: parsed.data.issue_category,
      },
    });

    const staffChatId = process.env.TELEGRAM_STAFF_CHAT_ID;
    if (staffChatId) {
      const msg = [
        `<b>🛡️ Звернення з MobiMarket Care${isWarrantyActive ? "" : " (постгарантійне)"}</b>\n`,
        `<b>Клієнт:</b> ${escHtml(effectiveName)}`,
        `<b>Телефон:</b> ${escHtml(effectivePhone)}`,
        `<b>Пристрій:</b> ${escHtml(deviceLabel)}`,
        `<b>IMEI:</b> <code>${escHtml(imeiLabel)}</code>`,
        `<b>Категорія:</b> ${escHtml(parsed.data.issue_category)}`,
        `<b>Опис:</b> ${escHtml(parsed.data.description)}`,
      ].join("\n");

      try {
        await sendTelegramMessage(staffChatId, msg);
      } catch (tgErr) {
        console.error("Помилка відправки Telegram-сповіщення з Care App:", tgErr);
      }
    }

    try {
      await createCareRepairFromRequest(admin, {
        requestId: created.id,
        saleId: passport.sale_id,
        repairId: passport.repair_id,
        deviceSnapshot: passport.device_snapshot,
        category: parsed.data.issue_category,
        description: parsed.data.description,
        customerName: effectiveName,
        contactPhone: effectivePhone,
        selfCheckSummary: parsed.data.self_check_summary ?? null,
        isWarranty: isWarrantyActive,
      });
      revalidatePath("/admin/repairs");
    } catch (repairErr) {
      console.error("Помилка автостворення ремонту з Care App:", repairErr);
    }

    return NextResponse.json({ request: created }, { status: 201, headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { admin, passport, errorResponse } = await authenticateClientSession(request);
    if (errorResponse || !passport) {
      return errorResponse!;
    }

    const allowed = await enforceRateLimit(admin, `client_svc_patch:${passport.id}`, 15, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато запитів. Спробуйте за хвилину." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = updateRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Некоректний опис звернення (від 5 символів)." },
        { status: 400 }
      );
    }

    if (
      parsed.data.contact_phone &&
      parsed.data.contact_phone.replace(/\D/g, "").length < 9
    ) {
      return NextResponse.json(
        { error: "Вкажіть коректний номер телефону (мінімум 9 цифр)." },
        { status: 400 }
      );
    }

    const { data: updated, error } = await admin
      .from("passport_service_requests")
      .update({
        description: parsed.data.description,
        contact_phone: parsed.data.contact_phone ?? undefined,
        updated_at: new Date().toISOString(),
      })
      .eq("passport_id", passport.id)
      .in("status", ["open", "in_progress"])
      .select("id, status, issue_category, description, contact_phone, created_at, updated_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: parseError(error) }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json(
        { error: "Активної заявки не знайдено." },
        { status: 404 }
      );
    }

    await admin
      .from("repairs")
      .update({ issue: parsed.data.description })
      .eq("passport_request_id", updated.id)
      .eq("status", "received");
    revalidatePath("/admin/repairs");

    return NextResponse.json({ request: updated }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { admin, passport, errorResponse } = await authenticateClientSession(request);
    if (errorResponse || !passport) {
      return errorResponse!;
    }

    const allowed = await enforceRateLimit(admin, `client_svc_del:${passport.id}`, 10, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато запитів. Спробуйте за хвилину." },
        { status: 429 }
      );
    }

    const { data: activeReq, error: lookupError } = await admin
      .from("passport_service_requests")
      .select("id, status")
      .eq("passport_id", passport.id)
      .in("status", ["open", "in_progress"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (lookupError) {
      return NextResponse.json({ error: parseError(lookupError) }, { status: 500 });
    }
    if (!activeReq) {
      return NextResponse.json(
        { error: "Активної заявки для скасування не знайдено." },
        { status: 404 }
      );
    }
    if (activeReq.status === "in_progress") {
      return NextResponse.json(
        { error: "Заявку вже взято в роботу майстром. Для змін зв'яжіться з сервісним центром." },
        { status: 409 }
      );
    }

    const { data: cancelled, error } = await admin
      .from("passport_service_requests")
      .update({
        status: "cancelled",
        updated_at: new Date().toISOString(),
      })
      .eq("id", activeReq.id)
      .eq("status", "open")
      .select("id, status")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: parseError(error) }, { status: 500 });
    }
    if (!cancelled) {
      return NextResponse.json(
        { error: "Статус заявки вже оновився. Оновіть екран." },
        { status: 409 }
      );
    }

    await admin
      .from("repairs")
      .update({ status: "cancelled" })
      .eq("passport_request_id", cancelled.id)
      .eq("status", "received");
    revalidatePath("/admin/repairs");

    return NextResponse.json({ ok: true, id: cancelled.id }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}
