"use server";
import { requireRole } from "@/lib/utils/rbac";
import { revalidatePath } from "next/cache";
import { parseDeviceFindings } from "@/lib/device-condition";
import { z } from "zod";
import { invalidateShopCache } from "@/lib/shop-cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import {
  normalizeOldPriceForPrice,
  optionalOldPriceFormSchema,
  optionalPromoBadgeFormSchema,
} from "@/lib/validation/storefront-promo";
import type { ActionState } from "./types";
import type { Database } from "@/types/database";
import { uploadMediaFiles } from "@/lib/supabase/storage";

type DeviceUpdate = Database["public"]["Tables"]["devices"]["Update"];


const deviceSchema = z.object({
  // Сейф тримає дві половини, і закупівля мусить сказати, з якої брати.
  payment_method: z.enum(["cash", "cashless"]).optional().default("cash"),
  type: z.enum(["phone", "tablet", "laptop", "watch", "other"]),
  brand: z.string().min(1, "Бренд обов'язковий"),
  model: z.string().min(1, "Модель обов'язкова"),
  imei: z.string().nullable().optional(),
  price: z.coerce.number().min(0, "Ціна не може бути від'ємною"),
  cost_price: z.coerce.number().min(0, "Собівартість не може бути від'ємною"),
  ram: z.string().nullable().optional(),
  storage: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
  battery_health: z.coerce.number().min(0).max(100).nullable().optional(),
  screen_size: z.string().nullable().optional(),
  cpu: z.string().nullable().optional(),
  gpu: z.string().nullable().optional(),
  needs_repair: z.coerce.boolean().optional().default(false),
  repair_node: z.string().nullable().optional(),
  repair_cost: z.coerce.number().min(0).optional().default(0),
  repair_np_ttn: z.string().nullable().optional(),
  repair_status: z.enum(["pending", "waiting_parts", "in_progress", "completed"]).optional().default("pending"),
  repair_parts_replaced: z.array(
    z.object({
      name: z.string(),
      cost: z.number(),
      origin: z.string(),
      part_id: z.string().nullable().optional()
    })
  ).optional().default([]),
  description: z.string().nullable().optional(),
  is_visible: z.coerce.boolean().optional().default(true),
  old_price: optionalOldPriceFormSchema,
  promo_badge: optionalPromoBadgeFormSchema,
  is_featured: z.coerce.boolean().optional().default(false),
  source: z.enum(["supplier", "trade_in", "buyout", "olx", "customer_return"]).optional().default("supplier"),
  source_reference: z.string().nullable().optional(),
  purchased_from: z.string().nullable().optional(),
  condition_grade: z.enum(["perfect", "good", "fair", "poor", "damaged"]).optional().default("good"),
  condition_description: z.string().nullable().optional(),
  original_box: z.coerce.boolean().optional().default(false),
  accessories_included: z.string().nullable().optional(),
  serial_number: z.string().nullable().optional(),
  warehouse_location: z.string().nullable().optional(),
  warranty_months: z.coerce.number().int().min(0, "Гарантія не може бути від'ємною").max(60).optional().default(3),
  photo_urls: z.array(z.string()).optional().default([]),
});

