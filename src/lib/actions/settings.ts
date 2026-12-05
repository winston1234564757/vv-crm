"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { invalidateShopCache } from "@/lib/shop-cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseError } from "@/lib/utils/errors";
import type { ActionState } from "./types";

const distributionPartSchema = z.object({
  opex: z.coerce.number().min(0).max(100, "Частка має бути від 0 до 100%"),
  growth: z.coerce.number().min(0).max(100, "Частка має бути від 0 до 100%"),
  net_profit: z.coerce.number().min(0).max(100, "Частка має бути від 0 до 100%"),
});

/**
 * Порожнє поле має ставати null, а не 0 — нуль означав би «ціль нуль», а не
 * «ціль не задано». Це відрізняє ці поля від часток розподілу вище, які завжди
 * мають числове значення.
 */
const optionalMoney = z
  .union([z.string(), z.number(), z.null()])
  .transform((v) => {
    if (v === null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
  });

const settingsSchema = z.object({
  shop_name: z.string().min(2, "Назва магазину має містити хоча б 2 символи"),
  reinvest_percent: z.coerce.number().min(0).max(100).optional(),
  profit_percent: z.coerce.number().min(0).max(100).optional(),
  tech_opex: z.coerce.number().optional(),
  tech_growth: z.coerce.number().optional(),
  tech_profit: z.coerce.number().optional(),
  acc_opex: z.coerce.number().optional(),
  acc_growth: z.coerce.number().optional(),
  acc_profit: z.coerce.number().optional(),
  rep_opex: z.coerce.number().optional(),
  rep_growth: z.coerce.number().optional(),
  rep_profit: z.coerce.number().optional(),
  target_daily: optionalMoney,
  target_monthly: optionalMoney,
});

export async function updateSettingsAction(
  prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  try {
    const rawData = {
      shop_name: formData.get("shop_name"),
      reinvest_percent: formData.get("reinvest_percent"),
      profit_percent: formData.get("profit_percent"),
      tech_opex: formData.get("tech_opex"),
      tech_growth: formData.get("tech_growth"),
      tech_profit: formData.get("tech_profit"),
      acc_opex: formData.get("acc_opex"),
      acc_growth: formData.get("acc_growth"),
      acc_profit: formData.get("acc_profit"),
      rep_opex: formData.get("rep_opex"),
      rep_growth: formData.get("rep_growth"),
      rep_profit: formData.get("rep_profit"),
      target_daily: formData.get("target_daily"),
      target_monthly: formData.get("target_monthly"),
    };

    const parsed = settingsSchema.parse(rawData);

    // Validate 2-point fund distribution if provided
    let reinvestPct = parsed.reinvest_percent ?? 40;
    let profitPct = parsed.profit_percent ?? 60;
    if (parsed.reinvest_percent !== undefined && parsed.profit_percent !== undefined) {
      if (reinvestPct + profitPct !== 100) {
        throw new Error("Сума часток Реінвесту та Прибутку має складати рівно 100%");
      }
    }

    // Validate legacy splits if provided
    const techSplit = distributionPartSchema.parse({
      opex: parsed.tech_opex ?? 30,
      growth: parsed.tech_growth ?? reinvestPct,
      net_profit: parsed.tech_profit ?? profitPct,
    });

    const accSplit = distributionPartSchema.parse({
      opex: parsed.acc_opex ?? 35,
      growth: parsed.acc_growth ?? reinvestPct,
      net_profit: parsed.acc_profit ?? profitPct,
    });

    const repSplit = distributionPartSchema.parse({
      opex: parsed.rep_opex ?? 20,
      growth: parsed.rep_growth ?? reinvestPct,
      net_profit: parsed.rep_profit ?? profitPct,
    });

    const supabase = await createClient();

    // Check authorization
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Неавторизовано");

    // Fetch user profile to verify role
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "owner") {
      throw new Error("Тільки власник може змінювати налаштування системи");
    }

    // Update keys using admin client to bypass RLS policies for global settings
    const adminSupabase = createAdminClient();
    const updates = [
      adminSupabase.from("settings").upsert({ key: "shop_name", value: parsed.shop_name }, { onConflict: "key" }),
      adminSupabase.from("settings").upsert({ key: "distribution_tech", value: techSplit }, { onConflict: "key" }),
      adminSupabase.from("settings").upsert({ key: "distribution_accessories", value: accSplit }, { onConflict: "key" }),
      adminSupabase.from("settings").upsert({ key: "distribution_repairs", value: repSplit }, { onConflict: "key" }),
      adminSupabase.from("settings").upsert(
        { key: "finance_distribution_shares", value: { reinvest_percent: reinvestPct, profit_percent: profitPct } },
        { onConflict: "key" }
      ),
      adminSupabase.from("settings").upsert(
        { key: "sales_targets", value: { daily: parsed.target_daily, monthly: parsed.target_monthly } },
        { onConflict: "key" }
      ),
    ];

    const results = await Promise.all(updates);
    for (const res of results) {
      if (res.error) throw res.error;
    }

    revalidatePath("/admin");
    revalidatePath("/admin/finance");
    revalidatePath("/admin/settings");
    invalidateShopCache(["settings"]);

    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function updateProfileRoleAction(
  profileId: string,
  role: string
): Promise<ActionState> {
  try {
    const validRoles = ["owner", "manager", "sales", "technician"];
    if (!validRoles.includes(role)) {
      throw new Error("Невалідна роль користувача");
    }

    const supabase = await createClient();

    // Check authorization
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Неавторизовано");

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "owner") {
      throw new Error("Тільки власник може змінювати ролі користувачів");
    }

    if (profileId === user.id) {
      throw new Error("Ви не можете змінити власну роль");
    }

    // Check if we are demoting an owner, and ensure at least one owner remains
    const { data: profileToChange } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", profileId)
      .single();

    if (profileToChange?.role === "owner" && role !== "owner") {
      const { count } = await supabase
        .from("profiles")
        .select("*", { count: "exact", head: true })
        .eq("role", "owner");

      if (count !== null && count <= 1) {
        throw new Error("Не можна понизити останнього власника в системі");
      }
    }

    const { error } = await supabase
      .from("profiles")
      .update({ role })
      .eq("id", profileId);

    if (error) throw error;

    revalidatePath("/admin/settings");
    invalidateShopCache(["settings"]);

    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

const receiptTemplateSchema = z.object({
  title: z.string().min(2, "Заголовок шаблону має містити хоча б 2 символи").max(100, "Заголовок шаблону занадто довгий (макс. 100 символів)"),
  show_seller: z.preprocess((val) => val === "true" || val === true, z.boolean()),
  show_buyer: z.preprocess((val) => val === "true" || val === true, z.boolean()),
  warranty_text: z.string().min(2, "Текст гарантії має містити хоча б 2 символи").max(3000, "Текст гарантії занадто довгий (макс. 3000 символів)"),
  show_qr: z.preprocess((val) => val === "true" || val === true, z.boolean()),
});

/**
 * Умови гарантії по категоріях товару — тільки для чека продажу.
 *
 * Порожній рядок дозволений і означає «взяти стандартний текст»: інакше власник,
 * який захотів прибрати свою правку, не мав би способу повернутись до дефолту,
 * окрім як переписати його з пам'яті.
 */
const saleWarrantyByCategorySchema = z.object({
  device: z.string().max(3000, "Текст гарантії занадто довгий (макс. 3000 символів)"),
  accessory: z.string().max(3000, "Текст гарантії занадто довгий (макс. 3000 символів)"),
  part: z.string().max(3000, "Текст гарантії занадто довгий (макс. 3000 символів)"),
  service: z.string().max(3000, "Текст гарантії занадто довгий (макс. 3000 символів)"),
});

/**
 * Printer parameters are hardware facts, so the bounds are the command set's,
 * not a product preference: `ESC t n` takes one byte, `GS ( k` accepts a module
 * size of 1..16. Coerced from strings because they arrive as form fields.
 */
const printerSettingsSchema = z.object({
  codepage_index: z.coerce.number().int().min(0).max(255),
  codepage: z.enum(["cp1251", "cp866", "cp1125"]),
  columns: z.coerce.number().int().min(16, "Замало символів у рядку").max(96),
  qr_module_size: z.coerce.number().int().min(1).max(16),
  feed_lines: z.coerce.number().int().min(0).max(20),
  cut: z.preprocess((val) => val === "true" || val === true, z.boolean()),
});

const receiptSettingsSchema = z.object({
  company_name: z.string().min(2, "Назва компанії має містити хоча б 2 символи").max(100, "Назва компанії занадто довга (макс. 100 символів)"),
  company_subtitle: z.string().min(2, "Підзаголовок має містити хоча б 2 символи").max(150, "Підзаголовок занадто довгий (макс. 150 символів)"),
  address: z.string().min(2, "Адреса має містити хоча б 2 символи").max(200, "Адреса занадто довга (макс. 200 символів)"),
  phone: z.string().min(2, "Телефон має містити хоча б 2 символи").max(50, "Телефон занадто довгий (макс. 50 символів)"),
  footer_text: z.string().min(2, "Текст підвалу має містити хоча б 2 символи").max(3000, "Текст підвалу занадто довгий (макс. 3000 символів)"),
  templates: z.object({
    sale: receiptTemplateSchema.extend({ warranty_by_category: saleWarrantyByCategorySchema }),
    repair_acceptance: receiptTemplateSchema,
    repair_warranty: receiptTemplateSchema,
  }),
  printer: printerSettingsSchema,
});

export async function updateReceiptSettingsAction(
  prevState: ActionState | null,
  formData: FormData
): Promise<ActionState> {
  try {
    const rawData = {
      company_name: formData.get("company_name"),
      company_subtitle: formData.get("company_subtitle"),
      address: formData.get("address"),
      phone: formData.get("phone"),
      footer_text: formData.get("footer_text"),
      templates: {
        sale: {
          title: formData.get("sale_title"),
          show_seller: formData.get("sale_show_seller") === "true",
          show_buyer: formData.get("sale_show_buyer") === "true",
          warranty_text: formData.get("sale_warranty_text"),
          warranty_by_category: {
            device: formData.get("sale_warranty_device") ?? "",
            accessory: formData.get("sale_warranty_accessory") ?? "",
            part: formData.get("sale_warranty_part") ?? "",
            service: formData.get("sale_warranty_service") ?? "",
          },
          show_qr: formData.get("sale_show_qr") === "true",
        },
        repair_acceptance: {
          title: formData.get("repair_acceptance_title"),
          show_seller: formData.get("repair_acceptance_show_seller") === "true",
          show_buyer: formData.get("repair_acceptance_show_buyer") === "true",
          warranty_text: formData.get("repair_acceptance_warranty_text"),
          show_qr: formData.get("repair_acceptance_show_qr") === "true",
        },
        repair_warranty: {
          title: formData.get("repair_warranty_title"),
          show_seller: formData.get("repair_warranty_show_seller") === "true",
          show_buyer: formData.get("repair_warranty_show_buyer") === "true",
          warranty_text: formData.get("repair_warranty_warranty_text"),
          show_qr: formData.get("repair_warranty_show_qr") === "true",
        },
      },
      printer: {
        codepage_index: formData.get("printer_codepage_index"),
        codepage: formData.get("printer_codepage"),
        columns: formData.get("printer_columns"),
        qr_module_size: formData.get("printer_qr_module_size"),
        feed_lines: formData.get("printer_feed_lines"),
        cut: formData.get("printer_cut") === "true",
      },
    };

    const parsed = receiptSettingsSchema.parse(rawData);

    const supabase = await createClient();

    // Check authorization
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error("Неавторизовано");

    // Fetch user profile to verify role
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "owner") {
      throw new Error("Тільки власник може змінювати налаштування системи");
    }

    const adminSupabase = createAdminClient();
    const { error } = await adminSupabase
      .from("settings")
      .upsert({ key: "receipt_settings", value: parsed }, { onConflict: "key" });

    if (error) throw error;

    revalidatePath("/admin");
    revalidatePath("/admin/settings");
    invalidateShopCache(["settings"]);

    return { success: true };
  } catch (err) {
    if (err instanceof z.ZodError) {
      const detailedErrors = err.issues.map(issue => `${issue.path.join(".")}: ${issue.message}`).join("; ");
      return { success: false, error: detailedErrors };
    }
    return { success: false, error: parseError(err) };
  }
}
