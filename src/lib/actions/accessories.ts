"use server";
import { requireRole } from "@/lib/utils/rbac";
import { revalidatePath } from "next/cache";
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
import { ACCESSORY_TYPES } from "@/lib/domain-labels";
import { inferAccessorySpecs } from "@/lib/accessories-specs";
import { MONEY_ROLES } from "@/lib/roles";

type AccessoryInsert = Database["public"]["Tables"]["accessories"]["Insert"];
type AccessoryUpdate = Database["public"]["Tables"]["accessories"]["Update"];


const accessorySchema = z.object({
  // Сейф тримає дві половини, і закупівля мусить сказати, з якої брати.
  payment_method: z.enum(["cash", "cashless"]).optional().default("cash"),
  type: z.enum(ACCESSORY_TYPES),
  name: z.string().min(1, "Назва обов'язкова"),
  price: z.coerce.number().min(0),
  cost_price: z.coerce.number().min(0),
  stock: z.coerce.number().min(0),
  warranty_months: z.coerce.number().min(0).optional().default(6),
  description: z.string().nullable().optional(),
  is_visible: z.coerce.boolean().optional().default(true),
  old_price: optionalOldPriceFormSchema,
  promo_badge: optionalPromoBadgeFormSchema,
  is_featured: z.coerce.boolean().optional().default(false),
  source: z
    .enum([
      "supplier",
      "trade_in",
      "buyout",
      "olx",
      "customer_return",
      "marketplace",
      "other",
    ])
    .optional()
    .default("supplier"),
  barcode: z.string().nullable().optional(),
  warehouse_location: z.string().nullable().optional(),
  supplier_sku: z.string().nullable().optional(),
  min_stock: z.coerce.number().min(0).optional().default(3),
  photo_urls: z.array(z.string()).optional().default([]),
  compatible_model: z.string().trim().max(4000).nullable().optional()
    .transform(value => value?.replace(/\s*[\n\r;]+\s*/g, " / ") || null),
  screen_size: z.string().trim().nullable().optional(),
  connector_in: z.string().nullable().optional(),
  connector_out: z.string().nullable().optional(),
  ports_count: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(16).nullable().optional(),
  ),
  power_watts: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z.number().int().min(1).max(500).nullable().optional(),
  ),
}).superRefine((val, ctx) => {
  if (val.type === "screen_protector" && (!val.screen_size || val.screen_size.trim() === "")) {
    ctx.addIssue({
      code: "custom",
      path: ["screen_size"],
      message: "Для захисного скла обов'язково вкажіть діагональ екрана (напр. 6.1\")",
    });
  }
});

