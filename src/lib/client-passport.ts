import { supportTelegram, publicStorePhone, SHOP_HOURS } from "@/lib/shop-contact";
import { getSiteUrl } from "@/lib/site-url";
import { createHash, randomBytes } from "crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  buildMarketingOffers,
  extractReplacedModules,
  type MarketingBlock,
} from "@/lib/repair-modules";
import { getReceiptTrackingCandidates, isCareRepairToken } from "@/lib/repair-tracking";
import { isWithinScheduleWindow } from "@/lib/shop-pricing";
import type { Database, Json } from "@/types/database";

type PassportRow = Database["public"]["Tables"]["device_passports"]["Row"];
type RepairRow = Database["public"]["Tables"]["repairs"]["Row"];

export function splitDeviceTitle(deviceName: string): { brand: string; model: string } {
  const cleaned = deviceName.trim();
  if (!cleaned) return { brand: "", model: "" };
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return { brand: "", model: parts[0] };
  return { brand: parts[0], model: parts.slice(1).join(" ") };
}

export const READY_REPAIR_STATUSES = new Set(["ready", "handed_over", "completed"]);
export const TERMINAL_REPAIR_STATUSES = new Set(["handed_over", "completed", "cancelled"]);
export const PRIVATE_NO_STORE_HEADERS = { "Cache-Control": "no-store, private" } as const;

export function addMonthsSafe(baseDate: Date, months: number): Date {
  const result = new Date(baseDate.getTime());
  if (months <= 0) return result;
  const originalDay = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)
  ).getUTCDate();
  result.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
  return result;
}

export const MIN_CLIENT_APP_VERSION_CODE = Number(
  process.env.MIN_CLIENT_APP_VERSION_CODE ?? "1"
);

export const SUPPORT_INFO = {
  telegram_url: supportTelegram() ?? new URL("/shop/contacts",getSiteUrl()).href,
  phone: publicStorePhone(process.env.NEXT_PUBLIC_SUPPORT_PHONE ?? "").replace(/[^\d+]/g,""),
  working_hours: SHOP_HOURS,
};

