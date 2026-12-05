# Cashless Ledger & Terminal Fee (1.3% vs 0% Transfer) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Додати поділ безготівкових оплат на **Термінал (-1.3% комісії)** та **Переказ на карту/IBAN (0% комісії)** у всіх формах оплати, зберігати повну суму (Gross), комісію (Fee) та чисте зарахування (Net) у БД, а також створити окрему вкладку **«Безготівковий рахунок»** у `/admin/finance/cashless` з повною історією змін балансу.

**Architecture:** За принципом *Principal Revenue Recognition* (`revenue-recognition-accounting`) та *Business Bank Separation* (`finances`), чек продажу / вартість ремонту завжди фіксується за повною ціною (Gross), а комісія еквайрингу (`1.3%` для каналу `terminal`, `0%` для `transfer`) зберігається окремо в колонках `gross_amount`, `fee_amount` і `cashless_channel` у `transactions` та `payment_splits`. Окрема вкладка `/admin/finance/cashless` будує повний аудит-журнал рухів по рахунку `Безготівка` з розрахунком балансу до/після кожної операції.

**Tech Stack:** Next.js 16 App Router, TypeScript (strict, zero `any`), Supabase Postgres (migrations + atomic RPCs), Tailwind CSS, Vitest.

---

## Multi-Agent Brainstorming & Decision Log

| Role | Key Finding / Objection | Resolution |
|---|---|---|
| **Primary Designer** | Додати `cashless_channel` (`'terminal' \| 'transfer'`), `gross_amount`, `fee_amount` у `transactions` та `payment_splits`; оновити RPC і додати вкладку `/admin/finance/cashless`. | Прийнято як базову архітектуру. |
| **Skeptic / Challenger** | 1) У `pay_repair` статус `paid` рахується через `SUM(transactions.amount) >= price`. Якщо писати туди `net`, ремонт стане `partial`. 2) При `refund_repair_payment` повернення з `cashless` може списати `1000` замість `987`. | 1) Для `pay_repair` транзакція `repair_payment` лишається на `gross`, а комісія йде окремою транзакцією `terminal_fee` (`-13 ₴`). 2) `allocateCashIncome` у `repairs.ts` рахується від `net` (реальних грошей у касі). |
| **Constraint Guardian** | 1) Оновити `src/types/database.ts`. 2) Не перевантажувати головну сторінку `/admin/finance` — винести реєстр безготівки в окремий таб/маршрут з пагінацією. 3) `check_finance_integrity()` та `data-day.ts` мають працювати без розбіжностей. | Виносимо в `/admin/finance/cashless` з навігаційними табами зверху обох сторінок і пагінацією по 50 записів. |
| **User Advocate** | В `RepairDetailView.tsx` немає поля «спосіб оплати» — там обирається каса (`Безготівка`). Перемикач `Термінал (-1.3%)` / `Переказ (0%)` має з'являтись автоматично при виборі картки або каси `Безготівка` з живим прев'ю суми до зарахування. | Додаємо спільний UI-компонент `CashlessChannelPicker` з живим прев'ю (`На рахунок: X ₴ · Комісія: Y ₴`). |
| **Arbiter** | Усі зауваження враховано. | **APPROVED** до виконання. |

---

### Task 1: DB Migration — `gross_amount`, `fee_amount`, `cashless_channel` & Updated RPCs

**Files:**
- Create: `supabase/migrations/20261121220000_cashless_channel_and_ledger_fields.sql`
- Modify: `src/types/database.ts`

