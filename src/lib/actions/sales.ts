"use server";
import { createAdminClient } from "@/lib/supabase/admin";
import { approvedCare, careAmount, careLine } from "@/lib/care-sale";
import { requireRole } from "@/lib/utils/rbac";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { invalidateShopCache } from "@/lib/shop-cache";
import { createClient } from "@/lib/supabase/server";
import { parseError } from "@/lib/utils/errors";
import { isCashless, targetRegisterType } from "@/lib/utils/finance";
import { computePosTotals } from "@/lib/pos-pricing";
import type { ActionState } from "./types";

const saleSchema = z.object({
  is_warranty: z.boolean().optional().default(false),
  customer_id: z.string().uuid().nullable().optional(),
  amount: z.coerce.number().min(0, "Сума не може бути від'ємною"),
  discount: z.coerce.number().min(0).max(100).optional().default(0),
  notes: z.string().optional(),
  item_category: z.enum(["device", "accessory", "service"]),
  item_id: z.string().uuid().nullable().optional(),
  item_name: z.string().optional(),
  is_split: z.coerce.boolean().optional().default(false),
  cash_amount: z.coerce.number().min(0).optional().default(0),
  card_amount: z.coerce.number().min(0).optional().default(0),
  method: z.enum(["cash", "card"]).optional().default("cash"),
  cashless_channel: z.enum(["terminal", "transfer"]).optional().default("terminal"),
  sale_type: z.enum(["online", "retail"]).optional().default("retail"),
  delivery_needed: z.coerce.boolean().optional().default(false),
  delivery_address: z.string().nullable().optional(),
  delivery_tracking: z.string().nullable().optional(),
  warranty_start: z.string().nullable().optional(),
  warranty_end: z.string().nullable().optional(),
  return_reason: z.string().nullable().optional(),
  monobank_payment_id: z.string().nullable().optional(),
  partner_id: z.string().uuid().nullable().optional(),
  promo_code_used: z.string().nullable().optional(),
});

