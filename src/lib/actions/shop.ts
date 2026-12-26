"use server";

import { createHash } from "node:crypto";
import { workshopModels } from "@/lib/data-repair-models";
import { parseRepairBooking, calculateBooking } from "@/lib/repair-booking";
import { ownsIntakePhotos } from "@/lib/intake-session";
import { assessmentSummary } from "@/lib/trade-assessment";
import { careAmount } from "@/lib/care-sale";
import { parseConfirmation } from "@/lib/shop-confirmation";
import { readShopHolds } from "@/lib/shop-holds";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  notifyStaffNewStorefrontOrder,
  notifyStaffNewTradeInRequest,
} from "@/lib/services/telegram";
import { createStaffNotification } from "@/lib/services/notifications";
import { invalidateShopCache } from "@/lib/shop-cache";
import { isWithinScheduleWindow } from "@/lib/shop-pricing";
import { createAdminClient } from "@/lib/supabase/admin";
import { createSiteRepairFromOrder } from "@/lib/repair-intake";
import { parseError } from "@/lib/utils/errors";
import { phoneKey } from "@/lib/utils/phone";
import { parseShopOrderInput } from "@/lib/validation/shop-order";
import { parsePromoVerificationInput } from "@/lib/validation/storefront-promo";
import { parseTradeInInput } from "@/lib/validation/trade-in";
import type { CreatedPublicOrder } from "@/types/orders";
import type {
  PromoAppliesTo,
  PromoDiscountType,
  ValidatedPromoOffer,
} from "@/types/shop";
import type { ActionState } from "./types";

const INVALID_PROMO_MESSAGE =
  "Промокод недійсний або не застосовується до обраних товарів";

interface RpcErrorLike {
  message: string;
  code?: string;
}

interface CreatePublicStorefrontOrderParams {
  p_customer_name: string;
  p_customer_phone: string;
  p_phone_key: string;
  p_delivery_method: "pickup" | "nova_poshta";
  p_delivery_address: string | null;
  p_payment_note: "cod" | "in_store";
  p_preferred_messenger: "telegram" | "viber" | "whatsapp" | "call" | null;
  p_messenger_contact: string | null;
  p_promo_code: string | null;
  p_notes: string | null;
  p_items: Array<{
    item_type: "device" | "accessory" | "service";
    item_id: string;
    quantity: number;
  }>;
}

interface StorefrontRpcClient {
  rpc: (
    fn: "create_public_storefront_order" | "checkout_shop_order" | "checkout_shop_delivery" | "checkout_shop_care",
    args: CreatePublicStorefrontOrderParams | { p_request_id: string; p_input: Record<string, unknown> },
  ) => Promise<{
    data: (CreatedPublicOrder & { replayed?: boolean }) | null;
    error: RpcErrorLike | null;
  }>;
  from: (table: "client_order_items") => {
    select: (columns: "item_name, quantity") => {
      eq: (
        column: "order_id",
        value: string,
      ) => Promise<{
        data: Array<{ item_name: string; quantity: number }> | null;
        error: RpcErrorLike | null;
      }>;
    };
  };
}

interface PublicRateLimitRpcClient {
  rpc: (
    fn: "check_public_rate_limit",
    args: {
      p_key: string;
      p_window_seconds: number;
      p_max_hits: number;
    },
  ) => Promise<{
    data: boolean | null;
    error: RpcErrorLike | null;
  }>;
}

type AdminSupabaseClient = ReturnType<typeof createAdminClient>;

function extractClientIp(requestHeaders: Headers): string {
  const forwardedFor = requestHeaders.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }

  const realIp = requestHeaders.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

/**
 * Перевіряє персистентний rate-limit у Supabase (`check_public_rate_limit`).
 * При помилці БД відмовляє за принципом fail-closed.
 */
async function checkPublicRateLimit(
  adminClient: AdminSupabaseClient,
  key: string,
  windowSeconds: number,
  maxHits: number,
): Promise<boolean> {
  const rpcClient = adminClient as unknown as PublicRateLimitRpcClient;
  const { data, error } = await rpcClient.rpc("check_public_rate_limit", {
    p_key: key,
    p_window_seconds: windowSeconds,
    p_max_hits: maxHits,
  });

  if (error) {
    console.error("Помилка перевірки публічного rate-limit:", error);
    return false;
  }

  return data === true;
}

