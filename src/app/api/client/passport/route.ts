import { NextRequest, NextResponse } from "next/server";
import { parseError } from "@/lib/utils/errors";
import {
  authenticateClientSession,
  buildClientPassportPayload,
  checkAppVersion,
} from "@/lib/client-passport";

export async function GET(request: NextRequest) {
  try {
    const { admin, passport, errorResponse } = await authenticateClientSession(request);
    if (errorResponse || !passport) {
      return errorResponse!;
    }

    await admin
      .from("device_passports")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", passport.id);

    const versionInfo = checkAppVersion(request);
    const payload = await buildClientPassportPayload(admin, passport, versionInfo);

    return NextResponse.json({ passport: payload });
  } catch (err) {
    return NextResponse.json({ error: parseError(err) }, { status: 500 });
  }
}
