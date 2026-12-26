import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  checkDiagnosticsAccess,
  DIAG_READ_ROLES,
  DIAG_WRITE_ROLES,
} from "@/lib/diagnostics-auth";
import { canSeeMoney } from "@/lib/roles";
import { invalidateShopCache } from "@/lib/shop-cache";
import { parseError } from "@/lib/utils/errors";
import type { Database, Json } from "@/types/database";

const diagnosticTestResultSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().min(1),
  status: z.enum(["passed", "failed", "skipped", "pending"]),
  details: z.string().optional().nullable(),
  durationMs: z.number().int().nonnegative().optional().nullable(),
});

const deviceIntakeSchema = z.object({
  create_device: z.boolean().default(true),
  update_existing: z.boolean().default(true),
  cost_price: z.number().nonnegative().optional().nullable(),
  price: z.number().nonnegative().optional().nullable(),
  condition_grade: z
    .enum(["perfect", "good", "fair", "poor", "damaged"])
    .optional()
    .nullable(),
  color: z.string().trim().max(64).optional().nullable(),
  ram: z.string().trim().max(32).optional().nullable(),
  storage: z.string().trim().max(32).optional().nullable(),
  cpu: z.string().trim().max(128).optional().nullable(),
  screen_size: z.string().trim().max(32).optional().nullable(),
  battery_health_pct: z.number().int().min(0).max(100).optional().nullable(),
  needs_repair: z.boolean().optional().nullable(),
  condition_description: z.string().trim().max(1000).optional().nullable(),
  source: z
    .enum([
      "trade_in",
      "buyout",
      "supplier",
      "olx",
      "marketplace",
      "customer_return",
      "other",
    ])
    .optional()
    .nullable(),
  purchased_from: z.string().trim().max(150).optional().nullable(),
  source_type: z.enum(["cash_register", "safe"]).optional().nullable(),
  source_id: z.string().uuid().optional().nullable(),
  payment_method: z.enum(["cash", "cashless"]).optional().default("cash"),
});

const diagnosticPayloadSchema = z.object({
  repair_id: z.string().uuid().optional().nullable(),
  device_id: z.string().uuid().optional().nullable(),
  imei: z.string().trim().max(64).optional().nullable(),
  serial_number: z.string().trim().max(128).optional().nullable(),
  device_brand: z.string().trim().min(1).max(100),
  device_model: z.string().trim().min(1).max(150),
  android_version: z.string().trim().min(1).max(64),
  sdk_int: z.number().int().positive(),
  battery_level: z.number().int().min(0).max(100).optional().nullable(),
  battery_health: z.string().trim().max(64).optional().nullable(),
  battery_temp_c: z.number().optional().nullable(),
  storage_total_gb: z.number().nonnegative().optional().nullable(),
  storage_free_gb: z.number().nonnegative().optional().nullable(),
  ram_total_gb: z.number().nonnegative().optional().nullable(),
  is_rooted: z.boolean().default(false),
  bootloader_status: z.string().trim().max(64).optional().nullable(),
  usb_debugging_enabled: z.boolean().default(false),
  results: z.array(diagnosticTestResultSchema).default([]),
  system_info: z.record(z.string(), z.unknown()).default({}),
  tester_name: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
  app_version: z.string().trim().max(64).optional().nullable(),
  certificate_image_base64: z.string().max(12_000_000).optional().nullable(),
  intake: deviceIntakeSchema.optional().nullable(),
});

type ExistingDeviceRecord = {
  id: string;
  brand: string | null;
  model: string | null;
  imei: string | null;
  serial_number: string | null;
  ram: string | null;
  storage: string | null;
  cpu: string | null;
  screen_size: string | null;
  color: string | null;
  battery_health: number | null;
  condition_grade: Database["public"]["Enums"]["device_condition"] | null;
  condition_description: string | null;
  cost_price: number;
  price: number;
  status: string;
  notes: string | null;
  photo_urls: string[] | null;
};

const EXISTING_DEVICE_SELECT =
  "id, brand, model, imei, serial_number, ram, storage, cpu, screen_size, color, battery_health, condition_grade, condition_description, cost_price, price, status, notes, photo_urls" as const;