function normalizeDiscountType(value: string): PromoDiscountType {
  return value === "fixed" ? "fixed" : "percent";
}

function normalizeAppliesTo(value: string): PromoAppliesTo {
  if (value === "devices" || value === "accessories") {
    return value;
  }
  return "all";
}

/**
 * Публічний Server Action оформлення замовлення з вітрини `/shop`.
 * Перевіряє rate-limit по IP через БД, валідує payload та honeypot, створює замовлення
 * через `create_public_storefront_order` із авторитетними цінами БД.
 */
export async function submitStorefrontOrder(
  input: unknown,
  confirmation?: unknown,
): Promise<ActionState<CreatedPublicOrder>> {
  try {
    const requestHeaders = await headers();
    const clientIp = extractClientIp(requestHeaders);
    const adminClient = createAdminClient();

    const allowed = await checkPublicRateLimit(
      adminClient,
      `order:${clientIp}`,
      600,
      5,
    );
    if (!allowed) {
      return {
        success: false,
        error: "Занадто багато спроб. Зачекайте кілька хвилин і спробуйте ще раз.",
      };
    }

    const parsedResult = parseShopOrderInput(input);
    if (!parsedResult.success) {
      return {
        success: false,
        error: parsedResult.error,
      };
    }

    const parsed = parsedResult.data;
    const customerPhoneKey = phoneKey(parsed.customer_phone);
    if (customerPhoneKey.length !== 9) {
      return {
        success: false,
        error: "Некоректний формат номера телефону",
      };
    }

    const paymentNote =
      parsed.delivery_method === "nova_poshta" ? "cod" : "in_store";

    const storefrontRpc = adminClient as unknown as StorefrontRpcClient;
    const serviceOnly = parsed.items.every(item => item.item_type === "service");
    const check = parseConfirmation(confirmation, parsed);
    if (!serviceOnly && !check) {
      return { success: false, error: "Перевірте склад замовлення, суму та спосіб отримання." };
    }
    const { data: baseOrder, error: rpcError } = serviceOnly
      ? await storefrontRpc.rpc("create_public_storefront_order", {
          p_customer_name: parsed.customer_name,
          p_customer_phone: parsed.customer_phone,
          p_phone_key: customerPhoneKey,
          p_delivery_method: parsed.delivery_method === "nova_poshta" ? "nova_poshta" : "pickup",
          p_delivery_address: parsed.delivery_address ?? null,
          p_payment_note: paymentNote,
          p_preferred_messenger: parsed.preferred_messenger ?? null,
          p_messenger_contact: parsed.messenger_contact ?? null,
          p_promo_code: null,
          p_notes: parsed.notes ?? null,
          p_items: parsed.items,
        })
      : await storefrontRpc.rpc(check?.care?.length ? "checkout_shop_care" : parsed.delivery_method !== "pickup" ? "checkout_shop_delivery" : "checkout_shop_order", {
          p_request_id: check!.requestId,
          p_input: {
            ...parsed,
            ...(check?.care?.length ? {care: check.care} : {}),
            delivery_address: parsed.delivery_method === "pickup" ? null : parsed.delivery_address,
            preferred_messenger: parsed.delivery_method === "pickup" ? parsed.preferred_messenger : null,
            messenger_contact: parsed.delivery_method === "pickup" ? parsed.messenger_contact : null,
            phone_key: customerPhoneKey,
            payment_note: parsed.courier_payment ?? paymentNote,
            items: parsed.items.map((item, i) => ({ ...item, price: check!.prices[i] })),
            expected: check!.expected,
            ...(check!.reservation === "delivery" ? {shipping_free: check!.shippingFree} : {}),
            reservation: check!.reservation,
          },
        });

    if (rpcError) {
      if (rpcError.code === "PGRST202") {
        return { success: false, error: "Оформлення тимчасово недоступне. Ваш вибір збережено. Зв’яжіться з магазином." };
      }
      if (rpcError.code === "MM005") {
        return { success: false, error: "Пропозиція Care 365+ змінилася. Оновіть сторінку й перевірте запит або зніміть його. Замовлення не створено." };
      }
      if (rpcError.code === "MM003") {
        invalidateShopCache(["settings"]);
        return { success: false, error: rpcError.message };
      }
      if (rpcError.code === "MM001" || rpcError.code === "MM002") {
        invalidateShopCache(["catalog", "promo"]);
        return { success: false, error: rpcError.message };
      }
      throw rpcError;
    }
    if (!baseOrder) {
      throw new Error("Не вдалося зберегти замовлення. Спробуйте ще раз.");
    }

    // The RPC verifies the selected prices but returns only goods and delivery, including on replay.
    const orderData = { ...baseOrder, total: baseOrder.total + careAmount(check?.care) };
    if (orderData.replayed) return { success: true, data: orderData };

    // Дочитуємо реальні назви позицій для сповіщення персоналу; збій Telegram
    // ніколи не скасовує вже збережене замовлення.
    try {
      let notificationItems: Array<{ name: string; quantity: number }> =
        parsed.items.map((item) => ({
          name: item.item_type,
          quantity: item.quantity,
        }));

      const { data: savedItems } = await storefrontRpc
        .from("client_order_items")
        .select("item_name, quantity")
        .eq("order_id", orderData.id);

      if (savedItems && savedItems.length > 0) {
        notificationItems = savedItems.map((row) => ({
          name: row.item_name,
          quantity: row.quantity,
        }));
      }

      const hasServiceItem = parsed.items.some((item) => item.item_type === "service");
      if (hasServiceItem) {
        try {
          const serviceNames = notificationItems.map((i) => i.name).filter(Boolean);
          await createSiteRepairFromOrder(adminClient, {
            orderId: orderData.id,
            orderNumber: orderData.order_no,
            customerName: parsed.customer_name,
            customerPhone: parsed.customer_phone,
            serviceNames,
            notes: parsed.notes ?? null,
            messenger: parsed.preferred_messenger ?? null,
            messengerContact: parsed.messenger_contact ?? null,
            estimatedPrice: orderData.total,
          });
          revalidatePath("/admin/repairs");
        } catch (repairError) {
          console.error("Помилка автостворення ремонту із сайту:", repairError);
        }
      }

      await createStaffNotification({
        type: "shop_order",
        title: `Нове замовлення №${orderData.order_no}${check?.care?.length ? " · Запит Care 365+" : ""}`,
        body: `${parsed.customer_name} • ${notificationItems.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(", ")} • ${orderData.total.toLocaleString("uk-UA")} ₴`,
        href: "/admin/orders",
        entityType: "client_order",
        entityId: orderData.id,
        metadata: {
          order_no: orderData.order_no,
          customer_name: parsed.customer_name,
          customer_phone: parsed.customer_phone,
          total: orderData.total,
        },
      });

      await notifyStaffNewStorefrontOrder({
        orderNo: orderData.order_no,
        customerName: parsed.customer_name,
        customerPhone: parsed.customer_phone,
        deliveryMethod: parsed.delivery_method,
        deliveryAddress: parsed.delivery_method !== "pickup" ? parsed.delivery_address ?? null : null,
        shippingFree: check?.shippingFree,
        courierPayment: parsed.courier_payment,
        preferredMessenger: parsed.preferred_messenger ?? null,
        messengerContact: parsed.messenger_contact ?? null,
        promoCode: parsed.promo_code ?? null,
        notes: check?.reservation === "extended"
          ? ["Запит на резерв до 7 днів. Внесок 1 000 грн потребує підтвердження.", parsed.notes].filter(Boolean).join("\n")
          : parsed.notes ?? null,
        total: orderData.total,
        items: notificationItems,
      });
    } catch (telegramError) {
      console.error(
        "Помилка Telegram-сповіщення про замовлення з вітрини:",
        telegramError,
      );
    }

    revalidatePath("/admin/orders");
    revalidatePath("/admin");
    invalidateShopCache(["catalog"]);

    return {
      success: true,
      data: orderData,
    };
  } catch (err) {
    return {
      success: false,
      error: parseError(err),
    };
  }
}

