import StandardCard from "@/components/ui/StandardCard";
import {
  getSalesPage,
  getSalesExtendedAnalytics,
  getSalesDrilldown,
  parseSalesSort,
  parseSalesDir,
  parseSalesScope,
} from "@/lib/data-sales";
import { parseDayParam } from "@/lib/utils/period";
import { SalesTable } from "./table";
import { SalesHeader, type SalesView } from "./SalesHeader";
import { SalesKpiStrip } from "./SalesKpiStrip";
import { SalesReportsTab } from "./SalesReportsTab";
import { SalesDrilldown } from "./SalesDrilldown";
import { parsePeriod, periodRange } from "./period";

export const dynamic = "force-dynamic";

function num(value: string | undefined, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function parseView(value: string | undefined): SalesView {
  if (value === "reports" || value === "drilldown") return value;
  return "journal";
}

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k][0] : sp[k]) as string | undefined;

  const view = parseView(one("view"));
  const period = parsePeriod(one("period"));
  const customFrom = one("from") ?? "";
  const customTo = one("to") ?? "";
  const dateParam = one("date");
  const anchorDate = parseDayParam(dateParam);
  const { from, to, bucket } = periodRange(period, customFrom, customTo, anchorDate);

  const sort = parseSalesSort(one("sort"));
  const dir = parseSalesDir(one("dir"));
  const scope = parseSalesScope(one("scope"));

  const [analytics, pageData, drilldown] = await Promise.all([
    getSalesExtendedAnalytics(from, to, bucket),
    view === "journal"
      ? getSalesPage({
          page: num(one("page"), 1),
          pageSize: num(one("size"), 25),
          query: one("q"),
          category: one("cat"),
          payment: one("pay"),
          sort,
          dir,
          scope,
          from,
          to,
        })
      : Promise.resolve(null),
    view === "drilldown" ? getSalesDrilldown(from, to) : Promise.resolve(null),
  ]);

  const totalOperations = pageData ? pageData.total : analytics.count;

  return (
    <div className="space-y-4">
      <SalesHeader
        total={totalOperations}
        view={view}
        period={period}
        customFrom={customFrom}
        customTo={customTo}
        dateParam={dateParam}
      />

      <SalesKpiStrip data={analytics} />

      {view === "journal" && pageData && (
        <StandardCard>
          <SalesTable
            rows={pageData.rows}
            total={pageData.total}
            page={pageData.page}
            pageSize={pageData.pageSize}
            pageCount={pageData.pageCount}
            query={one("q") ?? ""}
            category={one("cat") ?? "all"}
            payment={one("pay") ?? "all"}
            sort={sort}
            dir={dir}
            scope={scope}
          />
        </StandardCard>
      )}

      {view === "reports" && (
        <SalesReportsTab
          data={analytics}
          period={period}
          customFrom={customFrom}
          customTo={customTo}
          dateParam={dateParam}
        />
      )}

      {view === "drilldown" && drilldown && <SalesDrilldown data={drilldown} />}
    </div>
  );
}
