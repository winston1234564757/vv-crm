"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { uk } from "date-fns/locale";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  LogOut,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import { RepairDeviceIllustration } from "@/components/track/RepairDeviceIllustration";
import { TrackShopCta } from "@/components/track/TrackShopCta";
import { labelOf, repairStatusPublic } from "@/lib/domain-labels";
import { getCareRepairPath } from "@/lib/repair-tracking";
import { uah } from "@/lib/utils/money";
import { pluralUk } from "@/lib/utils/plural";
import type { CarePassportPayload } from "@/types/care";

interface WebCarePassportProps {
  passport: CarePassportPayload;
  sessionToken: string;
  isRefreshing: boolean;
  refreshError?: string | null;
  onDismissRefreshError?: () => void;
  onRefresh: () => void;
  onPassportUpdated: (next: CarePassportPayload) => void;
  onResetSession: () => void;
}

const SERVICE_CATEGORIES = [
  { id: "battery", label: "Батарея" },
  { id: "screen", label: "Екран" },
  { id: "touch", label: "Сенсор" },
  { id: "audio", label: "Звук" },
  { id: "camera", label: "Камера" },
  { id: "connectivity", label: "Зв'язок" },
  { id: "other", label: "Інше" },
] as const;

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return format(date, "d MMM yyyy", { locale: uk });
}

function isPrivateRepairInput(value: string): boolean {
  const cleaned = value.trim();
  return /^r[A-Za-z0-9_-]{9,}$/.test(cleaned) || cleaned.includes("/");
}