/**
 * Публічний Server Action перевірки промокоду з вітрини `/shop`.
 * Підтримує як партнерські коди (`partners`), так і маркетингові (`shop_promotions`),
 * не розкриваючи PII партнерів або внутрішні ліміти використань.
 */
export async function verifyPromoCodeAction(
  rawInput: unknown,
): Promise<ActionState<ValidatedPromoOffer>> {
  try {
    const parsedResult = parsePromoVerificationInput(rawInput);
    if (!parsedResult.success) {
      return {
        success: false,
        error: parsedResult.error,
      };
    }

    const { code } = parsedResult.data;
    const requestHeaders = await headers();
    const clientIp = extractClientIp(requestHeaders);
    const adminClient = createAdminClient();

    const allowed = await checkPublicRateLimit(
      adminClient,
      `promo:${clientIp}`,
      600,
      10,
    );
    if (!allowed) {
      return {
        success: false,
        error: "Забагато спроб перевірки промокоду. Спробуйте за кілька хвилин.",
      };
    }

    // Порівняння в TS без SQL LIKE/ILIKE запобігає wildcard-колізіям на символах `_` та `%`.
    const { data: activePartners, error: partnersError } = await adminClient
      .from("partners")
      .select("id, promo_code, discount_percent, status")
      .eq("status", "active");

    if (partnersError) throw partnersError;

    const matchedPartner = (activePartners ?? []).find(
      (partner) => partner.promo_code.trim().toUpperCase() === code,
    );

    if (matchedPartner && matchedPartner.discount_percent > 0) {
      return {
        success: true,
        data: {
          code,
          source: "partner",
          title: "Партнерська знижка",
          discountType: "percent",
          discountValue: matchedPartner.discount_percent,
          minOrderAmount: 0,
          maxDiscountAmount: null,
          appliesTo: "all",
          startsAt: null,
          endsAt: null,
        },
      };
    }

    const { data: promo, error: promoError } = await adminClient
      .from("shop_promotions")
      .select(
        "id, code, title, discount_type, discount_value, min_order_amount, max_discount_amount, applies_to, usage_limit, used_count, starts_at, ends_at",
      )
      .eq("code", code)
      .eq("is_active", true)
      .maybeSingle();

    if (promoError) throw promoError;

    const withinWindow = promo
      ? isWithinScheduleWindow(promo.starts_at, promo.ends_at)
      : false;
    const pending = promo && promo.usage_limit !== null
      ? (await readShopHolds(adminClient))["promo:" + promo.id] ?? 0 : 0;
    const hasRemainingUses = promo
      ? promo.usage_limit === null || promo.used_count + pending < promo.usage_limit
      : false;

    if (!promo || !withinWindow || !hasRemainingUses) {
      return {
        success: false,
        error: INVALID_PROMO_MESSAGE,
      };
    }

    return {
      success: true,
      data: {
        code,
        source: "promotion",
        title: promo.title,
        discountType: normalizeDiscountType(promo.discount_type),
        discountValue: promo.discount_value,
        minOrderAmount: promo.min_order_amount,
        maxDiscountAmount: promo.max_discount_amount,
        appliesTo: normalizeAppliesTo(promo.applies_to),
        startsAt: promo.starts_at,
        endsAt: promo.ends_at,
      },
    };
  } catch (err) {
    return {
      success: false,
      error: parseError(err),
    };
  }
}

