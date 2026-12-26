"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Download, Loader2, RefreshCw, Share, Smartphone } from "lucide-react";
import { RepairLinkForm } from "@/components/care/RepairLinkForm";
import { WebCarePassport } from "@/components/care/WebCarePassport";
import type { CarePassportPayload, CareStockDevice } from "@/types/care";

const STORAGE_INSTALL_ID = "mmcare_installation_id";
const STORAGE_SESSION_TOKEN = "mmcare_session_token";
const memoryStorage = new Map<string, string>();

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryStorage.get(key) ?? null;
  }
}

function safeStorageSet(key: string, value: string): void {
  memoryStorage.set(key, value);
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private browsing or blocked storage fallback
  }
}

function safeStorageRemove(key: string): void {
  memoryStorage.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage restriction
  }
}

function generateInstallationId(): string {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `web-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function getOrCreateInstallationId(): string {
  const existing = safeStorageGet(STORAGE_INSTALL_ID);
  if (existing && existing.length >= 8) return existing;
  const fresh = generateInstallationId();
  safeStorageSet(STORAGE_INSTALL_ID, fresh);
  return fresh;
}

function rotateInstallationId(): string {
  const fresh = generateInstallationId();
  safeStorageSet(STORAGE_INSTALL_ID, fresh);
  return fresh;
}

const emptySubscribe = () => () => {};

function getClientPlatformSnapshot(): string {
  const standalone =
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  const android = /android/i.test(window.navigator.userAgent);
  return `${standalone ? "1" : "0"}:${android ? "1" : "0"}`;
}

export function CareClientShell({ initialToken }: { initialToken?: string | null }) {
  const [phase, setPhase] = useState<"booting" | "entry" | "in_stock" | "active">("booting");
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [passport, setPassport] = useState<CarePassportPayload | null>(null);
  const [stockDevice, setStockDevice] = useState<CareStockDevice | null>(null);
  const [stockStatusNote, setStockStatusNote] = useState<string | null>(null);
  const [isCheckingStock, setIsCheckingStock] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const platformSnapshot = useSyncExternalStore(
    emptySubscribe,
    getClientPlatformSnapshot,
    () => "0:0"
  );
  const isStandalone = platformSnapshot.startsWith("1:");
  const isAndroid = platformSnapshot.endsWith(":1");
  const initialHandledRef = useRef(false);
  const [canResume, setCanResume] = useState(false);

  const loadPassportBySession = useCallback(async (token: string) => {
    setIsRefreshing(true);
    setRefreshError(null);
    try {
      const res = await fetch("/api/client/passport", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        safeStorageRemove(STORAGE_SESSION_TOKEN);
        setCanResume(false);
        setSessionToken(null);
        setPassport(null);
        setErrorMessage("Сесію завершено або відкликано. Пройдіть активацію повторно.");
        setPhase("entry");
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        passport?: CarePassportPayload;
        error?: string;
      };
      if (!res.ok || !data.passport) {
        const msg = data.error ?? "Не вдалося оновити паспорт.";
        setRefreshError(msg);
        setErrorMessage((prev) => prev ?? msg);
        return;
      }
      setSessionToken(token);
      setPassport(data.passport);
      setErrorMessage(null);
      setRefreshError(null);
      setPhase("active");
    } catch {
      const msg = "Немає з'єднання із сервером. Перевірте інтернет і спробуйте ще раз.";
      setRefreshError(msg);
      setErrorMessage((prev) => prev ?? msg);
    } finally {
      setPhase((current) => (current === "booting" ? "entry" : current));
      setIsRefreshing(false);
    }
  }, []);

  const checkBoundDeviceStatus = useCallback(async (manual = false) => {
    const installId = getOrCreateInstallationId();
    if (manual) {
      setIsCheckingStock(true);
      setStockStatusNote(null);
    }
    try {
      const res = await fetch("/api/client/device-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ installation_id: installId, care_mode: "sale" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        state?: string;
        device?: CareStockDevice;
        session_token?: string;
        passport?: CarePassportPayload;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        if (manual) {
          setStockStatusNote(data.error ?? "Не вдалося перевірити статус. Спробуйте ще раз.");
        }
        return false;
      }
      if (data.state === "sold" && data.session_token && data.passport) {
        safeStorageSet(STORAGE_SESSION_TOKEN, data.session_token);
        setSessionToken(data.session_token);
        setPassport(data.passport);
        setStockDevice(null);
        setStockStatusNote(null);
        setErrorMessage(null);
        setPhase("active");
        return true;
      }
      if (data.state === "in_stock" && data.device) {
        setStockDevice(data.device);
        setPhase("in_stock");
        if (manual) {
          setStockStatusNote("Пристрій ще на складі — очікуємо оформлення продажу в CRM.");
        }
        return true;
      }
      if (data.state === "sale_not_found") {
        setStockStatusNote(
          data.message ?? "Телефон позначено як проданий, очікуємо завершення чека в CRM."
        );
        return true;
      }
      // Status is verification_required or unbound — leave in_stock if we were waiting
      setStockDevice(null);
      setStockStatusNote(null);
      setPhase((current) => {
        if (current === "in_stock") {
          setErrorMessage(
            data.message ?? "Прив'язку до складу знято. Для активації відскануйте QR із чека."
          );
          return "entry";
        }
        return current;
      });
      return false;
    } catch {
      if (manual) {
        setStockStatusNote("Немає з'єднання із сервером.");
      }
      return false;
    } finally {
      if (manual) {
        setIsCheckingStock(false);
      }
    }
  }, []);

  const handleActivateCode = useCallback(async (rawCode: string): Promise<string | null> => {
    const cleaned = rawCode.trim();
    if (cleaned.length < 8) {
      return "Введіть повний код або посилання з QR гарантійного талона.";
    }
    const installId = getOrCreateInstallationId();
    try {
      const res = await fetch("/api/client/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warranty_token: cleaned,
          installation_id: installId,
          care_mode: "sale",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        session_token?: string;
        passport?: CarePassportPayload;
        error?: string;
      };
      if (res.ok && data.session_token && data.passport) {
        safeStorageSet(STORAGE_SESSION_TOKEN, data.session_token);
        setSessionToken(data.session_token);
        setPassport(data.passport);
        setStockDevice(null);
        setErrorMessage(null);
        setRefreshError(null);
        setPhase("active");
        return null;
      }
      return data.error ?? "Не вдалося активувати паспорт. Перевірте код із чека.";
    } catch {
      return "Немає з'єднання із сервером.";
    }
  }, []);

  useEffect(() => {
    if (initialHandledRef.current) return;
    initialHandledRef.current = true;

    async function bootstrap() {
      if (initialToken != null) {
        window.history.replaceState(window.history.state, "", "/care");
        const activationError = await handleActivateCode(initialToken);
        if (!activationError) return;

        // Opening another passport requires an explicit choice after a rejected QR.
        setCanResume(Boolean(safeStorageGet(STORAGE_SESSION_TOKEN)));
        setErrorMessage(activationError);
        setPhase("entry");
        return;
      }

      const savedToken = safeStorageGet(STORAGE_SESSION_TOKEN);
      if (savedToken) {
        await loadPassportBySession(savedToken);
        return;
      }

      const handledBound = await checkBoundDeviceStatus(false);
      if (!handledBound) setPhase("entry");
    }

    void bootstrap().catch(() => {
      setErrorMessage("Не вдалося відкрити Care. Спробуйте ще раз.");
      setPhase("entry");
    });
  }, [checkBoundDeviceStatus, handleActivateCode, initialToken, loadPassportBySession]);

  useEffect(() => {
    if (phase !== "in_stock") return;
    const timer = window.setInterval(() => {
      void checkBoundDeviceStatus(false);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [checkBoundDeviceStatus, phase]);

  async function handleBindStockImei(imei: string): Promise<string | null> {
    const installId = getOrCreateInstallationId();
    try {
      const res = await fetch("/api/client/auto-bind", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          installation_id: installId,
          care_mode: "sale",
          imei,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        state?: string;
        device?: CareStockDevice;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        return data.error ?? "Не вдалося звірити IMEI.";
      }
      if (data.state === "in_stock" && data.device) {
        setStockDevice(data.device);
        setStockStatusNote(null);
        setErrorMessage(null);
        setPhase("in_stock");
        return null;
      }
      return (
        data.message ??
        "Телефону з цим IMEI не знайдено на складі. Якщо покупка вже оформлена — відскануйте QR із чека."
      );
    } catch {
      return "Немає з'єднання із сервером.";
    }
  }

  function handleResetSession() {
    setCanResume(false);
    safeStorageRemove(STORAGE_SESSION_TOKEN);
    if (phase === "in_stock") {
      rotateInstallationId();
    }
    setSessionToken(null);
    setPassport(null);
    setStockDevice(null);
    setStockStatusNote(null);
    setErrorMessage(null);
    setRefreshError(null);
    setPhase("entry");
  }

  if (phase === "booting") {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center gap-3 px-4 py-12">
        <Loader2 className="size-8 animate-spin text-[#1338BE]" />
        <p className="text-sm text-[#475569]">Завантаження MobiMarket Care…</p>
      </main>
    );
  }

  if (phase === "active" && passport && sessionToken) {
    return (
      <WebCarePassport
        passport={passport}
        sessionToken={sessionToken}
        isRefreshing={isRefreshing}
        refreshError={refreshError}
        onDismissRefreshError={() => setRefreshError(null)}
        onRefresh={() => void loadPassportBySession(sessionToken)}
        onPassportUpdated={setPassport}
        onResetSession={handleResetSession}
      />
    );
  }

  return (
    <main className="mx-auto max-w-lg space-y-4 px-4 py-8 sm:py-14">
      <section className="overflow-hidden rounded-[1.75rem] border border-[#DDE4F0] bg-white">
        <div className="bg-[#0B1D6B] px-5 py-6 text-white sm:px-7 sm:py-8">
          <Image src="/care-icon.png" width={52} height={52} alt="" className="mb-4 rounded-2xl" />
          <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            MobiMarket Care
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#DCE6FF]">
            Гарантійний паспорт на покупку, звіт про ремонт та сервісна підтримка.
          </p>
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          {errorMessage && (
            <div role="alert" className="rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] p-3.5 text-sm text-[#B91C1C]">
              {errorMessage}
            </div>
          )}

          {canResume && (
            <button type="button" disabled={isRefreshing}
              className="min-h-11 w-full rounded-xl border border-[#1338BE] px-3 text-sm font-semibold text-[#1338BE] disabled:opacity-60"
              onClick={() => {
                const saved = safeStorageGet(STORAGE_SESSION_TOKEN);
                if (!saved) { setCanResume(false); return; }
                setErrorMessage(null);
                void loadPassportBySession(saved);
              }}>
              {isRefreshing ? "Перевіряємо…" : "Відкрити збережений паспорт"}
            </button>
          )}
          {phase === "in_stock" && stockDevice ? (
            <div className="space-y-3 rounded-2xl border border-[#1338BE]/25 bg-[#EEF3FF]/60 p-4">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-[#1338BE]">
                <Smartphone className="size-4" />
                На складі • Очікує продажу
              </div>
              <p className="text-base font-bold text-[#0B1220]">
                {[stockDevice.brand, stockDevice.model].filter(Boolean).join(" ") || "Пристрій MobiMarket"}
              </p>
              {stockDevice.imei && (
                <p className="font-mono text-xs text-[#475569]">IMEI: {stockDevice.imei}</p>
              )}
              <p className="text-xs leading-relaxed text-[#475569]">
                Щойно менеджер проведе продаж цього пристрою в CRM, гарантійний паспорт відкриється автоматично.
              </p>
              {stockStatusNote && (
                <p role="status" className="rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-[#1338BE]">
                  {stockStatusNote}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={isCheckingStock}
                  onClick={() => void checkBoundDeviceStatus(true)}
                  className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[#1338BE] px-4 text-xs font-semibold text-white transition hover:bg-[#0B1D6B] disabled:opacity-65"
                >
                  <RefreshCw className={`size-3.5 ${isCheckingStock ? "animate-spin" : ""}`} />
                  {isCheckingStock ? "Перевіряємо…" : "Перевірити зараз"}
                </button>
                <button
                  type="button"
                  disabled={isCheckingStock}
                  onClick={handleResetSession}
                  className="min-h-11 rounded-xl border border-[#DDE4F0] bg-white px-4 text-xs font-semibold text-[#475569] transition hover:bg-[#F6F8FC]"
                >
                  Скинути
                </button>
              </div>
            </div>
          ) : (
            <RepairLinkForm
              onBindStockImei={handleBindStockImei}
              onActivateCode={handleActivateCode}
            />
          )}
        </div>
      </section>

      {!isStandalone && (
        isAndroid ? (
          <Link
            href="/care-app"
            className="flex items-center justify-between gap-3 rounded-2xl border border-[#1338BE]/25 bg-white p-4 transition hover:border-[#1338BE]/50 hover:bg-[#EEF3FF]/40"
          >
            <div className="flex items-start gap-3">
              <Download className="mt-0.5 size-5 shrink-0 text-[#1338BE]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-[#0B1220]">Застосунок MobiMarket Care для Android</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  Встановіть Android-додаток зі сканером QR, самоперевіркою та офлайн-паспортом.
                </p>
              </div>
            </div>
            <ArrowUpRight className="size-4 shrink-0 text-[#1338BE]" aria-hidden="true" />
          </Link>
        ) : (
          <section className="flex gap-3 rounded-2xl border border-[#DDE4F0] bg-white p-4">
            <Share className="mt-0.5 size-5 shrink-0 text-[#1338BE]" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-semibold text-[#0B1220]">Додати Care на початковий екран</h2>
              <p className="mt-1 text-sm leading-relaxed text-[#475569]">
                Відкрийте цю сторінку в Safari й оберіть «На Початковий екран» у меню «Поширити».
              </p>
            </div>
          </section>
        )
      )}

      <Link
        href="/track"
        className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold text-[#1338BE] hover:underline"
      >
        Перевірити статус за номером квитанції
        <ArrowUpRight className="size-4" aria-hidden="true" />
      </Link>
    </main>
  );
}