export async function createAccessory(prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const data = {
      type: formData.get("type"),
      payment_method: formData.get("payment_method") || "cash",
      name: formData.get("name"),
      price: formData.get("price"),
      cost_price: formData.get("cost_price"),
      stock: formData.get("stock"),
      warranty_months: formData.get("warranty_months") || null,
      description: formData.get("description") || null,
      is_visible: formData.get("is_visible") === "true",
      old_price: formData.get("old_price") ?? null,
      promo_badge: formData.get("promo_badge") ?? null,
      is_featured: formData.get("is_featured") === "true",
      source: formData.get("source") || "supplier",
      barcode: formData.get("barcode") || null,
      warehouse_location: formData.get("warehouse_location") || null,
      supplier_sku: formData.get("supplier_sku") || null,
      min_stock: formData.get("min_stock") || "3",
      compatible_model: formData.get("compatible_model") || null,
      screen_size: (formData.get("screen_size") as string | null)?.trim() || null,
      connector_in: (formData.get("connector_in") as string | null)?.trim() || null,
      connector_out: (formData.get("connector_out") as string | null)?.trim() || null,
      ports_count: formData.get("ports_count") || null,
      power_watts: formData.get("power_watts") || null,
      photo_urls: [], // will be handled after parsing
    };

    const parsed = accessorySchema.parse(data);

    // Upload photos if any
    const photoFiles = formData.getAll("photos").filter(f => f instanceof File && f.size > 0) as File[];
    if (photoFiles.length > 0) {
      parsed.photo_urls = await uploadMediaFiles(photoFiles, "accessories");
    }

    const supabase = await createClient();

    // Get current user profile for logging
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Неавторизовано: " + (authError?.message || "Користувач не знайдений"));
    }

    /* Джерело оплати — сейф або каса. Попередньої перевірки балансу тут
       більше немає: її робить `account_apply` усередині RPC, разом зі
       списанням. Окремий SELECT нічого не гарантував — між ним і списанням
       баланс міг змінитись, — зате давав другий текст помилки для того самого
       правила. */
    const sourceTypeRaw = (formData.get("source_type") as string | null) ?? "safe";
    const sourceType: "safe" | "cash_register" =
      sourceTypeRaw === "cash_register" ? "cash_register" : "safe";
    let sourceId = (formData.get("source_id") as string | null) || (formData.get("safe_id") as string | null);

    let chosenType = sourceType;
    if (!sourceId) {
      const regType = parsed.payment_method === "cashless" ? "cashless" : "repairs";
      const { data: activeReg } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("type", regType)
        .maybeSingle();
      sourceId = activeReg?.id ?? null;
      chosenType = "cash_register";
    }

    const totalCost = parsed.cost_price * parsed.stock;
    const inferred = inferAccessorySpecs(parsed.type, parsed.name);
    const safeOldPrice = normalizeOldPriceForPrice(parsed.old_price, parsed.price);

    // 2. Perform insert
    const { data: inserted, error } = await supabase.from("accessories").insert({
      type: parsed.type,
      name: parsed.name,
      price: parsed.price,
      old_price: safeOldPrice,
      promo_badge: parsed.promo_badge,
      is_featured: parsed.is_featured,
      cost_price: parsed.cost_price,
      stock: parsed.stock,
      warranty_months: parsed.warranty_months,
      description: parsed.description,
      is_visible: parsed.is_visible,
      source: parsed.source,
      barcode: parsed.barcode,
      warehouse_location: parsed.warehouse_location,
      supplier_sku: parsed.supplier_sku ?? null,
      min_stock: parsed.min_stock,
      photo_urls: parsed.photo_urls,
      compatible_model: parsed.compatible_model ?? null,
      screen_size: parsed.screen_size ?? null,
      connector_in: parsed.connector_in ?? inferred.connector_in,
      connector_out: parsed.connector_out ?? inferred.connector_out,
      ports_count: parsed.ports_count ?? inferred.ports_count,
      power_watts: parsed.power_watts ?? inferred.power_watts,
      status: "active"
    } as AccessoryInsert).select("id").single();

    if (error) throw error;

    // 3. Perform safe balance deduction
    if (totalCost > 0 && sourceId && inserted?.id) {
      try {
        const description = `Закупівля аксесуарів: ${parsed.name} (Кількість: ${parsed.stock} шт.)`;
        const { error: rpcErr } = await supabase.rpc("purchase_inventory_item", {
          item_type: "accessory",
          item_id: inserted.id,
          /* Веде перед `p_source_id`; для каси мусить бути null. У згенерованих
             типах поле не nullable — `database.ts` навмисно не
             перегенеровується (див. AGENTS.md). */
          // @ts-expect-error — див. коментар вище
          safe_id: chosenType === "safe" ? sourceId : null,
          amount: totalCost,
          description,
          user_id: user.id,
          payment_method: parsed.payment_method,
          p_source_type: chosenType,
          p_source_id: sourceId,
        });
        if (rpcErr) throw rpcErr;
      } catch (rpcError) {
        // Rollback insert on failure
        await supabase.from("accessories").delete().eq("id", inserted.id);
        throw rpcError;
      }
      if (chosenType === "cash_register") {
        const { deductReinvestFund } = await import("../crm-funds");
        await deductReinvestFund(totalCost);
      }
    }

    revalidatePath("/admin/accessories");
    revalidatePath("/admin");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}