/**
 * Публічний Server Action подання заявки на Trade-In з вітрини `/shop`.
 */
export async function submitTradeInRequest(
  rawInput: unknown,
  key: string,
): Promise<ActionState<{ id: string }>> {
  try {
    const parsedResult = parseTradeInInput(rawInput);
    if (!parsedResult.success) {
      return {
        success: false,
        error: parsedResult.error,
      };
    }

    const parsed = parsedResult.data;
    const customerPhoneKey = phoneKey(parsed.customer_phone);
    if (customerPhoneKey.length !== 9) {
      return {
        success: false,
        error: "Некоректний формат номера телефону",
      };
    }

    const requestHeaders = await headers();
    const clientIp = extractClientIp(requestHeaders);
    const adminClient = createAdminClient();

    const allowed = await checkPublicRateLimit(
      adminClient,
      `trade_in:${clientIp}`,
      600,
      5,
    );
    if (!allowed) {
      return {
        success: false,
        error: "Забагато заявок на Trade-In. Спробуйте за кілька хвилин.",
      };
    }

    if (!parsed.operation || !parsed.assessment) {
      return { success: false, error: "Оновіть сторінку й вкажіть тип, рік випуску та стан пристрою." };
    }
    if (!(await ownsIntakePhotos(parsed.photo_urls, "trade"))) {
      return { success: false, error: "Поверніться до фото й завантажте їх ще раз або видаліть." };
    }
    if (typeof key !== "string" || !/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(key)) {
      return {success:false,error:"Оновіть форму оцінки."};
    }
    const digest = createHash("sha256").update(JSON.stringify([key,parsed])).digest("hex");
    const findPrior = () => adminClient.from("trade_in_requests").select("id").eq("intake_hash",digest).maybeSingle();
    const prior = await findPrior();
    if (prior.error) return {success:false,error:"Оцінка тимчасово недоступна. Зв’яжіться з магазином."};
    if (prior.data) return {success:true,data:{id:prior.data.id}};
    const resolvedDesiredDeviceId = parsed.desired_device_id;
    let desiredDeviceLabel: string | null = null;
    if (resolvedDesiredDeviceId) {
      const { data: desiredDevice } = await adminClient
        .from("devices")
        .select("id, brand, model, storage")
        .eq("is_visible", true)
        .eq("status", "in_stock")
        .eq("trade_in_enabled", true)
        .gt("price", 0)
        .eq("id", resolvedDesiredDeviceId)
        .maybeSingle();

      if (desiredDevice && !(await readShopHolds(adminClient))["device:" + resolvedDesiredDeviceId]) {
        desiredDeviceLabel =
          [desiredDevice.brand, desiredDevice.model, desiredDevice.storage]
            .filter(Boolean)
            .join(" ") || null;
      } else {
        return { success: false, error: "Обраний товар уже недоступний. Поверніться до вибору обміну й приберіть його." };
      }
    }

    const { data: inserted, error: insertError } = await adminClient
      .from("trade_in_requests")
      .insert({
        intake_hash: digest,
        customer_name: parsed.customer_name,
        customer_phone: parsed.customer_phone,
        phone_key: customerPhoneKey,
        operation: parsed.operation,
        expected_price: parsed.expected_price ?? null,
        assessment: parsed.assessment,
        device_model: parsed.device_model,
        storage: parsed.storage,
        condition_note: parsed.condition_note,
        battery_health: parsed.battery_health,
        desired_device_id: resolvedDesiredDeviceId,
        preferred_messenger: parsed.preferred_messenger,
        messenger_contact: parsed.messenger_contact,
        photo_urls: parsed.photo_urls,
      })
      .select("id")
      .single();

    if (insertError?.code === "23505") {
      const retry = await findPrior();
      if (retry.data) return {success:true,data:{id:retry.data.id}};
    }
    if (insertError) throw insertError;
    if (!inserted) {
      throw new Error("Не вдалося зберегти заявку на Trade-In. Спробуйте ще раз.");
    }

    // Сповіщення персоналу виконується best-effort і не відкочує вже створену заявку.
    await createStaffNotification({
      type: "trade_in",
      title: "Нова заявка на Trade-In",
      body: `${parsed.customer_name} • ${parsed.device_model}${parsed.storage ? ` ${parsed.storage}` : ""}${parsed.expected_price != null ? ` • ~${parsed.expected_price.toLocaleString("uk-UA")} ₴` : ""}`,
      href: "/admin/storefront?tab=trade-in",
      entityType: "trade_in_request",
      entityId: inserted.id,
      metadata: {
        customer_name: parsed.customer_name,
        customer_phone: parsed.customer_phone,
        device_model: parsed.device_model,
      },
    });

    try {
      await notifyStaffNewTradeInRequest({
        requestId: inserted.id,
        customerName: parsed.customer_name,
        customerPhone: parsed.customer_phone,
        deviceModel: parsed.device_model,
        storage: parsed.storage,
        batteryHealth: parsed.battery_health,
        conditionNote: [parsed.condition_note, assessmentSummary(parsed.assessment),
          parsed.expected_price != null ? "Бажана сума — " + parsed.expected_price + " грн" : null].filter(Boolean).join("\n"),
        desiredDeviceLabel,
        preferredMessenger: parsed.preferred_messenger,
        messengerContact: parsed.messenger_contact,
      });
    } catch (telegramError) {
      console.error(
        "Помилка Telegram-сповіщення про заявку Trade-In:",
        telegramError,
      );
    }

    revalidatePath("/admin/storefront");
    revalidatePath("/admin");

    return {
      success: true,
      data: { id: inserted.id },
    };
  } catch (err) {
    return {
      success: false,
      error: parseError(err),
    };
  }
}