export async function createQuickSale(prevState: ActionState | null, formData: FormData): Promise<ActionState<{ saleId: string }>> {
  try {
    const data = {
      is_warranty: formData.get("is_warranty") === "true",
      customer_id: formData.get("customer_id") || null,
      amount: formData.get("amount"),
      discount: formData.get("discount") || 0,
      notes: formData.get("notes") || "",
      item_category: formData.get("item_category"),
      item_id: formData.get("item_id") || null,
      item_name: formData.get("item_name") || "",
      is_split: formData.get("is_split") === "true",
      cash_amount: formData.get("cash_amount") || 0,
      card_amount: formData.get("card_amount") || 0,
      method: formData.get("method") || "cash",
      cashless_channel: formData.get("cashless_channel") || "terminal",
      sale_type: formData.get("sale_type") || "retail",
      delivery_needed: formData.get("delivery_needed") === "true",
      delivery_address: formData.get("delivery_address") || null,
      delivery_tracking: formData.get("delivery_tracking") || null,
      warranty_start: formData.get("warranty_start") || null,
      warranty_end: formData.get("warranty_end") || null,
      return_reason: formData.get("return_reason") || null,
      monobank_payment_id: formData.get("monobank_payment_id") || null,
      partner_id: formData.get("partner_id") || null,
      promo_code_used: formData.get("promo_code_used") || null,
    };

    const parsed = saleSchema.parse(data);
    if (parsed.is_warranty) {
      parsed.amount = 0;
      parsed.cash_amount = 0;
      parsed.card_amount = 0;
    }
    const supabase = await createClient();

    // 1. Get the current user profile ID for created_by
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (!user) {
      throw new Error("Unauthorized: " + (authError?.message || "User not found"));
    }
    const userId = user.id;

    // 2. Resolve Cash Register automatically based on item category
    // 'accessory' -> accessories, 'device' -> tech, 'service' -> repairs
    const { data: registers, error: regError } = await supabase
      .from("cash_registers")
      .select("id, type");

    if (regError) throw regError;

    const regMap = registers?.reduce((acc, r) => ({ ...acc, [r.type]: r.id }), {} as Record<string, string>) || {};

    // Категорія більше не вирішує сама: карткова частина чека належить
    // рахунку безготівки, готівкова — касі за категорією товару.
    const cashRegType = targetRegisterType("cash", parsed.item_category);
    const targetRegisterId = regMap[cashRegType];
    if (!targetRegisterId) {
      throw new Error(`Касу типу "${cashRegType}" не знайдено в системі.`);
    }

    // Construct the description based on category
    let descriptionText = parsed.notes || "";
    if (parsed.item_category === "service") {
      descriptionText = `Послуга: ${parsed.item_name} ${descriptionText ? `(${descriptionText})` : ""}`;
    } else if (parsed.item_category === "device") {
      descriptionText = `Продаж техніки ${descriptionText ? `(${descriptionText})` : ""}`;
    } else {
      descriptionText = `Продаж аксесуару ${descriptionText ? `(${descriptionText})` : ""}`;
    }

    // Build payment parts. Validation stays in JS to give clear user-facing errors.
    interface PaymentSplitData {
      amount: number;
      method: "cash" | "card" | "transfer";
      cash_register_id: string;
      cashless_channel?: "terminal" | "transfer";
    }

    function registerFor(method: string): string {
      const type = targetRegisterType(method, parsed.item_category);
      const id = regMap[type];
      if (!id) throw new Error(`Касу типу "${type}" не знайдено в системі.`);
      return id;
    }

    const payments: PaymentSplitData[] = [];
    if (parsed.is_split) {
      if (parsed.cash_amount > 0) {
        payments.push({
          amount: parsed.cash_amount,
          method: "cash",
          cash_register_id: registerFor("cash"),
        });
      }
      if (parsed.card_amount > 0) {
        payments.push({
          amount: parsed.card_amount,
          method: "card",
          cash_register_id: registerFor("card"),
          cashless_channel: parsed.cashless_channel,
        });
      }

      const totalSplit = parsed.cash_amount + parsed.card_amount;
      if (Math.abs(totalSplit - parsed.amount) > 1) {
        throw new Error(`Сума частин спліту (${totalSplit} грн) не збігається з сумою до оплати (${parsed.amount} грн)`);
      }
    } else if (parsed.amount > 0) {
      payments.push({
        amount: parsed.amount,
        method: parsed.method,
        cash_register_id: registerFor(parsed.method),
        ...(parsed.method === "card" ? { cashless_channel: parsed.cashless_channel } : {}),
      });
    }

    // Atomic write: sale header + item stock + payment splits + transactions +
    // cash register balance, all in one DB transaction (no partial state on failure).
    // @ts-expect-error - process_quick_sale is not in generated database.ts types
    const { data: newSaleId, error: rpcError } = await supabase.rpc("process_quick_sale", {
      p_is_warranty: parsed.is_warranty,
      p_customer_id: parsed.customer_id ?? null,
      p_amount: parsed.amount,
      p_discount: parsed.discount,
      p_notes: descriptionText,
      p_created_by: userId,
      p_sale_type: parsed.sale_type,
      p_delivery_needed: parsed.delivery_needed,
      p_delivery_address: parsed.delivery_address ?? null,
      p_delivery_tracking: parsed.delivery_tracking ?? null,
      p_warranty_start: parsed.warranty_start ?? null,
      p_warranty_end: parsed.warranty_end ?? null,
      p_return_reason: parsed.return_reason ?? null,
      p_monobank_payment_id: parsed.monobank_payment_id ?? null,
      p_partner_id: parsed.partner_id ?? null,
      p_promo_code_used: parsed.promo_code_used ?? null,
      p_item_category: parsed.item_category,
      p_item_id: parsed.item_id ?? null,
      p_cash_register_id: targetRegisterId,
      p_payments: payments,
    });

    if (rpcError) throw rpcError;

    // Автоматичний розподіл виручки у фонди (готівка, картка, спліт)
    if (parsed.amount > 0) {
      let costPrice = 0;
      if (parsed.item_id && parsed.item_category === "accessory") {
        const { data: acc } = await supabase.from("accessories").select("cost_price").eq("id", parsed.item_id).maybeSingle();
        costPrice = Number(acc?.cost_price) || 0;
      } else if (parsed.item_id && parsed.item_category === "device") {
        const { data: dev } = await supabase.from("devices").select("cost_price, repair_cost").eq("id", parsed.item_id).maybeSingle();
        costPrice = (Number(dev?.cost_price) || 0) + (Number(dev?.repair_cost) || 0);
      }
      const { allocateCashIncome } = await import("./finance");
      await allocateCashIncome({ amount: parsed.amount, costPrice });
    }

    revalidatePath("/admin");
    revalidatePath("/admin/sales");
    revalidatePath("/admin/finance");
    revalidatePath("/admin/analytics");
    revalidatePath("/admin/accessories");
    invalidateShopCache(["catalog", "promo"]);

    return { success: true, data: { saleId: newSaleId as unknown as string } };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

export async function reconcileSaleWithMonobank(saleId: string, monobankPaymentId: string): Promise<ActionState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("sales")
      .update({ monobank_payment_id: monobankPaymentId })
      .eq("id", saleId);
    if (error) throw error;

    revalidatePath("/admin");
    revalidatePath("/admin/finance");
    invalidateShopCache(["catalog", "promo"]);
    return { success: true };
  } catch (err) {
    return { success: false, error: parseError(err) };
  }
}