export async function updateAccessory(id: string, prevState: ActionState | null, formData: FormData): Promise<ActionState> {
  try {
    const data = {
      type: formData.get("type"),
      payment_method: formData.get("payment_method") || "cash",
      name: formData.get("name"),
      price: formData.get("price"),
      cost_price: formData.get("cost_price"),
      stock: formData.get("stock"),
      warranty_months: formData.get("warranty_months") || null,
      description: formData.get("description") || null,
      is_visible: formData.get("is_visible") === "true",
      old_price: formData.get("old_price") ?? null,
      promo_badge: formData.get("promo_badge") ?? null,
      is_featured: formData.get("is_featured") === "true",
      source: formData.get("source") || "supplier",
      barcode: formData.get("barcode") || null,
      warehouse_location: formData.get("warehouse_location") || null,
      supplier_sku: formData.get("supplier_sku") || null,
      min_stock: formData.get("min_stock") || "3",
      compatible_model: formData.get("compatible_model") || null,
      screen_size: (formData.get("screen_size") as string | null)?.trim() || null,
      connector_in: (formData.get("connector_in") as string | null)?.trim() || null,
      connector_out: (formData.get("connector_out") as string | null)?.trim() || null,
      ports_count: formData.get("ports_count") || null,
      power_watts: formData.get("power_watts") || null,
      photo_urls: [], // placeholder
    };

    const parsed = accessorySchema.parse(data);

    const supabase = await createClient();
    
    /* `payment_method` описує платіж, а не аксесуар — колонки під нього в
       `accessories` немає, тож у запис він не їде.

       `stock` не їде з іншої причини. Кількість тут змінювалась прямим
       UPDATE — без грошей і без сліду, — і це був єдиний такий шлях у
       системі. Тепер її рухають `purchaseAccessoryStock` і
       `writeOffAccessoryStock`, обидві через RPC із рухом по сейфу й записом
       у `inventory_movements`.

       Відкидаємо саме ТУТ, а не лише в формі: readonly-поле знімається в
       devtools за десять секунд, і дірка, закрита тільки версткою, — це не
       закрита дірка. Форма далі шле поле, і це нормально — схема його
       перевірить, а запис проігнорує. */
    const {
      payment_method: _method,
      stock: _stock,
      photo_urls: _placeholderPhotos,
      old_price: parsedOldPrice,
      promo_badge: parsedPromoBadge,
      ...restAccessoryFields
    } = parsed;
    void _method;
    void _stock;
    void _placeholderPhotos;

    const accessoryFields: AccessoryUpdate = { ...restAccessoryFields };

    // Upload photos if any, and read existing old_price if field wasn't submitted
    const photoFiles = formData.getAll("photos").filter(f => f instanceof File && f.size > 0) as File[];
    const needExisting = photoFiles.length > 0 || !formData.has("old_price");
    const existingAcc = needExisting
      ? (
          await supabase
            .from("accessories")
            .select("photo_urls, old_price")
            .eq("id", id)
            .maybeSingle()
        ).data
      : null;

    if (photoFiles.length > 0) {
      const existingUrls = existingAcc?.photo_urls || [];
      const newUrls = await uploadMediaFiles(photoFiles, "accessories");
      accessoryFields.photo_urls = [...existingUrls, ...newUrls];
    }

    if (formData.has("old_price")) {
      accessoryFields.old_price = normalizeOldPriceForPrice(
        parsedOldPrice,
        parsed.price,
      );
    } else if (
      existingAcc?.old_price !== null &&
      existingAcc?.old_price !== undefined
    ) {
      accessoryFields.old_price = normalizeOldPriceForPrice(
        existingAcc.old_price,
        parsed.price,
      );
    }

    if (formData.has("promo_badge")) {
      accessoryFields.promo_badge = parsedPromoBadge;
    }

    const { error } = await supabase.from("accessories").update(accessoryFields).eq("id", id);
    if (error) throw error;

    // Отримуємо поточного користувача для транзакцій
    const { data: { user } } = await supabase.auth.getUser();

    // Обробка фінансового коригування собівартості для аксесуарів
    const adjustmentAction = formData.get("adjustment_action") as string | null;
    const adjustmentSourceType = (formData.get("adjustment_source_type") as string | null) || "safe";
    const adjustmentSourceId = formData.get("adjustment_source_id") as string | null;
    const adjustmentPaymentMethod = (formData.get("adjustment_payment_method") as string | null) || "cash";
    const costDelta = Number(formData.get("cost_delta")) || 0;

    if (adjustmentAction === "apply" && costDelta !== 0 && adjustmentSourceId && user) {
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
          reference_type: "accessory",
          reference_id: id,
          description: `Доплата за закупівлю аксесуара (+${costDelta} грн): ${parsed.name}`,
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
          reference_type: "accessory",
          reference_id: id,
          description: `Повернення коштів за коригування закупівлі аксесуара (-${refundAmount} грн): ${parsed.name}`,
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

    revalidatePath("/admin/accessories");
    revalidatePath("/admin");
    revalidatePath("/admin/finance");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function deleteAccessory(id: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const supabase = await createClient();
    const { error } = await supabase.from("accessories").delete().eq("id", id);
    if (error) throw error;

    revalidatePath("/admin/accessories");
    revalidatePath("/admin");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function importAccessories(items: unknown[]): Promise<ActionState> {
  try {
    const supabase = await createClient();
    
    const schema = z.array(z.object({
      name: z.string().min(1, "Назва обов'язкова"),
      type: z.enum(ACCESSORY_TYPES),
      price: z.coerce.number().min(0, "Ціна не може бути менше 0"),
      cost_price: z.coerce.number().min(0, "Собівартість не може бути менше 0"),
      stock: z.coerce.number().min(0, "Кількість не може бути менше 0"),
      min_stock: z.coerce.number().min(0).optional().default(3),
      status: z.string().default("active"),
      description: z.string().nullable().optional(),
      is_visible: z.coerce.boolean().optional().default(true),
      old_price: optionalOldPriceFormSchema,
      promo_badge: optionalPromoBadgeFormSchema,
      is_featured: z.coerce.boolean().optional().default(false),
    }));

    const parsed = schema.parse(items);

    // Get current user profile for logging
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Неавторизовано: " + (authError?.message || "Користувач не знайдений"));
    }

    // 1. Calculate total import cost and check balance
    const { data: opexSafe } = await supabase
      .from("safes")
      .select("id, balance, name")
      .eq("type", "opex")
      .single();

    if (!opexSafe) {
      throw new Error("Сейф OPEX для списання коштів не знайдено");
    }

    const totalImportCost = parsed.reduce((sum, item) => sum + (item.cost_price * item.stock), 0);
    if (totalImportCost > 0 && opexSafe.balance < totalImportCost) {
      throw new Error(`Недостатньо коштів на сейфі "${opexSafe.name}". Необхідно: ${totalImportCost} грн, доступно: ${opexSafe.balance} грн`);
    }

    // 2. Perform insert (з авторозпізнаванням характеристик кабелів/блоків/паверів)
    const enrichedItems = parsed.map((item) => {
      const specs = inferAccessorySpecs(item.type, item.name);
      return {
        ...item,
        old_price: normalizeOldPriceForPrice(item.old_price, item.price),
        connector_in: specs.connector_in,
        connector_out: specs.connector_out,
        ports_count: specs.ports_count,
        power_watts: specs.power_watts,
      };
    });
    const { data: inserted, error } = await supabase.from("accessories").insert(enrichedItems).select("id, name, cost_price, stock");
    if (error) throw error;

    // 3. Perform safe balance deduction
    if (inserted && inserted.length > 0) {
      const processedIds: string[] = [];
      try {
        for (const item of inserted) {
          const totalCost = item.cost_price * item.stock;
          if (totalCost > 0) {
            const description = `Імпорт аксесуарів: ${item.name} (Кількість: ${item.stock} шт.)`;
            const { error: rpcErr } = await supabase.rpc("purchase_inventory_item", {
              item_type: "accessory",
              item_id: item.id,
              safe_id: opexSafe.id,
              amount: totalCost,
              description,
              user_id: user.id,
              // Масовий імпорт не питає спосіб оплати — товар заводять
              // списком, а не по факту платежу. Готівка як типовий випадок.
              payment_method: "cash",
            });
            if (rpcErr) throw rpcErr;
            processedIds.push(item.id);
          }
        }
      } catch (rpcError) {
        // Rollback: delete all successfully inserted items from this batch
        await supabase.from("accessories").delete().in("id", inserted.map(i => i.id));
        throw rpcError;
      }
    }

    revalidatePath("/admin/accessories");
    revalidatePath("/admin");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/* ── Рух складу по позиції ───────────────────────────────────────────────────
 *
 * Доти кількість аксесуара змінювала форма редагування — прямим UPDATE, без
 * грошей і без сліду. Кабель у кількості 0 ставав кабелем у кількості 10, сейф
 * не худнув, у реєстрі не зʼявлялось нічого, а «Вартість бізнесу» росла на
 * товар, якого ніхто не купував.
 *
 * Обидві дії — тонкі обгортки над RPC. Уся робота (сейф, реєстр, картка,
 * рух складу) робиться однією транзакцією в Postgres: розрив між цими
 * записами лишив би стан, з якого код не вміє вийти.
 */

const purchaseStockSchema = z.object({
  accessoryId: z.string().uuid(),
  quantity: z.coerce.number().int().positive("Кількість має бути більше 0"),
  unitCost: z.coerce.number().int().min(0),
  /* Собівартість картки ПІСЛЯ приходу. Форма підставляє середньозважену
     (`weightedCost`) і дозволяє її перебити — тому число приходить готовим, а
     не рахується тут удруге. Два місця з однією формулою рано чи пізно
     розійшлись би, і власник побачив би в модалці одне, а в картці інше. */
  newCostPrice: z.coerce.number().int().min(0),
  safeId: z.string().uuid().nullable().optional(),
  /* Джерело — пара (тип, id). Сейф лишається типовим, щоб старі виклики без
     цих полів працювали так само. */
  sourceType: z.enum(["safe", "cash_register"]).default("safe"),
  sourceId: z.string().uuid().nullable().optional(),
  paymentMethod: z.enum(["cash", "cashless"]).default("cash"),
});

export async function purchaseAccessoryStock(
  input: z.input<typeof purchaseStockSchema>,
): Promise<ActionState> {
  try {
    await requireRole(MONEY_ROLES);
    const parsed = purchaseStockSchema.parse(input);
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Неавторизовано: " + (authError?.message || ""));

    /* Джерело питає форма, але типове значення лишається тут, поруч із рештою
       закупівель: `createAccessory` та `importAccessories` беруть OPEX так
       само, і три різні дефолти на одну операцію були б трьома різними
       відповідями на одне питання. */
    let sourceId = parsed.sourceId ?? parsed.safeId ?? null;
    let sourceType = parsed.sourceType;
    if (!sourceId) {
      const regType = parsed.paymentMethod === "cashless" ? "cashless" : "repairs";
      const { data: activeReg } = await supabase
        .from("cash_registers")
        .select("id")
        .eq("type", regType)
        .maybeSingle();
      sourceId = activeReg?.id ?? null;
      sourceType = "cash_register";
    }

    // @ts-expect-error — purchase_accessory_stock немає в згенерованих типах
    // (`database.ts` навмисно не перегенеровується, див. AGENTS.md).
    const { error } = await supabase.rpc("purchase_accessory_stock", {
      p_accessory_id: parsed.accessoryId,
      p_quantity: parsed.quantity,
      p_unit_cost: parsed.unitCost,
      // Веде перед `p_source_id`; для каси мусить бути NULL.
      p_safe_id: sourceType === "safe" ? sourceId : null,
      p_new_cost_price: parsed.newCostPrice,
      p_payment_method: parsed.paymentMethod,
      p_user_id: user.id,
      p_source_type: sourceType,
      p_source_id: sourceId,
    });
    if (error) throw error;

    const totalStockCost = parsed.quantity * parsed.unitCost;
    if (totalStockCost > 0 && sourceType === "cash_register" && sourceId) {
      const { deductReinvestFund } = await import("../crm-funds");
      await deductReinvestFund(totalStockCost);
    }

    revalidatePath("/admin/accessories");
    revalidatePath("/admin/finance");
    revalidatePath("/admin");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

const writeOffStockSchema = z.object({
  accessoryId: z.string().uuid(),
  quantity: z.coerce.number().int().positive("Кількість має бути більше 0"),
  /* `write_off` — товар був і зник (брак, втрата, подарунок).
     `adjustment` — товару ніколи не було, число ввели неправильно.
     Обидва значення вже дозволені CHECK-обмеженням `inventory_movements`. */
  reason: z.enum(["write_off", "adjustment"]),
  note: z.string().max(500).nullable().optional(),
});

export async function writeOffAccessoryStock(
  input: z.input<typeof writeOffStockSchema>,
): Promise<ActionState> {
  try {
    await requireRole(MONEY_ROLES);
    const parsed = writeOffStockSchema.parse(input);
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Неавторизовано: " + (authError?.message || ""));

    // @ts-expect-error — write_off_accessory_stock немає в згенерованих типах.
    const { error } = await supabase.rpc("write_off_accessory_stock", {
      p_accessory_id: parsed.accessoryId,
      p_quantity: parsed.quantity,
      p_reason: parsed.reason,
      p_note: parsed.note ?? null,
      p_user_id: user.id,
    });
    if (error) throw error;

    /* Фінанси перечитуються теж: списання зменшує вартість складу, і міст
       «прибуток → гроші» мусить показати це в той самий момент, інакше на
       сторінці зависне «Нев'язка» до наступного оновлення. */
    revalidatePath("/admin/accessories");
    revalidatePath("/admin/finance");
    revalidatePath("/admin");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Позначає аксесуари як "замовлені" — виставляє purchase_ordered_at = now().
 * Елемент зникає зі списку закупівлі до моменту реального поповнення stock.
 */
export async function markAccessoriesOrdered(ids: string[]): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    if (!ids.length) return { success: true };

    const supabase = await createClient();
    const { error } = await supabase
      .from("accessories")
      .update({ purchase_ordered_at: new Date().toISOString() })
      .in("id", ids);
    if (error) throw error;

    revalidatePath("/admin/accessories");
    revalidatePath("/admin");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/* ── Коригування кількості без списання коштів ───────────────────────────────
 *
 * Два сценарії, одна дія:
 *   • "set"  — зараз фактично N штук (інвентаризація виявила розбіжність).
 *   • "add"  — прийшло N штук безкоштовно (зразки, знайдені, подарунок постачальника).
 *
 * Гроші не рухаються. У `inventory_movements` лягає `reason = 'adjustment'` зі
 * словесним поясненням — без нього «+3 шт» без ціни — слід, з якого нічого
 * не дізнаєшся.
 */

const adjustStockSchema = z.object({
  accessoryId: z.string().uuid(),
  mode: z.enum(["set", "add"]),
  value: z.coerce.number().int().min(0, "Значення не може бути від'ємним"),
  note: z.string().max(500).nullable().optional(),
});

export async function adjustAccessoryStock(
  input: z.input<typeof adjustStockSchema>,
): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const parsed = adjustStockSchema.parse(input);
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Неавторизовано: " + (authError?.message || ""));

    // Отримуємо поточний stock і cost_price
    const { data: acc, error: fetchErr } = await supabase
      .from("accessories")
      .select("stock, cost_price, name")
      .eq("id", parsed.accessoryId)
      .single();
    if (fetchErr) throw fetchErr;
    if (!acc) throw new Error("Аксесуар не знайдено");

    const currentStock = acc.stock ?? 0;
    const newStock = parsed.mode === "set" ? parsed.value : currentStock + parsed.value;
    const quantityChange = newStock - currentStock;

    // Якщо нічого не змінилось — не робимо нічого
    if (quantityChange === 0) return { success: true };

    // 1. Оновлюємо stock аксесуара
    const { error: updateErr } = await supabase
      .from("accessories")
      .update({ stock: newStock })
      .eq("id", parsed.accessoryId);
    if (updateErr) throw updateErr;

    // 2. Лишаємо слід у inventory_movements
    const defaultNote =
      parsed.mode === "set"
        ? `інвентаризація: встановлено ${newStock} шт (було ${currentStock})`
        : `безкоштовне надходження: +${parsed.value} шт`;
    const noteText = parsed.note?.trim()
      ? `${defaultNote}; ${parsed.note.trim()}`
      : defaultNote;

    const { error: moveErr } = await supabase.from("inventory_movements").insert({
      item_type: "accessory",
      item_id: parsed.accessoryId,
      quantity_change: quantityChange,
      reason: "adjustment",
      unit_cost: acc.cost_price ?? 0,
      note: noteText,
      created_by: user.id,
    });
    if (moveErr) throw moveErr;

    revalidatePath("/admin/accessories");
    revalidatePath("/admin/finance");
    revalidatePath("/admin");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

/**
 * Знімає позначку "замовлено" — скидає purchase_ordered_at = NULL.
 * Використовується при ручному очищенні або після реального поповнення складу.
 */
export async function clearPurchaseOrder(ids: string[]): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    if (!ids.length) return { success: true };

    const supabase = await createClient();
    const { error } = await supabase
      .from("accessories")
      .update({ purchase_ordered_at: null })
      .in("id", ids);
    if (error) throw error;

    revalidatePath("/admin/accessories");
    revalidatePath("/admin");
    revalidatePath("/shop");
    invalidateShopCache(["catalog"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}