/** The workshop confirms the visit and price. No basket reservation or cash movement. */
export async function submitShopRepair(raw: unknown, key: string): Promise<ActionState<CreatedPublicOrder>> {
  try {
    const result = parseRepairBooking(raw);
    if (!result.success) return { success: false, error: result.error };
    const body = result.data;
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(key)) {
      return { success: false, error: "Оновіть форму запису й повторіть спробу." };
    }
    const admin = createAdminClient();
    if (!await checkPublicRateLimit(admin, "repair:" + extractClientIp(await headers()), 600, 5)) {
      return { success: false, error: "Забагато спроб запису. Спробуйте пізніше." };
    }
    if (!await ownsIntakePhotos(body.photos, "repair")) {
      return { success: false, error: "Завантажте фото ще раз або видаліть їх із заявки." };
    }
    const quote = body.calculator ? calculateBooking(body.device_model, body.calculator, await workshopModels()) : null;
    const works = quote?.lines.map(line => line.workLabel) ??
      (body.quickWorks.length ? body.quickWorks : ["Діагностика"]);
    const pickup = body.delivery_method === "pickup";
    const summary = [
      "Пристрій — " + body.device_model,
      quote?.quality && "Клас деталі — " + quote.quality,
      quote && "Орієнтовно " + quote.minimum + "–" + quote.maximum + " грн · " + quote.version,
      ...(quote?.lines.map(line => line.workLabel + " · " + line.minPrice + "–" + line.maxPrice + " грн · " + line.durationLabel) ?? []),
      pickup ? "Побажання щодо візиту — " + (body.visit || "узгодити").replace("T"," ")
        : "Повернення Новою поштою — " + body.delivery_address,
      [body.preferred_messenger, body.messenger_contact].filter(Boolean).join(" · "),
      body.notes,
    ].filter(Boolean).join("\n");
    type Receipt = CreatedPublicOrder & { replayed?: boolean; works: string[]; crm_order_no: string };
    const client = admin as unknown as {
      rpc: (name: "book_shop_repair", args: { p_request_id: string; p_input: Record<string, unknown> }) =>
        Promise<{ data: Receipt | null; error: RpcErrorLike | null }>;
    };
    const { data, error } = await client.rpc("book_shop_repair", {
      p_request_id: key,
      p_input: {
        device_model: body.device_model, service_id: body.service_id, quote, works, summary,
        customer_name: body.customer_name, customer_phone: body.customer_phone, phone_key: phoneKey(body.customer_phone),
        preferred_messenger: body.preferred_messenger, messenger_contact: body.messenger_contact,
        delivery_method: body.delivery_method, delivery_address: pickup ? null : body.delivery_address,
        visit: pickup ? body.visit : null, photos: body.photos,
      },
    });
    if (error || !data) {
      return { success: false, error: error?.code === "P0001" ? error.message :
        "Не вдалося підтвердити запис. Ваші дані збережені у вкладці. Спробуйте ще раз або зателефонуйте." };
    }
    if (!data.replayed) {
      revalidatePath("/admin/repairs");
      revalidatePath("/admin/orders");
      revalidatePath("/admin");
      await createStaffNotification({
        type: "shop_repair",
        title: `Запис на ремонт із сайту №${data.crm_order_no}`,
        body: `${body.customer_name} • ${body.device_model} (${data.works.join(", ")})`,
        href: "/admin/repairs",
        entityType: "client_order",
        entityId: data.id,
        metadata: {
          order_no: data.crm_order_no,
          customer_name: body.customer_name,
          customer_phone: body.customer_phone,
          device_model: body.device_model,
        },
      });

      try {
        await notifyStaffNewStorefrontOrder({
          orderNo: data.crm_order_no, customerName: body.customer_name, customerPhone: body.customer_phone,
          deliveryMethod: body.delivery_method, deliveryAddress: pickup ? null : body.delivery_address,
          preferredMessenger: body.preferred_messenger, messengerContact: body.messenger_contact, promoCode: null,
          notes: summary, total: 0, items: data.works.map(name => ({ name, quantity: 1 })),
        });
      } catch { console.error("Не вдалося сповістити майстра про запис"); }
    }
    return { success: true, data: { id: data.id, order_no: data.order_no, public_token: data.public_token, total: 0 } };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}
