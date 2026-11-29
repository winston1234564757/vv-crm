import { createHash, randomBytes } from "crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database, Json } from "@/types/database";

type PassportRow = Database["public"]["Tables"]["device_passports"]["Row"];

export const MIN_CLIENT_APP_VERSION_CODE = Number(
  process.env.MIN_CLIENT_APP_VERSION_CODE ?? "1"
);

export const SUPPORT_INFO = {
  telegram_url: process.env.NEXT_PUBLIC_SUPPORT_TELEGRAM_URL ?? "https://t.me/mobimarket_ua",
  phone: process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? "+380930000000",
  working_hours: "Пн–Сб 10:00–19:00",
};

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function generateWarrantyToken(): string {
  return randomBytes(16).toString("base64url");
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function extractWarrantyToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (trimmed.startsWith("mmcare:")) {
    return trimmed.slice("mmcare:".length).trim();
  }
  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
      const url = new URL(trimmed);
      const param = url.searchParams.get("t");
      if (param) return param.trim();
      const segments = url.pathname.split("/").filter(Boolean);
      if (segments.length > 0) return segments[segments.length - 1].trim();
    }
  } catch {
    // Fallback to raw trimmed string
  }
  return trimmed;
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

export function checkAppVersion(request: NextRequest) {
  const raw = request.headers.get("x-app-version-code");
  const parsed = raw ? Number.parseInt(raw, 10) : 1;
  const appVersionCode = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
  return {
    appVersionCode,
    minSupportedVersionCode: MIN_CLIENT_APP_VERSION_CODE,
    updateRequired: appVersionCode < MIN_CLIENT_APP_VERSION_CODE,
  };
}

export async function enforceRateLimit(
  admin: ReturnType<typeof createAdminClient>,
  key: string,
  max: number,
  windowSeconds: number
): Promise<boolean> {
  const { data, error } = await admin.rpc("check_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("Rate limit RPC error:", error);
    return true;
  }
  return Boolean(data);
}

export async function authenticateClientSession(request: NextRequest): Promise<{
  admin: ReturnType<typeof createAdminClient>;
  passport: PassportRow | null;
  errorResponse: NextResponse | null;
}> {
  const admin = createAdminClient();
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token) {
    return {
      admin,
      passport: null,
      errorResponse: NextResponse.json(
        { error: "Необхідна активація гарантійного паспорта" },
        { status: 401 }
      ),
    };
  }

  const sessionHash = sha256Hex(token);
  const { data: passport, error } = await admin
    .from("device_passports")
    .select("*")
    .eq("client_session_hash", sessionHash)
    .maybeSingle();

  if (error || !passport) {
    return {
      admin,
      passport: null,
      errorResponse: NextResponse.json(
        { error: "Сесію не знайдено або її було відкликано. Пройдіть активацію повторно." },
        { status: 401 }
      ),
    };
  }

  return { admin, passport, errorResponse: null };
}