**Step 1: Write migration SQL**
Додати колонки до `public.transactions` та `public.payment_splits`:
```sql
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS cashless_channel text CHECK (cashless_channel IN ('terminal', 'transfer')),
  ADD COLUMN IF NOT EXISTS gross_amount integer,
  ADD COLUMN IF NOT EXISTS fee_amount integer NOT NULL DEFAULT 0;

ALTER TABLE public.payment_splits
  ADD COLUMN IF NOT EXISTS cashless_channel text CHECK (cashless_channel IN ('terminal', 'transfer')),
  ADD COLUMN IF NOT EXISTS fee_amount integer NOT NULL DEFAULT 0;

UPDATE public.transactions
SET gross_amount = amount
WHERE gross_amount IS NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_cashless_ledger
  ON public.transactions (created_at DESC)
  WHERE to_type = 'cash_register' OR from_type = 'cash_register';
```
Оновити 4 RPC-функції:
- `process_quick_sale`: читати `v_payment->>'cashless_channel'` (default `'terminal'`). Знімати `1.3%` тільки якщо `(v_method = 'card' OR v_reg_type = 'cashless') AND v_channel = 'terminal'`. Записувати `gross_amount = v_amount`, `fee_amount = v_fee`, `cashless_channel = v_channel` у `transactions` та `payment_splits`.
- `process_pos_sale`: аналогічно для кожного елемента `p_payments`.
- `pay_repair(..., p_cashless_channel text DEFAULT 'terminal')`: якщо `v_reg_type = 'cashless' AND p_cashless_channel = 'terminal'`, списувати `v_fee` окремою транзакцією `terminal_fee`, а на `repair_payment` фіксувати `gross_amount = p_amount`, `fee_amount = v_fee`, `cashless_channel = p_cashless_channel`.
- `create_client_order(..., p_cashless_channel text DEFAULT 'terminal')`: якщо `v_reg_type = 'cashless' AND p_cashless_channel = 'terminal'`, рахувати `v_fee` та зберігати `gross_amount`, `fee_amount`, `cashless_channel`.

**Step 2: Apply migration & update TypeScript types**
Run: `apply_migration` via Supabase MCP (`cashless_channel_and_ledger_fields`), потім додати `cashless_channel`, `gross_amount`, `fee_amount` у `src/types/database.ts`.

---

### Task 2: Pure Pricing Helper & Unit Tests (TDD)

**Files:**
- Create: `src/lib/utils/cashless-fee.ts`
- Test: `src/lib/utils/__tests__/cashless-fee.test.ts`

**Step 1: Write the failing test**
```ts
import { describe, expect, it } from "vitest";
import { computeCashlessNet, TERMINAL_FEE_RATE } from "../cashless-fee";

describe("computeCashlessNet", () => {
  it("deducts 1.3% rounded to nearest UAH for terminal", () => {
    expect(TERMINAL_FEE_RATE).toBe(0.013);
    expect(computeCashlessNet(1000, "terminal")).toEqual({ gross: 1000, fee: 13, net: 987 });
    expect(computeCashlessNet(11869, "terminal")).toEqual({ gross: 11869, fee: 154, net: 11715 });
  });

  it("charges 0% fee for direct card/IBAN transfer", () => {
    expect(computeCashlessNet(1000, "transfer")).toEqual({ gross: 1000, fee: 0, net: 1000 });
  });
});
```

**Step 2: Run test to verify it fails**
Run: `npx vitest run src/lib/utils/__tests__/cashless-fee.test.ts`
Expected: FAIL (module not found).

**Step 3: Implement `src/lib/utils/cashless-fee.ts`**
```ts
export type CashlessChannel = "terminal" | "transfer";

export const TERMINAL_FEE_RATE = 0.013;

export function computeCashlessNet(
  grossAmount: number,
  channel: CashlessChannel,
): { gross: number; fee: number; net: number } {
  const gross = Math.max(0, Math.round(grossAmount));
  if (channel === "transfer") {
    return { gross, fee: 0, net: gross };
  }
  const net = Math.round(gross * (1 - TERMINAL_FEE_RATE));
  return { gross, fee: gross - net, net };
}
```

**Step 4: Run test to verify it passes**
Run: `npx vitest run src/lib/utils/__tests__/cashless-fee.test.ts`
Expected: PASS.

---

### Task 3: Server Actions — Pass `cashless_channel` Everywhere

**Files:**
- Modify: `src/lib/actions/sales.ts` (`createQuickSale`, `createMultiSaleAction`)
- Modify: `src/lib/actions/repairs.ts` (`payRepair`)
- Modify: `src/lib/actions/orders.ts` (`createClientOrder`)

