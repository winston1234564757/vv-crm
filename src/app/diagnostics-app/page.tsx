"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { Download, QrCode, CheckCircle2, ShieldCheck, Copy, Check } from "lucide-react";

const emptySubscribe = () => () => {};

export default function DiagnosticsAppDownloadPage() {
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ""
  );
  const [qrMode, setQrMode] = useState<"apk" | "page">("apk");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const targetUrl = origin
    ? qrMode === "apk"
      ? `${origin}/downloads/mobimarket-diag.apk`
      : `${origin}/diagnostics-app`
    : "";

  useEffect(() => {
    if (!targetUrl) return;
    let active = true;
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: "#0B1D6B",
        light: "#FFFFFF",
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [targetUrl]);

  const handleCopyUrl = async () => {
    if (!targetUrl) return;
    await navigator.clipboard.writeText(targetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <main className="min-h-screen bg-[#F6F8FC] text-[#0B1220] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-2xl border border-[#DDE4F0] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="h-12 w-12 rounded-xl bg-white border-2 border-[#93C901] flex items-center justify-center font-extrabold text-lg tracking-tight shrink-0">
            <span className="text-[#93C901]">M</span>
            <span className="text-[#1338BE]">M</span>
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1220]">
              MobiMarket Diag (Android)
            </h1>
            <p className="text-sm text-[#475569]">
              Діагностика пристроїв, АКБ, CPU, оновлення бази та автозавантаження фото-звіту • R8 Release
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          {/* QR Code Box */}
          <div className="flex flex-col items-center rounded-xl border border-[#DDE4F0] bg-[#EDF1FA] p-5">
            <div className="flex items-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => setQrMode("apk")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  qrMode === "apk"
                    ? "bg-[#1338BE] text-white"
                    : "bg-white text-[#475569] border border-[#DDE4F0] hover:text-[#0B1220]"
                }`}
              >
                Пряме завантаження APK
              </button>
              <button
                type="button"
                onClick={() => setQrMode("page")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  qrMode === "page"
                    ? "bg-[#1338BE] text-white"
                    : "bg-white text-[#475569] border border-[#DDE4F0] hover:text-[#0B1220]"
                }`}
              >
                Ця сторінка
              </button>
            </div>

            <div className="bg-white p-3 rounded-xl border border-[#DDE4F0]">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="QR-код для завантаження МобіМаркет Діагностика APK"
                  className="w-56 h-56 object-contain"
                />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-[#64748B]">
                  <QrCode className="h-12 w-12 animate-pulse" />
                </div>
              )}
            </div>

            <p className="mt-3 text-xs text-[#475569] text-center">
              Наведіть камеру Android-пристрою на QR-код, щоб завантажити застосунок
            </p>
          </div>

          {/* Actions & Instructions */}
          <div className="flex flex-col gap-3.5">
            <a
              href="/downloads/mobimarket-diag.apk"
              download="mobimarket-diag.apk"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1338BE] hover:bg-[#0B5FFF] transition px-5 py-3.5 text-sm font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Завантажити MobiMarket Diag APK
            </a>

            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#C5D1E5] bg-white hover:bg-[#EEF3FF] transition px-4 py-2.5 text-xs font-medium text-[#0B1220]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#16A34A]" />
                  Посилання скопійовано
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#475569]" />
                  Скопіювати посилання для QR
                </>
              )}
            </button>

            <div className="rounded-xl border border-[#DDE4F0] bg-[#EDF1FA] p-4 space-y-2.5 text-xs text-[#0B1220]">
              <div className="flex items-center gap-2 font-semibold text-[#1338BE]">
                <ShieldCheck className="h-4 w-4" />
                Як встановити на Android:
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Відскануйте QR-код камерою або натисніть «Завантажити MobiMarket Diag APK».</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Відкрийте файл `mobimarket-diag.apk` та дозвольте встановлення з браузера.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Після PIN увійдіть під робочим обліковим записом CRM, щоб синхронізувати результати.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
