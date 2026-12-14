import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  CareAccessError,
  buildClientPassportPayload,
  checkAppVersion,
  enforceRateLimit,
  extractWarrantyToken,
  generateSessionToken,
  getClientIp,
  issueOrLoadRepairPassport,
  PRIVATE_NO_STORE_HEADERS,
  READY_REPAIR_STATUSES,
  resolveRepairForCare,
  sha256Hex,
} from "@/lib/client-passport";
import { parseCareRepairLink } from "@/lib/repair-tracking";

const activateSchema = z.object({
  warranty_token: z.string().trim().min(1).max(512),
  installation_id: z.string().trim().min(8).max(128),
  care_mode: z.enum(["sale", "repair"]).optional().default("sale"),
  phone_last4: z.string().trim().max(16).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();
    const ip = getClientIp(request);
    const allowed = await enforceRateLimit(admin, `client_activate:${ip}`, 15, 60, true);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато спроб активації. Спробуйте через хвилину." },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = activateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Некоректний QR-код або код активації." },
        { status: 400 }
      );
    }

    const rawToken = extractWarrantyToken(parsed.data.warranty_token);
    const cleanInput = rawToken.replace(/^[#№]+/, "").trim();
    const careMode = parsed.data.care_mode;

    if (careMode === "sale" && cleanInput.length < 8) {
      return NextResponse.json(
        { error: "Введіть коректний код із чека або відскануйте QR-код." },
        { status: 400 }
      );
    }

    if (careMode === "sale" && /^VV-CRM-SALE-/i.test(cleanInput)) {
      return NextResponse.json(
        { error: "Це службовий QR чека. Для активації відскануйте QR «Гарантійний паспорт Care»." },
        { status: 400 }
      );
    }

    const tokenHash = sha256Hex(rawToken);
    const { data: passport, error } = await admin
      .from("device_passports")
      .select("*")
      .eq("warranty_token_hash", tokenHash)
      .maybeSingle();

    if (error) throw error;
    if (passport) {
      if (passport.status === "revoked") {
        return NextResponse.json(
          {
            error:
              "Гарантійний талон анульовано (товар повернуто або обміняно).",
          },
          { status: 403 }
        );
      }

      const isSameDevice = passport.installation_id === parsed.data.installation_id;
      if (!isSameDevice && passport.activation_count >= passport.max_activations) {
        return NextResponse.json(
          {
            error:
              "Перевищено ліміт активацій цього чеку. Зверніться в підтримку MobiMarket.",
          },
          { status: 403 }
        );
      }

      const sessionToken = generateSessionToken();
      const sessionHash = sha256Hex(sessionToken);
      const nowIso = new Date().toISOString();

      const { data: updated, error: updateError } = await admin
        .from("device_passports")
        .update({
          client_session_hash: sessionHash,
          installation_id: parsed.data.installation_id,
          token_version: passport.token_version + 1,
          activation_count: isSameDevice
            ? Math.max(1, passport.activation_count)
            : passport.activation_count + 1,
          activated_at: passport.activated_at ?? nowIso,
          last_seen_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", passport.id)
        .eq("token_version", passport.token_version)
        .neq("status", "revoked")
        .select("*")
        .single();

      if (updateError || !updated) {
        return NextResponse.json(
          { error: "Не вдалося активувати паспорт. Перевірте актуальність QR-коду." },
          { status: 500 }
        );
      }

      const versionInfo = checkAppVersion(request);
      const payload = await buildClientPassportPayload(admin, updated, versionInfo);

      return NextResponse.json(
        {
          session_token: sessionToken,
          passport: payload,
        },
        { headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const isRepairLinkOrToken = parseCareRepairLink(parsed.data.warranty_token) !== null;
    if (careMode === "repair" || isRepairLinkOrToken) {
      const resolved = await resolveRepairForCare(admin, {
        rawInput: parsed.data.warranty_token,
        phoneLast4: parsed.data.phone_last4,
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

      if (!READY_REPAIR_STATUSES.has(resolved.repair.status)) {
        return NextResponse.json(
          { error: "Ремонт ще триває. Статус доступний за номером ремонту або QR квитанції." },
          { status: 409 }
        );
      }

      const { sessionToken, passport: repairPassport } =
        await issueOrLoadRepairPassport(
          admin,
          resolved.repair,
          parsed.data.installation_id
        );
      const versionInfo = checkAppVersion(request);
      const payload = await buildClientPassportPayload(
        admin,
        repairPassport,
        versionInfo
      );

      return NextResponse.json(
        {
          session_token: sessionToken,
          passport: payload,
        },
        { headers: PRIVATE_NO_STORE_HEADERS }
      );
    }


    return NextResponse.json(
      {
        error: "Гарантійний паспорт не знайдено. Перевірте QR-код із чека.",
      },
      { status: 404 }
    );
  } catch (err) {
    if (err instanceof CareAccessError) return NextResponse.json({ error: err.message }, { status: 403 });
    return NextResponse.json({ error: "Активація тимчасово недоступна." }, { status: 500 });
  }
}
