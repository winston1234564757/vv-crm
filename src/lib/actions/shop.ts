"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import {
  notifyStaffNewStorefrontOrder,
  notifyStaffNewTradeInRequest,
} from "@/lib/services/telegram";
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
    fn: "create_public_storefront_order",
    args: CreatePublicStorefrontOrderParams,
  ) => Promise<{
    data: CreatedPublicOrder | null;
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

    const paymentNote: "cod" | "in_store" =
      parsed.delivery_method === "nova_poshta" ? "cod" : "in_store";

    const storefrontRpc = adminClient as unknown as StorefrontRpcClient;
    const { data: orderData, error: rpcError } = await storefrontRpc.rpc(
      "create_public_storefront_order",
      {
        p_customer_name: parsed.customer_name,
        p_customer_phone: parsed.customer_phone,
        p_phone_key: customerPhoneKey,
        p_delivery_method: parsed.delivery_method,
        p_delivery_address: parsed.delivery_address ?? null,
        p_payment_note: paymentNote,
        p_preferred_messenger: parsed.preferred_messenger ?? null,
        p_messenger_contact: parsed.messenger_contact ?? null,
        p_promo_code: parsed.promo_code ?? null,
        p_notes: parsed.notes ?? null,
        p_items: parsed.items.map((item) => ({
          item_type: item.item_type,
          item_id: item.item_id,
          quantity: item.quantity,
        })),
      },
    );

    if (rpcError) throw rpcError;
    if (!orderData) {
      throw new Error("Не вдалося зберегти замовлення. Спробуйте ще раз.");
    }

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

      await notifyStaffNewStorefrontOrder({
        orderNo: orderData.order_no,
        customerName: parsed.customer_name,
        customerPhone: parsed.customer_phone,
        deliveryMethod: parsed.delivery_method,
        deliveryAddress: parsed.delivery_address ?? null,
        preferredMessenger: parsed.preferred_messenger ?? null,
        messengerContact: parsed.messenger_contact ?? null,
        promoCode: parsed.promo_code ?? null,
        notes: parsed.notes ?? null,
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
        "code, title, discount_type, discount_value, min_order_amount, max_discount_amount, applies_to, usage_limit, used_count, starts_at, ends_at",
      )
      .eq("code", code)
      .eq("is_active", true)
      .maybeSingle();

    if (promoError) throw promoError;

    const withinWindow = promo
      ? isWithinScheduleWindow(promo.starts_at, promo.ends_at)
      : false;
    const hasRemainingUses = promo
      ? promo.usage_limit === null || promo.used_count < promo.usage_limit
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

    let resolvedDesiredDeviceId = parsed.desired_device_id;
    let desiredDeviceLabel: string | null = null;
    if (resolvedDesiredDeviceId) {
      const { data: desiredDevice } = await adminClient
        .from("devices")
        .select("id, brand, model, storage")
        .eq("id", resolvedDesiredDeviceId)
        .maybeSingle();

      if (desiredDevice) {
        desiredDeviceLabel =
          [desiredDevice.brand, desiredDevice.model, desiredDevice.storage]
            .filter(Boolean)
            .join(" ") || null;
      } else {
        resolvedDesiredDeviceId = null;
      }
    }

    const { data: inserted, error: insertError } = await adminClient
      .from("trade_in_requests")
      .insert({
        customer_name: parsed.customer_name,
        customer_phone: parsed.customer_phone,
        phone_key: customerPhoneKey,
        device_model: parsed.device_model,
        storage: parsed.storage,
        condition_note: parsed.condition_note,
        battery_health: parsed.battery_health,
        desired_device_id: resolvedDesiredDeviceId,
        preferred_messenger: parsed.preferred_messenger,
        messenger_contact: parsed.messenger_contact,
      })
      .select("id")
      .single();

    if (insertError) throw insertError;
    if (!inserted) {
      throw new Error("Не вдалося зберегти заявку на Trade-In. Спробуйте ще раз.");
    }

    // Сповіщення персоналу виконується best-effort і не відкочує вже створену заявку.
    try {
      await notifyStaffNewTradeInRequest({
        requestId: inserted.id,
        customerName: parsed.customer_name,
        customerPhone: parsed.customer_phone,
        deviceModel: parsed.device_model,
        storage: parsed.storage,
        batteryHealth: parsed.battery_health,
        conditionNote: parsed.condition_note,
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
