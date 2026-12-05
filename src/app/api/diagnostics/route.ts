import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { invalidateShopCache } from "@/lib/shop-cache";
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

function verifyDiagnosticsApiKey(request: NextRequest): boolean {
  const configuredKey = process.env.DIAGNOSTICS_API_KEY;
  if (!configuredKey) return false;

  const headerKey = request.headers.get("x-diagnostics-key");
  const authHeader = request.headers.get("authorization");
  const bearerKey = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : null;

  return headerKey === configuredKey || bearerKey === configuredKey;
}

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

function expectedOcvMv(socPct: number): number {
  const s = Math.max(0, Math.min(100, socPct));
  const table: ReadonlyArray<readonly [number, number]> = [
    [0, 3400],
    [5, 3580],
    [10, 3645],
    [15, 3682],
    [20, 3718],
    [30, 3765],
    [40, 3802],
    [50, 3842],
    [60, 3895],
    [70, 3965],
    [80, 4050],
    [90, 4165],
    [95, 4245],
    [100, 4350],
  ];
  for (let i = 0; i < table.length - 1; i++) {
    const [s0, v0] = table[i];
    const [s1, v1] = table[i + 1];
    if (s >= s0 && s <= s1) {
      const t = (s - s0) / (s1 - s0);
      return Math.round(v0 + t * (v1 - v0));
    }
  }
  return 3850;
}

