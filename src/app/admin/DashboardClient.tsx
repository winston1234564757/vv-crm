import { PageHeader } from "@/components/layout/PageHeader";
import { CurrentTime } from "@/components/CurrentTime";
import { DashboardActions } from "./DashboardActions";
import { RangeTabs } from "./RangeTabs";
import { HeroToday } from "./HeroToday";
import { RepairsHubCard } from "./RepairsHubCard";
import { TodaySalesCard } from "./TodaySalesCard";
import { OrdersCard } from "./OrdersCard";
import { MoneyBreakdownCard } from "./MoneyBreakdownCard";
import { CashCard } from "./CashCard";
import { ShareCard } from "./ShareCard";
import { DashboardAnalyticsDrawer } from "./DashboardAnalyticsDrawer";
import type { AttentionGroup } from "@/lib/attention";
import type { DashboardMoney } from "@/lib/data-dashboard";
import type { OperationsData } from "@/lib/data-operations";
import type { SalesTargets } from "@/lib/data-settings";
import type { RangePreset, AveragesTotals } from "@/lib/profit";

interface DashboardClientProps {
  preset: RangePreset;
  attention: AttentionGroup[];
  /** `null` для ролей без доступу до грошей — дані навіть не читались з бази. */
  money: DashboardMoney | null;
  /** `null` для ролей без грошей АБО коли магазин молодший за добу — рахувати нема з чого. */
  averages: AveragesTotals | null;
  operations: OperationsData;
  targets: SalesTargets;
}

export function DashboardClient({
  preset,
  attention,
  money,
  averages,
  operations,
  targets,
}: DashboardClientProps) {
  const today = new Date().toLocaleDateString("uk-UA", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="space-y-4">
      <PageHeader
        title="Панель керування"
        subtitle={
          <span className="flex items-center gap-1 capitalize">
            {today}
            <CurrentTime />
          </span>
        }
        actions={money ? <RangeTabs preset={preset} /> : undefined}
      />

      {/* ── Швидкі операційні клавіші (Новий продаж · Прийняти в ремонт · Замовлення) ── */}
      <DashboardActions />

      {/* ── ЗОНА 1: Головна фінансова динаміка + Операції дня (12 колонок: 7 + 5) ── */}
      {money && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
          <HeroToday
            preset={preset}
            profit={money.profit}
            expenses={money.expenses}
            dailyTarget={targets.daily ?? 0}
            comparison={money.comparison}
            series={money.series}
            hourlySeries={money.hourlySeries}
            dayLabel="Сьогодні"
            selectedDate={money.selectedDate}
          />

          <TodaySalesCard
            sales={money.todaySales}
            selectedDate={money.selectedDate}
            span={5}
          />
        </div>
      )}

      {/* ── ЗОНА 2: Операційний пульт майстерні (12 колонок: 7 + 5) ── */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
        <RepairsHubCard
          queue={operations.queue}
          queueTotal={operations.queueTotal}
          activeRepairs={operations.activeRepairs}
          pickupDebt={operations.pickup.debt}
          attentionGroups={attention}
          span={7}
        />

        <div className="col-span-1 flex flex-col gap-4 md:col-span-6 lg:col-span-5">
          <OrdersCard
            rows={operations.orders.rows}
            total={operations.orders.total}
            arrived={operations.orders.arrived}
            ready={operations.orders.ready}
            overdue={operations.orders.overdue}
            span={12}
          />

          {money && (
            <CashCard
              cashTotal={money.cashTotal}
              cashOnHand={money.cashOnHand}
              cashless={money.cashless}
              runwayDays={money.runwayDays}
              dailyOpex={money.dailyOpex}
              opexSafeBalance={money.opexSafeBalance}
              opexWindowTotal={money.opexWindowTotal}
              opexWindowDays={money.opexWindowDays}
              span={12}
            />
          )}
        </div>
      </div>

      {/* ── ЗОНА 3: Фінансова структура та розподіл 50/50 (12 колонок: 7 + 5) ── */}
      {money && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
          <MoneyBreakdownCard
            preset={preset}
            money={money}
            targets={targets}
            span={7}
          />

          <ShareCard
            ledger={money.partnerLedger}
            withdrawSafes={money.withdrawSafes}
            monthShare={money.partnerShare.month.share}
            profitFund={money.profitFund}
            cashRegisters={money.cashRegisters}
            span={5}
          />
        </div>
      )}

      {/* ── ЗОНА 4: Розкривна секція «Аналітика, середні показники та AI-огляд» ── */}
      {money && <DashboardAnalyticsDrawer averages={averages} preset={preset} />}
    </div>
  );
}
