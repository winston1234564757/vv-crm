export const dynamic = "force-dynamic";

import { getDevices, getDeviceRepairs } from "@/lib/data-devices";
import { getCustomers } from "@/lib/data-customers";
import { getCashRegisters, getSafes } from "@/lib/data-finance";
import { getAccessories } from "@/lib/data-accessories";
import { getServices } from "@/lib/data-services";
import { getParts } from "@/lib/data-parts";

import { DevicesClient } from "./DevicesClient";
import { AddDeviceButton } from "./AddDeviceButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/ui/StatCard";
import StandardCard from "@/components/ui/StandardCard";
import { pluralUk } from "@/lib/utils/plural";
import { type DeviceRow, daysOnShelf, totalCostOf, profitOf } from "./device-types";

export default async function DevicesPage() {
  const [devices, deviceRepairs, customers, cashRegisters, accessories, services, parts, safes] =
    await Promise.all([
      getDevices(),
      getDeviceRepairs(),
      customersPromise(),
      getCashRegisters(),
      getAccessories(),
      getServices(),
      getParts(),
      getSafes(),
    ]);

  function customersPromise() {
    return getCustomers();
  }

  const nowMs = Date.now();
  const inStock = devices.filter((d) => d.status === "in_stock");
  const sold = devices.filter((d) => d.status === "sold");

  const totalCost = inStock.reduce(
    (s, d) => s + d.cost_price + (d.needs_repair ? d.repair_cost : 0),
    0,
  );
  const totalValue = inStock.reduce((s, d) => s + d.price, 0);
  const expectedMargin = totalValue - totalCost;
  const expectedRoi = totalCost > 0 ? Math.round((expectedMargin / totalCost) * 100) : 0;

  const staleDevices = inStock.filter((d) => daysOnShelf(d, nowMs) >= 45);
  const staleCost = staleDevices.reduce((s, d) => s + totalCostOf(d), 0);

  const soldRevenue = sold.reduce((s, d) => s + d.price, 0);
  const soldCost = sold.reduce((s, d) => s + totalCostOf(d), 0);
  const soldProfit = sold.reduce((s, d) => s + profitOf(d), 0);
  const soldRoi = soldCost > 0 ? Math.round((soldProfit / soldCost) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Техніка"
        subtitle={`${inStock.length} в наявності · ${sold.length} продано · усього ${devices.length} ${pluralUk(devices.length, "пристрій", "пристрої", "пристроїв")} у базі`}
        actions={<AddDeviceButton size="half" parts={parts} safes={safes} registers={cashRegisters} />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="В наявності (Вітрина)"
          value={`${inStock.length} шт`}
          tone="info"
          sub={`на суму ${totalValue.toLocaleString("uk-UA")} ₴ за цінами продажу`}
          className="animate-entry-stagger delay-0"
        />
        <StatCard
          label="Вкладено у вітрину"
          value={`${totalCost.toLocaleString("uk-UA")} ₴`}
          tone="warning"
          sub={
            staleDevices.length > 0
              ? `з них 45+ дн: ${staleCost.toLocaleString("uk-UA")} ₴ (${staleDevices.length} шт)`
              : "усі позиції свіжі (<45 днів)"
          }
          className="animate-entry-stagger delay-1"
        />
        <StatCard
          label="Очікувана маржа вітрини"
          value={`+${expectedMargin.toLocaleString("uk-UA")} ₴`}
          tone="accent"
          sub={`прогнозований ROI +${expectedRoi}%`}
          className="animate-entry-stagger delay-2"
        />
        <StatCard
          label={`Зароблено (${sold.length} продано)`}
          value={`+${soldProfit.toLocaleString("uk-UA")} ₴`}
          tone="success"
          sub={`виторг ${soldRevenue.toLocaleString("uk-UA")} ₴ · середній ROI +${soldRoi}%`}
          className="animate-entry-stagger delay-3"
        />
      </div>

      <StandardCard>
        <DevicesClient
          devices={devices as unknown as DeviceRow[]}
          deviceRepairs={deviceRepairs}
          customers={customers}
          cashRegisters={cashRegisters}
          accessories={accessories}
          services={services}
          parts={parts}
          safes={safes}
          registers={cashRegisters}
        />
      </StandardCard>
    </div>
  );
}