const multiSaleItemSchema = z.object({
  item_type: z.enum(["device", "accessory", "part", "service"]),
  item_id: z.string().uuid(),
  item_name: z.string().optional(),
  quantity: z.number().int().positive(),
  unit_price: z.number().nonnegative(),
  unit_cost: z.number().nonnegative(),
});

const multiSaleSchema = z.object({
  care: approvedCare.optional(),
  care_confirmed: z.literal(true).optional(),
  customer_id: z.string().uuid().nullable().optional(),
  discount: z.coerce.number().min(0).max(100).optional().default(0),
  fixed_discount: z.coerce.number().int().min(0).optional().default(0),
  notes: z.string().optional(),
  is_split: z.coerce.boolean().optional().default(false),
  cash_amount: z.coerce.number().min(0).optional().default(0),
  card_amount: z.coerce.number().min(0).optional().default(0),
  method: z.enum(["cash", "card", "transfer"]).optional().default("cash"),
  cashless_channel: z.enum(["terminal", "transfer"]).optional().default("terminal"),
  sale_type: z.enum(["online", "retail"]).optional().default("retail"),
  delivery_needed: z.coerce.boolean().optional().default(false),
  delivery_address: z.string().nullable().optional(),
  delivery_tracking: z.string().nullable().optional(),
  warranty_start: z.string().nullable().optional(),
  warranty_end: z.string().nullable().optional(),
  partner_id: z.string().uuid().nullable().optional(),
  promo_code_used: z.string().nullable().optional(),
  link_device_to_customer: z.coerce.boolean().optional().default(false),
  /** Видача клієнтського замовлення: аванс зарахується в цей чек. */
  order_id: z.string().uuid().nullable().optional(),
  items: z.array(multiSaleItemSchema).min(1, "Кошик не може бути порожнім"),
});

/** Аванс замовлення, яким його зарахує чек. */
interface OrderDeposit {
  courier: {fee:number;address:string} | null;
  /** Скільки зарахувати. Нуль — замовлення без авансу. */
  amount: number;
  /** Каса, в якій аванс лежить із дня замовлення. */
  registerId: string | null;
  /** Чим його приймали: каса безготівки означає картку. */
  method: "cash" | "card";
  orderNo: string;
  customerId: string;
}

/**
 * Аванс замовлення — з бази, а не з браузера.
 *
 * Сума, каса й метод беруться з реєстру: клієнт може прислати будь-яке число,
 * а від цього числа залежить, скільки грошей візьмуть із покупця. Каса й метод
 * відновлюються з транзакції авансу — іншого запису про те, куди ті гроші
 * лягли, немає.
 */
