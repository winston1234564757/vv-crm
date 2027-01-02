"use client";

import { useState } from "react";
import { CashlessChannelPicker } from "@/components/finance/CashlessChannelPicker";
import type { CashlessChannel } from "@/lib/utils/cashless-fee";

interface SaleFormPaymentFieldsProps {
  method: "cash" | "card";
  setMethod: (value: "cash" | "card") => void;
  amount: string;
  onAmountChange: (val: string) => void;
  discount: number;
  isSplit: boolean;
  setIsSplit: (val: boolean) => void;
  isWarranty: boolean;
  setIsWarranty: (val: boolean) => void;
  cashAmount: string;
  onCashAmountChange: (val: string) => void;
  cardAmount: string;
  onCardAmountChange: (val: string) => void;
  remainingSplit: number;
}

export default function SaleFormPaymentFields({
  amount,
  onAmountChange,
  method,
  setMethod,
  discount,
  isSplit,
  setIsSplit,
  isWarranty,
  setIsWarranty,
  cashAmount,
  onCashAmountChange,
  cardAmount,
  onCardAmountChange,
  remainingSplit,
}: SaleFormPaymentFieldsProps) {
  const [channel, setChannel] = useState<CashlessChannel>("terminal");
  const bankAmount = isSplit ? Number(cardAmount) : method === "card" ? Number(amount) : 0;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="amount" className="block text-xs font-medium text-text-secondary">
              Сума до оплати (грн){" "}
              {discount > 0 && <span className="text-cyan font-semibold">(-{discount}%)</span>}
            </label>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={isWarranty} onChange={e => {
                setIsWarranty(e.target.checked);
                if (e.target.checked) setIsSplit(false);
              }} className="rounded text-violet focus:ring-violet" />
              <span className="text-[10px] font-bold text-violet uppercase tracking-wider">🛡️ Гарантія</span>
            </label>
          </div>
          <input
            id="amount"
            name="amount"
            type="number"
            min="0"
            required
            value={isWarranty ? 0 : amount}
            onChange={(e) => onAmountChange(e.target.value)}
            placeholder="0"
            disabled={isWarranty}
            className="w-full rounded-xl border border-iris/20 bg-transparent px-4 py-3 text-sm text-text-primary outline-none focus:border-violet disabled:opacity-60 disabled:bg-iris/5"
          />
        </div>
        {!isWarranty && !isSplit && (
          <div>
            <label
              htmlFor="method"
              className="mb-1.5 block text-xs font-medium text-text-secondary"
            >
              Спосіб оплати
            </label>
            <select
              id="method"
              name="method"
              value={method}
              onChange={e => setMethod(e.target.value === "card" ? "card" : "cash")}
              required
              className="w-full rounded-xl border border-iris/20 bg-transparent px-4 py-3 text-sm text-text-primary outline-none transition-colors focus:border-violet cursor-pointer"
            >
              <option value="cash">Готівка</option>
              <option value="card">Безготівково</option>
            </select>
          </div>
        )}
      </div>

      {!isWarranty && <div className="flex items-center gap-2 py-1">
        <input
          id="is_split_toggle"
          type="checkbox"
          checked={isSplit}
          onChange={(e) => {
            setIsSplit(e.target.checked);
            onCashAmountChange(amount);
            onCardAmountChange("0");
          }}
          className="h-4.5 w-4.5 rounded border-iris/20 text-violet focus:ring-violet cursor-pointer"
        />
        <label
          htmlFor="is_split_toggle"
          className="text-sm font-medium text-text-primary cursor-pointer"
        >
          Розділити на готівкову й безготівкову оплату
        </label>
      </div>}

      {isSplit && (
        <div className="space-y-3 p-4 rounded-xl bg-violet/5 border border-violet/10">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="cash_amount"
                className="mb-1.5 block text-xs font-medium text-text-secondary"
              >
                Готівка (грн)
              </label>
              <input
                id="cash_amount"
                type="number"
                min="0"
                max={amount || undefined}
                value={cashAmount}
                onChange={(e) => onCashAmountChange(e.target.value)}
                className="w-full rounded-xl border border-iris/20 bg-surface px-4 py-3 text-sm text-text-primary outline-none focus:border-violet"
              />
            </div>
            <div>
              <label
                htmlFor="card_amount"
                className="mb-1.5 block text-xs font-medium text-text-secondary"
              >
                Безготівково (грн)
              </label>
              <input
                id="card_amount"
                type="number"
                min="0"
                max={amount || undefined}
                value={cardAmount}
                onChange={(e) => onCardAmountChange(e.target.value)}
                className="w-full rounded-xl border border-iris/20 bg-surface px-4 py-3 text-sm text-text-primary outline-none focus:border-violet"
              />
            </div>
          </div>
          <div className="flex justify-between items-center text-xs mt-1.5 px-1">
            <span>Розподіл оплати</span>
            {remainingSplit === 0 ? (
              <span className="text-emerald font-semibold flex items-center gap-1.5">
                <svg
                  className="h-3.5 w-3.5 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="3"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>Розраховано повністю</span>
              </span>
            ) : (
              <span id="split-payment-error" className="text-rose font-medium">
                {remainingSplit > 0
                  ? `Залишилось розподілити: ${remainingSplit} грн`
                  : `Перевищення ліміту на: ${Math.abs(remainingSplit)} грн`}
              </span>
            )}
          </div>
        </div>
      )}
      {!isWarranty && bankAmount > 0 && (
        <CashlessChannelPicker name="cashless_channel" value={channel} onChange={setChannel} amount={bankAmount} />
      )}
    </div>
  );
}
