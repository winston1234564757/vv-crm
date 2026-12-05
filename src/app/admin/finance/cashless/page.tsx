import { redirect } from "next/navigation";
import { getCurrentUserRole } from "@/lib/utils/rbac";
import { MONEY_ROLES } from "@/lib/roles";
import { getCashlessLedger } from "@/lib/data-cashless-ledger";
import { FinanceSubNav } from "../FinanceSubNav";
import { CashlessLedgerClient } from "./CashlessLedgerClient";

export const dynamic = "force-dynamic";

export default async function CashlessFinancePage() {
  const auth = await getCurrentUserRole();
  if (!auth || !MONEY_ROLES.includes(auth.role)) {
    redirect("/admin");
  }

  const data = await getCashlessLedger();

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Безготівковий рахунок
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Повна історія змін балансу, розподіл на термінал (-1.3%) та перекази (0%)
          </p>
        </div>
        <FinanceSubNav active="cashless" />
      </div>

      {!data ? (
        <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-8 text-center text-sm text-muted">
          Рахунок типу <code>cashless</code> не знайдено в таблиці <code>cash_registers</code>.
        </div>
      ) : (
        <CashlessLedgerClient data={data} />
      )}
    </div>
  );
}
