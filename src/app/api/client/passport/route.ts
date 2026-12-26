import { NextRequest, NextResponse } from "next/server";
import {
  authenticateClientSession,
  buildClientPassportPayload,
  checkAppVersion,
  enforceRateLimit,
  getClientIp,
  PRIVATE_NO_STORE_HEADERS,
} from "@/lib/client-passport";

export async function GET(request: NextRequest) {
  try {
    const { admin, passport, errorResponse } = await authenticateClientSession(request);
    if (errorResponse || !passport) {
      return errorResponse!;
    }

    const allowed = await enforceRateLimit(admin, `client_passport:${getClientIp(request)}`, 60, 60);
    if (!allowed) {
      return NextResponse.json(
        { error: "Забагато запитів. Спробуйте за хвилину." },
        { status: 429, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    await admin
      .from("device_passports")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", passport.id);

    const versionInfo = checkAppVersion(request);
    const payload = await buildClientPassportPayload(admin, passport, versionInfo);

    return NextResponse.json({ passport: payload }, { headers: PRIVATE_NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "Не вдалося завантажити паспорт." },
      { status: 500, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }
}