const KNOWN_MARKETING_MODELS: Record<string, string> = {
  V2056A: "X60 Pro+",
  V2056: "X60 Pro+",
  PD2056: "X60 Pro+",
  V2046: "X60 Pro",
  V2046A: "X60 Pro",
  V2045: "X60",
  V2045A: "X60",
  V2118A: "X70 Pro+",
  V2145A: "X80",
  V2185A: "X80 Pro",
  V2227A: "X90 Pro+",
  V2241A: "X90",
  V2242A: "X90 Pro",
  "SM-A055": "Galaxy A05",
  "SM-A057": "Galaxy A05s",
  "SM-A065": "Galaxy A06",
  "SM-A125": "Galaxy A12",
  "SM-A127": "Galaxy A12",
  "SM-A135": "Galaxy A13",
  "SM-A136": "Galaxy A13 5G",
  "SM-A137": "Galaxy A13",
  "SM-A145": "Galaxy A14",
  "SM-A146": "Galaxy A14 5G",
  "SM-A155": "Galaxy A15",
  "SM-A156": "Galaxy A15 5G",
  "SM-A165": "Galaxy A16",
  "SM-A166": "Galaxy A16 5G",
  "SM-A225": "Galaxy A22",
  "SM-A235": "Galaxy A23",
  "SM-A245": "Galaxy A24",
  "SM-A256": "Galaxy A25 5G",
  "SM-A325": "Galaxy A32",
  "SM-A336": "Galaxy A33 5G",
  "SM-A346": "Galaxy A34 5G",
  "SM-A356": "Galaxy A35 5G",
  "SM-A505": "Galaxy A50",
  "SM-A515": "Galaxy A51",
  "SM-A525": "Galaxy A52",
  "SM-A528": "Galaxy A52s 5G",
  "SM-A536": "Galaxy A53 5G",
  "SM-A546": "Galaxy A54 5G",
  "SM-A556": "Galaxy A55 5G",
  "SM-A715": "Galaxy A71",
  "SM-A725": "Galaxy A72",
  "SM-A736": "Galaxy A73 5G",
  "SM-G991": "Galaxy S21 5G",
  "SM-G996": "Galaxy S21+ 5G",
  "SM-G998": "Galaxy S21 Ultra 5G",
  "SM-G990": "Galaxy S21 FE 5G",
  "SM-S901": "Galaxy S22",
  "SM-S906": "Galaxy S22+",
  "SM-S908": "Galaxy S22 Ultra",
  "SM-S711": "Galaxy S23 FE",
  "SM-S911": "Galaxy S23",
  "SM-S916": "Galaxy S23+",
  "SM-S918": "Galaxy S23 Ultra",
  "SM-S721": "Galaxy S24 FE",
  "SM-S921": "Galaxy S24",
  "SM-S926": "Galaxy S24+",
  "SM-S928": "Galaxy S24 Ultra",
  "2201117SY": "Note 11S",
  "2201117SG": "Note 11S",
  "2201117SI": "Note 11S",
  "2201117SL": "Note 11S",
  "2201117TY": "Note 11S",
  "FLEUR": "Note 11S",
  "MIEL": "Note 11S",
  "2201117TG": "Note 11",
  "SPES": "Note 11",
  "23021RAAEG": "Note 12",
  "23021RAA2Y": "Note 12",
  "2303CRA44A": "Note 12S",
  "23129RAA4G": "Note 13",
  "2312DRA50G": "Note 13 Pro 5G",
  "2409BRN2CY": "14C",
  "2409BRN2CG": "14C",
  "LAKE": "14C",
};

