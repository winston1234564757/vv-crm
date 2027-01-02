"use client";

import { useRef, useState } from "react";
import { PaymentMethodPicker } from "@/components/ui/PaymentMethodPicker";
import { postInventoryReceipt, type ReceiptPayment } from "@/lib/actions/inventory-receipts";
import type { Database } from "@/types/database";

type Kind = "device" | "part" | "debt";

function initialPayment(): ReceiptPayment {
  return { mode: "safe", safe: "", method: "cash" };
}

export function useReceiptForm() {
  const request = useRef("");
  const busy = useRef(false);
  const [payment, setPayment] = useState<ReceiptPayment>(initialPayment);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  function reset(amount: number) {
    request.current = crypto.randomUUID();
    setError("");
    setPayment(amount === 0 ? { mode: "free" } : initialPayment());
  }

  function valid(amount: number, quantity = 1) {
    if (pending || !Number.isInteger(quantity) || quantity < 1 || !Number.isInteger(amount)
        || amount < 0 || amount > 2147483647) return false;
    switch (payment.mode) {
      case "safe": return !!payment.safe;
      case "deferred": return !!payment.due;
      case "outside": return !!payment.note.trim();
      case "recorded": return amount > 0;
      case "free": return amount === 0;
    }
  }

  async function submit(kind: Kind, item: string, amount: number, quantity = 1) {
    if (busy.current || !valid(amount, quantity)) return false;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const result = await postInventoryReceipt({
        kind, item, amount, quantity, payment, request: request.current,
      });
      if (!result.success) setError(result.error || "Операцію не підтверджено");
      return result.success;
    } catch {
      setError("Немає відповіді. Повторіть із тими самими даними або оновіть сторінку для звірки.");
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return { payment, setPayment, pending, reset, valid, submit, error };
}

const field = "mt-1 w-full rounded-xl border border-warm-border bg-surface px-3 py-2.5 text-sm text-text-primary";

export function ReceiptPaymentFields({ form, kind, safes, amount }: {
  form: ReturnType<typeof useReceiptForm>;
  kind: Kind;
  safes: Database["public"]["Tables"]["safes"]["Row"][];
  amount: number;
}) {
  const { payment, setPayment, pending, error } = form;
  return (
    <fieldset disabled={pending} className="min-w-0 space-y-3 text-sm">
      {kind !== "debt" && (
        <p className="font-semibold">Сума приймання · {amount.toLocaleString("uk-UA")} ₴</p>
      )}
      {payment.mode === "free" ? (
        <p>Нульова собівартість. Списання коштів не буде.</p>
      ) : kind !== "debt" && (
        <label className="block">Оплата
          <select className={field} value={payment.mode} onChange={e => {
            switch (e.target.value) {
              case "outside": return setPayment({ mode: "outside", note: "" });
              case "deferred": return setPayment({ mode: "deferred", due: "" });
              case "recorded": return setPayment({ mode: "recorded" });
              default: return setPayment(initialPayment());
            }
          }}>
            <option value="safe">Списати з сейфа</option>
            {kind === "part" && <option value="deferred">Відстрочити оплату</option>}
            <option value="recorded">Оплачено в CRM</option>
            <option value="outside">Оплачено поза CRM</option>
          </select>
        </label>
      )}
      {payment.mode === "safe" && (
        <>
          <PaymentMethodPicker label="Спосіб списання" value={payment.method}
            onChange={method => setPayment({ ...payment, method })} />
          <label className="block">Сейф і доступний залишок
            <select className={field} value={payment.safe}
              onChange={e => setPayment({ ...payment, safe: e.target.value })}>
              <option value="">{safes.length ? "Оберіть сейф" : "Немає доступних сейфів"}</option>
              {safes.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} · {(payment.method === "cash" ? s.balance_cash : s.balance_cashless)?.toLocaleString("uk-UA") ?? "—"} ₴
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {payment.mode === "outside" && (
        <label className="block">Пояснення оплати поза CRM (обов’язково)
          <textarea required maxLength={500} rows={2} value={payment.note} className={field}
            placeholder="Коли й чим оплачено, номер документа"
            onChange={e => setPayment({ mode: "outside", note: e.target.value })} />
          <span className="text-xs">Пояснення збережеться в журналі. Кошти не спишуться.</span>
        </label>
      )}
      {payment.mode === "recorded" && <p>CRM перевірить попередню оплату на цю суму. Повторного списання не буде.</p>}
      {payment.mode === "deferred" && (
        <label className="block">Сплатити борг постачальнику до
          <input className={field} type="date" required value={payment.due}
            onChange={e => setPayment({ mode: "deferred", due: e.target.value })} />
        </label>
      )}
      {error && <p role="alert" className="text-sm text-rose">{error}</p>}
    </fieldset>
  );
}