async function loadOrderDeposit(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orderId: string,
  saleTotal: number,
): Promise<OrderDeposit> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: order, error } = await (supabase as any)
    .from("client_orders")
    .select("*")
    .eq("id", orderId)
    .maybeSingle();

  if (error) throw error;
  if (!order) throw new Error("Замовлення не знайдено");
  if (order.sale_id) throw new Error("За цим замовленням продаж уже проведено");
  if (order.status === "cancelled") throw new Error("Замовлення скасоване");

  const deposit: number = order.deposit ?? 0;
  const courier = order.delivery_method==="berezivka"
    ? {fee:Number(order.shop_local_fee),address:String(order.delivery_address ?? "")}
    : null;
  if(courier && (![0,100].includes(courier.fee) || order.shop_local_fee==null || !courier.address)) {
    throw new Error("Перевірте умови кур’єрської доставки в замовленні.");
  }
  if (deposit > saleTotal + (courier?.fee ?? 0)) {
    throw new Error(
      `Аванс (${deposit} грн) більший за суму чека (${saleTotal} грн). Здачу з авансу каса не видає — виправте ціни або поверніть різницю окремо.`,
    );
  }

  const base = {
    courier,
    amount: deposit,
    orderNo: order.order_no as string,
    customerId: order.customer_id as string,
  };
  if (deposit === 0) return { ...base, registerId: null, method: "cash" };

  const { data: tx } = await supabase
    .from("transactions")
    .select("to_id")
    .eq("reference_type", "client_order")
    .eq("reference_id", orderId)
    .eq("to_type", "cash_register")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!tx?.to_id) {
    throw new Error("Не знайдено, в яку касу лягав аванс цього замовлення");
  }

  const { data: register } = await supabase
    .from("cash_registers")
    .select("type")
    .eq("id", tx.to_id)
    .single();

  return {
    ...base,
    registerId: tx.to_id,
    method: register && isCashless(register.type) ? "card" : "cash",
  };
}

