import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import {
  buildClientPassportPayload,
  checkAppVersion,
  enforceRateLimit,
  extractWarrantyToken,
  generateSessionToken,
  getClientIp,
  sha256Hex,
} from "@/lib/client-passport";

const activateSchema = z.object({
  warranty_token: z.string().trim().min(8).max(512),
  installation_id: z.string().trim().min(8).max(128),
});

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();
    const ip = getClientIp(request);
    const allowed = await enforceRateLimit(admin, `client_activate:${ip}`, 15, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато спроб активації. Спробуйте через хвилину." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = activateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Некоректний QR-код або код активації." },
        { status: 400 }
      );
    }

    const rawToken = extractWarrantyToken(parsed.data.warranty_token);
    const tokenHash = sha256Hex(rawToken);

    const { data: passport, error } = await admin
      .from("device_passports")
      .select("*")
      .eq("warranty_token_hash", tokenHash)
      .maybeSingle();

    if (error || !passport) {
      return NextResponse.json(
        { error: "Гарантійний паспорт не знайдено. Перевірте QR-код з чека." },
        { status: 404 }
      );
    }

    if (passport.status === "revoked") {
      return NextResponse.json(
        {
          error:
            passport.revoked_reason ??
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
      .select("*")
      .single();

    if (updateError || !updated) {
      return NextResponse.json(
        { error: parseError(updateError ?? new Error("Update failed")) },
        { status: 500 }
      );
    }

    const versionInfo = checkAppVersion(request);
    const payload = await buildClientPassportPayload(admin, updated, versionInfo);

    return NextResponse.json({
      session_token: sessionToken,
      passport: payload,
    });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}