export async function createDevice(prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const rawParts = formData.get("repair_parts_replaced");
    let parsedParts = [];
    try {
      parsedParts = rawParts ? JSON.parse(rawParts as string) : [];
    } catch {
      // silently ignore invalid JSON — defaults to empty array
    }

    const data = {
      payment_method: formData.get("payment_method") || "cash",
      type: formData.get("type"),
      brand: formData.get("brand"),
      model: formData.get("model"),
      imei: formData.get("imei") || null,
      price: formData.get("price"),
      cost_price: formData.get("cost_price"),
      ram: formData.get("ram") || null,
      storage: formData.get("storage") || null,
      color: formData.get("color") || null,
      battery_health: formData.get("battery_health") || null,
      screen_size: formData.get("screen_size") || null,
      cpu: formData.get("cpu") || null,
      gpu: formData.get("gpu") || null,
      needs_repair: formData.get("needs_repair") === "true",
      repair_node: formData.get("repair_node") || null,
      repair_cost: formData.get("repair_cost") || 0,
      repair_np_ttn: formData.get("repair_np_ttn") || null,
      repair_status: formData.get("repair_status") || "pending",
      repair_parts_replaced: parsedParts,
      description: formData.get("description") || null,
      is_visible: formData.get("is_visible") === "true",
      old_price: formData.get("old_price") ?? null,
      promo_badge: formData.get("promo_badge") ?? null,
      is_featured: formData.get("is_featured") === "true",
      source: formData.get("source") || "supplier",
      source_reference: formData.get("source_reference") || null,
      purchased_from: formData.get("purchased_from") || null,
      condition_grade: formData.get("condition_grade") || "good",
      condition_description: formData.get("condition_description") || null,
      original_box: formData.get("original_box") === "true",
      accessories_included: formData.get("accessories_included") || null,
      serial_number: formData.get("serial_number") || null,
      warehouse_location: formData.get("warehouse_location") || null,
      warranty_months: formData.has("warranty_months") ? formData.get("warranty_months") : 3,
      photo_urls: [], // will be handled after parsing
    };

    const parsed = deviceSchema.parse(data);

    // Read directly-uploaded photo URLs (high-res, bypassing 4MB Server Action body limit)
    const rawPhotoUrlsJson = formData.get("photo_urls_json");
    if (typeof rawPhotoUrlsJson === "string" && rawPhotoUrlsJson.trim() !== "") {
      try {
        const list = JSON.parse(rawPhotoUrlsJson) as unknown;
        if (Array.isArray(list)) {
          parsed.photo_urls = list.filter(
            (u): u is string => typeof u === "string" && u.trim().length > 0,
          );
        }
      } catch {
        // Ignore malformed JSON and fallback to file upload
      }
    }

    // Upload photos if any were attached directly to FormData
    const photoFiles = formData.getAll("photos").filter(f => f instanceof File && f.size > 0) as File[];
    if (photoFiles.length > 0) {
      const uploaded = await uploadMediaFiles(photoFiles, "devices");
      parsed.photo_urls = [...parsed.photo_urls, ...uploaded];
    }

    const supabase = await createClient();

    // Get current user profile for logging
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Неавторизовано: " + (authError?.message || "Користувач не знайдений"));
    }

    /* Джерело оплати — сейф або каса. `safe_id` лишається для сумісності зі
       старими викликами й веде перед `p_source_id`. */
    const sourceTypeRaw = (formData.get("source_type") as string | null) ?? "cash_register";
    let chosenType: "safe" | "cash_register" =
      sourceTypeRaw === "safe" ? "safe" : "cash_register";
    const rawSourceId =
      (formData.get("source_id") as string | null)?.trim() ||
      (formData.get("safe_id") as string | null)?.trim() ||
      null;
    let chosenSafeId = rawSourceId;

    if (!chosenSafeId && parsed.cost_price > 0) {
      const regType = parsed.payment_method === "cashless" ? "cashless" : "repairs";
      const { data: activeReg } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("type", regType)
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (activeReg?.id) {
        chosenSafeId = activeReg.id;
      } else if (regType !== "repairs") {
        const { data: fallbackReg } = await supabase
          .from("cash_registers")
          .select("id")
          .eq("type", "repairs")
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle();
        chosenSafeId = fallbackReg?.id ?? null;
      }
      chosenType = "cash_register";
    }

    if (parsed.cost_price > 0 && !chosenSafeId) {
      throw new Error("Не обрано касу або рахунок для списання собівартості пристрою");
    }

    // 2. Execute ATOMIC RPC for Device Purchase
    const findings = parseDeviceFindings(formData, parsed.photo_urls);
    const procedure = findings ? "register_inspected_device_purchase" : "register_device_purchase";
    // @ts-expect-error The purchase procedures are absent from the generated function map.
    const { data: insertedId, error: rpcError } = await supabase.rpc(procedure, {
      ...(findings ? { p_public_condition: findings } : {}),
      p_type: parsed.type as string,
      p_brand: parsed.brand,
      p_model: parsed.model,
      p_imei: parsed.imei,
      p_price: parsed.price,
      p_cost_price: parsed.cost_price,
      p_ram: parsed.ram,
      p_storage: parsed.storage,
      p_color: parsed.color,
      p_battery_health: parsed.battery_health,
      p_screen_size: parsed.screen_size,
      p_cpu: parsed.cpu,
      p_gpu: parsed.gpu,
      p_needs_repair: parsed.needs_repair,
      p_repair_node: parsed.repair_node,
      p_repair_cost: parsed.repair_cost,
      p_repair_np_ttn: parsed.repair_np_ttn,
      p_repair_status: parsed.repair_status,
      p_repair_parts_replaced: parsed.repair_parts_replaced,
      p_description: parsed.description,
      p_is_visible: parsed.is_visible,
      p_source: parsed.source,
      p_source_reference: parsed.source_reference,
      p_purchased_from: parsed.purchased_from,
      p_condition_grade: parsed.condition_grade,
      p_condition_description: parsed.condition_description,
      p_original_box: parsed.original_box,
      p_accessories_included: parsed.accessories_included,
      p_serial_number: parsed.serial_number,
      p_warehouse_location: parsed.warehouse_location,
      p_photo_urls: parsed.photo_urls,
      // Веде перед `p_source_id`; для каси мусить бути null.
      p_safe_id: chosenType === "safe" ? chosenSafeId : null,
      p_user_id: user.id,
      p_payment_method: parsed.payment_method,
      p_source_type: chosenType,
      p_source_id: chosenSafeId,
    });

    if (findings && rpcError?.code === "PGRST202") {
      throw new Error("Спочатку застосуйте оновлення бази для стану пристроїв. Закупівлю не створено.");
    }
    if (rpcError) throw rpcError;

    const newDeviceId = typeof insertedId === "string" ? insertedId : null;
    const safeOldPrice = normalizeOldPriceForPrice(parsed.old_price, parsed.price);
    if (
      newDeviceId &&
      (safeOldPrice !== null || parsed.promo_badge !== null || parsed.is_featured || formData.has("warranty_months"))
    ) {
      const { error: promoUpdateErr } = await supabase
        .from("devices")
        .update({
          old_price: safeOldPrice,
          promo_badge: parsed.promo_badge,
          is_featured: parsed.is_featured,
          warranty_months: parsed.warranty_months,
        })
        .eq("id", newDeviceId);

      if (promoUpdateErr) throw promoUpdateErr;
    }

    if (parsed.cost_price > 0 && chosenType === "cash_register" && chosenSafeId) {
      const { deductReinvestFund } = await import("../crm-funds");
      await deductReinvestFund(parsed.cost_price);
    }

    revalidatePath("/admin/devices");
    revalidatePath("/admin/finance");
    revalidatePath("/admin");
    revalidatePath("/admin/repairs");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}