export async function createMultiSaleAction(prevState: ActionState | null, formDataJson: unknown): Promise<ActionState<{ saleId: string }>> {
  let createdSaleId: string | null = null;
  let careCommitted = false;

  try {
    const parsed = multiSaleSchema.parse(formDataJson);
    const premium = careAmount(parsed.care);
    if (parsed.care) {
      await requireRole(["owner","manager"]);
      if (!parsed.order_id || !parsed.care_confirmed || !Number.isSafeInteger(premium)) {
        throw new Error("Потрібне підтвердження Care 365+ до видачі замовлення.");
      }
    }
    const supabase = await createClient();

    // 1. Get the current user profile ID for created_by
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Unauthorized: " + (authError?.message || "User not found"));
    }
    const userId = user.id;

    // 2. Calculate final amounts
    const subtotal = parsed.items.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);
    const posTotals = computePosTotals({
      subtotal,
      percentDiscount: parsed.discount,
      fixedDiscount: parsed.fixed_discount,
    });
    const itemLines = parsed.items.map((item) => {
      const itemName = item.item_name?.trim() || item.item_id;
      const lineTotal = item.unit_price * item.quantity;
      return `- ${itemName}: ${item.quantity} x ${item.unit_price} грн = ${lineTotal} грн`;
    });

    /* Аванс замовлення. Гроші за нього вже в касі з дня замовлення, тож чек
       пробивається на повну суму, а до сплати лишається різниця. Без цього POS
       збирав з клієнта другий раз усю суму — саме через це замовлення 0006
       принесло в касу 1100 ₴ при виторгу 1000 ₴. */
    const orderDeposit = parsed.order_id
      ? await loadOrderDeposit(supabase, parsed.order_id, posTotals.finalTotal)
      : null;
    const courier = orderDeposit?.courier;
    const finalTotal = posTotals.finalTotal + (courier?.fee ?? 0) + premium;
    for (const row of parsed.care ?? []) itemLines.push(careLine(row)+" · "+row.price+" грн");
    if (courier) itemLines.push("Доставка по Березівці · "+courier.fee+" грн");
    const depositAmount = orderDeposit?.amount ?? 0;
    const amountDue = finalTotal - depositAmount;
    const customerId = orderDeposit ? orderDeposit.customerId : (parsed.customer_id || null);

    const saleNotes = [
      parsed.notes?.trim() || "Мультитоварний продаж POS",
      ...(orderDeposit ? [`Видача замовлення #${orderDeposit.orderNo}`] : []),
      "Позиції:",
      ...itemLines
    ].join("\n");

    // 3. Resolve Cash Registers
    const { data: registers, error: regError } = await supabase
      .from("cash_registers")
      .select("id, type");

    if (regError) throw regError;
    const regMap = registers?.reduce((acc, r) => ({ ...acc, [r.type]: r.id }), {} as Record<string, string>) || {};

    // 4. Prepare JSON payload for Items
    const rpcItems = parsed.items.map(item => ({
      item_type: item.item_type,
      item_id: item.item_id,
      quantity: item.quantity,
      unit_price: item.unit_price,
      unit_cost: item.unit_cost,
    }));

    // 5. Prepare JSON payload for Payments (Calculate split proportions)
    let techSubtotal = 0;
    let accSubtotal = 0;
    let repSubtotal = 0;

    parsed.items.forEach((item) => {
      const lineTotal = item.unit_price * item.quantity;
      if (item.item_type === "device") techSubtotal += lineTotal;
      else if (item.item_type === "accessory") accSubtotal += lineTotal;
      else repSubtotal += lineTotal; // parts & services route to repairs cash register
    });

    techSubtotal += premium;
    const totalLinesSum = techSubtotal + accSubtotal + repSubtotal;
    // Округлюємо межі часток один раз. Два незалежних округлення
    // половинок непарної суми раніше додавали до чека зайву гривню.
    let remaining = amountDue;
    let techRemaining = totalLinesSum > 0 ? Math.round(amountDue * techSubtotal / totalLinesSum) : 0;
    let goodsRemaining = totalLinesSum > 0
      ? Math.round(amountDue * (techSubtotal + accSubtotal) / totalLinesSum)
      : 0;

    interface PaymentSplitData {
      amount: number;
      method: "cash" | "card" | "transfer";
    }
    const payments: PaymentSplitData[] = [];
    if (parsed.is_split) {
      if (parsed.cash_amount > 0) payments.push({ amount: parsed.cash_amount, method: "cash" });
      if (parsed.card_amount > 0) payments.push({ amount: parsed.card_amount, method: "card" });
      const totalSplit = parsed.cash_amount + parsed.card_amount;
      if (!Number.isInteger(parsed.cash_amount) || !Number.isInteger(parsed.card_amount)) {
        throw new Error("Вкажіть суми готівки й картки у цілих гривнях");
      }
      if (totalSplit !== amountDue) {
        throw new Error(`Сума частин спліту (${totalSplit} грн) не збігається з сумою до оплати (${amountDue} грн)`);
      }
    } else if (amountDue > 0) {
      payments.push({ amount: amountDue, method: parsed.method });
    }

    const rpcPayments = [];
    // amountDue === 0 (повністю знижений продаж або чек, повністю покритий
    // авансом) → жодних нових оплат, інакше ділення на нуль дає NaN, який
    // просочується у суми транзакцій.
    for (const p of payments) {
      if (amountDue <= 0) break;
      const tech = Math.round(p.amount * techRemaining / remaining);
      const goods = Math.round(p.amount * goodsRemaining / remaining);
      const distribution = [
        { type: "tech", amount: tech },
        { type: "accessories", amount: goods - tech },
        { type: "repairs", amount: p.amount - goods },
      ];
      remaining -= p.amount;
      techRemaining -= tech;
      goodsRemaining -= goods;

      for (const dist of distribution) {
        if (!(dist.amount > 0)) continue;

        const category =
          dist.type === "tech" ? "device" : dist.type === "accessories" ? "accessory" : "service";
        const regType = targetRegisterType(p.method, category);
        const targetRegisterId = regMap[regType];
        // Пропустити рядок означало б створити продаж із нульовою оплатою:
        // виторг записано, грошей ніде, помилки нема. Швидкий продаж у цьому
        // ж файлі кидає — тут має бути так само.
        if (!targetRegisterId) {
          throw new Error(`Касу типу "${regType}" не знайдено в системі.`);
        }

        const paymentMethodText = p.method === "cash" ? "Готівка" : p.method === "card" ? "Картка" : "Переказ";
        const catText = dist.type === "tech" ? "Техніка" : dist.type === "accessories" ? "Аксесуари" : "Послуги";

        // Рядки лишаються розбитими по категоріях навіть коли всі вони їдуть
        // на один рахунок: категорія — єдине, що потім пояснює, за що гроші.
        rpcPayments.push({
          amount: dist.amount,
          method: p.method,
          cash_register_id: targetRegisterId,
          ...(p.method === "cash"
            ? {}
            : { cashless_channel: p.method === "transfer" ? "transfer" : parsed.cashless_channel }),
          description: `${parsed.notes || "POS Продаж"}: ${catText} [Оплата: ${paymentMethodText}]`
        });
      }
    }

    // 6. Execute ATOMIC RPC 
    const saleInput = {
      p_customer_id: customerId,
      p_total_amount: finalTotal,
      p_discount: posTotals.effectiveDiscountPercent,
      p_notes: saleNotes,
      p_sale_type: parsed.sale_type,
      p_delivery_needed: !!courier || parsed.delivery_needed,
      p_delivery_address: courier?.address || parsed.delivery_address || null,
      p_delivery_tracking: parsed.delivery_tracking || null,
      p_warranty_start: parsed.warranty_start || null,
      p_warranty_end: parsed.warranty_end || null,
      p_partner_id: parsed.partner_id || null,
      p_promo_code_used: parsed.promo_code_used || null,
      p_user_id: userId,
      p_items: rpcItems,
      p_payments: rpcPayments,
      p_order_id: parsed.order_id || null,
      p_deposit: depositAmount,
      p_deposit_method: orderDeposit?.method ?? null,
      p_deposit_register_id: orderDeposit?.registerId ?? null
    };
    const { data: saleId, error: rpcError } = parsed.care
      ? await createAdminClient().rpc("checkout_care_sale", {
          p_actor:userId, p_sale:saleInput, p_care:parsed.care,
        })
      // @ts-expect-error - process_pos_sale is missing from database.ts types
      : await supabase.rpc("process_pos_sale",saleInput);

    if (rpcError?.code === "MM006") throw new Error("Перевірте суму оплати, клас захисту й стан замовлення. Чек не проведено.");
    if (rpcError) throw rpcError;
    createdSaleId = saleId as unknown as string;
    careCommitted = !!premium;

    // Автоматичний розподіл виручки у фонди (усі способи оплати)
    const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0);
    // Care receipts already posted both funds atomically in checkout_care_sale.
    if (totalPaid > 0 && !premium) {
      const totalCost = parsed.items.reduce((sum, it) => sum + (it.unit_cost * it.quantity), 0);
      const paidRatio = finalTotal > 0 ? Math.min(1, totalPaid / finalTotal) : 1;
      const allocatedCost = Math.round(totalCost * paidRatio);
      const { allocateCashIncome } = await import("./finance");
      await allocateCashIncome({ amount: totalPaid, costPrice: allocatedCost });
    }

    revalidatePath("/admin");
    revalidatePath("/admin/sales");
    revalidatePath("/admin/finance");
    revalidatePath("/admin/analytics");
    revalidatePath("/admin/accessories");
    invalidateShopCache(["catalog", "promo"]);
    revalidatePath("/admin/parts");
    revalidatePath("/admin/devices");
    if (parsed.order_id) revalidatePath("/admin/orders");

    if (customerId && parsed.link_device_to_customer) {
      // Find device name from items for linking if requested
      const devItem = parsed.items.find(i => i.item_type === "device");
      if (devItem) {
        await supabase
          .from("customers")
          .update({ device_name: devItem.item_name || "Пристрій" })
          .eq("id", customerId);
        revalidatePath("/admin/customers");
      }
    }

    return { success: true, data: { saleId: createdSaleId! } };
  } catch (err) {
    console.error("MultiSaleAction Error:", err);
    if (createdSaleId && careCommitted) return {success:true,data:{saleId:createdSaleId}};
    if (createdSaleId) {
      const supabase = await createClient();
      /* `delete_sale`, а не `.delete()` по таблиці: голе видалення рядка лишає
         склад списаним, гроші в касі й — з появою замовлень — замовлення
         «виконаним» без чека. RPC відкочує все це разом. */
      const { error: undoError } = await supabase.rpc("delete_sale", {
        sale_id_to_delete: createdSaleId,
      });
      if (undoError) console.error("MultiSaleAction rollback failed:", undoError);
    }
    return { success: false, error: parseError(err) };
  }
}

