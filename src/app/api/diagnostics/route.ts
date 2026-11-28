import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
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
  create_device: z.boolean().default(false),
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
    let resolvedDeviceId = data.device_id ?? null;
    const resolvedRepairId = data.repair_id ?? null;

    if (!resolvedDeviceId && data.imei) {
      const { data: matchedDevice } = await admin
        .from("devices")
        .select("id")
        .eq("imei", data.imei)
        .limit(1)
        .maybeSingle();
      if (matchedDevice) {
        resolvedDeviceId = matchedDevice.id;
      }
    }

    let createdDevice: { id: string; brand: string | null; model: string | null; price: number } | null = null;

    // Intake mode: create new device in `devices` table for sale
    if (data.intake?.create_device && !resolvedDeviceId) {
      const needsRepair = data.intake.needs_repair ?? failedCount > 0;
      const failedNames = data.results
        .filter((r) => r.status === "failed")
        .map((r) => r.name);

      const autoDesc =
        data.intake.condition_description ||
        (failedNames.length > 0
          ? `Діагностика APK: виявлено зауваження (${failedNames.join(", ")})`
          : `Діагностика APK: пройдено ${passedCount} тестів`);

      const deviceInsert: Database["public"]["Tables"]["devices"]["Insert"] = {
        brand: data.device_brand,
        model: data.device_model,
        type: "smartphone",
        imei: data.imei ?? null,
        serial_number: data.serial_number ?? null,
        ram: data.intake.ram ?? (data.ram_total_gb ? `${Math.round(data.ram_total_gb)} GB` : null),
        storage: data.intake.storage ?? (data.storage_total_gb ? `${Math.round(data.storage_total_gb)} GB` : null),
        cpu: data.intake.cpu ?? null,
        screen_size: data.intake.screen_size ?? null,
        color: data.intake.color ?? null,
        battery_health: data.intake.battery_health_pct ?? data.battery_level ?? null,
        condition_grade: data.intake.condition_grade ?? (failedCount === 0 ? "good" : "fair"),
        condition_description: autoDesc,
        cost_price: data.intake.cost_price ?? 0,
        price: data.intake.price ?? 0,
        needs_repair: needsRepair,
        status: needsRepair ? "diagnosing" : "in_stock",
        is_visible: false,
        notes: data.notes ?? null,
        source: "other",
      };

      const { data: newDevice, error: deviceError } = await admin
        .from("devices")
        .insert(deviceInsert)
        .select("id, brand, model, price")
        .single();

      if (deviceError) {
        return NextResponse.json(
          { error: "Failed to create device in inventory", details: deviceError.message },
          { status: 500 }
        );
      }

      resolvedDeviceId = newDevice.id;
      createdDevice = newDevice;
    }

    const { data: inserted, error: insertError } = await admin
      .from("device_diagnostics")
      .insert({
        repair_id: resolvedRepairId,
        device_id: resolvedDeviceId,
        imei: data.imei ?? null,
        serial_number: data.serial_number ?? null,
        device_brand: data.device_brand,
        device_model: data.device_model,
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
        system_info: data.system_info as unknown as Json,
        tester_name: data.tester_name ?? null,
        notes: data.notes ?? null,
        app_version: data.app_version ?? null,
      })
      .select("id, created_at, overall_status, repair_id, device_id")
      .single();

    if (insertError) {
      return NextResponse.json(
        { error: "Failed to save diagnostic report", details: insertError.message },
        { status: 500 }
      );
    }

    if (resolvedRepairId) {
      const failedNames = data.results
        .filter((r) => r.status === "failed")
        .map((r) => r.name);

      await admin
        .from("repairs")
        .update({
          ai_diagnostic: {
            source: "android-diagnostics-apk",
            diagnostic_id: inserted.id,
            overall_status: overallStatus,
            passed_count: passedCount,
            failed_count: failedCount,
            skipped_count: skippedCount,
            failed_tests: failedNames,
            is_rooted: data.is_rooted,
            battery_health: data.battery_health ?? null,
            checked_at: inserted.created_at,
          } as unknown as Json,
        })
        .eq("id", resolvedRepairId);
    }

    return NextResponse.json(
      {
        ok: true,
        diagnostic: inserted,
        device: createdDevice,
      },
      { status: 201 }
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error";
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
    const repairId = searchParams.get("repair_id");
    const deviceId = searchParams.get("device_id");
    const imei = searchParams.get("imei");

    const admin = createAdminClient();
    let query = admin
      .from("device_diagnostics")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(25);

    if (repairId) query = query.eq("repair_id", repairId);
    if (deviceId) query = query.eq("device_id", deviceId);
    if (imei) query = query.eq("imei", imei);

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ diagnostics: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
