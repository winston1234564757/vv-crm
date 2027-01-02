'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import QRCode from 'qrcode';
import {
  Activity,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Download,
  QrCode,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

const emptySubscribe = () => () => {};

export default function LifeAppDownloadPage() {
  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => '',
  );
  const [qrMode, setQrMode] = useState<'apk' | 'page'>('apk');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const targetUrl = origin
    ? qrMode === 'apk'
      ? `${origin}/downloads/life-os.apk`
      : `${origin}/life-app`
    : '';

  useEffect(() => {
    if (!targetUrl) return;
    let active = true;
    QRCode.toDataURL(targetUrl, {
      width: 320,
      margin: 2,
      color: {
        dark: '#141518',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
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
    <main className="min-h-screen bg-[#F5F5F3] text-[#141518] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-3xl space-y-5">
        {/* Obsidian Hero Header */}
        <section
          className="rounded-[26px] p-6 text-[#FCFCFA] shadow-[0_14px_34px_-16px_rgba(20,21,24,0.55)]"
          style={{
            background: 'linear-gradient(148deg, #141518 0%, #222638 56%, #2F3E6E 100%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-[16px] bg-white/12 flex items-center justify-center font-extrabold text-lg tracking-tight shrink-0">
                LO
              </div>
              <div>
                <h1 className="text-[22px] sm:text-[26px] font-bold tracking-[-0.03em] leading-tight">
                  Life OS 2.1 для Android
                </h1>
                <p className="text-[13.5px] text-white/75">
                  Версія 2.1.1 · Живі інтерактивні Craft-віджети + 20+ категорій + Mi Fitness Health Connect
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#C9F0C4] px-3 py-1 text-[12px] font-bold text-[#141518]">
              v2.1.1 · Реліз
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-[12.5px]">
            <div className="rounded-[16px] bg-white/10 px-3.5 py-2.5 flex items-center gap-2">
              <Activity className="h-4 w-4 text-[#C9F0C4] shrink-0" aria-hidden="true" />
              <span>Mi Fitness → Health Connect автосинк</span>
            </div>
            <div className="rounded-[16px] bg-white/10 px-3.5 py-2.5 flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#FFDF91] shrink-0" aria-hidden="true" />
              <span>8 живих віджетів із 1-тап діями (витрати, Вхідні, звички)</span>
            </div>
            <div className="rounded-[16px] bg-white/10 px-3.5 py-2.5 flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#C8DFFE] shrink-0" aria-hidden="true" />
              <span>Біометрія + шифрована офлайн-черга</span>
            </div>
          </div>
        </section>

        {/* Studio White Download Card */}
        <section className="rounded-[26px] bg-white p-6 sm:p-8 shadow-[0_0_0_1px_rgba(20,21,24,0.045),0_2px_4px_rgba(20,21,24,0.03),0_10px_24px_-16px_rgba(20,21,24,0.08)]">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            {/* QR Code Box */}
            <div className="flex flex-col items-center rounded-[22px] bg-[#F5F5F3] p-5">
              <div className="inline-flex items-center gap-1 rounded-full bg-white p-1 mb-4 shadow-[0_0_0_1px_rgba(20,21,24,0.06)]">
                <button
                  type="button"
                  onClick={() => setQrMode('apk')}
                  className={`min-h-8 px-3.5 rounded-full text-[12px] font-semibold transition ${
                    qrMode === 'apk'
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'text-[#5A5F68] hover:text-[#141518]'
                  }`}
                >
                  Пряме завантаження APK
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode('page')}
                  className={`min-h-8 px-3.5 rounded-full text-[12px] font-semibold transition ${
                    qrMode === 'page'
                      ? 'bg-[#141518] text-[#FCFCFA]'
                      : 'text-[#5A5F68] hover:text-[#141518]'
                  }`}
                >
                  Ця сторінка
                </button>
              </div>

              <div className="bg-white p-3.5 rounded-[20px] shadow-[0_0_0_1px_rgba(20,21,24,0.06)]">
                {qrDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={qrDataUrl}
                    alt="QR-код для завантаження Life OS 2.1 APK"
                    className="w-52 h-52 object-contain"
                  />
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center text-[#7F858F]">
                    <QrCode className="h-12 w-12 animate-pulse" aria-hidden="true" />
                  </div>
                )}
              </div>

              <p className="mt-3 text-[12px] text-[#5A5F68] text-center">
                Наведи камеру Android-смартфона на QR-код, щоб завантажити Life OS 2.1
              </p>
            </div>

            {/* Actions & Instructions */}
            <div className="flex flex-col gap-3.5">
              <a
                href="/downloads/life-os.apk"
                download="life-os.apk"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#141518] hover:opacity-90 transition px-5 text-[14px] font-semibold text-[#FCFCFA]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Завантажити Life OS 2.1 APK
              </a>

              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-[#F5F5F3] hover:bg-black/10 transition px-4 text-[12.5px] font-semibold text-[#141518]"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-[#007650]" aria-hidden="true" />
                    Посилання скопійовано
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4 text-[#5A5F68]" aria-hidden="true" />
                    Скопіювати посилання
                  </>
                )}
              </button>

              <div className="rounded-[20px] bg-[#C9F0C4] p-4 space-y-2 text-[12.5px] text-[#141518]">
                <div className="flex items-center gap-2 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-[#0A7A53]" aria-hidden="true" />
                  Як встановити та підключити Mi Fitness:
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0A7A53] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Завантаж і відкрий файл <strong>life-os.apk</strong> (дозволь встановлення з браузера).</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0A7A53] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>У Mi Fitness увімкни синхронізацію з <strong>Health Connect</strong> (Профіль → Дані сторонніх програм).</span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#0A7A53] shrink-0 mt-0.5" aria-hidden="true" />
                  <span>У Life OS 2.0 відкрий «Здоров’я» або «Налаштування» і натисни «Синхронізувати Mi Fitness» — далі кроки, сон і тренування оновлюватимуться автоматично.</span>
                </div>
              </div>

              <Link
                href="/life"
                className="flex min-h-11 items-center justify-between gap-3 rounded-[16px] bg-[#F5F5F3] px-4 text-[13px] font-semibold text-[#141518] transition hover:bg-black/10"
              >
                <span className="flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-[#141518] shrink-0" aria-hidden="true" />
                  <span>Відкрити веб-версію Life OS</span>
                </span>
                <ArrowRight className="h-4 w-4 text-[#141518] shrink-0" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
