import Link from "next/link";
import { summarizeTests } from "@/lib/shop-diagnostics";
import { ChevronDown } from "lucide-react";
import type { PublicShopDiagnosticReport } from "@/types/shop";
import { MarketIcon } from "./MarketIcon";
import styles from "./Product.module.css";

const labels = { passed: "Пройдено", failed: "Не пройдено", skipped: "Пропущено", pending: "Без результату" };

export function DiagnosticReport({ report }: {
  report: PublicShopDiagnosticReport | null;
}) {
  const counts = report && summarizeTests(report);
  const info = report && [
    report.battery_health_pct !== null && "Стан АКБ " + report.battery_health_pct + "%",
    report.battery_health_pct === null && report.battery_health_label,
    report.widevine_level && "Widevine " + report.widevine_level,
    report.is_rooted && "Виявлено root-доступ",
    report.bootloader_status && "Завантажувач · " + (report.bootloader_status === "Locked" ? "заблоковано" : report.bootloader_status),
    report.knox_status && report.knox_status !== "N/A" && "Knox · " + report.knox_status,
  ].filter(Boolean);
  return (
    <section className={styles.report} id="diagnostics" aria-labelledby="diag-title">
      <div className={styles.reportHead}>
        <MarketIcon name="diag" size={30} />
        <h2 id="diag-title">MobiMarket Diag</h2>
        {report && <time dateTime={report.created_at}>{new Date(report.created_at).toLocaleDateString("uk-UA", { timeZone: "Europe/Kyiv" })}</time>}
      </div>
      {report && counts ? (
        <>
          <div className={styles.meter} aria-hidden="true">
            {Object.entries(counts).map(([key, count]) => count > 0 &&
              <i key={key} data-status={key} style={{ flexGrow: count }} />)}
          </div>
          <div className={styles.legend}>
            {Object.entries(counts).map(([key, count]) => (count > 0 || key !== "pending") &&
              <span key={key} data-status={key}><b>{count}</b> {labels[key as keyof typeof labels].toLowerCase()}</span>)}
          </div>
          <details open={report.failed_count > 0}>
            <summary>Результати перевірки <ChevronDown size={18} /></summary>
            {info?.length ? <p>{info.join(" · ")}</p> : null}
            <ul>{report.results.map((test, i) => (
              <li key={test.id + i}>
                <div>{test.name}{test.details && <small>{test.details}</small>}</div>
                <span data-status={test.status}>{test.status === "pending" && !counts.pending ? labels.skipped : labels[test.status]}</span>
              </li>
            ))}</ul>
          </details>
        </>
      ) : <p>Звіт ще не опубліковано. Запитайте в магазині, що перевірили та які є зауваження.</p>}
      <Link href="/shop/diagnostics" target="_blank" rel="noopener noreferrer">Як читати результати Diag ↗</Link>
    </section>
  );
}