export async function updateDevicePrice(
  id: string,
  price: number,
): Promise<ActionState> {
  try {
    if (!Number.isFinite(price) || price < 0) {
      throw new Error("Ціна має бути невід'ємним числом");
    }
    const nextPrice = Math.round(price);
    const supabase = await createClient();

    const { data: existingDevice, error: fetchError } = await supabase
      .from("devices")
      .select("old_price")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!existingDevice) {
      throw new Error("Пристрій не знайдено");
    }

    const updatePayload: DeviceUpdate = { price: nextPrice };
    if (
      existingDevice.old_price !== null &&
      (nextPrice <= 0 || nextPrice >= existingDevice.old_price)
    ) {
      updatePayload.old_price = null;
    }

    const { error } = await supabase
      .from("devices")
      .update(updatePayload)
      .eq("id", id);

    if (error) throw error;

    revalidatePath("/admin/devices");
    revalidatePath("/admin/sales/pos");
    revalidatePath("/admin");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function updateDeviceWarranty(
  id: string,
  warrantyMonths: number,
): Promise<ActionState> {
  try {
    if (!Number.isFinite(warrantyMonths) || warrantyMonths < 0 || warrantyMonths > 60) {
      throw new Error("Гарантія має бути від 0 до 60 місяців");
    }
    const nextWarranty = Math.round(warrantyMonths);
    const supabase = await createClient();

    const { error } = await supabase
      .from("devices")
      .update({ warranty_months: nextWarranty })
      .eq("id", id);

    if (error) throw error;

    revalidatePath("/admin/devices");
    revalidatePath("/admin/sales/pos");
    revalidatePath("/admin");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function updateDeviceStatus(
  id: string,
  status: "in_stock" | "transit" | "service" | "sold" | "returned" | "archived",
  repair_status?: "pending" | "waiting_parts" | "in_progress" | "completed"
): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const updatePayload: DeviceUpdate = { status };
    if (repair_status) {
      updatePayload.repair_status = repair_status;
    }
    
    // Якщо пристрій відправляється в ремонт, автоматично встановлюємо потребу в ремонті
    if (status === "service") {
      updatePayload.needs_repair = true;
      if (!repair_status) {
        updatePayload.repair_status = "pending";
      }
    }
    
    const { error } = await supabase
      .from("devices")
      .update(updatePayload)
      .eq("id", id);

    if (error) throw error;



    revalidatePath("/admin/devices");
    revalidatePath("/admin");
    revalidatePath("/admin/repairs");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function bulkUpdateDevicesStatus(
  ids: string[],
  status: "in_stock" | "transit" | "service" | "sold" | "returned" | "archived"
): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const updatePayload: DeviceUpdate = { status };
    if (status === "service") {
      updatePayload.needs_repair = true;
      updatePayload.repair_status = "pending";
    }
    
    const { error } = await supabase
      .from("devices")
      .update(updatePayload)
      .in("id", ids);

    if (error) throw error;



    revalidatePath("/admin/devices");
    revalidatePath("/admin");
    revalidatePath("/admin/repairs");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function bulkUpdateDevicesTtn(ids: string[], ttn: string): Promise<ActionState> {
  try {
    const supabase = await createClient();
    
    const { data: devices, error: fetchErr } = await supabase
      .from("devices")
      .select("id, notes")
      .in("id", ids);
      
    if (fetchErr) throw fetchErr;
    
    // Group devices by current notes content to minimize UPDATE calls
    const ttnNote = `ТТН закупівлі: ${ttn}`;
    const withExistingTtn: string[] = [];
    const withoutTtn: string[] = [];
    const devicesMap: Record<string, string> = {};

    for (const dev of devices || []) {
      devicesMap[dev.id] = dev.notes || "";
      if ((dev.notes || "").includes("ТТН закупівлі:")) {
        withExistingTtn.push(dev.id);
      } else {
        withoutTtn.push(dev.id);
      }
    }

    // For devices without TTN: append the note (same for all — one UPDATE call)
    if (withoutTtn.length > 0) {
      // Each device may have different existing notes, so we still need per-device updates
      // but batch by groups that have the exact same notes value
      const noteGroups: Record<string, string[]> = {};
      for (const id of withoutTtn) {
        const currentNotes = devicesMap[id];
        const newNotes = currentNotes ? `${currentNotes}\n${ttnNote}` : ttnNote;
        if (!noteGroups[newNotes]) noteGroups[newNotes] = [];
        noteGroups[newNotes].push(id);
      }
      // Batch: one UPDATE per unique note value (typically 1-2 groups)
      for (const [newNotes, groupIds] of Object.entries(noteGroups)) {
        const { error: updErr } = await supabase
          .from("devices")
          .update({ notes: newNotes })
          .in("id", groupIds);
        if (updErr) throw updErr;
      }
    }

    // For devices with existing TTN: replace the TTN line
    if (withExistingTtn.length > 0) {
      const noteGroups: Record<string, string[]> = {};
      for (const id of withExistingTtn) {
        const currentNotes = devicesMap[id];
        const newNotes = currentNotes.replace(/ТТН закупівлі: [^\n]*/g, ttnNote);
        if (!noteGroups[newNotes]) noteGroups[newNotes] = [];
        noteGroups[newNotes].push(id);
      }
      for (const [newNotes, groupIds] of Object.entries(noteGroups)) {
        const { error: updErr } = await supabase
          .from("devices")
          .update({ notes: newNotes })
          .in("id", groupIds);
        if (updErr) throw updErr;
      }
    }
    
    revalidatePath("/admin/devices");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function receiveDeviceFromTransit(
  deviceId: string,
  safeId?: string | null,
  /* Спосіб оплати не має значення за замовчуванням «готівка» просто так:
     ця дія викликається з інтерфейсу, де його питають, і сейф має дві
     половини — списати треба з тієї, якою справді заплатили. */
  paymentMethod: "cash" | "cashless" = "cash",
): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized: " + (authError?.message || ""));

    // 1. Отримуємо дані про пристрій
    const { data: device, error: devErr } = await supabase
      .from("devices")
      .select("id, brand, model, status, cost_price")
      .eq("id", deviceId)
      .single();

    if (devErr || !device) throw new Error("Пристрій не знайдено");
    if (device.status !== "transit") {
      throw new Error("Пристрій не перебуває в дорозі (transit)");
    }

    // 2. Оновлюємо статус пристрою на складі
    const { error: updateErr } = await supabase
      .from("devices")
      .update({ status: "in_stock" })
      .eq("id", deviceId);

    if (updateErr) throw updateErr;

    // 3. Якщо вказано сейф та ціна закупівлі більша за 0, списуємо кошти
    if (safeId) {
      const amount = device.cost_price;
      if (amount > 0) {
        const description = `Прийняття пристрою на склад: ${device.brand} ${device.model}`;
        const { error: deductErr } = await supabase.rpc("purchase_inventory_item", {
          item_type: "device",
          item_id: deviceId,
          safe_id: safeId,
          amount: amount,
          description,
          user_id: user.id,
          payment_method: paymentMethod,
        });
        if (deductErr) throw deductErr;
      }
    }

    revalidatePath("/admin/devices");
    revalidatePath("/admin");
    revalidatePath("/admin/repairs");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}






export async function updateDevice(id: string, prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const rawParts = formData.get("repair_parts_replaced");
    let parsedParts: Array<{ name: string; cost: number; origin: string; part_id?: string | null }> = [];
    try {
      parsedParts = rawParts ? JSON.parse(rawParts as string) : [];
    } catch {
      // silently ignore invalid JSON — defaults to empty array
    }

    const data = {
      payment_method: formData.get("payment_method") || "cash",
      type: formData.get("type"),
      brand: formData.get("brand"),
      model: formData.get("model"),
      imei: formData.get("imei") || null,
      price: formData.get("price"),
      cost_price: formData.get("cost_price"),
      ram: formData.get("ram") || null,
      storage: formData.get("storage") || null,
      color: formData.get("color") || null,
      battery_health: formData.get("battery_health") || null,
      screen_size: formData.get("screen_size") || null,
      cpu: formData.get("cpu") || null,
      gpu: formData.get("gpu") || null,
      needs_repair: formData.get("needs_repair") === "true",
      repair_node: formData.get("repair_node") || null,
      repair_cost: formData.get("repair_cost") || 0,
      repair_np_ttn: formData.get("repair_np_ttn") || null,
      repair_status: formData.get("repair_status") || "pending",
      repair_parts_replaced: parsedParts,
      description: formData.get("description") || null,
      is_visible: formData.get("is_visible") === "true",
      old_price: formData.get("old_price") ?? null,
      promo_badge: formData.get("promo_badge") ?? null,
      is_featured: formData.get("is_featured") === "true",
      source: formData.get("source") || "supplier",
      source_reference: formData.get("source_reference") || null,
      purchased_from: formData.get("purchased_from") || null,
      condition_grade: formData.get("condition_grade") || "good",
      condition_description: formData.get("condition_description") || null,
      original_box: formData.get("original_box") === "true",
      accessories_included: formData.get("accessories_included") || null,
      serial_number: formData.get("serial_number") || null,
      warehouse_location: formData.get("warehouse_location") || null,
      warranty_months: formData.has("warranty_months") ? formData.get("warranty_months") : 3,
      photo_urls: [], // will be handled after parsing
    };

    const parsed = deviceSchema.parse(data);

    const supabase = await createClient();

    // Get current user profile for logging
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Неавторизовано: " + (authError?.message || "Користувач не знайдений"));
    }

    // Check if client sent direct-uploaded photo URLs list (original quality, supports add/remove)
    const rawPhotoUrlsJson = formData.get("photo_urls_json");
    let hasExplicitPhotoList = false;
    if (typeof rawPhotoUrlsJson === "string" && rawPhotoUrlsJson.trim() !== "") {
      try {
        const list = JSON.parse(rawPhotoUrlsJson) as unknown;
        if (Array.isArray(list)) {
          parsed.photo_urls = list.filter(
            (u): u is string => typeof u === "string" && u.trim().length > 0,
          );
          hasExplicitPhotoList = true;
        }
      } catch {
        // Ignore malformed JSON
      }
    }

    // Fallback/addition: upload new photos if attached directly to FormData
    const photoFiles = formData.getAll("photos").filter(f => f instanceof File && f.size > 0) as File[];
    if (photoFiles.length > 0) {
      const newPhotoUrls = await uploadMediaFiles(photoFiles, "devices");
      if (hasExplicitPhotoList) {
        parsed.photo_urls = [...parsed.photo_urls, ...newPhotoUrls];
      } else {
        const { data: existingDevice } = await supabase.from("devices").select("photo_urls").eq("id", id).single();
        const existingPhotos = existingDevice?.photo_urls || [];
        parsed.photo_urls = [...existingPhotos, ...newPhotoUrls];
      }
    } else if (!hasExplicitPhotoList) {
      // Keep existing
      const { data: existingDevice } = await supabase.from("devices").select("photo_urls").eq("id", id).single();
      parsed.photo_urls = existingDevice?.photo_urls || [];
    }

    // `payment_method` описує платіж, а не пристрій — колонки під нього в
    // `devices` немає, тож у запис він не їде.
    const {
      payment_method: _method,
      old_price: parsedOldPrice,
      promo_badge: parsedPromoBadge,
      ...deviceFields
    } = parsed;
    void _method;
    const updatePayload: DeviceUpdate = { ...deviceFields };
    if (formData.has("trade_in_previous")) {
      const allowExchange = formData.has("trade_in_enabled");
      if (String(allowExchange) !== formData.get("trade_in_previous")) {
        const { error } = await supabase.from("devices").select("trade_in_enabled").eq("id", id).single();
        if (error) throw new Error("Не вдалося перевірити налаштування обміну. Перевірте оновлення бази.");
        updatePayload.trade_in_enabled = allowExchange;
      }
    }
    const findings = parseDeviceFindings(formData, parsed.photo_urls);
    if (findings !== undefined) {
      updatePayload.public_condition = findings;
      const { error: schemaError } = await supabase.from("devices").select("public_condition").eq("id", id).single();
      if (schemaError) throw new Error("Не вдалося відкрити дані стану пристрою. Перевірте доступ та оновлення бази.");
    }

    // Отримуємо поточний стан пристрою для обробки списання деталей і промо-ціни
    const { data: existingDeviceData } = await supabase
      .from("devices")
      .select("repair_parts_replaced, status, old_price")
      .eq("id", id)
      .single();

    if (formData.has("old_price")) {
      updatePayload.old_price = normalizeOldPriceForPrice(
        parsedOldPrice,
        parsed.price,
      );
    } else if (
      existingDeviceData?.old_price !== null &&
      existingDeviceData?.old_price !== undefined
    ) {
      updatePayload.old_price = normalizeOldPriceForPrice(
        existingDeviceData.old_price,
        parsed.price,
      );
    }

    if (formData.has("promo_badge")) {
      updatePayload.promo_badge = parsedPromoBadge;
    }

    if (existingDeviceData) {
      const wantToComplete = !parsed.needs_repair || parsed.repair_status === "completed";
      if (wantToComplete && existingDeviceData.status === "service") {
        updatePayload.status = "in_stock";
      }

      const oldParts = (existingDeviceData.repair_parts_replaced || []) as Array<{
        part_id?: string | null;
      }>;
      const newParts = (parsed.repair_parts_replaced || []) as Array<{
        part_id?: string | null;
      }>;

      // Count occurrences of each part_id in old state
      const oldCounts: Record<string, number> = {};
      oldParts.forEach(p => { if (p.part_id) oldCounts[p.part_id] = (oldCounts[p.part_id] || 0) + 1; });

      // Count occurrences in new state
      const newCounts: Record<string, number> = {};
      newParts.forEach(p => { if (p.part_id) newCounts[p.part_id] = (newCounts[p.part_id] || 0) + 1; });

      const allPartIds = new Set([...Object.keys(oldCounts), ...Object.keys(newCounts)]);

      // Adjust stock for the difference
      for (const partId of allPartIds) {
        const oldQty = oldCounts[partId] || 0;
        const newQty = newCounts[partId] || 0;
        const delta = oldQty - newQty; 
        
        if (delta !== 0) {
          await supabase.rpc('adjust_part_stock', {
            p_id: partId,
            amount_delta: delta,
            p_user_id: user.id,
            p_description: delta < 0 
              ? `Використано додатково для пристрою (ID: ${id})` 
              : `Повернуто з пристрою (ID: ${id})`
          });
        }
      }
    }

    const { error } = await supabase.from("devices").update(updatePayload).eq("id", id);
    if (error) throw error;

    // Синхронізуємо unit_cost у sale_items, якщо пристрій було продано
    if (parsed.cost_price !== undefined) {
      await supabase
        .from("sale_items")
        .update({ unit_cost: parsed.cost_price })
        .eq("item_id", id);
    }

    // Обробка фінансового коригування собівартості, якщо користувач обрав дію у модалці
    const adjustmentAction = formData.get("adjustment_action") as string | null;
    const adjustmentSourceType = (formData.get("adjustment_source_type") as string | null) || "safe";
    const adjustmentSourceId = formData.get("adjustment_source_id") as string | null;
    const adjustmentPaymentMethod = (formData.get("adjustment_payment_method") as string | null) || "cash";
    const costDelta = Number(formData.get("cost_delta")) || 0;

    if (adjustmentAction === "apply" && costDelta !== 0 && adjustmentSourceId) {
      const adminSupabase = createAdminClient();
      if (costDelta > 0) {
        // Збільшення закупівлі -> списуємо costDelta з рахунку
        const { data: accData, error: accError } = await supabase.rpc("account_apply", {
          p_type: adjustmentSourceType,
          p_id: adjustmentSourceId,
          p_amount: -costDelta,
          p_method: adjustmentPaymentMethod,
        });
        if (accError) throw accError;

        const resObj = Array.isArray(accData) ? accData[0] : accData;
        const bb = resObj?.o_balance_before ?? null;
        const ba = resObj?.o_balance_after ?? null;
        const method = resObj?.o_method ?? adjustmentPaymentMethod;

        const { error: txError } = await adminSupabase.from("transactions").insert({
          amount: costDelta,
          from_type: adjustmentSourceType,
          from_id: adjustmentSourceId,
          to_type: "external",
          to_id: null,
          reference_type: "device",
          reference_id: id,
          description: `Доплата за закупівлю техніки (+${costDelta} грн): ${parsed.brand} ${parsed.model}`,
          created_by: user.id,
          payment_method: method,
          from_balance_before: bb,
          from_balance_after: ba,
        });
        if (txError) throw txError;
      } else {
        // Зменшення закупівлі -> повертаємо abs(costDelta) у сейф/касу
        const refundAmount = Math.abs(costDelta);
        const { data: accData, error: accError } = await supabase.rpc("account_apply", {
          p_type: adjustmentSourceType,
          p_id: adjustmentSourceId,
          p_amount: refundAmount,
          p_method: adjustmentPaymentMethod,
        });
        if (accError) throw accError;

        const resObj = Array.isArray(accData) ? accData[0] : accData;
        const bb = resObj?.o_balance_before ?? null;
        const ba = resObj?.o_balance_after ?? null;
        const method = resObj?.o_method ?? adjustmentPaymentMethod;

        const { error: txError } = await adminSupabase.from("transactions").insert({
          amount: refundAmount,
          from_type: "external",
          from_id: null,
          to_type: adjustmentSourceType,
          to_id: adjustmentSourceId,
          reference_type: "device",
          reference_id: id,
          description: `Повернення коштів за коригування закупівлі техніки (-${refundAmount} грн): ${parsed.brand} ${parsed.model}`,
          created_by: user.id,
          payment_method: method,
          to_balance_before: bb,
          to_balance_after: ba,
        });
        if (txError) throw txError;
      }
      if (adjustmentSourceType === "cash_register") {
        const { deductReinvestFund } = await import("../crm-funds");
        await deductReinvestFund(costDelta);
      }
    }

    revalidatePath("/admin/devices");
    revalidatePath("/admin");
    revalidatePath("/admin/repairs");
    revalidatePath("/admin/finance");
    revalidatePath("/shop");
    revalidatePath("/shop/catalog");
    revalidatePath(`/shop/device/${id}`);
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function deleteDevice(id: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const supabase = await createClient();
    const { error } = await supabase.from("devices").delete().eq("id", id);
    if (error) throw error;

    revalidatePath("/admin/devices");
    revalidatePath("/admin");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function attachPartToDevice(deviceId: string, partId: string, quantity: number = 1): Promise<ActionState> {
  try {
    const supabase = await createClient();
    
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized: " + (authError?.message || ""));

    const rpcClient = supabase as unknown as {
      rpc: (
        fn: "attach_part_to_device",
        args: {
          p_device_id: string;
          p_part_id: string;
          p_quantity: number;
          p_user_id: string;
        },
      ) => Promise<{ error: { message: string } | null }>;
    };

    const { error: rpcError } = await rpcClient.rpc("attach_part_to_device", {
      p_device_id: deviceId,
      p_part_id: partId,
      p_quantity: quantity,
      p_user_id: user.id
    });

    if (rpcError) throw rpcError;

    revalidatePath("/admin/devices");
    revalidatePath("/admin/inventory");
    revalidatePath("/admin");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