function calibrateServerBatteryHealth(
  brand: string,
  reportedPct: number | null,
  batteryLevel: number | null,
  sysInfo: Record<string, unknown>
): { healthPct: number | null; esrMohm: number | null; sourceNote: string | null } {
  const designMah =
    typeof sysInfo.batteryDesignMah === "number" ? sysInfo.batteryDesignMah : null;
  const chargeCounterMah =
    typeof sysInfo.batteryChargeCounterMah === "number"
      ? sysInfo.batteryChargeCounterMah
      : null;
  const voltageMv =
    typeof sysInfo.batteryVoltageMv === "number" ? sysInfo.batteryVoltageMv : null;
  const currentMa =
    typeof sysInfo.batteryCurrentMa === "number" ? sysInfo.batteryCurrentMa : null;
  const statusStr =
    typeof sysInfo.batteryStatus === "string" ? sysInfo.batteryStatus : "";
  const isCharging = statusStr.toLowerCase().includes("charg");
  const existingEsr =
    typeof sysInfo.batteryInternalResistanceMohm === "number"
      ? sysInfo.batteryInternalResistanceMohm
      : null;

  let esrMohm = existingEsr;
  if (
    esrMohm === null &&
    batteryLevel !== null &&
    batteryLevel >= 3 &&
    batteryLevel <= 96 &&
    voltageMv !== null &&
    voltageMv >= 3100 &&
    voltageMv <= 4600
  ) {
    const ocv = expectedOcvMv(batteryLevel);
    const deltaMv = voltageMv - ocv;
    const absCurrMa = Math.abs(currentMa ?? 0);
    if (isCharging && deltaMv > 25) {
      const effA = Math.max(350, absCurrMa) / 1000;
      esrMohm = Math.min(2200, Math.max(40, Math.round(deltaMv / effA)));
    } else if (!isCharging && deltaMv < -15 && absCurrMa >= 200) {
      const effA = absCurrMa / 1000;
      esrMohm = Math.min(2200, Math.max(40, Math.round(Math.abs(deltaMv) / effA)));
    } else if (batteryLevel <= 45 && Math.abs(deltaMv) >= 220) {
      const effA = Math.max(450, absCurrMa) / 1000;
      esrMohm = Math.min(2200, Math.max(380, Math.round(Math.abs(deltaMv) / effA)));
    }
  }

  const rawGaugeFullMah =
    chargeCounterMah !== null && batteryLevel !== null && batteryLevel >= 5
      ? Math.round(chargeCounterMah / (batteryLevel / 100))
      : null;

  const isSamsung = brand.trim().toLowerCase() === "samsung";
  const isSynthetic =
    rawGaugeFullMah !== null &&
    designMah !== null &&
    designMah > 0 &&
    rawGaugeFullMah / designMah >= 0.98 &&
    rawGaugeFullMah / designMah <= 1.025 &&
    !isSamsung;

  // 1. If counter is synthetic (e.g. Vivo V2056A reporting 99-100% from SOC * DesignMah), use ESR/OCV model
  if (isSynthetic && esrMohm !== null) {
    let esrHealth =
      esrMohm <= 90
        ? 94
        : esrMohm <= 140
          ? 90
          : esrMohm <= 200
            ? 86
            : esrMohm <= 280
              ? 79
              : esrMohm <= 380
                ? 72
                : esrMohm <= 520
                  ? 63
                  : esrMohm <= 700
                    ? 54
                    : esrMohm <= 950
                      ? 46
                      : 38;
    if (
      batteryLevel !== null &&
      batteryLevel <= 25 &&
      voltageMv !== null &&
      voltageMv >= 4070 &&
      Math.abs(currentMa ?? 0) <= 900
    ) {
      esrHealth = Math.min(esrHealth, 48);
    }
    return {
      healthPct: esrHealth,
      esrMohm,
      sourceNote: `Електрохімічний OCV/ESR аналіз (${esrMohm} mΩ)`,
    };
  }

  // 2. If Samsung with real Coulomb counter (uncalibrated 80-83% due to 9% safety buffer) and healthy ESR
  if (
    isSamsung &&
    rawGaugeFullMah !== null &&
    designMah !== null &&
    designMah > 0 &&
    (reportedPct === null || reportedPct <= 84) &&
    (esrMohm === null || esrMohm <= 180)
  ) {
    const rawRatio = rawGaugeFullMah / designMah;
    if (rawRatio >= 0.76 && rawRatio <= 0.88) {
      const calibratedPct = Math.min(
        100,
        Math.max(1, Math.round((rawGaugeFullMah / 0.912 / designMah) * 100))
      );
      return {
        healthPct: calibratedPct,
        esrMohm,
        sourceNote: "Samsung Coulomb Gauge + OCV калібрування",
      };
    }
  }

  return { healthPct: reportedPct, esrMohm, sourceNote: null };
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

export async function POST(request: NextRequest) {
  try {
    const hasApiKey = verifyDiagnosticsApiKey(request);
    if (!hasApiKey) {
      const supabaseServer = await createClient();
      const {
        data: { user },
      } = await supabaseServer.auth.getUser();
      if (!user) {
        return NextResponse.json(
          { error: "Unauthorized: invalid diagnostics API key" },
          { status: 401 }
        );
      }
    }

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

    const calibratedBattery = calibrateServerBatteryHealth(
      data.device_brand,
      data.intake?.battery_health_pct ??
        (typeof data.system_info.batteryHealthPct === "number"
          ? data.system_info.batteryHealthPct
          : null),
      data.battery_level ?? null,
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
    const resolvedBatteryHealth =
      calibratedBattery.healthPct ??
      data.intake?.battery_health_pct ??
      data.battery_level ??
      null;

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
        cost_price:
          data.intake?.cost_price != null && data.intake.cost_price > 0
            ? data.intake.cost_price
            : existingDevice.cost_price,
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

      resolvedDeviceId = updatedRow.id;
      savedDevice = { ...updatedRow, action: "updated" };
    }
    // 3B. Create new device in `devices` if not found and intake.create_device is enabled
    else if (data.intake?.create_device && !resolvedDeviceId) {
      const initialPhotos = mergeDevicePhotosWithCertificate(
        null,
        certificateUrl
      );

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
        condition_grade:
          data.intake.condition_grade ?? (failedCount === 0 ? "good" : "fair"),
        condition_description: autoDesc,
        cost_price: data.intake.cost_price ?? 0,
        price: data.intake.price ?? 0,
        needs_repair: needsRepair,
        status: "in_stock",
        is_visible: false,
        notes: data.notes ?? null,
        photo_urls: initialPhotos,
        source: "other",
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

    const enrichedSystemInfo: Record<string, unknown> = {
      ...data.system_info,
      rawModelCode:
        typeof data.system_info.rawModelCode === "string" &&
        data.system_info.rawModelCode.length > 0
          ? data.system_info.rawModelCode
          : data.device_model,
      model: cleanMarketingModel,
      ...(calibratedBattery.healthPct !== null
        ? { batteryHealthPct: calibratedBattery.healthPct }
        : {}),
      ...(calibratedBattery.esrMohm !== null
        ? { batteryInternalResistanceMohm: calibratedBattery.esrMohm }
        : {}),
      ...(calibratedBattery.sourceNote
        ? { batteryEstimateSource: calibratedBattery.sourceNote }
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
    const hasApiKey = verifyDiagnosticsApiKey(request);
    if (!hasApiKey) {
      const supabaseServer = await createClient();
      const {
        data: { user },
      } = await supabaseServer.auth.getUser();
      if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }
    }

    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode");
    const admin = createAdminClient();

    // Inventory lookup mode for MobiMarket Diag app: lists active phones in database to avoid duplicates
    if (mode === "inventory") {
      const { data: devices, error: devError } = await admin
        .from("devices")
        .select(
          "id, brand, model, storage, ram, color, imei, serial_number, price, cost_price, condition_grade, battery_health, status"
        )
        .eq("type", "phone")
        .in("status", ["in_stock", "service", "transit"])
        .order("created_at", { ascending: false })
        .limit(100);

      if (devError) {
        return NextResponse.json({ error: devError.message }, { status: 500 });
      }

      return NextResponse.json({ devices: devices ?? [] });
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