export function WebCarePassport({
  passport,
  sessionToken,
  isRefreshing,
  refreshError,
  onDismissRefreshError,
  onRefresh,
  onPassportUpdated,
  onResetSession,
}: WebCarePassportProps) {
  const [imeiCopied, setImeiCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const [attachSuccessNote, setAttachSuccessNote] = useState<string | null>(null);
  const [selectedRepairId, setSelectedRepairId] = useState<string | null>(
    passport.repair_summary?.repair_id ?? passport.repair_history[0]?.repair_id ?? null
  );

  // Modals
  const [showAttachModal, setShowAttachModal] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [attachRepairNo, setAttachRepairNo] = useState("");
  const [attachLast4, setAttachLast4] = useState("");
  const [attachBusy, setAttachBusy] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);

  // Service request form
  const openReq = passport.open_service_request;
  const formSyncKey = [
    openReq?.id ?? "new",
    openReq?.status ?? "",
    openReq?.updated_at ?? "",
    passport.customer_phone ?? "",
    passport.customer_name ?? "",
  ].join("|");
  const [prevFormSyncKey, setPrevFormSyncKey] = useState(formSyncKey);
  const [category, setCategory] = useState(openReq?.issue_category ?? "other");
  const [description, setDescription] = useState(openReq?.description ?? "");
  const [contactPhone, setContactPhone] = useState(
    openReq?.contact_phone ?? passport.customer_phone ?? ""
  );
  const [contactName, setContactName] = useState(passport.customer_name ?? "");
  const [svcBusy, setSvcBusy] = useState(false);
  const [svcFeedback, setSvcFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  if (prevFormSyncKey !== formSyncKey) {
    setPrevFormSyncKey(formSyncKey);
    setCategory(openReq?.issue_category ?? "other");
    setDescription(openReq?.description ?? "");
    setContactPhone(openReq?.contact_phone ?? passport.customer_phone ?? "");
    setContactName(passport.customer_name ?? "");
  }

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  // Close active modal on Escape
  useEffect(() => {
    const anyModalOpen = showAttachModal || showResetConfirm || showCancelConfirm;
    if (!anyModalOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (showAttachModal && !attachBusy) {
        setShowAttachModal(false);
        setAttachError(null);
      } else if (showResetConfirm) {
        setShowResetConfirm(false);
      } else if (showCancelConfirm && !svcBusy) {
        setShowCancelConfirm(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showAttachModal, showResetConfirm, showCancelConfirm, attachBusy, svcBusy]);

  const deviceTitle =
    [passport.device.brand, passport.device.model].filter(Boolean).join(" ") ||
    "Смартфон MobiMarket";
  const isRevoked = passport.status === "revoked";
  const isExpired = passport.status === "expired";
  const isRepairPassport = passport.passport_type === "repair";
  const hasWarrantyPeriod = !isRepairPassport || (passport.repair_summary?.warranty_months ?? 1) > 0;
  const progressPct =
    isRevoked || isExpired || passport.days_total <= 0
      ? 0
      : Math.min(100, Math.max(0, Math.round((passport.days_remaining / passport.days_total) * 100)));

  const repairHistory =
    passport.repair_history.length > 0
      ? passport.repair_history
      : passport.repair_summary
        ? [passport.repair_summary]
        : [];
  const selectedRepair =
    repairHistory.find((r) => r.repair_id === selectedRepairId) ?? repairHistory[0] ?? null;

  const attachHasPrivateLink = isPrivateRepairInput(attachRepairNo);

  async function copyImei() {
    if (!passport.device.imei) return;
    try {
      await navigator.clipboard.writeText(passport.device.imei);
      setImeiCopied(true);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setImeiCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  }

  function openAttachModal() {
    setAttachError(null);
    setShowAttachModal(true);
  }

  function closeAttachModal() {
    if (attachBusy) return;
    setShowAttachModal(false);
    setAttachError(null);
  }

  async function handleAttachRepair(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedNo = attachRepairNo.trim();
    const cleanedLast4 = attachLast4.replace(/\D/g, "");
    if (!cleanedNo) {
      setAttachError("Введіть номер ремонту (наприклад, 0146).");
      return;
    }
    if (!isPrivateRepairInput(cleanedNo) && cleanedLast4.length !== 4) {
      setAttachError("Введіть останні 4 цифри телефону клієнта.");
      return;
    }
    setAttachBusy(true);
    setAttachError(null);
    const existingIds = new Set(repairHistory.map((item) => item.repair_id));
    try {
      const res = await fetch("/api/client/attach-repair", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          repair_number: cleanedNo,
          phone_last4: cleanedLast4 || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        passport?: CarePassportPayload;
        error?: string;
      };
      if (!res.ok || !data.passport) {
        setAttachError(data.error ?? "Не вдалося додати ремонт.");
        return;
      }
      const nextHistory = data.passport.repair_history;
      const newlyAdded = nextHistory.find((item) => !existingIds.has(item.repair_id));
      onPassportUpdated(data.passport);
      setSelectedRepairId(
        newlyAdded?.repair_id ??
          nextHistory[0]?.repair_id ??
          data.passport.repair_summary?.repair_id ??
          null
      );
      setShowAttachModal(false);
      setAttachRepairNo("");
      setAttachLast4("");
      setAttachSuccessNote("Ремонт успішно додано до паспорта.");
    } catch {
      setAttachError("Немає з'єднання із сервером.");
    } finally {
      setAttachBusy(false);
    }
  }

  async function handleServiceSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanDesc = description.trim();
    const cleanPhone = contactPhone.trim();
    if (cleanDesc.length < 5) {
      setSvcFeedback({ ok: false, text: "Опишіть проблему (мінімум 5 символів)." });
      return;
    }
    if (cleanPhone.replace(/\D/g, "").length < 9 && !passport.customer_phone) {
      setSvcFeedback({ ok: false, text: "Вкажіть контактний номер телефону (мінімум 9 цифр)." });
      return;
    }

    setSvcBusy(true);
    setSvcFeedback(null);
    try {
      const method = openReq ? "PATCH" : "POST";
      const res = await fetch("/api/client/service-request", {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify(
          openReq
            ? { description: cleanDesc, contact_phone: cleanPhone || undefined }
            : {
                issue_category: category,
                description: cleanDesc,
                contact_name: contactName.trim() || undefined,
                contact_phone: cleanPhone || undefined,
              }
        ),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSvcFeedback({ ok: false, text: data.error ?? "Помилка відправки заявки." });
        return;
      }
      setSvcFeedback({
        ok: true,
        text: openReq ? "Заявку оновлено." : "Заявку надіслано! Менеджер зв'яжеться з вами.",
      });
      onRefresh();
    } catch {
      setSvcFeedback({ ok: false, text: "Немає з'єднання із сервером." });
    } finally {
      setSvcBusy(false);
    }
  }

  async function handleCancelServiceRequest() {
    setSvcBusy(true);
    setSvcFeedback(null);
    try {
      const res = await fetch("/api/client/service-request", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setSvcFeedback({ ok: false, text: data.error ?? "Не вдалося скасувати заявку." });
        setShowCancelConfirm(false);
        return;
      }
      setShowCancelConfirm(false);
      setDescription("");
      setSvcFeedback({ ok: true, text: "Заявку скасовано." });
      onRefresh();
    } catch {
      setSvcFeedback({ ok: false, text: "Немає з'єднання із сервером." });
      setShowCancelConfirm(false);
    } finally {
      setSvcBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:py-10">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border-2 border-[#93C901] bg-[#0B1D6B] text-sm font-extrabold">
            <span className="text-[#93C901]">M</span>
            <span className="text-white">M</span>
          </div>
          <div>
            <p className="text-sm font-extrabold text-[#0B1220]">MobiMarket Care</p>
            <p className="text-xs text-[#64748B]">Цифровий паспорт та захист</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Оновити паспорт"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#DDE4F0] bg-white text-[#1338BE] transition hover:bg-[#EEF3FF] disabled:opacity-50"
          >
            <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            title="Активувати інший пристрій"
            className="flex h-10 items-center gap-1.5 rounded-full border border-[#DDE4F0] bg-white px-3 text-xs font-semibold text-[#475569] transition hover:bg-[#F6F8FC] hover:text-[#0B1220]"
          >
            <LogOut className="size-3.5" />
            Змінити
          </button>
        </div>
      </div>

      {/* Refresh Error Banner */}
      {refreshError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="size-4 shrink-0 text-[#D97706]" />
            <span>{refreshError}</span>
          </span>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="font-bold text-[#1338BE] hover:underline"
            >
              Повторити
            </button>
            {onDismissRefreshError && (
              <button
                type="button"
                onClick={onDismissRefreshError}
                aria-label="Закрити сповіщення"
                className="rounded-full p-0.5 hover:bg-black/5"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Hero Warranty Card */}
      <section
        className={`overflow-hidden rounded-[1.75rem] border p-5 text-white sm:p-7 ${
          isRevoked
            ? "border-[#7F1D1D] bg-gradient-to-br from-[#45101B] to-[#2B0910]"
            : "border-[#1E3A8A] bg-gradient-to-br from-[#071347] via-[#0B1D6B] to-[#1338BE]"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${
              isRevoked
                ? "bg-[#DC2626] text-white"
                : isExpired && hasWarrantyPeriod
                  ? "bg-[#D97706] text-white"
                  : "bg-[#93C901] text-[#0B1220]"
            }`}
          >
            {isRevoked ? <ShieldAlert className="size-3.5" /> : <ShieldCheck className="size-3.5" />}
            {isRevoked
              ? "Талон анульовано"
              : isRepairPassport && !hasWarrantyPeriod
                ? "Ремонт виконано"
                : isExpired
                  ? "Термін завершено"
                  : isRepairPassport
                    ? "Сервісна гарантія"
                    : "Гарантія активна"}
          </span>
          <span className="font-mono text-xs text-[#C7D6FA]">
            CARE #{passport.passport_id.slice(0, 6).toUpperCase()}
          </span>
        </div>

        <div className="mt-4 flex items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              {deviceTitle}
            </h1>
            {(passport.device.ram || passport.device.storage || passport.device.color) && (
              <p className="mt-1 text-xs text-[#C7D6FA]">
                {[passport.device.ram, passport.device.storage, passport.device.color]
                  .filter(Boolean)
                  .join(" • ")}
              </p>
            )}
          </div>
          {!isRevoked && !isExpired && hasWarrantyPeriod && (
            <div className="shrink-0 text-right">
              <p className="text-3xl font-extrabold leading-none text-[#93C901] tabular-nums">
                {passport.days_remaining}
              </p>
              <p className="mt-1 text-[11px] text-[#C7D6FA]">
                {pluralUk(passport.days_remaining, "день", "дні", "днів")} захисту
              </p>
            </div>
          )}
        </div>

        {passport.customer_name && (
          <p className="mt-3 inline-flex rounded-xl bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">
            Власник: {passport.customer_name}
          </p>
        )}

        {isRevoked ? (
          <p className="mt-4 text-xs leading-relaxed text-[#FECACA]">
            {passport.revoked_reason ??
              "Гарантійний талон анульовано (товар повернуто або обміняно)."}
          </p>
        ) : hasWarrantyPeriod ? (
          <div className="mt-5 space-y-2">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[#93C901] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-[#C7D6FA] tabular-nums">
              <span>Початок: {formatShortDate(passport.warranty_start)}</span>
              <span className="font-semibold text-white">
                Діє до: {formatShortDate(passport.warranty_end)}
              </span>
            </div>
          </div>
        ) : null}
      </section>

      {/* Attached Repairs & Illustration */}
      {attachSuccessNote && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-2.5 text-xs font-semibold text-[#15803D]"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="size-4 shrink-0" />
            {attachSuccessNote}
          </span>
          <button
            type="button"
            onClick={() => setAttachSuccessNote(null)}
            aria-label="Закрити"
            className="rounded-full p-0.5 hover:bg-black/5"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {repairHistory.length > 0 ? (
        <section className="space-y-3">
          {repairHistory.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {repairHistory.map((item) => (
                <button
                  key={item.repair_id}
                  type="button"
                  onClick={() => setSelectedRepairId(item.repair_id)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    selectedRepair?.repair_id === item.repair_id
                      ? "border-[#1338BE] bg-[#1338BE] text-white"
                      : "border-[#DDE4F0] bg-white text-[#475569] hover:text-[#0B1220]"
                  }`}
                >
                  {item.tracking_token ? `Квитанція #${item.tracking_token}` : "Ремонт"}
                </button>
              ))}
            </div>
          )}

          {selectedRepair &&
            (selectedRepair.replaced_modules.length > 0 || Boolean(selectedRepair.diagnosis_result) ? (
              <div className="space-y-2">
                <RepairDeviceIllustration
                  deviceName={deviceTitle}
                  trackingToken={selectedRepair.tracking_token}
                  modules={selectedRepair.replaced_modules}
                  diagnosisResult={selectedRepair.diagnosis_result}
                />
                {selectedRepair.public_token && (
                  <Link
                    href={getCareRepairPath(selectedRepair.public_token)}
                    className="inline-flex min-h-10 items-center gap-1.5 px-1 text-xs font-semibold text-[#1338BE] hover:underline"
                  >
                    Детальний звіт по квитанції
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            ) : (
              <div className="rounded-[1.5rem] border border-[#DDE4F0] bg-white p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#0B1220]">
                    {selectedRepair.tracking_token
                      ? `Квитанція #${selectedRepair.tracking_token}`
                      : "Прив'язаний ремонт"}
                  </span>
                  <span className="rounded-full bg-[#EEF3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1338BE]">
                    {labelOf(repairStatusPublic, selectedRepair.status).label}
                  </span>
                </div>
                {selectedRepair.issue && (
                  <p className="text-sm text-[#475569]">{selectedRepair.issue}</p>
                )}
                {selectedRepair.public_token && (
                  <Link
                    href={getCareRepairPath(selectedRepair.public_token)}
                    className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[#1338BE] hover:underline"
                  >
                    Відкрити детальний статус ремонту
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            ))}
        </section>
      ) : null}

      <button
        type="button"
        onClick={openAttachModal}
        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl border border-[#1338BE]/25 bg-white px-4 py-3 text-left transition hover:border-[#1338BE]/50 hover:bg-[#EEF3FF]/50"
      >
        <span className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#1338BE]">
            <Wrench className="size-4" />
          </span>
          <span>
            <span className="block text-sm font-bold text-[#0B1220]">
              {repairHistory.length > 0 ? "Додати інший ремонт" : "Телефон був у ремонті?"}
            </span>
            <span className="block text-xs text-[#64748B]">
              Додайте за номером квитанції та 4 цифрами телефону
            </span>
          </span>
        </span>
        <Plus className="size-4 shrink-0 text-[#1338BE]" />
      </button>

      {/* Attach Repair Modal */}
      {showAttachModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attach-repair-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAttachModal();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#DDE4F0] bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 id="attach-repair-title" className="text-lg font-bold text-[#0B1220]">
                Додати ремонт до паспорта
              </h2>
              <button
                type="button"
                onClick={closeAttachModal}
                aria-label="Закрити"
                className="rounded-full p-1 text-[#64748B] hover:bg-[#F6F8FC]"
              >
                <X className="size-5" />
              </button>
            </div>
            <form onSubmit={handleAttachRepair} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#0B1220]">
                  Номер ремонту або посилання
                </label>
                <input
                  type="text"
                  maxLength={256}
                  value={attachRepairNo}
                  onChange={(e) => {
                    setAttachRepairNo(e.target.value);
                    setAttachError(null);
                  }}
                  placeholder="Наприклад, 0146"
                  className="min-h-11 w-full rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] px-3 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
                />
              </div>
              {!attachHasPrivateLink && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0B1220]">
                    Останні 4 цифри телефону
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={attachLast4}
                    onChange={(e) => {
                      setAttachLast4(e.target.value.replace(/\D/g, "").slice(0, 4));
                      setAttachError(null);
                    }}
                    placeholder="4567"
                    className="min-h-11 w-full rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] px-3 font-mono text-sm tracking-widest text-[#0B1220] outline-none focus:border-[#1338BE]"
                  />
                </div>
              )}
              {attachError && (
                <p role="alert" className="text-xs text-[#B91C1C]">
                  {attachError}
                </p>
              )}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeAttachModal}
                  disabled={attachBusy}
                  className="min-h-11 flex-1 rounded-xl border border-[#DDE4F0] text-sm font-semibold text-[#475569] disabled:opacity-50"
                >
                  Скасувати
                </button>
                <button
                  type="submit"
                  disabled={attachBusy}
                  className="min-h-11 flex-1 rounded-xl bg-[#1338BE] text-sm font-semibold text-white disabled:opacity-60"
                >
                  {attachBusy ? "Додаємо…" : "Додати"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Reset Session Modal */}
      {showResetConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-session-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowResetConfirm(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#DDE4F0] bg-white p-6 shadow-xl space-y-4">
            <h2 id="reset-session-title" className="text-lg font-bold text-[#0B1220]">
              Змінити пристрій?
            </h2>
            <p className="text-sm leading-relaxed text-[#475569]">
              Поточний паспорт буде відключено від цього браузера. Щоб повернути його пізніше, знадобиться QR-код із чека або номер ремонту.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="min-h-11 flex-1 rounded-xl border border-[#DDE4F0] text-sm font-semibold text-[#475569]"
              >
                Залишити
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  onResetSession();
                }}
                className="min-h-11 flex-1 rounded-xl bg-[#DC2626] text-sm font-semibold text-white"
              >
                Змінити
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Cancel Request Modal */}
      {showCancelConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="cancel-request-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !svcBusy) setShowCancelConfirm(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
        >
          <div className="w-full max-w-sm rounded-3xl border border-[#DDE4F0] bg-white p-6 shadow-xl space-y-4">
            <h2 id="cancel-request-title" className="text-lg font-bold text-[#0B1220]">
              Скасувати заявку?
            </h2>
            <p className="text-sm leading-relaxed text-[#475569]">
              Ваше активне звернення в сервіс буде скасовано. Якщо проблема залишиться — ви зможете створити нове звернення.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={svcBusy}
                onClick={() => setShowCancelConfirm(false)}
                className="min-h-11 flex-1 rounded-xl border border-[#DDE4F0] text-sm font-semibold text-[#475569]"
              >
                Залишити
              </button>
              <button
                type="button"
                disabled={svcBusy}
                onClick={() => void handleCancelServiceRequest()}
                className="min-h-11 flex-1 rounded-xl bg-[#DC2626] text-sm font-semibold text-white disabled:opacity-60"
              >
                {svcBusy ? "Скасовуємо…" : "Скасувати"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Technical Specs & IMEI */}
      <section className="space-y-4 rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5">
        <h2 className="text-base font-bold text-[#0B1220]">Технічний паспорт</h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3">
            <p className="text-xs text-[#64748B]">Пам&apos;ять</p>
            <p className="mt-1 text-sm font-semibold text-[#0B1220]">
              {[passport.device.ram, passport.device.storage].filter(Boolean).join(" / ") || "Стандарт"}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3">
            <p className="text-xs text-[#64748B]">
              {isRepairPassport ? "Дата ремонту" : "Дата покупки"}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0B1220] tabular-nums">
              {formatShortDate(passport.warranty_start)}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3">
            <p className="text-xs text-[#64748B]">Гарантія</p>
            <p className="mt-1 text-sm font-semibold text-[#0B1220] tabular-nums">
              {hasWarrantyPeriod
                ? `${passport.days_total} ${pluralUk(passport.days_total, "день", "дні", "днів")}`
                : "Сервісний звіт"}
            </p>
          </div>
          <div className="rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] p-3">
            <p className="text-xs text-[#64748B]">
              {isRepairPassport ? "Вартість ремонту" : "Вартість"}
            </p>
            <p className="mt-1 text-sm font-semibold text-[#0B1220] tabular-nums">
              {passport.purchase_price !== null ? uah(passport.purchase_price) : "—"}
            </p>
          </div>
        </div>

        {passport.device.imei && (
          <button
            type="button"
            onClick={() => void copyImei()}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E6ECF5] bg-[#F6F8FC] px-3.5 py-2.5 text-left transition hover:border-[#1338BE]/35"
          >
            <div>
              <p className="text-[11px] text-[#64748B]">IMEI / Ідентифікатор</p>
              <p className="font-mono text-sm font-bold text-[#0B1220]">{passport.device.imei}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDE4F0] bg-white px-2.5 py-1 text-xs font-semibold text-[#1338BE]">
              {imeiCopied ? <Check className="size-3.5 text-[#16A34A]" /> : <Copy className="size-3.5" />}
              {imeiCopied ? "Скопійовано" : "Копіювати"}
            </span>
          </button>
        )}

        {passport.warranty_terms && (
          <p className="text-xs leading-relaxed text-[#475569]">{passport.warranty_terms}</p>
        )}
      </section>

      {/* Diagnostic Certificate */}
      {passport.diagnostic_certificate && (
        <section className="space-y-4 rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="size-4 text-[#1338BE]" />
              <h2 className="text-base font-bold text-[#0B1220]">Сертифікат діагностики</h2>
            </div>
            <span className="text-xs text-[#64748B]">
              {formatShortDate(passport.diagnostic_certificate.checked_at)}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl bg-[#F0FDF4] p-2.5">
              <p className="text-lg font-extrabold text-[#16A34A] tabular-nums">
                {passport.diagnostic_certificate.passed_count}
              </p>
              <p className="text-[11px] text-[#475569]">Справні</p>
            </div>
            <div className="rounded-xl bg-[#FEF2F2] p-2.5">
              <p className="text-lg font-extrabold text-[#DC2626] tabular-nums">
                {passport.diagnostic_certificate.failed_count}
              </p>
              <p className="text-[11px] text-[#475569]">Несправні</p>
            </div>
            <div className="rounded-xl bg-[#F6F8FC] p-2.5">
              <p className="text-lg font-extrabold text-[#475569] tabular-nums">
                {passport.diagnostic_certificate.skipped_count}
              </p>
              <p className="text-[11px] text-[#475569]">Пропущені</p>
            </div>
          </div>
          <div className="divide-y divide-[#EEF2F7]">
            {passport.diagnostic_certificate.categories.map((cat) => (
              <div key={cat.id} className="flex items-center justify-between py-2 text-xs">
                <span className="text-[#0B1220]">{cat.name}</span>
                <span
                  className={
                    cat.status === "passed"
                      ? "font-semibold text-[#16A34A]"
                      : cat.status === "failed"
                        ? "font-semibold text-[#DC2626]"
                        : "text-[#64748B]"
                  }
                >
                  {cat.status === "passed"
                    ? "Справний"
                    : cat.status === "failed"
                      ? "Несправний"
                      : "Пропущено"}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Service Request & Support */}
      <section className="space-y-4 rounded-[1.75rem] border border-[#DDE4F0] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#0B1220]">Сервіс та підтримка</h2>
          <span className="rounded-full bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-bold text-[#16A34A]">
            {passport.support.working_hours}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <a
            href={passport.support.telegram_url}
            target="_blank"
            rel="noreferrer"
            className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1338BE] px-3 text-xs font-bold text-white transition hover:bg-[#0B1D6B]"
          >
            <Send className="size-3.5" />
            {passport.support.telegram_url.startsWith("https://t.me/") ? "Telegram" : "Контакти"}
          </a>
          {passport.support.phone ? (
            <a
              href={`tel:${passport.support.phone}`}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#DDE4F0] bg-white px-3 text-xs font-bold text-[#1338BE] transition hover:bg-[#EEF3FF]"
            >
              <Phone className="size-3.5" />
              Подзвонити
            </a>
          ) : null}
        </div>

        {passport.active_repairs.length > 0 && (
          <div className="space-y-2 border-t border-[#EEF2F7] pt-3">
            <p className="text-xs font-semibold text-[#475569]">Активні ремонти в сервісі</p>
            {passport.active_repairs.map((rep) => (
              <div
                key={rep.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-[#F6F8FC] px-3 py-2 text-xs"
              >
                <span className="line-clamp-1 text-[#0B1220]">
                  {rep.issue ?? "Сервісне обслуговування"}
                </span>
                <span className="shrink-0 rounded-md bg-[#EEF3FF] px-2 py-0.5 font-bold text-[#1338BE]">
                  {labelOf(repairStatusPublic, rep.status).label}
                </span>
              </div>
            ))}
          </div>
        )}

        {!isRevoked && (
          <form onSubmit={handleServiceSubmit} className="space-y-3 border-t border-[#EEF2F7] pt-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#0B1220]">
                {openReq
                  ? "Активна заявка в сервіс"
                  : isExpired
                    ? "Постгарантійне звернення в сервіс"
                    : "Оформити звернення в сервіс"}
              </p>
              {openReq && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#EEF3FF] px-2.5 py-0.5 text-[11px] font-bold text-[#1338BE]">
                  <CheckCircle2 className="size-3" />
                  {openReq.status === "in_progress" ? "У роботі" : "Прийнято"}
                </span>
              )}
            </div>

            {!openReq && (
              <div className="flex flex-wrap gap-1.5">
                {SERVICE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      category === cat.id
                        ? "border-[#1338BE] bg-[#1338BE] text-white"
                        : "border-[#DDE4F0] bg-[#F6F8FC] text-[#475569]"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}

            {!openReq && !passport.customer_phone && (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Ваше ім'я"
                  className="min-h-11 rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] px-3 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
                />
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Контактний телефон *"
                  className="min-h-11 rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] px-3 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
                />
              </div>
            )}

            <textarea
              rows={3}
              maxLength={1500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Опишіть, що саме працює некоректно…"
              className="w-full rounded-xl border border-[#DDE4F0] bg-[#F6F8FC] p-3 text-sm text-[#0B1220] outline-none focus:border-[#1338BE]"
            />

            {openReq?.status === "in_progress" && (
              <p className="rounded-xl bg-[#EEF3FF] px-3 py-2 text-xs text-[#1338BE]">
                Заявку вже взято в роботу майстром. Ви можете доповнити опис або зв&apos;язатися з сервісом напряму.
              </p>
            )}

            {svcFeedback && (
              <p
                role={svcFeedback.ok ? "status" : "alert"}
                className={`text-xs font-medium ${svcFeedback.ok ? "text-[#16A34A]" : "text-[#B91C1C]"}`}
              >
                {svcFeedback.text}
              </p>
            )}

            {openReq ? (
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={svcBusy}
                  className="min-h-11 flex-1 rounded-xl bg-[#1338BE] text-xs font-bold text-white disabled:opacity-60"
                >
                  {svcBusy ? "Зберігаємо…" : "Зберегти зміни"}
                </button>
                {openReq.status === "open" && (
                  <button
                    type="button"
                    disabled={svcBusy}
                    onClick={() => setShowCancelConfirm(true)}
                    className="min-h-11 rounded-xl border border-[#FCA5A5] px-4 text-xs font-bold text-[#DC2626] disabled:opacity-60"
                  >
                    Скасувати
                  </button>
                )}
              </div>
            ) : (
              <button
                type="submit"
                disabled={svcBusy}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1338BE] text-xs font-bold text-white disabled:opacity-60"
              >
                <Send className="size-3.5" />
                {svcBusy ? "Надсилаємо…" : "Надіслати заявку в сервіс"}
              </button>
            )}
          </form>
        )}
      </section>

      <TrackShopCta
        variant="showcase"
        deviceName={deviceTitle}
        marketing={passport.marketing}
      />
    </main>
  );
}