export async function buildClientPassportPayload(
  admin: ReturnType<typeof createAdminClient>,
  passport: PassportRow,
  versionInfo: ReturnType<typeof checkAppVersion>
) {
  const now = new Date();
  const start = new Date(passport.warranty_start);
  const end = new Date(passport.warranty_end);
  const msPerDay = 86_400_000;

  const daysTotal = Math.max(1, Math.ceil((end.getTime() - start.getTime()) / msPerDay));
  const daysRemaining = Math.max(0, Math.ceil((end.getTime() - now.getTime()) / msPerDay));

  let effectiveStatus: "active" | "revoked" | "expired" = "active";
  if (passport.status === "revoked") {
    effectiveStatus = "revoked";
  } else if (passport.status === "expired" || now.getTime() > end.getTime()) {
    effectiveStatus = "expired";
  }

  let diagnosticSummary: {
    id: string;
    checked_at: string;
    overall_status: string;
    passed_count: number;
    failed_count: number;
    skipped_count: number;
    categories: Array<{ id: string; name: string; category: string; status: string }>;
  } | null = null;

  if (passport.diagnostic_id) {
    const { data: diag } = await admin
      .from("device_diagnostics")
      .select("id, created_at, overall_status, passed_count, failed_count, skipped_count, results")
      .eq("id", passport.diagnostic_id)
      .maybeSingle();

    if (diag) {
      const rawResults = Array.isArray(diag.results) ? diag.results : [];
      const safeCategories = rawResults
        .filter(
          (item): item is { [key: string]: Json | undefined } =>
            typeof item === "object" && item !== null && !Array.isArray(item)
        )
        .map((item) => ({
          id: String(item.id ?? ""),
          name: String(item.name ?? ""),
          category: String(item.category ?? ""),
          status: String(item.status ?? "pending"),
        }))
        .filter((item) => item.id && item.name);

      diagnosticSummary = {
        id: diag.id,
        checked_at: diag.created_at,
        overall_status: diag.overall_status,
        passed_count: diag.passed_count,
        failed_count: diag.failed_count,
        skipped_count: diag.skipped_count,
        categories: safeCategories,
      };
    }
  }

  const snapshot =
    typeof passport.device_snapshot === "object" && passport.device_snapshot !== null
      ? (passport.device_snapshot as Record<string, unknown>)
      : {};

  let repairs: Array<{
    id: string;
    status: string;
    issue: string | null;
    created_at: string;
    updated_at: string;
  }> = [];

  const snapshotImei = snapshot.imei ? String(snapshot.imei) : null;
  if (passport.device_id) {
    const { data: repairRows } = await admin
      .from("repairs")
      .select("id, status, issue, created_at, updated_at")
      .eq("inventory_device_id", passport.device_id)
      .gte("created_at", passport.warranty_start)
      .order("created_at", { ascending: false })
      .limit(5);

    if (repairRows) {
      repairs = repairRows;
    }
  } else if (snapshotImei) {
    const { data: repairRows } = await admin
      .from("repairs")
      .select("id, status, issue, created_at, updated_at")
      .eq("device_imei", snapshotImei)
      .gte("created_at", passport.warranty_start)
      .order("created_at", { ascending: false })
      .limit(5);

    if (repairRows) {
      repairs = repairRows;
    }
  }

  const { data: openRequest } = await admin
    .from("passport_service_requests")
    .select("id, status, issue_category, description, contact_phone, created_at, updated_at")
    .eq("passport_id", passport.id)
    .in("status", ["open", "in_progress"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let customerName: string | null = null;
  let customerPhone: string | null = null;
  if (passport.sale_id) {
    const { data: saleRow } = await admin
      .from("sales")
      .select("customer_id, customers(name, phone)")
      .eq("id", passport.sale_id)
      .maybeSingle();

    const rawCust = saleRow?.customers;
    const cust = Array.isArray(rawCust) ? rawCust[0] : rawCust;
    if (cust) {
      const cleanName = cust.name?.trim() || null;
      const cleanPhone = cust.phone?.trim() || null;
      const phoneDigits = cleanPhone ? cleanPhone.replace(/\D/g, "") : "";
      customerName = cleanName && cleanName !== "—" ? cleanName : null;
      customerPhone = phoneDigits.length >= 9 ? cleanPhone : null;
    }
  }

  return {
    passport_id: passport.id,
    status: effectiveStatus,
    revoked_reason: passport.revoked_reason,
    warranty_start: passport.warranty_start,
    warranty_end: passport.warranty_end,
    days_total: daysTotal,
    days_remaining: daysRemaining,
    warranty_terms: passport.warranty_terms_snapshot,
    purchase_price: passport.purchase_price,
    activated_at: passport.activated_at,
    server_time_utc: now.toISOString(),
    customer_name: customerName,
    customer_phone: customerPhone,
    device: {
      brand: String(snapshot.brand ?? ""),
      model: String(snapshot.model ?? ""),
      color: snapshot.color ? String(snapshot.color) : null,
      ram: snapshot.ram ? String(snapshot.ram) : null,
      storage: snapshot.storage ? String(snapshot.storage) : null,
      imei: snapshot.imei ? String(snapshot.imei) : null,
      serial_number: snapshot.serial_number ? String(snapshot.serial_number) : null,
    },
    diagnostic_certificate: diagnosticSummary,
    active_repairs: repairs,
    open_service_request: openRequest ?? null,
    support: SUPPORT_INFO,
    app_version_status: {
      update_required: versionInfo.updateRequired,
      min_supported_version_code: versionInfo.minSupportedVersionCode,
    },
  };
}
