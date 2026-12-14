"use client";

import { useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { ShieldCheck, AlertTriangle, CheckCircle2, XCircle, MinusCircle, ExternalLink } from "lucide-react";

type DiagnosticResultItem = {
  id: string;
  name: string;
  category: string;
  status: "passed" | "failed" | "skipped" | "pending";
  details?: string | null;
};

type DiagnosticRecord = {
  id: string;
  created_at: string;
  overall_status: string;
  passed_count: number;
  failed_count: number;
  skipped_count: number;
  battery_level: number | null;
  battery_health: string | null;
  battery_temp_c: number | null;
  is_rooted: boolean;
  bootloader_status: string | null;
  results: DiagnosticResultItem[];
  system_info: Record<string, unknown>;
};

export function DeviceDiagnosticsCard({
  deviceId,
  imei,
  photoUrls,
}: {
  deviceId: string;
  imei?: string | null;
  photoUrls?: string[] | null;
}) {
  const [zoomCertUrl, setZoomCertUrl] = useState<string | null>(null);

  const { data, isPending } = useQuery<{ diagnostics: DiagnosticRecord[] }>({
    queryKey: ["device-diagnostics", deviceId, imei ?? ""],
    queryFn: async () => {
      const params = new URLSearchParams({ device_id: deviceId });
      if (imei?.trim()) {
        params.set("imei", imei.trim());
      }
      const res = await fetch(`/api/diagnostics?${params.toString()}`);
      if (!res.ok) throw new Error("Не вдалося завантажити діагностику");
      return res.json();
    },
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  const latest = data?.diagnostics?.[0];

  if (isPending) {
    return (
      <div className="card p-5 md:col-span-2">
        <div className="h-5 w-48 bg-slate-200/70 rounded animate-pulse" />
      </div>
    );
  }

  if (!latest) {
    return (
      <div className="card p-5 md:col-span-2 flex items-center justify-between gap-3">
        <div>
          <h4 className="font-semibold text-text-primary">MobiMarket Diag</h4>
          <p className="text-xs text-text-muted mt-0.5">
            Звіт діагностики з додатка MobiMarket Diag ще не прив&apos;язано до цього пристрою.
          </p>
        </div>
        <a
          href="/diagnostics-app"
          target="_blank"
          rel="noreferrer"
          className="text-xs font-semibold text-[#1338BE] hover:underline shrink-0"
        >
          Відкрити QR для MobiMarket Diag →
        </a>
      </div>
    );
  }

  const sys = latest.system_info ?? {};
  const widevine = typeof sys.widevineLevel === "string" ? sys.widevineLevel : null;
  const knox = typeof sys.knoxWarrantyBit === "string" ? sys.knoxWarrantyBit : null;
  const batPct = typeof sys.batteryHealthPct === "number" ? sys.batteryHealthPct : null;
  const batGrade = typeof sys.batteryConfidenceGrade === "string" && sys.batteryConfidenceGrade !== "NONE"
    ? sys.batteryConfidenceGrade
    : null;
  const batMethod =
    typeof sys.batteryMeasurementMethod === "string" && sys.batteryMeasurementMethod.length > 0
      ? sys.batteryMeasurementMethod
      : typeof sys.batteryEstimateSource === "string" && sys.batteryEstimateSource.length > 0
        ? sys.batteryEstimateSource
        : null;
  const batDcirNorm =
    typeof sys.batteryDcirNormalizedMohm === "number"
      ? sys.batteryDcirNormalizedMohm
      : typeof sys.batteryInternalResistanceMohm === "number"
        ? sys.batteryInternalResistanceMohm
        : null;
  const batDcirGrade =
    typeof sys.batteryDcirPowerGrade === "string" && sys.batteryDcirPowerGrade.length > 0
      ? sys.batteryDcirPowerGrade
      : null;
  const batWarnings = Array.isArray(sys.batteryWarningFlags)
    ? sys.batteryWarningFlags.filter((w): w is string => typeof w === "string" && w.length > 0)
    : [];
  const certFromSys = typeof sys.certificateUrl === "string" ? sys.certificateUrl : null;
  const certFromPhotos =
    photoUrls?.find(
      (u) => u.includes("mobimarket-diag-") || u.includes("diag-cert-")
    ) ?? null;
  const certificateUrl = certFromSys ?? certFromPhotos;

  return (
    <div className="card p-5 space-y-4 md:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-warm-border pb-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-[#1338BE]" />
          <h4 className="font-semibold text-text-primary">Звіт MobiMarket Diag</h4>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
              latest.failed_count > 0
                ? "bg-rose/10 text-rose"
                : "bg-emerald/10 text-emerald"
            }`}
          >
            {latest.passed_count} справні • {latest.failed_count} дефектів
          </span>
        </div>
        <div className="flex items-center gap-3">
          {certificateUrl && (
            <button
              type="button"
              onClick={() => setZoomCertUrl(certificateUrl)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1338BE]/10 px-2.5 py-1 text-[11px] font-semibold text-[#1338BE] hover:bg-[#1338BE]/20 transition-colors cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
              Фото-сертифікат звіту
            </button>
          )}
          <span className="text-[11px] text-text-muted tabular">
            {new Date(latest.created_at).toLocaleString("uk-UA")}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg bg-warm-bg p-2.5">
          <span className="text-text-muted block text-[11px]">Здоров&apos;я АКБ</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-semibold text-text-primary">
              {batPct !== null ? `${batPct}%` : latest.battery_health ?? "—"}
            </span>
            {batGrade && (
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                  batGrade === "A+" || batGrade === "A"
                    ? "bg-emerald/15 text-emerald"
                    : batGrade === "B"
                      ? "bg-[#1338BE]/10 text-[#1338BE]"
                      : "bg-amber/15 text-amber"
                }`}
              >
                {batGrade}
              </span>
            )}
          </div>
          {batDcirNorm !== null && (
            <span className="text-[10px] text-text-muted block mt-0.5">
              DCIR: {batDcirNorm} mΩ{batDcirGrade ? ` • ${batDcirGrade}` : ""}
            </span>
          )}
          {batMethod && (
            <span className="text-[10px] text-text-muted block truncate" title={batMethod}>
              {batMethod}
            </span>
          )}
        </div>
        <div className="rounded-lg bg-warm-bg p-2.5">
          <span className="text-text-muted block text-[11px]">Root / Bootloader</span>
          <span className="font-semibold text-text-primary">
            {latest.is_rooted ? "ROOT" : "Чистий"} • {latest.bootloader_status ?? "—"}
          </span>
        </div>
        <div className="rounded-lg bg-warm-bg p-2.5">
          <span className="text-text-muted block text-[11px]">Widevine DRM</span>
          <span className="font-semibold text-text-primary">{widevine ?? "—"}</span>
        </div>
        <div className="rounded-lg bg-warm-bg p-2.5">
          <span className="text-text-muted block text-[11px]">Knox / Безпека</span>
          <span className="font-semibold text-text-primary">{knox ?? "—"}</span>
        </div>
      </div>

      {batWarnings.length > 0 && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs space-y-1 ${
            batWarnings.some((w) => w.includes("RED FLAG"))
              ? "border-rose/40 bg-rose/10 text-rose"
              : "border-amber/40 bg-amber/10 text-amber"
          }`}
        >
          {batWarnings.map((warning, idx) => (
            <p key={idx} className="font-medium leading-snug">
              • {warning}
            </p>
          ))}
        </div>
      )}

      {Array.isArray(latest.results) && latest.results.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {latest.results.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-warm-border/60 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-medium text-text-primary truncate">{item.name}</p>
                {item.details && (
                  <p className="text-[11px] text-text-muted truncate">{item.details}</p>
                )}
              </div>
              {item.status === "passed" ? (
                <CheckCircle2 className="h-4 w-4 text-emerald shrink-0" />
              ) : item.status === "failed" ? (
                <XCircle className="h-4 w-4 text-rose shrink-0" />
              ) : item.status === "skipped" ? (
                <AlertTriangle className="h-4 w-4 text-amber shrink-0" />
              ) : (
                <MinusCircle className="h-4 w-4 text-text-muted shrink-0" />
              )}
            </div>
          ))}
        </div>
      )}

      {zoomCertUrl && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm cursor-zoom-out"
          onClick={() => setZoomCertUrl(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomCertUrl}
            alt="Сертифікат MobiMarket Diag"
            className="max-h-full max-w-full rounded-xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
