import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  authenticateClientSession,
  buildClientPassportPayload,
  checkAppVersion,
  enforceRateLimit,
  PRIVATE_NO_STORE_HEADERS,
  resolveRepairForCare,
} from "@/lib/client-passport";

const attachRepairSchema = z.object({
  repair_number: z.string().trim().min(1).max(512),
  phone_last4: z.string().trim().max(16).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const { admin, passport, errorResponse } = await authenticateClientSession(request);
    if (errorResponse || !passport) return errorResponse!;

    if (passport.status === "revoked") {
      return NextResponse.json({ error: "Паспорт анульовано." }, { status: 403 });
    }

    const allowed = await enforceRateLimit(admin, `client_attach_repair:${passport.id}`, 20, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато спроб. Спробуйте за хвилину." },
        { status: 429 }
      );
    }

    const parsed = attachRepairSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Відскануйте QR квитанції або введіть номер ремонту." },
        { status: 400 }
      );
    }

    const resolved = await resolveRepairForCare(admin, {
      rawInput: parsed.data.repair_number,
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
    const repair = resolved.repair;

    if (passport.repair_id !== repair.id) {
      const { error: linkError } = await admin
        .from("passport_repairs")
        .upsert(
          { passport_id: passport.id, repair_id: repair.id },
          { onConflict: "passport_id,repair_id", ignoreDuplicates: true }
        );
      if (linkError) throw linkError;
    }

    const payload = await buildClientPassportPayload(admin, passport, checkAppVersion(request));
    return NextResponse.json(
      { state: "attached", passport: payload },
      { headers: PRIVATE_NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json({ error: "Не вдалося додати ремонт." }, { status: 500 });
  }
}