**Step 1:** У `sales.ts` додати `cashless_channel: z.enum(["terminal", "transfer"]).optional().default("terminal")` до `saleSchema` та `multiSaleSchema`, передавати `cashless_channel` у кожен об'єкт масиву `p_payments` для `process_quick_sale` та `process_pos_sale`.
**Step 2:** У `repairs.ts` додати 4-й опційний параметр `cashlessChannel: CashlessChannel = "terminal"` до `payRepair(...)`, передавати `p_cashless_channel: cashlessChannel` у `pay_repair` RPC, а в `allocateCashIncome` передавати `net` (якщо каса `cashless` і канал `terminal`).
**Step 3:** У `orders.ts` читати `cashless_channel` із `formData` і передавати `p_cashless_channel` у `create_client_order` RPC.

---

### Task 4: Shared UI `CashlessChannelPicker` & Integration into All Payment Forms

**Files:**
- Create: `src/components/finance/CashlessChannelPicker.tsx`
- Modify: `src/app/admin/sales/pos/POSClient.tsx`
- Modify: `src/components/RepairDetailView.tsx`
- Modify: `src/components/forms/OrderForm.tsx`
- Modify: Quick-sale modal/form (знайти компонент, де викликається `createQuickSale`)

**Step 1:** Створити `CashlessChannelPicker` — компактний сегментний перемикач:
- `💳 Термінал (-1.3%)`
- `📲 Переказ на карту (0%)`
- Якщо передано `amount > 0`, показувати рядок: `На рахунок: {net} ₴ · Комісія: {fee} ₴` (для `transfer`: `На рахунок: {gross} ₴ · Без комісії`).
**Step 2:** Вбудувати в `POSClient.tsx` (при `method === "card"` або `isSplit && cardAmount > 0`), `RepairDetailView.tsx` (коли обраний `payRegisterId` є безготівковим рахунком), `OrderForm.tsx` (коли `deposit > 0` і обрано безготівковий рахунок).

---

### Task 5: Dedicated Finance Tab «Безготівковий рахунок» (`/admin/finance/cashless`)

**Files:**
- Create: `src/lib/data-cashless-ledger.ts`
- Create: `src/app/admin/finance/FinanceSubNav.tsx` (таби: `Огляд фінансів` → `/admin/finance` | `💳 Безготівковий рахунок` → `/admin/finance/cashless`)
- Create: `src/app/admin/finance/cashless/page.tsx`
- Create: `src/app/admin/finance/cashless/CashlessLedgerClient.tsx`
- Modify: `src/app/admin/finance/page.tsx` (додати `<FinanceSubNav active="overview" />`)

**Step 1:** У `data-cashless-ledger.ts`:
- Знайти `cash_registers` з `type = 'cashless'`.
- Витягнути всі `transactions`, де `to_id = reg.id OR from_id = reg.id`, відсортовані за `created_at DESC`.
- Обчислити агрегати:
  - `currentBalance` (`reg.balance`)
  - `terminalGrossTotal`, `terminalFeeTotal`, `terminalNetTotal`
  - `transferTotal`
  - `outflowTotal` (витрати, перекази в сейфи/готівку, повернення)
- Підготувати рядки журналу з полями: `id`, `createdAt`, `direction` (`'in' | 'out'`), `referenceType`, `description`, `channel` (`'terminal' | 'transfer' | null`), `grossAmount`, `feeAmount`, `netAmount`, `balanceBefore`, `balanceAfter`.

**Step 2:** У `CashlessLedgerClient.tsx`:
- 5 KPI-карток зверху: **Поточний баланс**, **Термінал (повна сума)**, **Комісія 1.3%**, **Перекази (0%)**, **Списання / Перекази з рахунку**.
- Фільтри: `Усі`, `Термінал (-1.3%)`, `Переказ (0%)`, `Витрати та перекази`, + пошук по опису, + пагінація (50 записів).
- Таблиця журналу з колонками: **Дата**, **Операція / Опис**, **Канал**, **Повна сума**, **Комісія**, **Чистими (вплив на баланс)**, **Баланс до → після**.

---

### Task 6: Verification

**Step 1:** `npx vitest run` — усі юніт-тести проходять.
**Step 2:** `npx tsc --noEmit` — 0 помилок типізації.
**Step 3:** `npm run build` — production-збірка проходить без помилок.
