"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { careAmount, careKey, careLine, careLines } from "@/lib/care-sale";
import { createMultiSaleAction } from "@/lib/actions/sales";
import { createCustomer } from "@/lib/actions/customers";
import { validatePromoCode } from "@/lib/actions/partners";
import ReceiptPrintModal from "@/components/ui/ReceiptPrintModal";
import { cn } from "@/lib/utils/cn";
import { uah } from "@/lib/utils/money";
import { extractOrderOnlineDiscount } from "@/lib/pos-pricing";
import type { CashlessChannel } from "@/lib/utils/cashless-fee";

import {
  Customer,
  CashRegister,
  Device,
  Accessory,
  Part,
  Service,
  LastSaleData,
} from "./pos-types";
import { DEFAULT_WARRANTY_TERM, warrantyWindow, type WarrantyTerm } from "./pos-warranty";
import { prefillFromOrder, type CheckoutOrder } from "./order-prefill";
import { usePOSCart } from "./usePOSCart";
import { usePOSCatalog } from "./usePOSCatalog";
import { POSCatalog } from "./POSCatalog";
import { POSCartSidebar } from "./POSCartSidebar";

export function POSClient({
  customers,
  devices,
  accessories,
  parts,
  services,
  order = null,
}: {
  customers: Customer[];
  cashRegisters: CashRegister[];
  devices: Device[];
  accessories: Accessory[];
  parts: Part[];
  services: Service[];
  order?: CheckoutOrder | null;
}) {
  const router = useRouter();

  const request = useRef<string | null>(null);
  const [prefill] = useState(() =>
    order ? prefillFromOrder(order, { devices, accessories, parts, services }) : null,
  );
  const onlineDiscount = extractOrderOnlineDiscount(order);

  const {
    cart,
    discount,
    setDiscount,
    fixedDiscount,
    setFixedDiscount,
    posTotals,
    cartSubtotal,
    finalTotal: merchandiseTotal,
    addToCart,
    updateQty,
    updatePrice,
    clearCart,
  } = usePOSCart(prefill?.cart ?? [], onlineDiscount.fixedDiscount);

  const catalog = usePOSCatalog(devices, accessories, parts, services, cart);

  const [choices,setChoices] = useState<string[]>([]);
  const care = (order?.care ?? []).filter(r=>choices.includes(careKey(r)));
  const premium = careAmount(care);
  const finalTotal = merchandiseTotal + (order?.courier?.fee ?? 0) + premium;
  const depositApplied = order?.deposit ?? 0;
  const amountDue = finalTotal - depositApplied;

  const [activeMobileTab, setActiveMobileTab] = useState<"catalog" | "cart">(
    order ? "cart" : "catalog",
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    order?.customer_id ?? "",
  );
  const [notes, setNotes] = useState<string>("");
  const [warrantyTerm, setWarrantyTerm] = useState<WarrantyTerm>(DEFAULT_WARRANTY_TERM);

  const [isSplit, setIsSplit] = useState<boolean>(false);
  const [cashAmount, setCashAmount] = useState<string>("");
  const [cardAmount, setCardAmount] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "transfer">(order?.courier?.payment === "manager_link" ? "card" : "cash");
  const [cashlessChannel, setCashlessChannel] = useState<CashlessChannel>("terminal");

  const [promoCode, setPromoCode] = useState<string>(onlineDiscount.promoCode ?? "");
  const [partnerId, setPartnerId] = useState<string>(onlineDiscount.partnerId ?? "");
  const [promoMessage, setPromoMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);
  const [linkDeviceToCustomer, setLinkDeviceToCustomer] = useState<boolean>(true);

  // New customer creation state
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustEmail, setNewCustEmail] = useState("");
  const [custError, setCustError] = useState("");
  const [localCustomers, setLocalCustomers] = useState<Customer[]>(customers);

  // Form Submitting Action state
  const [pending, setPending] = useState(false);
  const [successSaleId, setSuccessSaleId] = useState<string | null>(null);
  const [completedOrderNo, setCompletedOrderNo] = useState<string | null>(null);
  const [lastSaleData, setLastSaleData] = useState<LastSaleData | null>(null);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [actionError, setActionError] = useState<string>("");

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    setCashAmount(Math.max(0, amountDue).toString());
    setCardAmount("0");
  }, [amountDue]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const handleCheckPromo = async () => {
    if (!promoCode.trim()) return;
    setPromoMessage(null);
    const res = await validatePromoCode(promoCode.trim());
    if (res.success && res.partner) {
      setPartnerId(res.partner.id);
      setDiscount(res.partner.discount_percent);
      setPromoMessage({
        text: `Промокод успішний! Знижка ${res.partner.discount_percent}% від ${res.partner.name}`,
        type: "success",
      });
    } else {
      setPartnerId("");
      setPromoMessage({ text: res.error || "Недійсний промокод", type: "error" });
    }
  };

  const handleCreateCustomer = async () => {
    if (!newCustName.trim() || !newCustPhone.trim()) return;
    setCustError("");
    const formData = new FormData();
    formData.set("name", newCustName);
    formData.set("phone", newCustPhone);
    formData.set("email", newCustEmail);
    const res = await createCustomer({ success: false, error: "" }, formData);
    if (res.success && res.data) {
      const created = res.data as Customer;
      setLocalCustomers((prev) => [...prev, created]);
      setSelectedCustomerId(created.id);
      setDiscount(created.discount_percent || 0);
      setShowNewCustomer(false);
      setNewCustName("");
      setNewCustPhone("");
      setNewCustEmail("");
    } else {
      setCustError(res.error || "Помилка створення клієнта");
    }
  };

  const handleCustomerChange = (customerId: string) => {
    if (customerId === "__new__") {
      setShowNewCustomer(true);
      setSelectedCustomerId("");
      return;
    }
    setSelectedCustomerId(customerId);
    const cust = localCustomers.find((c) => c.id === customerId);
    setDiscount(cust ? cust.discount_percent : 0);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || pending) return;
    if (premium && !window.confirm("Покупець погодив Care 365+ за "+premium.toLocaleString("uk-UA")+" грн? Загалом до сплати з урахуванням внеску "+amountDue.toLocaleString("uk-UA")+" грн. Підтверджуйте після отримання коштів.")) return;
    setPending(true);
    setActionError("");

    const warranty = warrantyWindow(warrantyTerm);

    request.current ??= crypto.randomUUID();
    const payload = {
      request_id: request.current,
      customer_id: selectedCustomerId || null,
      discount,
      fixed_discount: fixedDiscount,
      notes,
      warranty_start: warranty.start,
      warranty_end: warranty.end,
      is_split: isSplit,
      cash_amount: isSplit ? parseFloat(cashAmount) || 0 : 0,
      card_amount: isSplit ? parseFloat(cardAmount) || 0 : 0,
      method: paymentMethod,
      cashless_channel: cashlessChannel,
      sale_type: "retail",
      delivery_needed: !!order?.courier,
      delivery_address: order?.courier?.address ?? null,
      partner_id: partnerId || null,
      promo_code_used: promoCode.trim() || null,
      link_device_to_customer: linkDeviceToCustomer,
      order_id: order?.id ?? null,
      ...(care.length ? {care,care_confirmed:true} : {}),
      items: cart.map((c) => ({
        item_type: c.item_type,
        item_id: c.id,
        item_name: c.name,
        quantity: c.quantity,
        unit_price: c.unit_price,
        unit_cost: c.unit_cost,
      })),
    };

    let res;
    try {
      res = await createMultiSaleAction(null, payload);
    } catch {
      setActionError("Зв’язок перервано. Перевірте журнал або повторіть той самий чек без змін.");
      return;
    } finally {
      setPending(false);
    }

    if (res.success && res.data) {
      request.current = null;
      setLastSaleData({
        id: res.data.saleId,
        created_at: new Date().toISOString(),
        customer_name:
          localCustomers.find((c) => c.id === selectedCustomerId)?.name ||
          "Роздрібний покупець (Гість)",
        customer_phone:
          localCustomers.find((c) => c.id === selectedCustomerId)?.phone || "",
        seller_name: "Адміністратор",
        items: [...cart.map((c) => ({
          name: c.name,
          quantity: c.quantity,
          unit_price: c.unit_price,
          total_price: c.unit_price * c.quantity,
          item_type: c.item_type,
        })), ...careLines(care), ...(order?.courier?.fee ? [{name:"Доставка по Березівці", quantity:1,unit_price:order.courier.fee,total_price:order.courier.fee,item_type:"service" as const}] : [])],
        total_amount: finalTotal,
        discount: posTotals.effectiveDiscountPercent,
        deposit: depositApplied,
        order_no: order?.order_no,
        register_name: "Основна каса",
        warranty_end: warranty.end,
      });
      setSuccessSaleId(res.data.saleId);
      setCompletedOrderNo(order?.order_no ?? null);
      setChoices([]);
      clearCart();
      setFixedDiscount(0);
      setNotes("");
      setPromoCode("");
      setPartnerId("");
      setDiscount(0);
      router.refresh();
    } else {
      setActionError(res.error || "Помилка при проведенні продажу.");
    }
  };

  return (
    <div className="flex flex-col gap-4 w-full">
      {/* Мобільний перемикач: Вітрина / Кошик */}
      <div className="grid grid-cols-2 gap-1.5 rounded-[var(--radius-md)] border border-border bg-surface p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setActiveMobileTab("catalog")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-[var(--radius-sm)] py-2.5 text-xs font-semibold transition-colors cursor-pointer",
            activeMobileTab === "catalog"
              ? "bg-ink text-inverse-ink"
              : "text-muted hover:text-ink",
          )}
        >
          <span>Вітрина</span>
          <span className="tabular text-[11px] opacity-75">({catalog.counts.all})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveMobileTab("cart")}
          className={cn(
            "flex items-center justify-center gap-2 rounded-[var(--radius-sm)] py-2.5 text-xs font-semibold transition-colors cursor-pointer",
            activeMobileTab === "cart"
              ? "bg-ink text-inverse-ink"
              : "text-muted hover:text-ink",
          )}
        >
          <span>Кошик</span>
          {cart.length > 0 && (
            <span className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold tabular text-on-accent">
              {cart.length} · {uah(finalTotal)}
            </span>
          )}
        </button>
      </div>

      {/* Робочий простір POS: ліворуч Вітрина (60%), праворуч Кошик (40%) */}
      <div className="flex flex-col lg:flex-row items-start gap-4 w-full">
        <POSCatalog
          activeMobileTab={activeMobileTab}
          activeCategory={catalog.activeCategory}
          setActiveCategory={catalog.setActiveCategory}
          activeAccessoryCategory={catalog.activeAccessoryCategory}
          setActiveAccessoryCategory={catalog.setActiveAccessoryCategory}
          searchQuery={catalog.searchQuery}
          setSearchQuery={catalog.setSearchQuery}
          counts={catalog.counts}
          filteredCatalogEntries={catalog.filteredCatalogEntries}
          addToCart={addToCart}
        />

        <POSCartSidebar
          activeMobileTab={activeMobileTab}
          cart={cart}
          cartSubtotal={cartSubtotal}
          discount={discount}
          setDiscount={setDiscount}
          fixedDiscount={fixedDiscount}
          setFixedDiscount={setFixedDiscount}
          finalTotal={finalTotal}
          clearCart={clearCart}
          order={order}
          careCost={premium}
          careOptions={order?.care?.length ? <fieldset disabled={pending} className="space-y-2 rounded-xl border border-border bg-surface p-3">
            <legend className="font-semibold">Запит Care 365+</legend>
            <p className="text-xs">Оберіть лише захист, який покупець погодив до видачі. Ціна фіксована.</p>
            {order.care.map(r=><label key={careKey(r)} className="flex cursor-pointer items-center gap-2 py-2 text-sm">
              <input type="checkbox" checked={choices.includes(careKey(r))} className="size-5 shrink-0 accent-accent"
                onChange={e=>{
                  const checked=e.target.checked;
                  setChoices(prev=>checked ? [...prev,careKey(r)] : prev.filter(k=>k!==careKey(r)));
                  setCashAmount("");setCardAmount("");
                }}/>
              <span>{careLine(r)} · {r.price.toLocaleString("uk-UA")} грн</span>
            </label>)}
          </fieldset> : null}
          orderUnmatched={prefill?.unmatched ?? []}
          depositApplied={depositApplied}
          amountDue={amountDue}
          updateQty={updateQty}
          updatePrice={updatePrice}
          addToCart={addToCart}
          recommendations={catalog.recommendations}
          showNewCustomer={showNewCustomer}
          setShowNewCustomer={setShowNewCustomer}
          newCustName={newCustName}
          setNewCustName={setNewCustName}
          newCustPhone={newCustPhone}
          setNewCustPhone={setNewCustPhone}
          newCustEmail={newCustEmail}
          setNewCustEmail={setNewCustEmail}
          custError={custError}
          handleCreateCustomer={handleCreateCustomer}
          selectedCustomerId={selectedCustomerId}
          handleCustomerChange={handleCustomerChange}
          localCustomers={localCustomers}
          isSplit={isSplit}
          setIsSplit={setIsSplit}
          paymentMethod={paymentMethod}
          setPaymentMethod={setPaymentMethod}
          cashlessChannel={cashlessChannel}
          setCashlessChannel={setCashlessChannel}
          cashAmount={cashAmount}
          setCashAmount={setCashAmount}
          cardAmount={cardAmount}
          setCardAmount={setCardAmount}
          promoCode={promoCode}
          setPromoCode={setPromoCode}
          promoMessage={promoMessage}
          handleCheckPromo={handleCheckPromo}
          actionError={actionError}
          pending={pending}
          handleCheckout={handleCheckout}
          linkDeviceToCustomer={linkDeviceToCustomer}
          setLinkDeviceToCustomer={setLinkDeviceToCustomer}
          notes={notes}
          setNotes={setNotes}
          warrantyTerm={warrantyTerm}
          setWarrantyTerm={setWarrantyTerm}
        />
      </div>

      {/* Діалог успішного продажу */}
      <AnimatePresence mode="popLayout">
        {successSaleId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="w-full max-w-md rounded-[var(--radius-lg)] border border-border bg-surface p-6 text-center shadow-xl space-y-4"
            >
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-bg text-success">
                <svg
                  className="size-6 stroke-current stroke-[2.5] fill-none"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold tracking-tight text-ink">
                  {completedOrderNo
                    ? `Замовлення #${completedOrderNo} видано!`
                    : "Продаж успішно проведено!"}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {completedOrderNo
                    ? "Чек проведено на повну суму, аванс зараховано, замовлення закрито."
                    : "Транзакцію записано в журнал продажів та касу."}
                </p>
              </div>

              <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setSuccessSaleId(null);
                    if (completedOrderNo) router.replace("/admin/sales/pos");
                  }}
                  className="btn-press flex-1 rounded-[var(--radius-md)] border border-border bg-surface-elevated px-4 py-2.5 text-xs font-semibold text-ink hover:bg-hover transition-colors cursor-pointer"
                >
                  Новий продаж
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(true)}
                  className="btn-press flex-1 inline-flex items-center justify-center gap-1.5 rounded-[var(--radius-md)] bg-accent px-4 py-2.5 text-xs font-semibold text-on-accent hover:bg-accent-hover transition-colors cursor-pointer"
                >
                  <span>Друкувати чек</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setSuccessSaleId(null);
                  router.push("/admin/sales");
                }}
                className="w-full pt-1 text-xs font-medium text-muted hover:text-ink hover:underline transition-colors cursor-pointer"
              >
                Перейти до журналу продажів →
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* WYSIWYG Print Modal */}
      {lastSaleData && (
        <ReceiptPrintModal
          isOpen={showPrintModal}
          onClose={() => setShowPrintModal(false)}
          type="sale"
          data={lastSaleData}
        />
      )}
    </div>
  );
}