async function ensureNoCareReversal(saleId:string) {
  const {data,error}=await createAdminClient().from("sales").select("shop_care_paid").eq("id",saleId).single();
  if (error) throw new Error("Не вдалося перевірити захист у чеку.");
  if (data?.shop_care_paid) throw new Error("Для цього чека потрібно окремо погодити перенесення або повернення Care 365+ та звірити фонди.");
}

export async function processRefundAction(saleId: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const supabase = await createClient();

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized: " + (authError?.message || "User not found"));

    const { data: saleRow } = await supabase
      .from("sales")
      .select("total_amount, sale_items(unit_cost, quantity)")
      .eq("id", saleId)
      .maybeSingle();

    await ensureNoCareReversal(saleId);
    const { error } = await supabase.rpc("refund_sale", {
      sale_id_to_refund: saleId
    });

    if (error) throw error;

    if (saleRow?.total_amount && saleRow.total_amount > 0) {
      const items = (saleRow.sale_items as { unit_cost: number; quantity: number }[] | null) ?? [];
      const costPrice = items.reduce((s, it) => s + (Number(it.unit_cost) || 0) * (Number(it.quantity) || 1), 0);
      const { reverseCashIncome } = await import("./finance");
      await reverseCashIncome({ amount: saleRow.total_amount, costPrice });
    }

    revalidatePath("/admin");
    revalidatePath("/admin/sales");
    revalidatePath("/admin/finance");
    invalidateShopCache(["catalog", "promo"]);

    return { success: true };
  } catch (err) {
    console.error("processRefundAction Error:", err);
    return { success: false, error: parseError(err) };
  }
}