export function verifiedStockBinding(installationId: string): string {
  return `imei:${installationId}`;
}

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
  windowSeconds: number,
  failClosed = false
): Promise<boolean> {
  const { data, error } = await admin.rpc("check_rate_limit", {
    p_key: key,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("Rate limit RPC error:", error.code);
    return !failClosed;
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

  if (error || !passport || passport.status === "revoked") {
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

  const snapshot =
    typeof passport.device_snapshot === "object" && passport.device_snapshot !== null
      ? (passport.device_snapshot as Record<string, unknown>)
      : {};

  const [repairLinks, serviceRequests] = await Promise.all([
    admin.from("passport_repairs").select("repair_id").eq("passport_id", passport.id),
    admin.from("passport_service_requests").select("id").eq("passport_id", passport.id),
  ]);
  if (repairLinks.error) throw repairLinks.error;
  if (serviceRequests.error) throw serviceRequests.error;

  const repairIds = [
    ...new Set([
      ...repairLinks.data.map((link) => link.repair_id),
      ...(passport.repair_id ? [passport.repair_id] : []),
    ]),
  ];
  const repairSelect =
    "id, tracking_token, public_token, status, issue, issue_nodes, diagnosis_result, completed_at, warranty_months, created_at, updated_at, customers(name, phone)";
  const requestIds = serviceRequests.data.map((request) => request.id);
  const [linkedRepairs, requestedRepairs, repairParts] = await Promise.all([
    repairIds.length
      ? admin.from("repairs").select(repairSelect).in("id", repairIds)
      : null,
    requestIds.length
      ? admin.from("repairs").select(repairSelect).in("passport_request_id", requestIds)
      : null,
    repairIds.length
      ? admin.from("repair_parts").select("repair_id, quantity, parts(name, type, origin_type)").in("repair_id", repairIds)
      : null,
  ]);
  if (linkedRepairs?.error) throw linkedRepairs.error;
  if (requestedRepairs?.error) throw requestedRepairs.error;
  if (repairParts?.error) throw repairParts.error;

  const combined = [...new Map(
    [...(linkedRepairs?.data ?? []), ...(requestedRepairs?.data ?? [])]
      .map((repair) => [repair.id, repair] as const)
  ).values()].sort((a, b) => b.created_at.localeCompare(a.created_at));

  const hidden = await revokedRepairIds(admin, combined.map(row=>row.id));
  const repairRows = combined.filter(row=>!hidden.has(row.id));

  const repairs = repairRows
    .filter((repair) => !TERMINAL_REPAIR_STATUSES.has(repair.status))
    .map(({ id, status, issue, created_at, updated_at }) => ({
      id, status, issue, created_at, updated_at,
    }));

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

  const originalRepair = repairRows.find((repair) => repair.id === passport.repair_id);
  if (!passport.sale_id && originalRepair) {
    const rawCust = originalRepair.customers;
    const cust = Array.isArray(rawCust) ? rawCust[0] : rawCust;
    const name = cust?.name?.trim();
    const phone = cust?.phone?.trim();
    if (name && name !== "—") customerName = name;
    if (phone && phone.replace(/\D/g, "").length >= 9) customerPhone = phone;
  }

  const repairHistory = repairRows
    .filter((repair) => repairIds.includes(repair.id))
    .map((repair) => ({
      repair_id: repair.id,
      tracking_token: repair.tracking_token,
      public_token: repair.public_token,
      status: repair.status,
      issue: repair.issue,
      diagnosis_result: READY_REPAIR_STATUSES.has(repair.status) ? repair.diagnosis_result : null,
      completed_at: repair.completed_at,
      warranty_months: repair.warranty_months,
      replaced_modules: READY_REPAIR_STATUSES.has(repair.status)
        ? extractReplacedModules({
            partsRows: (repairParts?.data ?? []).filter((part) => part.repair_id === repair.id),
            issueNodes: repair.issue_nodes,
            issueText: repair.issue,
          })
        : [],
    }));
  const repairSummary = passport.repair_id
    ? repairHistory.find((repair) => repair.repair_id === passport.repair_id) ?? null
    : repairHistory.find((repair) => repair.status !== "cancelled") ?? null;

  let diagnosticSummary: {
    id: string;
    repair_id: string | null;
    checked_at: string;
    overall_status: string;
    passed_count: number;
    failed_count: number;
    skipped_count: number;
    categories: Array<{ id: string; name: string; category: string; status: string }>;
  } | null = null;

  let diagnosticIdToLoad = passport.diagnostic_id;
  const diagnosticRepairId = passport.repair_id ??
    (repairSummary && READY_REPAIR_STATUSES.has(repairSummary.status) ? repairSummary.repair_id : null);
  if (!diagnosticIdToLoad && diagnosticRepairId) {
    const { data: latestRepairDiag } = await admin
      .from("device_diagnostics")
      .select("id")
      .eq("repair_id", diagnosticRepairId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    diagnosticIdToLoad = latestRepairDiag?.id ?? null;
  }

  if (diagnosticIdToLoad) {
    const { data: diag } = await admin
      .from("device_diagnostics")
      .select("id, repair_id, created_at, overall_status, passed_count, failed_count, skipped_count, results")
      .eq("id", diagnosticIdToLoad)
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
        repair_id: diag.repair_id,
        checked_at: diag.created_at,
        overall_status: diag.overall_status,
        passed_count: diag.passed_count,
        failed_count: diag.failed_count,
        skipped_count: diag.skipped_count,
        categories: safeCategories,
      };
    }
  }

  const passportType: "sale" | "repair" =
    passport.passport_type === "repair" || (!passport.sale_id && Boolean(passport.repair_id))
      ? "repair"
      : "sale";

  const deviceTitle = [snapshot.brand ? String(snapshot.brand) : "", snapshot.model ? String(snapshot.model) : ""]
    .filter(Boolean)
    .join(" ");

  const hasCompletedRepair = repairSummary !== null && READY_REPAIR_STATUSES.has(repairSummary.status);
  const baseMarketing = buildMarketingOffers({
    passportType: hasCompletedRepair ? "repair" : passportType,
    deviceTitle,
    replacedNodes: repairSummary?.replaced_modules.filter((m) => !m.reportedOnly).map((m) => m.node) ?? [],
  });
  const marketing = await applyActiveCarePromotion(admin, baseMarketing, {
    passportType,
    hasCompletedRepair,
    now,
  });

  return {
    passport_id: passport.id,
    passport_type: passportType,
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
    repair_summary: repairSummary,
    repair_history: repairHistory,
    active_repairs: repairs,
    open_service_request: openRequest ?? null,
    marketing,
    support: SUPPORT_INFO,
    app_version_status: {
      update_required: versionInfo.updateRequired,
      min_supported_version_code: versionInfo.minSupportedVersionCode,
    },
  };
}

export class CareAccessError extends Error {}

export async function issueOrLoadRepairPassport(
  admin: ReturnType<typeof createAdminClient>,
  repair: Pick<
    RepairRow,
    | "id"
    | "device_name"
    | "device_imei"
    | "inventory_device_id"
    | "warranty_months"
    | "completed_at"
    | "updated_at"
    | "created_at"
    | "price"
    | "status"
  >,
  installationId: string,
  attempt = 0
): Promise<{
  sessionToken: string;
  passport: PassportRow;
}> {
  const sessionToken = generateSessionToken();
  const sessionHash = sha256Hex(sessionToken);
  const nowIso = new Date().toISOString();

  const { data: existing, error: passportError } = await admin
    .from("device_passports")
    .select("*")
    .eq("repair_id", repair.id)
    .eq("passport_type", "repair")
    .is("sale_id", null)
    .maybeSingle();

  if (passportError) throw passportError;
  if (existing) {
    if (existing.status === "revoked") {
      throw new CareAccessError("Гарантійний талон на ремонт анульовано.");
    }

    const isSameDevice = existing.installation_id === installationId;
    if (!isSameDevice && existing.activation_count >= existing.max_activations) {
      throw new CareAccessError("Ліміт активацій вичерпано. Зверніться до МобіМаркет.");
    }
    const { data: updated, error: updErr } = await admin
      .from("device_passports")
      .update({
        client_session_hash: sessionHash,
        installation_id: installationId,
        token_version: existing.token_version + 1,
        activation_count: isSameDevice
          ? Math.max(1, existing.activation_count)
          : existing.activation_count + 1,
        activated_at: existing.activated_at ?? nowIso,
        last_seen_at: nowIso,
        updated_at: nowIso,
      })
      .eq("id", existing.id)
      .eq("token_version", existing.token_version)
      .neq("status", "revoked")
      .select("*")
      .maybeSingle();

    if (!updated && !updErr && attempt < 1) {
      return issueOrLoadRepairPassport(admin, repair, installationId, attempt + 1);
    }
    if (updErr || !updated) {
      throw updErr ?? new Error("Failed to update repair passport");
    }

    return { sessionToken, passport: updated };
  }

  const warrantyStart = repair.completed_at ?? repair.updated_at ?? repair.created_at;
  const months = Math.max(0, repair.warranty_months ?? 3);
  const warrantyEnd = addMonthsSafe(new Date(warrantyStart), months).toISOString();

  const { data: diag } = await admin
    .from("device_diagnostics")
    .select("id")
    .eq("repair_id", repair.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let deviceSnapshot: Json;
  if (repair.inventory_device_id) {
    const { data: invDev } = await admin
      .from("devices")
      .select("brand, model, color, ram, storage, imei, serial_number")
      .eq("id", repair.inventory_device_id)
      .maybeSingle();
    const fallbackSplit = splitDeviceTitle(repair.device_name);
    deviceSnapshot = {
      brand: invDev?.brand ?? fallbackSplit.brand,
      model: invDev?.model ?? fallbackSplit.model,
      color: invDev?.color ?? null,
      ram: invDev?.ram ?? null,
      storage: invDev?.storage ?? null,
      imei: invDev?.imei ?? repair.device_imei ?? null,
      serial_number: invDev?.serial_number ?? null,
    };
  } else {
    const parsedName = splitDeviceTitle(repair.device_name);
    deviceSnapshot = {
      brand: parsedName.brand,
      model: parsedName.model,
      color: null,
      ram: null,
      storage: null,
      imei: repair.device_imei ?? null,
      serial_number: null,
    };
  }

  const { data: inserted, error: insErr } = await admin
    .from("device_passports")
    .insert({
      sale_id: null,
      sale_item_id: null,
      repair_id: repair.id,
      passport_type: "repair",
      device_id: repair.inventory_device_id ?? null,
      diagnostic_id: diag?.id ?? null,
      warranty_token_hash: sha256Hex(generateWarrantyToken()),
      client_session_hash: sessionHash,
      installation_id: installationId,
      activation_count: 1,
      activated_at: nowIso,
      last_seen_at: nowIso,
      warranty_start: warrantyStart,
      warranty_end: warrantyEnd,
      purchase_price: repair.price > 0 ? repair.price : null,
      device_snapshot: deviceSnapshot,
      warranty_terms_snapshot:
        months > 0
          ? `Офіційна гарантія сервісного центру MobiMarket на виконаний ремонт (${months} міс.). Покриває замінені комплектуючі та виконані роботи за винятком механічних пошкоджень і потрапляння вологи.`
          : "Сервісний звіт про виконаний ремонт у MobiMarket. Усі замінені модулі перевірено майстром.",
    })
    .select("*")
    .single();

  if (insErr?.code === "23505" && attempt < 1) {
    return issueOrLoadRepairPassport(admin, repair, installationId, attempt + 1);
  }
  if (insErr || !inserted) {
    throw insErr ?? new Error("Failed to create repair passport");
  }

  return { sessionToken, passport: inserted };
}

export async function applyActiveCarePromotion(
  admin: ReturnType<typeof createAdminClient>,
  marketing: MarketingBlock,
  opts: {
    passportType: "sale" | "repair";
    hasCompletedRepair: boolean;
    now?: Date;
  }
): Promise<MarketingBlock> {
  const careCode = opts.hasCompletedRepair
    ? "CARE10"
    : opts.passportType === "sale"
      ? "MOBI5"
      : null;
  if (!careCode) return marketing;

  const { data: promo } = await admin
    .from("shop_promotions")
    .select("code, discount_type, discount_value, applies_to, min_order_amount, max_discount_amount, usage_limit, used_count, starts_at, ends_at")
    .eq("code", careCode)
    .eq("is_active", true)
    .eq("is_public", true)
    .maybeSingle();

  const now = opts.now ?? new Date();
  if (
    !promo ||
    promo.discount_value <= 0 ||
    !isWithinScheduleWindow(promo.starts_at, promo.ends_at, now) ||
    (promo.usage_limit !== null && promo.used_count >= promo.usage_limit)
  ) {
    return marketing;
  }

  const currency = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 });
  const category = promo.applies_to === "accessories"
    ? "На аксесуари"
    : promo.applies_to === "devices" ? "На пристрої" : "На товари магазину";

  return {
    ...marketing,
    promo_code: promo.code,
    promo_badge: promo.discount_type === "percent"
      ? `−${currency.format(promo.discount_value)}%`
      : `−${currency.format(promo.discount_value)} грн`,
    promo_terms: [
      category,
      promo.min_order_amount > 0 ? `від ${currency.format(promo.min_order_amount)} грн` : null,
      promo.max_discount_amount !== null
        ? `знижка до ${currency.format(promo.max_discount_amount)} грн`
        : null,
    ].filter(Boolean).join(" · "),
  };
}

export type ResolvedCareRepair = {
  id: string;
  tracking_token: string | null;
  public_token: string;
  device_name: string;
  device_imei: string | null;
  inventory_device_id: string | null;
  issue: string;
  status: string;
  price: number;
  warranty_months: number;
  completed_at: string | null;
  updated_at: string;
  created_at: string;
};

type RepairLookupOutcome =
  | { ok: true; repair: ResolvedCareRepair }
  | { ok: false; status: number; error: string; needsPhoneLast4?: boolean };

const REPAIR_RESOLVE_SELECT =
  "id, tracking_token, public_token, device_name, device_imei, inventory_device_id, issue, status, price, warranty_months, completed_at, updated_at, created_at";

export async function revokedRepairIds(admin: ReturnType<typeof createAdminClient>, ids: string[]) {
  if (!ids.length) return new Set<string>();
  const {data,error} = await admin.from("device_passports")
    .select("repair_id")
    .eq("passport_type","repair")
    .eq("status","revoked")
    .in("repair_id",ids);
  if(error) throw error;
  return new Set(data.map(row=>row.repair_id));
}

async function checkedRepair(admin: ReturnType<typeof createAdminClient>, repair: ResolvedCareRepair): Promise<RepairLookupOutcome> {
  if ((await revokedRepairIds(admin,[repair.id])).has(repair.id)) {
    return {ok:false,status:404,error:"Ремонт недоступний. Перевірте дані або зверніться до сервісу."};
  }
  return {ok:true,repair};
}

export async function resolveRepairForCare(
  admin: ReturnType<typeof createAdminClient>,
  params: { rawInput: string; phoneLast4?: string | null }
): Promise<RepairLookupOutcome> {
  const cleaned = params.rawInput.trim().replace(/^№+/, "");
  const extracted = extractWarrantyToken(cleaned);
  if (!extracted) {
    return {
      ok: false,
      status: 400,
      error: "Відскануйте QR квитанції або введіть номер ремонту.",
    };
  }

  const receiptCandidates = getReceiptTrackingCandidates(cleaned);
  if (receiptCandidates.length > 0) {
    const cleanLast4 = params.phoneLast4?.replace(/\D/g, "") ?? "";
    if (cleanLast4.length !== 4) {
      return {
        ok: false,
        status: 400,
        error: "Введіть останні 4 цифри телефону клієнта для підтвердження номера ремонту.",
        needsPhoneLast4: true,
      };
    }

    const receiptKey = "care_receipt:" + Number(receiptCandidates[0]);
    if (!(await enforceRateLimit(admin, receiptKey, 8, 900, true))) {
      return { ok: false, status: 429, error: "Спробуйте за 15 хвилин або відкрийте QR-код квитанції." };
    }

    const { data: candidates, error } = await admin
      .from("repairs")
      .select(`${REPAIR_RESOLVE_SELECT}, customers(phone)`)
      .in("tracking_token", receiptCandidates)
      .neq("status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(6);

    if (error) throw error;

    const matched = (candidates ?? []).filter((row) => {
      const rawCust = row.customers;
      const cust = Array.isArray(rawCust) ? rawCust[0] : rawCust;
      const digits = (cust?.phone ?? "").replace(/\D/g, "");
      return digits.length >= 4 && digits.slice(-4) === cleanLast4;
    });

    if (matched.length !== 1 || (candidates?.length ?? 0) > 5 || !isCareRepairToken(matched[0].public_token ?? "")) {
      return {
        ok: false,
        status: 404,
        error: "Ремонт не знайдено або останні 4 цифри телефону не збігаються.",
      };
    }

    const { customers: _ignored, ...repair } = matched[0];
    void _ignored;
    return checkedRepair(admin, repair);
  }

  if (!isCareRepairToken(extracted)) {
    return { ok: false, status: 400, error: "Перевірте QR-код або номер квитанції." };
  }

  const { data: repair, error } = await admin
    .from("repairs")
    .select(REPAIR_RESOLVE_SELECT)
    .eq("public_token", extracted)
    .neq("status", "cancelled")
    .maybeSingle();

  if (error) throw error;
  if (!repair) {
    return {
      ok: false,
      status: 404,
      error: "Ремонт за цим QR-кодом не знайдено.",
    };
  }

  return checkedRepair(admin, repair);
}
