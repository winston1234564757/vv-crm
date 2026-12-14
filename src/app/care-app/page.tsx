"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { Download, QrCode, CheckCircle2, ShieldCheck, Copy, Check, Smartphone, ArrowRight } from "lucide-react";

const emptySubscribe = () => () => {};

export default function CareAppDownloadPage() {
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
      ? `${origin}/downloads/mobimarket-care.apk`
      : `${origin}/care-app`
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

  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopyUrl = async () => {
    if (!targetUrl) return;
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <main className="min-h-screen bg-[#F6F8FC] text-[#0B1220] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-2xl border border-[#DDE4F0] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="h-12 w-12 rounded-xl bg-[#0B1D6B] border-2 border-[#93C901] flex items-center justify-center font-extrabold text-lg tracking-tight shrink-0">
            <span className="text-[#93C901]">M</span>
            <span className="text-white">M</span>
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B1220]">
              MobiMarket Care (Android)
            </h1>
            <p className="text-sm text-[#475569]">
              Цифровий гарантійний талон, деталі покупки, сертифікат якості та сервіс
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
                  alt="QR-код для завантаження MobiMarket Care APK"
                  className="w-56 h-56 object-contain"
                />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-[#64748B]">
                  <QrCode className="h-12 w-12 animate-pulse" />
                </div>
              )}
            </div>

            <p className="mt-3 text-xs text-[#475569] text-center">
              Наведіть камеру Android-смартфона на QR-код, щоб встановити фірмовий застосунок
            </p>
          </div>

          {/* Actions & Instructions */}
          <div className="flex flex-col gap-3.5">
            <a
              href="/downloads/mobimarket-care.apk"
              download="mobimarket-care.apk"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#1338BE] hover:bg-[#0B5FFF] transition px-5 py-3.5 text-sm font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Завантажити APK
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
                Як встановити та активувати:
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Відскануйте QR-код камерою або натисніть «Завантажити APK».</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>
                  Відкрийте файл{" "}
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#0B1220]">
                    mobimarket-care.apk
                  </code>{" "}
                  та дозвольте встановлення з браузера.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Відскануйте QR із чека або квитанції. Якщо QR немає під рукою — просто введіть номер ремонту або IMEI.</span>
              </div>
            </div>

            <Link
              href="/care"
              className="flex items-center justify-between gap-3 rounded-xl border border-[#1338BE]/25 bg-[#EEF3FF] px-4 py-3 text-xs font-semibold text-[#0B1220] transition hover:border-[#1338BE]/50 hover:bg-[#E4ECFF]"
            >
              <span className="flex items-center gap-2.5">
                <Smartphone className="h-4 w-4 text-[#1338BE] shrink-0" />
                <span>Відкрити MobiMarket Care для iPhone</span>
              </span>
              <ArrowRight className="h-4 w-4 text-[#1338BE] shrink-0" />
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
