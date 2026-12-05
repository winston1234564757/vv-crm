import { format } from "date-fns";
import { uk } from "date-fns/locale";
import { requirePageRole } from "@/lib/utils/rbac";
import { getAnalyticsData, type AnalyticsTabKey } from "@/lib/data-analytics";
import { getSettings } from "@/lib/data-settings";
import { isRangePreset, type RangePreset } from "@/lib/profit";
import { AnalyticsClient } from "./AnalyticsClient";

export const dynamic = "force-dynamic";

const VALID_TABS = new Set<AnalyticsTabKey>([
  "overview",
  "unit",
  "repairs",
  "inventory",
  "clients",
]);

function parseTab(v: string | undefined): AnalyticsTabKey {
  return v && VALID_TABS.has(v as AnalyticsTabKey) ? (v as AnalyticsTabKey) : "overview";
}

export default async function AnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; tab?: string }>;
}) {
  await requirePageRole(["owner"]);

  const params = await searchParams;
  const preset: RangePreset = isRangePreset(params.period) ? params.period : "30d";
  const tab = parseTab(params.tab);

  const [data, settings] = await Promise.all([
    getAnalyticsData(preset, tab),
    getSettings(),
  ]);

  const epochLabel = settings.finance_epoch
    ? format(new Date(settings.finance_epoch), "d MMMM yyyy", { locale: uk })
    : null;

  return (
    <AnalyticsClient
      data={data}
      preset={preset}
      tab={tab}
      epochLabel={epochLabel}
    />
  );
}