function resolveMarketingDeviceModel(
  rawBrand: string,
  rawModel: string,
  sysInfo?: Record<string, unknown>
): string {
  const code = rawModel
    .trim()
    .toUpperCase()
    .replace(/\/DS$|-DS$/, "");
  const baseSm =
    code.startsWith("SM-") && code.length >= 7 ? code.slice(0, 7) : code;
  const sysDevice =
    typeof sysInfo?.device === "string"
      ? sysInfo.device.trim().toUpperCase()
      : "";

  const mapped =
    KNOWN_MARKETING_MODELS[code] ??
    KNOWN_MARKETING_MODELS[baseSm] ??
    (sysDevice ? KNOWN_MARKETING_MODELS[sysDevice] : undefined);
  if (mapped) return mapped;

  const smMatch = /^SM-([AM])(\d{2})(\d)[A-Z0-9]*$/.exec(code);
  if (smMatch) {
    const [, series, num, variant] = smMatch;
    const suffix = variant === "6" || variant === "8" ? " 5G" : "";
    return `Galaxy ${series}${num}${suffix}`;
  }

  let cleaned = rawModel.trim();
  const brandPrefix = rawBrand.trim();
  if (
    brandPrefix &&
    cleaned.toLowerCase().startsWith(`${brandPrefix.toLowerCase()} `) &&
    cleaned.length > brandPrefix.length + 1
  ) {
    cleaned = cleaned.slice(brandPrefix.length).trim();
  }
  return cleaned;
}

/**
 * Validates battery health percentage reported by MobiMarket Diag / staff intake.
 * Never fabricates or overrides calibrated Android measurements on the server,
 * and never falls back to current charge level (battery_level).
 */
function resolveValidatedBatteryHealthPct(
  intakePct: number | null | undefined,
  sysInfo: Record<string, unknown>
): number | null {
  if (typeof intakePct === "number" && Number.isFinite(intakePct) && intakePct >= 1 && intakePct <= 100) {
    return Math.round(intakePct);
  }
  const sysPct = sysInfo.batteryHealthPct;
  if (typeof sysPct === "number" && Number.isFinite(sysPct) && sysPct >= 1 && sysPct <= 100) {
    return Math.round(sysPct);
  }
  return null;
}

function normalizeAlphaNum(s: string | null | undefined): string {
  return (s ?? "").toLowerCase().replace(/[^a-z0-9+]/g, "");
}

function mergeDevicePhotosWithCertificate(
  currentUrls: string[] | null | undefined,
  certificateUrl: string | null
): string[] | null {
  const existing = Array.isArray(currentUrls)
    ? currentUrls.filter(
        (u): u is string =>
          typeof u === "string" &&
          u.trim().length > 0 &&
          !u.includes("mobimarket-diag-") &&
          !u.includes("diag-cert-")
      )
    : [];

  if (certificateUrl) {
    return [...existing, certificateUrl];
  }
  return existing.length > 0 ? existing : null;
}

async function resolveIntakePaymentSource(
  admin: ReturnType<typeof createAdminClient>,
  intake: z.infer<typeof deviceIntakeSchema> | null | undefined
): Promise<{
  sourceType: "cash_register" | "safe";
  sourceId: string;
  paymentMethod: "cash" | "cashless";
} | null> {
  const payMethod: "cash" | "cashless" =
    intake?.payment_method === "cashless" ? "cashless" : "cash";

  if (intake?.source_id) {
    return {
      sourceType: intake.source_type === "safe" ? "safe" : "cash_register",
      sourceId: intake.source_id,
      paymentMethod: payMethod,
    };
  }

  const regType = payMethod === "cashless" ? "cashless" : "repairs";
  const { data: activeReg } = await admin
    .from("cash_registers")
    .select("id")
    .eq("type", regType)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (activeReg?.id) {
    return {
      sourceType: "cash_register",
      sourceId: activeReg.id,
      paymentMethod: payMethod,
    };
  }

  if (regType !== "repairs") {
    const { data: fallbackReg } = await admin
      .from("cash_registers")
      .select("id")
      .eq("type", "repairs")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (fallbackReg?.id) {
      return {
        sourceType: "cash_register",
        sourceId: fallbackReg.id,
        paymentMethod: "cash",
      };
    }
  }

  return null;
}

async function deductReinvestFundAdmin(
  admin: ReturnType<typeof createAdminClient>,
  amount: number
): Promise<void> {
  const rounded = Math.round(amount);
  if (!rounded || !Number.isFinite(rounded)) return;

  const { data: sReinvest } = await admin
    .from("settings")
    .select("value")
    .eq("key", "finance_reinvest_fund")
    .maybeSingle();

  const cur =
    typeof sReinvest?.value === "object" &&
    sReinvest?.value !== null &&
    "amount" in sReinvest.value
      ? Number((sReinvest.value as { amount?: unknown }).amount) || 0
      : 0;

  await admin
    .from("settings")
    .upsert(
      { key: "finance_reinvest_fund", value: { amount: cur - rounded } },
      { onConflict: "key" }
    );
}

