"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Smartphone, QrCode, CheckCircle2, ShieldCheck, Copy, Check } from "lucide-react";

export default function DiagnosticsAppDownloadPage() {
  const [origin, setOrigin] = useState("");
  const [qrMode, setQrMode] = useState<"apk" | "page">("apk");
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  const targetUrl = origin
    ? qrMode === "apk"
      ? `${origin}/downloads/vv-diagnostics.apk`
      : `${origin}/diagnostics-app`
    : "";

  useEffect(() => {
    if (!targetUrl) return;
    let active = true;
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: "#1F2733",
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
    <main className="min-h-screen bg-[#F8FAFC] text-[#1F2733] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-2xl border border-[#E5E9F0] bg-white p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3.5 mb-6">
          <div className="h-12 w-12 rounded-xl bg-[#0E7C86]/10 border border-[#0E7C86]/20 flex items-center justify-center text-[#0E7C86]">
            <Smartphone className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1F2733]">
              VV Diagnostics для Android
            </h1>
            <p className="text-sm text-[#647084]">
              Діагностика та приймання техніки на продаж у VV CRM • v1.0.0 (R8 Release)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
          {/* QR Code Box */}
          <div className="flex flex-col items-center rounded-xl border border-[#E5E9F0] bg-[#F3F5F8] p-5">
            <div className="flex items-center gap-2 mb-3">
              <button
                type="button"
                onClick={() => setQrMode("apk")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  qrMode === "apk"
                    ? "bg-[#0E7C86] text-white"
                    : "bg-white text-[#647084] border border-[#E5E9F0] hover:text-[#1F2733]"
                }`}
              >
                Пряме завантаження APK
              </button>
              <button
                type="button"
                onClick={() => setQrMode("page")}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  qrMode === "page"
                    ? "bg-[#0E7C86] text-white"
                    : "bg-white text-[#647084] border border-[#E5E9F0] hover:text-[#1F2733]"
                }`}
              >
                Ця сторінка
              </button>
            </div>

            <div className="bg-white p-3 rounded-xl border border-[#E5E9F0]">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt="QR-код для завантаження VV Diagnostics APK"
                  className="w-56 h-56 object-contain"
                />
              ) : (
                <div className="w-56 h-56 flex items-center justify-center text-[#8390A3]">
                  <QrCode className="h-12 w-12 animate-pulse" />
                </div>
              )}
            </div>

            <p className="mt-3 text-xs text-[#647084] text-center">
              Наведіть камеру Android-пристрою на QR-код, щоб завантажити застосунок
            </p>
          </div>

          {/* Actions & Instructions */}
          <div className="flex flex-col gap-3.5">
            <a
              href="/downloads/vv-diagnostics.apk"
              download="vv-diagnostics.apk"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0E7C86] hover:bg-[#0B666E] transition px-5 py-3.5 text-sm font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              Завантажити APK
            </a>

            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#D5DCE6] bg-white hover:bg-[#F1F4F8] transition px-4 py-2.5 text-xs font-medium text-[#1F2733]"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-[#16A34A]" />
                  Посилання скопійовано
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#647084]" />
                  Скопіювати посилання для QR
                </>
              )}
            </button>

            <div className="rounded-xl border border-[#E5E9F0] bg-[#F3F5F8] p-4 space-y-2.5 text-xs text-[#1F2733]">
              <div className="flex items-center gap-2 font-semibold text-[#0B5E65]">
                <ShieldCheck className="h-4 w-4" />
                Як встановити на Android:
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Відскануйте QR-код камерою або натисніть «Завантажити APK».</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Відкрийте файл `vv-diagnostics.apk` та дозвольте встановлення з браузера.</span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0 mt-0.5" />
                <span>Підключення до VV CRM вже вшите всередину — після тесту вкажіть ціну та прийміть товар на склад.</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
