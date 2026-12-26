import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { enforceRateLimit, getClientIp, resolveRepairForCare } from "@/lib/client-passport";
import { getCareRepairPath } from "@/lib/repair-tracking";

const lookupSchema = z.object({
  repair_number: z.string().trim().min(1).max(512),
  phone_last4: z.string().trim().max(16).optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const admin = createAdminClient();
    const ip = getClientIp(request);
    const allowed = await enforceRateLimit(admin, `client_repair_lookup:${ip}`, 20, 60, true);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато спроб. Спробуйте за хвилину." },
        { status: 429 }
      );
    }

    const parsed = lookupSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Введіть номер ремонту (наприклад, 0146)." },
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

    return NextResponse.json({
      ok: true,
      public_token: resolved.repair.public_token,
      path: getCareRepairPath(resolved.repair.public_token),
    });
  } catch {
    return NextResponse.json({ error: "Перевірка тимчасово недоступна." }, { status: 500 });
  }
}