export async function deleteSaleAction(saleId: string): Promise<ActionState> {
  try {
    await requireRole(["owner", "manager"]);
    const supabase = await createClient();

    // 1. Authenticate user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (!user) {
      throw new Error("Unauthorized: " + (authError?.message || "User not found"));
    }

    // 2. Fetch user role
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      throw new Error("Не вдалося перевірити права доступу користувача.");
    }

    // 3. Enforce authorization rules (only owner or manager)
    if (profile.role !== "owner" && profile.role !== "manager") {
      throw new Error("Недостатньо прав для видалення продажів. Ця дія дозволена тільки власникам та менеджерам.");
    }

    const { data: saleRow } = await supabase
      .from("sales")
      .select("total_amount, status, sale_items(unit_cost, quantity)")
      .eq("id", saleId)
      .maybeSingle();

    await ensureNoCareReversal(saleId);
    // 4. Invoke the atomic stored procedure to delete the sale and revert all dependencies
    const { error: rpcError } = await supabase.rpc("delete_sale", {
      sale_id_to_delete: saleId
    });

    if (rpcError) throw rpcError;

    if (saleRow && saleRow.status === "completed" && saleRow.total_amount > 0) {
      const items = (saleRow.sale_items as { unit_cost: number; quantity: number }[] | null) ?? [];
      const costPrice = items.reduce((s, it) => s + (Number(it.unit_cost) || 0) * (Number(it.quantity) || 1), 0);
      const { reverseCashIncome } = await import("./finance");
      await reverseCashIncome({ amount: saleRow.total_amount, costPrice });
    }

    // 5. Revalidate cache for layouts and tables
    revalidatePath("/admin");
    revalidatePath("/admin/sales");
    revalidatePath("/admin/finance");
    revalidatePath("/admin/accessories");
    revalidatePath("/admin/parts");
    revalidatePath("/admin/devices");
    invalidateShopCache(["catalog", "promo"]);

    return { success: true };
  } catch (err) {
    console.error("deleteSaleAction Error:", err);
    return { success: false, error: parseError(err) };
  }
}