export async function POST(request: NextRequest) {
  try {
    const access = await checkDiagnosticsAccess(request, DIAG_WRITE_ROLES);
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
    const authenticatedUserId = access.user.id;

    const body: unknown = await request.json();
    const parsed = diagnosticPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Validation failed",
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (!canSeeMoney(access.role) &&
        (data.intake?.create_device || data.intake?.cost_price || data.intake?.price)) {
      return NextResponse.json(
        { error: "Приймання на склад і зміна цін доступні власнику або менеджеру." },
        { status: 403 }
      );
    }

    const passedCount = data.results.filter((r) => r.status === "passed").length;
    const failedCount = data.results.filter((r) => r.status === "failed").length;
    const skippedCount = data.results.filter(
      (r) => r.status === "skipped" || r.status === "pending"
    ).length;

    const overallStatus: "passed" | "failed" | "partial" =
      failedCount > 0
        ? "failed"
        : passedCount > 0 && skippedCount === 0
          ? "passed"
          : "partial";

    const admin = createAdminClient();
    const resolvedRepairId = data.repair_id ?? null;

    const cleanMarketingModel = resolveMarketingDeviceModel(
      data.device_brand,
      data.device_model,
      data.system_info
    );

    const validatedBatteryHealthPct = resolveValidatedBatteryHealthPct(
      data.intake?.battery_health_pct,
      data.system_info
    );

    // 1. Resolve existing device to prevent duplicates (by device_id -> imei -> serial_number -> brand+marketingModel)
    let existingDevice: ExistingDeviceRecord | null = null;

    if (data.device_id) {
      const { data: byId } = await admin
        .from("devices")
        .select(EXISTING_DEVICE_SELECT)
        .eq("id", data.device_id)
        .maybeSingle();
      if (byId) {
        existingDevice = byId;
      }
    }

    const cleanImei = data.imei?.trim() || null;
    if (!existingDevice && cleanImei) {
      const { data: byImei } = await admin
        .from("devices")
        .select(EXISTING_DEVICE_SELECT)
        .eq("imei", cleanImei)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (byImei) {
        existingDevice = byImei;
      }
    }

    const cleanSerial = data.serial_number?.trim() || null;
    if (!existingDevice && cleanSerial) {
      const { data: bySerial } = await admin
        .from("devices")
        .select(EXISTING_DEVICE_SELECT)
        .eq("serial_number", cleanSerial)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (bySerial) {
        existingDevice = bySerial;
      }
    }

    // Smart auto-match against active in-stock/service phones without IMEI by brand + marketing model
    if (!existingDevice) {
      const { data: activeCandidates } = await admin
        .from("devices")
        .select(EXISTING_DEVICE_SELECT)
        .eq("type", "phone")
        .in("status", ["in_stock", "service", "transit"])
        .order("created_at", { ascending: false })
        .limit(100);

      if (activeCandidates && activeCandidates.length > 0) {
        const targetBrand = normalizeAlphaNum(data.device_brand);
        const targetModel = normalizeAlphaNum(cleanMarketingModel);
        const rawCodeNorm = normalizeAlphaNum(data.device_model);

        const matchedCandidates = activeCandidates.filter((cand) => {
          if (cleanImei && cand.imei && cand.imei.trim() !== cleanImei) {
            return false;
          }
          const candBrand = normalizeAlphaNum(cand.brand);
          const candModel = normalizeAlphaNum(cand.model);
          if (candBrand !== targetBrand) return false;
          return (
            candModel === targetModel ||
            candModel === rawCodeNorm ||
            (candModel.length >= 4 &&
              targetModel.length >= 4 &&
              (candModel.includes(targetModel) ||
                targetModel.includes(candModel)))
          );
        });

        if (matchedCandidates.length === 1) {
          existingDevice = matchedCandidates[0];
        }
      }
    }

    // 2. Upload diagnostic report image (PNG certificate) to Supabase Storage `crm_media`
    let certificateUrl: string | null = null;
    if (data.certificate_image_base64) {
      const rawBase64 = data.certificate_image_base64.replace(
        /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
        ""
      );
      const imageBuffer = Buffer.from(rawBase64, "base64");
      if (imageBuffer.byteLength > 0) {
        const filePath = `devices/mobimarket-diag-${crypto.randomUUID()}.png`;
        const { error: uploadError } = await admin.storage
          .from("crm_media")
          .upload(filePath, imageBuffer, {
            contentType: "image/png",
            cacheControl: "3600",
            upsert: true,
          });

        if (!uploadError) {
          const { data: publicUrlData } = admin.storage
            .from("crm_media")
            .getPublicUrl(filePath);
          certificateUrl = publicUrlData?.publicUrl ?? null;
        }
      }
    }

    let resolvedDeviceId = existingDevice?.id ?? data.device_id ?? null;
    let savedDevice: {
      id: string;
      brand: string | null;
      model: string | null;
      price: number;
      action: "created" | "updated";
    } | null = null;

    const needsRepair = data.intake?.needs_repair ?? failedCount > 0;
    const failedNames = data.results
      .filter((r) => r.status === "failed")
      .map((r) => r.name);

    const autoDesc =
      data.intake?.condition_description ||
      (failedNames.length > 0
        ? `MobiMarket Diag: виявлено зауваження (${failedNames.join(", ")})`
        : `MobiMarket Diag: пройдено ${passedCount}/${data.results.length} тестів`);

    const resolvedRam =
      data.intake?.ram ??
      (data.ram_total_gb ? `${Math.round(data.ram_total_gb)} GB` : null);
    const resolvedStorage =
      data.intake?.storage ??
      (data.storage_total_gb ? `${Math.round(data.storage_total_gb)} GB` : null);
    const resolvedBatteryHealth = validatedBatteryHealthPct;

    // 3A. Update existing device in `devices` (no duplication!)
    if (existingDevice) {
      const updatedPhotos = mergeDevicePhotosWithCertificate(
        existingDevice.photo_urls,
        certificateUrl
      );

      const canUpdateStatus = ["in_stock", "service", "transit"].includes(
        existingDevice.status
      );

      const shouldUpdateModelToMarketing =
        !existingDevice.model ||
        existingDevice.model.toUpperCase().startsWith("SM-") ||
        /^V\d{4}[A-Z]{0,2}$/i.test(existingDevice.model.trim());

      const nextCostPrice =
        data.intake?.cost_price != null && data.intake.cost_price > 0
          ? Math.round(data.intake.cost_price)
          : existingDevice.cost_price;

      // If existing device had 0 cost_price and now receives a purchase cost via intake,
      // deduct funds if no purchase transaction exists yet for this device.
      let paidOnUpdateSourceType: "cash_register" | "safe" | null = null;
      let paidOnUpdateAmount = 0;
      if (existingDevice.cost_price === 0 && nextCostPrice > 0) {
        const { data: existingTx } = await admin
          .from("transactions")
          .select("id")
          .eq("reference_id", existingDevice.id)
          .in("reference_type", ["inventory", "device"])
          .limit(1)
          .maybeSingle();

        if (!existingTx) {
          const paymentSource = await resolveIntakePaymentSource(admin, data.intake);
          if (!paymentSource) {
            return NextResponse.json(
              { error: "Не знайдено касу для списання собівартості пристрою" },
              { status: 400 }
            );
          }

          const { data: accData, error: accErr } = await admin.rpc("account_apply", {
            p_type: paymentSource.sourceType,
            p_id: paymentSource.sourceId,
            p_amount: -nextCostPrice,
            p_method: paymentSource.paymentMethod,
          });

          if (accErr) {
            return NextResponse.json(
              { error: parseError(accErr) },
              { status: 400 }
            );
          }

          const accRow = Array.isArray(accData) ? accData[0] : accData;
          const descBase = `Закупівля техніки: ${data.device_brand} ${cleanMarketingModel}`;
          const txDesc = cleanImei ? `${descBase} (IMEI: ${cleanImei})` : descBase;

          await admin.from("transactions").insert({
            amount: nextCostPrice,
            from_type: paymentSource.sourceType,
            from_id: paymentSource.sourceId,
            to_type: "external",
            to_id: null,
            reference_type: "inventory",
            reference_id: existingDevice.id,
            description: txDesc,
            created_by: authenticatedUserId,
            payment_method: accRow?.o_method ?? paymentSource.paymentMethod,
            from_balance_before: accRow?.o_balance_before ?? null,
            from_balance_after: accRow?.o_balance_after ?? null,
          });

          paidOnUpdateSourceType = paymentSource.sourceType;
          paidOnUpdateAmount = nextCostPrice;
        }
      }

      const deviceUpdate: Database["public"]["Tables"]["devices"]["Update"] = {
        ...(shouldUpdateModelToMarketing ? { model: cleanMarketingModel } : {}),
        imei: cleanImei ?? existingDevice.imei,
        serial_number: cleanSerial ?? existingDevice.serial_number,
        ram: resolvedRam ?? existingDevice.ram,
        storage: resolvedStorage ?? existingDevice.storage,
        cpu: data.intake?.cpu ?? existingDevice.cpu,
        screen_size: data.intake?.screen_size ?? existingDevice.screen_size,
        color: data.intake?.color ?? existingDevice.color,
        battery_health: resolvedBatteryHealth ?? existingDevice.battery_health,
        condition_grade:
          data.intake?.condition_grade ??
          existingDevice.condition_grade ??
          (failedCount === 0 ? "good" : "fair"),
        condition_description: autoDesc,
        cost_price: nextCostPrice,
        price:
          data.intake?.price != null && data.intake.price > 0
            ? data.intake.price
            : existingDevice.price,
        needs_repair: needsRepair,
        ...(canUpdateStatus
          ? { status: "in_stock" }
          : {}),
        notes: data.notes ?? existingDevice.notes,
        photo_urls: updatedPhotos,
        updated_at: new Date().toISOString(),
      };

      const { data: updatedRow, error: updateErr } = await admin
        .from("devices")
        .update(deviceUpdate)
        .eq("id", existingDevice.id)
        .select("id, brand, model, price")
        .single();

      if (updateErr) {
        return NextResponse.json(
          {
            error: "Failed to update existing device in inventory",
            details: updateErr.message,
          },
          { status: 500 }
        );
      }

      if (paidOnUpdateAmount > 0 && paidOnUpdateSourceType === "cash_register") {
        await deductReinvestFundAdmin(admin, paidOnUpdateAmount);
      }

      resolvedDeviceId = updatedRow.id;
      savedDevice = { ...updatedRow, action: "updated" };
    }
    // 3B. Create new device in `devices` if not found and intake.create_device is enabled
    else if (data.intake?.create_device && !resolvedDeviceId) {
      const initialPhotos = mergeDevicePhotosWithCertificate(
        null,
        certificateUrl
      );
      const intakeCostPrice = Math.round(data.intake.cost_price ?? 0);
      const intakeSalePrice = Math.round(data.intake.price ?? 0);
      const intakeConditionGrade =
        data.intake.condition_grade ?? (failedCount === 0 ? "good" : "fair");
      const intakeSource = data.intake.source ?? "other";

      if (intakeCostPrice > 0) {
        const paymentSource = await resolveIntakePaymentSource(admin, data.intake);
        if (!paymentSource) {
          return NextResponse.json(
            { error: "Не знайдено касу для списання собівартості пристрою" },
            { status: 400 }
          );
        }

        // Atomic device insert + balance deduction + inventory transaction
        // @ts-expect-error - register_device_purchase is missing from database.ts types
        const { data: rpcDeviceId, error: rpcError } = await admin.rpc("register_device_purchase", {
          p_type: "phone",
          p_brand: data.device_brand,
          p_model: cleanMarketingModel,
          p_imei: cleanImei,
          p_price: intakeSalePrice,
          p_cost_price: intakeCostPrice,
          p_ram: resolvedRam,
          p_storage: resolvedStorage,
          p_color: data.intake.color ?? null,
          p_battery_health: resolvedBatteryHealth,
          p_screen_size: data.intake.screen_size ?? null,
          p_cpu: data.intake.cpu ?? null,
          p_gpu: null,
          p_needs_repair: needsRepair,
          p_repair_node: null,
          p_repair_cost: 0,
          p_repair_np_ttn: null,
          p_repair_status: "pending",
          p_repair_parts_replaced: [],
          p_description: null,
          p_is_visible: false,
          p_source: intakeSource,
          p_source_reference: null,
          p_purchased_from: data.intake.purchased_from ?? null,
          p_condition_grade: intakeConditionGrade,
          p_condition_description: autoDesc,
          p_original_box: false,
          p_accessories_included: null,
          p_serial_number: cleanSerial,
          p_warehouse_location: null,
          p_photo_urls: initialPhotos ?? [],
          p_safe_id: paymentSource.sourceType === "safe" ? paymentSource.sourceId : null,
          p_user_id: authenticatedUserId,
          p_payment_method: paymentSource.paymentMethod,
          p_source_type: paymentSource.sourceType,
          p_source_id: paymentSource.sourceId,
        });

        if (rpcError || typeof rpcDeviceId !== "string") {
          return NextResponse.json(
            {
              error: rpcError ? parseError(rpcError) : "Failed to create device in inventory",
              details: rpcError?.message ?? null,
            },
            { status: rpcError ? 400 : 500 }
          );
        }

        if (data.notes) {
          await admin
            .from("devices")
            .update({ notes: data.notes })
            .eq("id", rpcDeviceId);
        }

        if (paymentSource.sourceType === "cash_register") {
          await deductReinvestFundAdmin(admin, intakeCostPrice);
        }

        resolvedDeviceId = rpcDeviceId;
        savedDevice = {
          id: rpcDeviceId,
          brand: data.device_brand,
          model: cleanMarketingModel,
          price: intakeSalePrice,
          action: "created",
        };
      } else {
        const deviceInsert: Database["public"]["Tables"]["devices"]["Insert"] = {
          brand: data.device_brand,
          model: cleanMarketingModel,
          type: "phone",
          imei: cleanImei,
          serial_number: cleanSerial,
          ram: resolvedRam,
          storage: resolvedStorage,
          cpu: data.intake.cpu ?? null,
          screen_size: data.intake.screen_size ?? null,
          color: data.intake.color ?? null,
          battery_health: resolvedBatteryHealth,
          condition_grade: intakeConditionGrade,
          condition_description: autoDesc,
          cost_price: 0,
          price: intakeSalePrice,
          needs_repair: needsRepair,
          status: "in_stock",
          is_visible: false,
          notes: data.notes ?? null,
          photo_urls: initialPhotos,
          source: intakeSource,
          purchased_from: data.intake.purchased_from ?? null,
        };

        const { data: newDevice, error: deviceError } = await admin
          .from("devices")
          .insert(deviceInsert)
          .select("id, brand, model, price")
          .single();

        if (deviceError) {
          return NextResponse.json(
            {
              error: "Failed to create device in inventory",
              details: deviceError.message,
            },
            { status: 500 }
          );
        }

        resolvedDeviceId = newDevice.id;
        savedDevice = { ...newDevice, action: "created" };
      }
    }

    const enrichedSystemInfo: Record<string, unknown> = {
      ...data.system_info,
      rawModelCode:
        typeof data.system_info.rawModelCode === "string" &&
        data.system_info.rawModelCode.length > 0
          ? data.system_info.rawModelCode
          : data.device_model,
      model: cleanMarketingModel,
      ...(validatedBatteryHealthPct !== null
        ? { batteryHealthPct: validatedBatteryHealthPct }
        : {}),
      ...(certificateUrl ? { certificateUrl } : {}),
    };

    const { data: inserted, error: insertError } = await admin
      .from("device_diagnostics")
      .insert({
        repair_id: resolvedRepairId,
        device_id: resolvedDeviceId,
        imei: cleanImei,
        serial_number: cleanSerial,
        device_brand: data.device_brand,
        device_model: cleanMarketingModel,
        android_version: data.android_version,
        sdk_int: data.sdk_int,
        battery_level: data.battery_level ?? null,
        battery_health: data.battery_health ?? null,
        battery_temp_c: data.battery_temp_c ?? null,
        storage_total_gb: data.storage_total_gb ?? null,
        storage_free_gb: data.storage_free_gb ?? null,
        ram_total_gb: data.ram_total_gb ?? null,
        is_rooted: data.is_rooted,
        bootloader_status: data.bootloader_status ?? null,
        usb_debugging_enabled: data.usb_debugging_enabled,
        passed_count: passedCount,
        failed_count: failedCount,
        skipped_count: skippedCount,
        overall_status: overallStatus,
        results: data.results as unknown as Json,
        system_info: enrichedSystemInfo as unknown as Json,
        tester_name: data.tester_name ?? null,
        notes: data.notes ?? null,
        app_version: data.app_version ?? null,
      })
      .select("id, created_at, overall_status, repair_id, device_id")
      .single();

    if (insertError) {
      return NextResponse.json(
        {
          error: "Failed to save diagnostic report",
          details: insertError.message,
        },
        { status: 500 }
      );
    }

    if (resolvedRepairId) {
      await admin
        .from("repairs")
        .update({
          ai_diagnostic: {
            source: "mobimarket-diag-apk",
            diagnostic_id: inserted.id,
            overall_status: overallStatus,
            passed_count: passedCount,
            failed_count: failedCount,
            skipped_count: skippedCount,
            failed_tests: failedNames,
            is_rooted: data.is_rooted,
            battery_health: data.battery_health ?? null,
            certificate_url: certificateUrl,
            checked_at: inserted.created_at,
          } as unknown as Json,
        })
        .eq("id", resolvedRepairId);
    }

    revalidatePath("/admin/devices");
    revalidatePath("/admin/finance");
    revalidatePath("/admin");
    invalidateShopCache(["catalog"]);

    return NextResponse.json(
      {
        ok: true,
        diagnostic: inserted,
        device: savedDevice,
        certificate_url: certificateUrl,
      },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode");
    const access = await checkDiagnosticsAccess(
      request, mode === "inventory" ? DIAG_WRITE_ROLES : DIAG_READ_ROLES
    );
    if (!access.ok) return NextResponse.json({ error: access.error }, { status: access.status });
    const allowFinance = canSeeMoney(access.role);
    const admin = createAdminClient();

    // Inventory lookup mode for MobiMarket Diag app: lists active phones in database to avoid duplicates
    if (mode === "inventory") {
      const [{ data: devices, error: devError }, { data: accounts }] = await Promise.all([
        admin
          .from("devices")
          .select(
            "id, brand, model, storage, ram, color, imei, serial_number, price, cost_price, condition_grade, battery_health, status"
          )
          .eq("type", "phone")
          .in("status", ["in_stock", "service", "transit"])
          .order("created_at", { ascending: false })
          .limit(100),
        allowFinance
          ? admin.from("cash_registers").select("id, name, type, balance").order("name", { ascending: true })
          : Promise.resolve({ data: [] }),
      ]);

      if (devError) {
        return NextResponse.json({ error: devError.message }, { status: 500 });
      }

      return NextResponse.json({
        devices: (devices ?? []).map((device) => ({
          ...device,
          cost_price: allowFinance ? device.cost_price : null,
        })),
        accounts: accounts ?? [],
      });
    }

    const repairId = searchParams.get("repair_id");
    const deviceId = searchParams.get("device_id");
    const imei = searchParams.get("imei");

    let query = admin
      .from("device_diagnostics")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(25);

    if (repairId) query = query.eq("repair_id", repairId);
    if (deviceId && imei) {
      const safeImei = imei.replace(/[^a-zA-Z0-9_-]/g, "");
      if (safeImei) {
        query = query.or(`device_id.eq.${deviceId},imei.eq.${safeImei}`);
      } else {
        query = query.eq("device_id", deviceId);
      }
    } else if (deviceId) {
      query = query.eq("device_id", deviceId);
    } else if (imei) {
      query = query.eq("imei", imei);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ diagnostics: data });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unknown server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
