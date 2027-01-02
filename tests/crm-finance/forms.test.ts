import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import SaleFormPaymentFields from "@/components/forms/sale/SaleFormPaymentFields";
import { CashlessChannelPicker } from "@/components/finance/CashlessChannelPicker";
import { ReceiptPaymentFields } from "@/components/forms/ReceiptPayment";
import type { ReceiptPayment } from "@/lib/actions/inventory-receipts";

vi.mock("@/lib/actions/inventory-receipts", () => ({postInventoryReceipt: vi.fn()}));

const sale = (method: "cash" | "card", isSplit = false, isWarranty = false) =>
  renderToStaticMarkup(createElement(SaleFormPaymentFields, {
    method, isSplit, isWarranty, amount: "5000", discount: 0,
    cashAmount: "4300", cardAmount: "700", remainingSplit: 0,
    setMethod: vi.fn(), onAmountChange: vi.fn(), setIsSplit: vi.fn(),
    setIsWarranty: vi.fn(), onCashAmountChange: vi.fn(), onCardAmountChange: vi.fn(),
  })).replace(/\s/g,"");

const receipt = (payment: ReceiptPayment) =>
  renderToStaticMarkup(createElement(ReceiptPaymentFields, {
    form: { payment, setPayment: vi.fn(), pending: false, reset: vi.fn(), valid: vi.fn(), submit: vi.fn(), error: "" },
    kind: "part", amount: 100,
    safes: [{
      id: "safe", type: "opex", name: "Test", balance: 900,
      balance_cash: 100, balance_cashless: 800, created_at: "", updated_at: "",
    }],
  }));

describe("B06 and B07 form rendering", () => {
  it("shows the selected safe pocket only", () => {
    expect(receipt({mode:"safe",safe:"safe",method:"cash"})).toContain("Test · 100");
    expect(receipt({mode:"safe",safe:"safe",method:"cashless"})).toContain("Test · 800");
  });
  it("requires an outside payment explanation or deferred date", () => {
    expect(receipt({mode:"outside",note:""})).toMatch(/<textarea[^>]+required/);
    expect(receipt({mode:"deferred",due:""})).toMatch(/<input[^>]+type="date"[^>]+required/);
  });
  it("submits a channel only for actual bank receipts", () => {
    expect(sale("cash")).not.toContain("cashless_channel");
    expect(sale("card",false,true)).not.toContain("cashless_channel");
    expect(sale("card")).toContain('name="cashless_channel"value="terminal"');
    expect(sale("card")).toContain("4935");
    expect(sale("cash",true)).toContain("691");
  });
  it("shows no fee on a transfer", () => {
    const form = renderToStaticMarkup(createElement(CashlessChannelPicker, {
      amount: 700, value: "transfer", name: "cashless_channel", onChange: vi.fn(),
    }));
    expect(form).toContain('value="transfer"');
    expect(form).toContain("Без комісії");
    expect(form).toContain("700");
  });
});
