"use client";

import { PageHeader } from "@/components/layout/PageHeader";
import type { AnalyticsData, AnalyticsTabKey } from "@/lib/data-analytics";
import type { RangePreset } from "@/lib/profit";
import { AnalyticsControls } from "./AnalyticsControls";
import { AnalyticsOverviewTab } from "./AnalyticsOverviewTab";
import { AnalyticsUnitTab } from "./AnalyticsUnitTab";
import { AnalyticsRepairsTab } from "./AnalyticsRepairsTab";
import { AnalyticsInventoryTab } from "./AnalyticsInventoryTab";
import { AnalyticsClientsTab } from "./AnalyticsClientsTab";

export function AnalyticsClient({
  data,
  preset,
  tab,
  epochLabel,
}: {
  data: AnalyticsData;
  preset: RangePreset;
  tab: AnalyticsTabKey;
  epochLabel: string | null;
}) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Аналітика"
        subtitle={
          epochLabel
            ? `Кабінет власника · дані від відкриття (${epochLabel})`
            : "Кабінет власника · багатоаспектний аналіз бізнесу"
        }
      />

      <AnalyticsControls preset={preset} tab={tab} />

      {tab === "overview" && <AnalyticsOverviewTab data={data} />}
      {tab === "unit" && <AnalyticsUnitTab data={data} />}
      {tab === "repairs" && <AnalyticsRepairsTab data={data} />}
      {tab === "inventory" && <AnalyticsInventoryTab data={data} />}
      {tab === "clients" && <AnalyticsClientsTab data={data} />}
    </div>
  );
}
