"use client";

import { intakePath } from "@/lib/intake-photo";
import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { format } from "date-fns";
import { uk } from "date-fns/locale";
import {
  IconClose, IconEdit, IconEye, IconEyeOff,
  IconCustomer, IconDevice, IconBox, IconSpinner,
  IconDelete
} from "./icons";
import { createClient } from "@/lib/supabase/client";
import ReceiptPrintModal from "@/components/ui/ReceiptPrintModal";
import { composeRepairBreakdown, type RepairServiceLine } from "@/lib/printer/receipt-content";
import { MessageSquarePlus } from "lucide-react";
import { addPartToRepairAction, removePartFromRepairAction, addServiceToRepairAction, removeServiceFromRepairAction, deleteRepair, payRepair, refundRepairExcess, addRepairCustomerNote } from "@/lib/actions/repairs";
import { InlineError } from "@/components/ui/InlineError";
import { parseError } from "@/lib/utils/errors";
import AICopilotDrawer from "@/components/ai/AICopilotDrawer";
import { StatusPill } from "@/components/ui/StatusPill";
import { Button } from "@/components/ui/Button";
import Modal from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { CASHLESS_REGISTER_TYPE } from "@/lib/utils/finance";
import { CashlessChannelPicker } from "@/components/finance/CashlessChannelPicker";
import type { CashlessChannel } from "@/lib/utils/cashless-fee";
import {
  labelOf,
  repairStatus as domainRepairStatus,
  repairStatusLog,
  paymentStatus as domainPaymentStatus,
} from "@/lib/domain-labels";

export interface AIDiagnosticData {
  possible_causes: string[];
  required_parts: string[];
  estimated_difficulty: "easy" | "medium" | "hard";
  step_by_step_guide: string[];
  time_estimate_hours: number;
}

interface AllocatedPart {
  id: string;
  quantity: number;
  /** Собівартість — впливає на прибуток, у чек не потрапляє. */
  unit_cost: number;
  /** Ціна для клієнта — саме вона друкується в гарантійному талоні. */
  unit_price: number;
  part_id: string;
  parts: {
    name: string;
    compatible_with: string | null;
  } | null;
}

interface AvailablePart {
  id: string;
  name: string;
  compatible_with: string | null;
  cost_price: number;
  price: number | null;
  stock: number;
}

interface AllocatedService {
  id: string;
  service_id: string | null;
  name: string;
  price: number;
  cost: number;
  quantity: number;
}

interface AvailableService {
  id: string;
  name: string;
  price: number;
}

type RepairDetailViewProps = {
  repair: {
    id: string;
    customer_id: string | null;
    customer_name: string;
    customer_phone: string;
    customer_telegram: string | null;
    device_name: string;
    device_imei: string | null;
    device_password?: string | null;
    device_accessories_included?: string | null;
    device_condition?: string | null;
    device_condition_description?: string | null;
    device_condition_photos?: string[] | null;
    site_booking?: unknown;
    issue: string;
    issue_nodes?: string[] | null;
    issue_diagnostics?: string[] | null;
    status: string;
    payment_status: string | null;
    is_warranty?: boolean | null;
    price: number;
    cost: number;
    warranty_months: number;
    notes: string | null;
    np_ttn: string | null;
    is_external_sc: boolean;
    external_sc_cost: number;
    markup_amount: number;
    created_at: string;
    estimated_completion?: string | null;
    tracking_token?: string | null;
    public_token?: string | null;
    ai_diagnostic?: AIDiagnosticData | null;
  };
  onEdit: () => void;
  onClose: () => void;
  /** Present only while the repair is still owed for. */
  onPay?: () => void;
};


interface RepairStatusLog {
  id: string;
  created_at: string;
  repair_id: string;
  from_status: string | null;
  to_status: string;
  notes: string | null;
  profiles: {
    full_name: string | null;
    role: string | null;
  } | null;
}

function IntakeLinks({ booking }: { booking: unknown }) {
  if (!booking || typeof booking !== "object" || !("photos" in booking) || !Array.isArray(booking.photos)) return null;
  const files = booking.photos.filter((url): url is string => typeof url === "string" && !!intakePath(url, "repair"));
  if (!files.length) return null;
  return <div className="mt-3 flex flex-wrap gap-2">{files.map((url, index) => (
    <a className="inline-flex min-h-11 items-center rounded-xl bg-violet/10 px-3 text-sm font-semibold text-violet"
      key={url} href={url} target="_blank" rel="noreferrer">Фото клієнта {index + 1} ↗</a>
  ))}</div>;
}

export function RepairDetailView({ repair, onEdit, onClose, onPay }: RepairDetailViewProps) {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [logs, setLogs] = useState<RepairStatusLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const [diagnosis, setDiagnosis] = useState<{id: string; source: typeof repair.ai_diagnostic; result: AIDiagnosticData} | null>(null);
  const aiDiagnostic = diagnosis && diagnosis.id === repair.id && diagnosis.source === repair.ai_diagnostic
    ? diagnosis.result : repair.ai_diagnostic;
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);

  const [customerNote, setCustomerNote] = useState("");
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [noteSuccess, setNoteSuccess] = useState(false);


  async function handleDiagnose() {
    setIsDiagnosing(true);
    try {
      const res = await fetch("/api/ai-action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "diagnose_repair", entityId: repair.id })
      });
      if (!res.ok) throw new Error("Помилка діагностики");
      const data = await res.json();
      setDiagnosis({id: repair.id, source: repair.ai_diagnostic, result: data.diagnostic});
    } catch (err) {
      const errMessage = err instanceof Error ? err.message : String(err);
      alert("Не вдалося виконати ШІ-діагностику: " + errMessage);
    } finally {
      setIsDiagnosing(false);
    }
  }

  async function handleDeleteRepair() {
    const confirmed = window.confirm(
      "Ви впевнені, що хочете видалити цей ремонт? Цю дію не можна скасувати.\nЗапчастини будуть повернуті на склад, а пристрій буде переведено в статус продажу."
    );
    if (!confirmed) return;

    setIsDeleting(true);
    setDeleteError("");

    try {
      const res = await deleteRepair(repair.id);
      if (res.success) {
        onClose();
      } else {
        setDeleteError(res.error || "Не вдалося видалити ремонт.");
      }
    } catch (err) {
      console.error("Failed to delete repair:", err);
      setDeleteError("Сталася неочікувана помилка при видаленні.");
    } finally {
      setIsDeleting(false);
    }
  }

  // States for warehouse parts
  const [currentCost, setCurrentCost] = useState(repair.cost);
  const [allocatedParts, setAllocatedParts] = useState<AllocatedPart[]>([]);
  const [availableParts, setAvailableParts] = useState<AvailablePart[]>([]);
  const [loadingParts, setLoadingParts] = useState(false);
  const [partsError, setPartsError] = useState("");

  const [selectedPartId, setSelectedPartId] = useState("");
  const [partQuantity, setPartQuantity] = useState(1);
  const [partUnitCost, setPartUnitCost] = useState(0);
  const [partUnitPrice, setPartUnitPrice] = useState(0);
  const [isSubmittingPart, setIsSubmittingPart] = useState(false);

  // States for services/labor
  const [allocatedServices, setAllocatedServices] = useState<AllocatedService[]>([]);
  const [availableServices, setAvailableServices] = useState<AvailableService[]>([]);
  const [loadingServices, setLoadingServices] = useState(false);
  const [servicesError, setServicesError] = useState("");

  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [serviceNameInput, setServiceNameInput] = useState("");
  const [servicePriceInput, setServicePriceInput] = useState(0);
  const [isSubmittingService, setIsSubmittingService] = useState(false);

  // States for interactive print modal
  const [isPrintOpen, setIsPrintOpen] = useState(false);
  const [printType, setPrintType] = useState<"repair_acceptance" | "repair_warranty">("repair_acceptance");

  // States for payment tracking and excess refund
  interface RepairPaymentRow {
    id: string;
    amount: number;
    created_at: string;
    description: string | null;
    from_type?: string;
    to_type?: string;
  }
  const [payments, setPayments] = useState<RepairPaymentRow[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(!repair.is_warranty);
  const [paymentsError, setPaymentsError] = useState<string | null>(null);
  const [cashRegisters, setCashRegisters] = useState<{ id: string; name: string; type: string; balance: number }[]>([]);
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payAmountInput, setPayAmountInput] = useState("");
  const [payRegisterId, setPayRegisterId] = useState("");
  const [payCashlessChannel, setPayCashlessChannel] = useState<CashlessChannel>("terminal");
  const [isPayPending, setIsPayPending] = useState(false);

  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundAmountInput, setRefundAmountInput] = useState("");
  const [refundRegisterId, setRefundRegisterId] = useState("");
  const [isRefundPending, setIsRefundPending] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoadingPayments(true);
    setPaymentsError(null);
    try {
      const supabase = createClient();
      const [{ data: pData, error: pError }, { data: rData, error: rError }] = await Promise.all([
        supabase
          .from("transactions")
          .select("id, amount, created_at, description, from_type, to_type")
          .eq("reference_type", "repair_payment")
          .eq("reference_id", repair.id)
          .order("created_at", { ascending: false }),
        supabase.from("cash_registers").select("id, name, type, balance"),
      ]);
      if (pError) {
        setPaymentsError(parseError(pError));
      } else {
        setPayments(pData || []);
      }
      if (!rError && rData) {
        setCashRegisters(rData);
        const repairsReg = rData.find((r) => r.type === "repairs");
        if (repairsReg) {
          setPayRegisterId(repairsReg.id);
          setRefundRegisterId(repairsReg.id);
        }
      }
    } catch (err) {
      console.error("Error loading payments:", err);
      setPaymentsError(parseError(err));
    } finally {
      setLoadingPayments(false);
    }
  }, [repair.id]);

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("repair_status_log")
        .select(`
          *,
          profiles(full_name, role)
        `)
        .eq("repair_id", repair.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      setLogs(data || []);
    } catch (err) {
      console.error("Error loading status logs:", err);
    } finally {
      setLoadingLogs(false);
    }
  }, [repair.id]);

  const loadParts = useCallback(async () => {
    setLoadingParts(true);
    setPartsError("");
    try {
      const supabase = createClient();

      // 1. Load allocated parts
      const { data: allocData, error: allocErr } = await supabase
        .from("repair_parts")
        .select(`
          id,
          quantity,
          unit_cost,
          unit_price,
          part_id,
          parts (
            name,
            compatible_with
          )
        `)
        .eq("repair_id", repair.id);

      if (allocErr) throw allocErr;
      setAllocatedParts(allocData || []);

      // 2. Load available warehouse parts
      const { data: stockData, error: stockErr } = await supabase
        .from("parts")
        .select("id, name, compatible_with, cost_price, price, stock")
        .gt("stock", 0)
        .order("name", { ascending: true });

      if (stockErr) throw stockErr;
      setAvailableParts(stockData || []);
    } catch (err) {
      console.error("Error loading repair parts:", err);
      setPartsError("Не вдалося завантажити дані деталей зі складу");
    } finally {
      setLoadingParts(false);
    }
  }, [repair.id]);

  const loadServices = useCallback(async () => {
    setLoadingServices(true);
    setServicesError("");
    try {
      const supabase = createClient();

      // 1. Load allocated services for this repair
      const { data: allocData, error: allocErr } = await supabase
        .from("repair_services")
        .select("id, service_id, name, price, cost, quantity")
        .eq("repair_id", repair.id)
        .order("created_at", { ascending: true });

      if (allocErr) {
        console.warn("repair_services table query notice:", allocErr.message);
        setAllocatedServices([]);
        if (allocErr.code === "42P01") {
          setServicesError("Таблиця repair_services відсутня в БД. Виконайте SQL міграцію в Supabase Dashboard.");
        }
      } else {
        setAllocatedServices(allocData || []);
      }

      // 2. Load available service catalog
      const { data: catalogData, error: catalogErr } = await supabase
        .from("services")
        .select("id, name, price")
        .order("name", { ascending: true });

      if (catalogErr) {
        console.error("Error loading services catalog:", catalogErr);
        if (!allocErr || allocErr.code !== "42P01") {
          setServicesError(catalogErr.message || "Не вдалося завантажити послуги з довідника");
        }
      } else {
        setAvailableServices(catalogData || []);
      }
    } catch (err) {
      console.error("Error loading repair services:", err);
      setServicesError(parseError(err));
    } finally {
      setLoadingServices(false);
    }
  }, [repair.id]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return Promise.all([loadLogs(), loadParts(), loadServices(), loadPayments()]);
    });
    return () => { cancelled = true; };
  }, [loadLogs, loadParts, loadServices, loadPayments]);

  function handleSelectServiceChange(serviceId: string) {
    setSelectedServiceId(serviceId);
    if (!serviceId) {
      setServiceNameInput("");
      setServicePriceInput(0);
    } else {
      const found = availableServices.find((s) => s.id === serviceId);
      if (found) {
        setServiceNameInput(found.name);
        setServicePriceInput(found.price);
      }
    }
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    if (!serviceNameInput.trim()) {
      setServicesError("Введіть назву послуги");
      return;
    }

    setIsSubmittingService(true);
    setServicesError("");
    try {
      const formData = new FormData();
      formData.append("repairId", repair.id);
      if (selectedServiceId) {
        formData.append("serviceId", selectedServiceId);
      }
      formData.append("name", serviceNameInput.trim());
      formData.append("price", String(servicePriceInput));
      formData.append("quantity", "1");

      const res = await addServiceToRepairAction(null, formData);
      if (!res.success) {
        setServicesError(res.error || "Не вдалося додати послугу");
      } else {
        setSelectedServiceId("");
        setServiceNameInput("");
        setServicePriceInput(0);
        await loadServices();
      }
    } catch (err) {
      console.error("Error adding service to repair:", err);
      setServicesError("Сталася помилка при додаванні послуги");
    } finally {
      setIsSubmittingService(false);
    }
  }

  async function handleRemoveService(repairServiceId: string) {
    if (!confirm("Видалити цю послугу з ремонту?")) return;
    setServicesError("");
    try {
      const res = await removeServiceFromRepairAction(repairServiceId);
      if (!res.success) {
        setServicesError(res.error || "Не вдалося вилучити послугу");
      } else {
        await loadServices();
      }
    } catch (err) {
      console.error("Error removing service from repair:", err);
      setServicesError("Помилка при вилученні послуги");
    }
  }

  function handlePrint(type: "acceptance" | "warranty") {
    setPrintType(type === "acceptance" ? "repair_acceptance" : "repair_warranty");
    setIsPrintOpen(true);
  }

  const handlePartSelectChange = (partId: string) => {
    setSelectedPartId(partId);
    setPartQuantity(1);
    const part = availableParts.find(p => p.id === partId);
    if (part) {
      setPartUnitCost(part.cost_price);
      /* Ціна з каталогу, а якщо її не проставили — собівартість. Підставити
         нуль було б гірше: майстер може не помітити, і чек показав би деталь
         безкоштовною, а всю суму — як роботи. */
      setPartUnitPrice(part.price || part.cost_price);
    } else {
      setPartUnitCost(0);
      setPartUnitPrice(0);
    }
  };

  async function handleAddPart(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPartId || partQuantity < 1) return;

    setIsSubmittingPart(true);
    setPartsError("");
    try {
      const formData = new FormData();
      formData.set("repairId", repair.id);
      formData.set("partId", selectedPartId);
      formData.set("quantity", partQuantity.toString());
      formData.set("unitCost", partUnitCost.toString());
      formData.set("unitPrice", partUnitPrice.toString());

      const res = await addPartToRepairAction(null, formData);
      if (res.success) {
        setCurrentCost(prev => prev + (partUnitCost * partQuantity));
        setSelectedPartId("");
        setPartQuantity(1);
        setPartUnitCost(0);
        setPartUnitPrice(0);
        await Promise.all([loadParts(), loadLogs()]);
      } else {
        setPartsError(res.error || "Не вдалося додати деталь");
      }
    } catch {
      setPartsError("Сталася непередбачена помилка");
    } finally {
      setIsSubmittingPart(false);
    }
  }

  async function handleRemovePart(allocatedPartId: string) {
    if (!confirm("Ви впевнені, що хочете повернути цю деталь на склад?")) return;

    setPartsError("");
    try {
      const p = allocatedParts.find(x => x.id === allocatedPartId);
      const res = await removePartFromRepairAction(allocatedPartId);
      if (res.success) {
        if (p) {
          setCurrentCost(prev => Math.max(0, prev - (p.unit_cost * p.quantity)));
        }
        await Promise.all([loadParts(), loadLogs()]);
      } else {
        setPartsError(res.error || "Не вдалося видалити деталь");
      }
    } catch {
      setPartsError("Не вдалося видалити деталь");
    }
  }

  const createdDate = new Date(repair.created_at);
  const formattedCreated = format(createdDate, "dd MMMM yyyy 'о' HH:mm", { locale: uk });
  const formattedEstimated = repair.estimated_completion
    ? format(new Date(repair.estimated_completion), "dd MMMM yyyy", { locale: uk })
    : null;

  const profit = repair.price - currentCost;

  const totalPaid = payments.reduce((sum, p) => {
    const delta = p.from_type === "cash_register" ? -p.amount : p.amount;
    return sum + delta;
  }, 0);
  const isOwed = !repair.is_warranty && totalPaid < repair.price;
  const owedAmount = Math.max(0, repair.price - totalPaid);
  const isOverpaid = !repair.is_warranty && totalPaid > repair.price;
  const overpaidAmount = Math.max(0, totalPaid - repair.price);

  const warrantyReceiptItems = composeRepairBreakdown(
    repair.price,
    allocatedParts.map((p) => ({
      name: p.parts?.name || "Запчастина",
      compatibleWith: p.parts?.compatible_with,
      quantity: p.quantity,
      /* Деталі, списані до появи окремої ціни клієнта, мають unit_price = 0 —
         для них у чек іде собівартість, як було раніше. */
      unitPrice: p.unit_price || p.unit_cost,
    })),
    allocatedServices
      .filter((s): s is AllocatedService & { price: number } => s.price > 0)
      .map((s): RepairServiceLine => ({
        name: s.name,
        quantity: s.quantity,
        unitPrice: s.price,
      })),
  );

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-warm-surface border border-warm-border p-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-violet bg-violet/10 px-2 py-0.5 rounded-md">№ {repair.tracking_token || repair.id.substring(0, 8)}</span>
            <StatusPill map={domainRepairStatus} value={repair.status} />
            {!repair.is_warranty && (
              repair.payment_status
                ? <StatusPill map={domainPaymentStatus} value={repair.payment_status} />
                : <span className="text-muted">—</span>
            )}
          </div>
          <h2 className="mt-2 text-xl font-bold text-text-primary text-balance tracking-tight">{repair.device_name}</h2>
          <p className="mt-1 text-xs text-text-secondary">Прийнято: {formattedCreated}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {onPay && (
            <Button size="sm" onClick={onPay}>
              Прийняти оплату
            </Button>
          )}
          <button
            onClick={() => setIsCopilotOpen(true)}
            className="btn-press flex items-center gap-1.5 rounded-xl border border-violet/20 bg-violet/[0.03] hover:bg-violet/10 text-violet px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer"
          >
            ✨ AI Copilot Чат
          </button>
          <button
            onClick={onEdit}
            className="btn-press flex items-center gap-1.5 rounded-xl border border-warm-border bg-surface hover:bg-warm-hover px-4 py-2.5 text-xs font-semibold text-text-primary transition-colors cursor-pointer"
          >
            <IconEdit size={14} /> Редагувати
          </button>
        </div>
      </div>

      {/* Bento Grid Content */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">

        {/* AI Diagnostics Card */}
        <div className="card p-5 space-y-4 md:col-span-2">
          <div className="flex items-center justify-between border-b border-warm-border pb-3">
            <div className="flex items-center gap-2">
              <span className="text-violet">✨</span>
              <h3 className="font-semibold text-sm text-text-primary tracking-tight">ШІ-діагностика та рекомендації (VV Intelligence)</h3>
            </div>
            {aiDiagnostic && (
              <button
                onClick={handleDiagnose}
                disabled={isDiagnosing}
                className="text-xs text-violet hover:text-violet-hover font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                {isDiagnosing ? "Аналіз..." : "Оновити аналіз"}
              </button>
            )}
          </div>

          {isDiagnosing ? (
            <div className="rounded-2xl border border-violet/15 bg-violet/[0.02] p-6 flex flex-col items-center justify-center space-y-3 text-center">
              <div className="animate-spin text-violet"><IconSpinner size={24} /></div>
              <p className="text-xs text-text-secondary">Аналізуємо симптоми, історію ремонтів та залишки деталей на складі...</p>
            </div>
          ) : aiDiagnostic ? (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Difficulty & Time */}
                <div className="bg-warm-bg rounded-xl p-3 space-y-1">
                  <span className="text-[10px] text-text-muted font-medium">Рівень складності</span>
                  <p className="text-xs font-bold text-text-primary capitalize">
                    {aiDiagnostic.estimated_difficulty === "easy" ? "🟢 Легкий" :
                      aiDiagnostic.estimated_difficulty === "medium" ? "🟡 Середній" : "🔴 Складний"}
                  </p>
                </div>
                <div className="bg-warm-bg rounded-xl p-3 space-y-1">
                  <span className="text-[10px] text-text-muted font-medium">Очікуваний час роботи</span>
                  <p className="text-xs font-bold text-text-primary">{aiDiagnostic.time_estimate_hours} год.</p>
                </div>
                <div className="bg-violet-subtle rounded-xl p-3 space-y-1">
                  <span className="text-[10px] text-violet font-medium">Рекомендація</span>
                  <p className="text-xs font-bold text-violet">Перевірте склад</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Possible causes */}
                <div className="rounded-xl border border-warm-border p-4 space-y-2 bg-surface">
                  <h4 className="font-bold text-text-primary text-xs tracking-wide">Ймовірні причини поломки:</h4>
                  <ul className="space-y-1.5 list-disc list-inside text-text-secondary">
                    {aiDiagnostic.possible_causes?.map((cause: string, i: number) => (
                      <li key={i}>{cause}</li>
                    ))}
                  </ul>
                </div>

                {/* Recommended parts */}
                <div className="rounded-xl border border-warm-border p-4 space-y-2 bg-surface">
                  <h4 className="font-bold text-text-primary text-xs tracking-wide">Необхідні деталі:</h4>
                  <ul className="space-y-1.5 list-disc list-inside text-text-secondary">
                    {aiDiagnostic.required_parts?.map((part: string, i: number) => (
                      <li key={i} className={part.includes("(Є на складі)") ? "text-violet font-semibold" : ""}>
                        {part}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Steps guide */}
              <div className="rounded-xl border border-violet/10 bg-violet/[0.02] p-4 space-y-2">
                <h4 className="font-bold text-text-primary text-xs tracking-wide">Покроковий гайд для майстра:</h4>
                <ol className="space-y-2">
                  {aiDiagnostic.step_by_step_guide?.map((step: string, i: number) => (
                    <li key={i} className="flex gap-2.5 items-start text-text-primary">
                      <span className="bg-violet/10 text-violet rounded-full flex h-4.5 w-4.5 items-center justify-center text-[10px] font-bold mt-0.5 shrink-0">
                        {i + 1}
                      </span>
                      <span className="leading-relaxed">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-violet/20 p-6 flex flex-col items-center justify-center text-center space-y-3">
              <p className="text-xs text-text-secondary max-w-xs">
                Створіть інтелектуальну діагностику для цього ремонту. ШІ проаналізує проблему та підбере потрібні деталі зі складу.
              </p>
              <button
                onClick={handleDiagnose}
                className="rounded-xl bg-violet hover:bg-violet-hover text-white text-xs font-semibold px-5 py-2.5 transition-colors cursor-pointer flex items-center gap-1"
              >
                Діагностувати ШІ
              </button>
            </div>
          )}
        </div>

        {/* Device State Info Card */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-warm-border pb-3">
            <span className="text-violet"><IconDevice size={18} /></span>
            <h3 className="font-semibold text-sm text-text-primary tracking-tight">Стан пристрою</h3>
          </div>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-text-muted">IMEI / Серійний</p>
              <p className="mt-1 font-mono font-medium text-text-primary">{repair.device_imei || "—"}</p>
            </div>
            <div>
              <p className="text-text-muted">Комплектація</p>
              <p className="mt-1 font-medium text-text-primary">{repair.device_accessories_included || "Тільки пристрій"}</p>
            </div>
            <div>
              <p className="text-text-muted">Стан</p>
              <p className="mt-1 font-medium text-text-primary">
                {repair.device_condition === "perfect" ? "Ідеальний" :
                  repair.device_condition === "good" ? "Добрий" :
                    repair.device_condition === "fair" ? "Задовільний" :
                      repair.device_condition === "poor" ? "Поганий" :
                        repair.device_condition === "damaged" ? "Пошкоджений" :
                          (repair.device_condition_description || "Не вказано")}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-text-muted">
                <span>Пароль</span>
                <button
                  onClick={() => setShowPassword(!showPassword)}
                  className="text-violet hover:text-violet-hover p-0.5 rounded cursor-pointer"
                >
                  {showPassword ? <IconEyeOff size={12} /> : <IconEye size={12} />}
                </button>
              </div>
              <p className="mt-1 font-mono font-medium text-text-primary">
                {showPassword ? (repair.device_password || "Без паролю") : "••••••••"}
              </p>
            </div>
          </div>
          {repair.device_condition && repair.device_condition_description && (
            <div className="border-t border-warm-border pt-3 text-xs">
              <p className="text-text-muted">Опис стану пристрою</p>
              <p className="mt-1 font-medium text-text-primary">{repair.device_condition_description}</p>
            </div>
          )}

          {/* Photos of device condition */}
          {repair.device_condition_photos && repair.device_condition_photos.length > 0 && (
            <div className="border-t border-warm-border pt-3">
              <p className="text-xs text-text-muted mb-2">Фото приймання</p>
              <div className="flex gap-2 flex-wrap">
                {repair.device_condition_photos.map((photo, i) => (
                  <a href={photo} target="_blank" rel="noopener noreferrer" key={i}>
                    <Image unoptimized width={56} height={56} src={photo} alt={"Фото приймання " + (i+1)}
                      className="w-14 h-14 object-cover rounded-lg border border-warm-border cursor-zoom-in hover:border-violet transition-colors" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Client & Billing Info Card */}
        <div className="card p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-warm-border pb-3">
            <span className="text-violet"><IconCustomer size={18} /></span>
            <h3 className="font-semibold text-sm text-text-primary tracking-tight">Клієнт та Розрахунок</h3>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center text-xs">
              <span className="text-text-muted">Клієнт</span>
              <div className="text-right">
                <p className="font-semibold text-text-primary">{repair.customer_name}</p>
                <a
                  href={`tel:${repair.customer_phone}`}
                  className="font-mono text-violet hover:underline"
                >
                  {repair.customer_phone}
                </a>
              </div>
            </div>
            {repair.customer_telegram && (
              <div className="flex justify-between items-center text-xs border-t border-warm-border pt-2">
                <span className="text-text-muted">Telegram ID</span>
                <span className="text-text-primary font-mono">{repair.customer_telegram}</span>
              </div>
            )}

            <div className="border-t border-warm-border pt-3">
              <h4 className="text-xs font-semibold text-text-secondary mb-2">Фінансовий звіт</h4>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="bg-warm-bg rounded-xl p-2.5">
                  <p className="text-[10px] text-text-muted font-medium">Вартість</p>
                  <p className="mt-1 font-bold text-text-primary">{repair.price.toLocaleString()} ₴</p>
                </div>
                <div className="bg-warm-bg rounded-xl p-2.5">
                  <p className="text-[10px] text-text-muted font-medium">Собівартість</p>
                  <p className="mt-1 font-bold text-text-secondary">{currentCost.toLocaleString()} ₴</p>
                </div>
                <div className="bg-violet-subtle rounded-xl p-2.5">
                  <p className="text-[10px] text-violet font-medium">Прибуток</p>
                  <p className="mt-1 font-bold text-violet">{profit.toLocaleString()} ₴</p>
                </div>
              </div>
            </div>

            {/* Блок стану оплати, залишку та повернення переплати */}
            {!repair.is_warranty && (
              <div className="border-t border-warm-border pt-3 space-y-2">
                {loadingPayments ? (
                  <div className="flex items-center gap-2 text-xs text-text-muted py-1">
                    <IconSpinner className="w-3.5 h-3.5 animate-spin" />
                    <span>Перевірка оплат за ремонтом...</span>
                  </div>
                ) : paymentsError ? (
                  <div className="space-y-2">
                    <InlineError
                      message={`Не вдалося завантажити оплати: ${paymentsError}`}
                      onClose={() => setPaymentsError(null)}
                    />
                    <button
                      type="button"
                      onClick={loadPayments}
                      className="text-xs font-semibold text-iris hover:underline cursor-pointer"
                    >
                      Спробувати ще раз
                    </button>
                  </div>
                ) : payments.length === 0 && repair.payment_status === "paid" && repair.price > 0 ? (
                  <div className="p-2.5 rounded-xl bg-success-subtle/15 text-success border border-success/20 text-xs font-medium flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <span>✓</span> Оплачено ({repair.price.toLocaleString()} ₴)
                    </span>
                    <button
                      type="button"
                      onClick={loadPayments}
                      className="text-[11px] font-semibold underline opacity-80 hover:opacity-100 cursor-pointer"
                    >
                      Оновити
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-muted font-medium">Сплачено клієнтом:</span>
                      <span className="font-bold tabular text-text-primary">
                        {totalPaid.toLocaleString()} ₴
                      </span>
                    </div>

                    {isOwed && (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-danger-subtle/10 border border-danger/20 text-xs">
                        <span className="text-danger font-semibold">
                          Залишок до сплати: {owedAmount.toLocaleString()} ₴
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setPayAmountInput(String(owedAmount));
                            setIsPayModalOpen(true);
                          }}
                          className="btn-press bg-iris text-white px-3 py-1 rounded-lg text-xs font-semibold hover:bg-iris/90 cursor-pointer"
                        >
                          Прийняти доплату
                        </button>
                      </div>
                    )}

                    {isOverpaid && (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-warning-subtle/15 border border-warning/30 text-xs">
                        <span className="text-warning font-semibold">
                          Переплата: {overpaidAmount.toLocaleString()} ₴
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setRefundAmountInput(String(overpaidAmount));
                            setIsRefundModalOpen(true);
                          }}
                          className="btn-press bg-warning text-white px-3 py-1 rounded-lg text-xs font-semibold hover:bg-warning/90 cursor-pointer"
                        >
                          Повернути з каси
                        </button>
                      </div>
                    )}

                    {!isOwed && !isOverpaid && totalPaid > 0 && (
                      <div className="p-2 rounded-xl bg-success-subtle/15 text-success border border-success/20 text-xs font-medium flex items-center gap-1.5">
                        <span>✓</span> Повністю розраховано ({totalPaid.toLocaleString()} ₴)
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="border-t border-warm-border pt-3 grid grid-cols-2 gap-4 text-xs">
              <div>
                <p className="text-text-muted">Гарантія</p>
                <p className="mt-1 font-semibold text-text-primary">{repair.warranty_months} міс.</p>
              </div>
              {formattedEstimated && (
                <div>
                  <p className="text-text-muted">Очікувана готовність</p>
                  <p className="mt-1 font-semibold text-text-primary">{formattedEstimated}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Issue Details Card */}
        <div className="card p-5 space-y-4 md:col-span-2">
          <div className="flex items-center gap-2 border-b border-warm-border pb-3">
            <span className="text-violet"><IconBox size={18} /></span>
            <h3 className="font-semibold text-sm text-text-primary tracking-tight">Опис поломки та діагностики</h3>
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <p className="text-text-muted font-medium">Заявлена несправність</p>
              <p className="mt-1.5 text-text-primary bg-warm-bg rounded-xl p-3 leading-relaxed">{repair.issue}</p>
              <IntakeLinks booking={repair.site_booking} />
            </div>

            {(repair.issue_nodes && repair.issue_nodes.length > 0) && (
              <div>
                <p className="text-text-muted font-medium mb-1.5">Вузли ремонту</p>
                <div className="flex gap-1.5 flex-wrap">
                  {repair.issue_nodes.map((node, idx) => (
                    <span key={idx} className="bg-violet/5 text-violet px-2.5 py-1 rounded-lg font-medium text-[11px]">
                      {node}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {(repair.issue_diagnostics && repair.issue_diagnostics.length > 0) && (
              <div>
                <p className="text-text-muted font-medium mb-1.5">Результати діагностики</p>
                <div className="flex gap-1.5 flex-wrap">
                  {repair.issue_diagnostics.map((diag, idx) => (
                    <span key={idx} className="bg-amber/10 text-amber px-2.5 py-1 rounded-lg font-medium text-[11px]">
                      {diag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {repair.notes && (
              <div>
                <p className="text-text-muted font-medium">Нотатки майстра</p>
                <p className="mt-1.5 whitespace-pre-line text-text-secondary italic">{repair.notes}</p>
              </div>
            )}

            {repair.np_ttn && (
              <div className="border-t border-warm-border pt-3">
                <p className="text-text-muted font-medium">ТТН Нової Пошти</p>
                <a
                  href={`https://novaposhta.ua/tracking/?cargo_number=${repair.np_ttn}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1.5 text-violet hover:underline font-semibold"
                >
                  {repair.np_ttn} ↗
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Warehouse Parts Card */}
        <div className="card p-5 space-y-4 md:col-span-2">
          <div className="flex items-center justify-between border-b border-warm-border pb-3">
            <div className="flex items-center gap-2">
              <span className="text-violet"><IconBox size={18} /></span>
              <h3 className="font-semibold text-sm text-text-primary tracking-tight">Запчастини згідно зі складом</h3>
            </div>
            {partsError && <p className="text-xs text-rose font-medium">{partsError}</p>}
          </div>

          <div className="space-y-4 text-xs">
            {/* List of allocated parts */}
            {loadingParts ? (
              <div className="flex items-center justify-center py-4 text-violet">
                <IconSpinner className="animate-spin" />
              </div>
            ) : allocatedParts.length === 0 ? (
              <p className="text-xs text-text-secondary text-center py-2">Немає списаних деталей на цей ремонт</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-warm-border/50 text-text-secondary font-medium">
                      <th className="pb-2">Назва деталі</th>
                      <th className="pb-2">Сумісність</th>
                      <th className="pb-2 text-center">Кількість</th>
                      <th className="pb-2 text-right">Собівартість</th>
                      {/* Те, що побачить клієнт у гарантійному талоні. */}
                      <th className="pb-2 text-right">Ціна клієнту</th>
                      <th className="pb-2 text-right">Сума</th>
                      <th className="pb-2 text-right">Дія</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocatedParts.map((p) => {
                      const detail = p.parts as unknown as { name: string; compatible_with: string | null } | null;
                      return (
                        <tr key={p.id} className="border-b border-warm-border/30 last:border-0 text-text-primary">
                          <td className="py-2.5 font-medium">{detail?.name || "Деталь"}</td>
                          <td className="py-2.5 text-text-secondary">{detail?.compatible_with || "—"}</td>
                          <td className="py-2.5 text-center font-mono font-semibold">{p.quantity} шт</td>
                          <td className="py-2.5 text-right font-mono text-text-secondary">{p.unit_cost.toLocaleString()} ₴</td>
                          <td className="py-2.5 text-right font-mono">{(p.unit_price || p.unit_cost).toLocaleString()} ₴</td>
                          <td className="py-2.5 text-right font-mono font-bold">{((p.unit_price || p.unit_cost) * p.quantity).toLocaleString()} ₴</td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemovePart(p.id)}
                              className="btn-press rounded-lg p-1 text-rose hover:bg-rose/10 cursor-pointer"
                              title="Повернути на склад"
                            >
                              <IconClose size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Inline Allocation Form */}
            <form onSubmit={handleAddPart} className="pt-4 border-t border-warm-border/50 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[10px] font-bold text-text-secondary">Обрати деталь зі складу</label>
                <select
                  value={selectedPartId}
                  onChange={(e) => handlePartSelectChange(e.target.value)}
                  className="w-full rounded-xl border border-iris/20 bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                >
                  <option value="">-- Оберіть запчастину --</option>
                  {availableParts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} {p.compatible_with ? `(${p.compatible_with})` : ""} — {p.stock} шт
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] font-bold text-text-secondary">Кількість</label>
                <input
                  type="number"
                  min="1"
                  max={selectedPartId ? (availableParts.find(p => p.id === selectedPartId)?.stock || 1) : 1}
                  value={partQuantity}
                  onChange={(e) => setPartQuantity(Number(e.target.value))}
                  className="w-full rounded-xl border border-iris/20 bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet text-center"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] font-bold text-text-secondary">Собівартість од. (₴)</label>
                <input
                  type="number"
                  min="0"
                  value={partUnitCost}
                  onChange={(e) => setPartUnitCost(Number(e.target.value))}
                  className="w-full rounded-xl border border-iris/20 bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet text-right font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] font-bold text-text-secondary" title="Ця ціна друкується в гарантійному талоні">
                  Ціна клієнту од. (₴)
                </label>
                <input
                  type="number"
                  min="0"
                  value={partUnitPrice}
                  onChange={(e) => setPartUnitPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-iris/20 bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet text-right font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={isSubmittingPart || !selectedPartId}
                  className="w-full btn-press flex items-center justify-center rounded-xl bg-violet py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-hover disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingPart ? "..." : "Додати"}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Services & Labor Card */}
        <div className="card p-5 space-y-4 md:col-span-2">
          <div className="flex items-center justify-between border-b border-warm-border pb-3">
            <div className="flex items-center gap-2">
              <span className="text-violet">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </span>
              <h3 className="font-semibold text-sm text-text-primary tracking-tight">Послуги та надані роботи</h3>
            </div>
            {servicesError && <p className="text-xs text-rose font-medium">{servicesError}</p>}
          </div>

          <div className="space-y-4 text-xs">
            {/* List of allocated services */}
            {loadingServices ? (
              <div className="flex items-center justify-center py-4 text-violet">
                <IconSpinner className="animate-spin" />
              </div>
            ) : allocatedServices.length === 0 ? (
              <p className="text-xs text-text-secondary text-center py-2">Немає доданих послуг до цього ремонту</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-warm-border/50 text-text-secondary font-medium">
                      <th className="pb-2">Назва послуги / роботи</th>
                      <th className="pb-2 text-center">Кількість</th>
                      <th className="pb-2 text-right">Ціна (₴)</th>
                      <th className="pb-2 text-right">Сума (₴)</th>
                      <th className="pb-2 text-right">Дія</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocatedServices.map((s) => (
                      <tr key={s.id} className="border-b border-warm-border/30 last:border-0 text-text-primary">
                        <td className="py-2.5 font-medium">{s.name}</td>
                        <td className="py-2.5 text-center font-mono font-semibold">{s.quantity}</td>
                        <td className="py-2.5 text-right font-mono">{s.price.toLocaleString()} ₴</td>
                        <td className="py-2.5 text-right font-mono font-bold">{(s.price * s.quantity).toLocaleString()} ₴</td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveService(s.id)}
                            className="btn-press rounded-lg p-1 text-rose hover:bg-rose/10 cursor-pointer"
                            title="Вилучити послугу"
                          >
                            <IconClose size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Inline Add Service Form */}
            <form onSubmit={handleAddService} className="pt-4 border-t border-warm-border/50 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[10px] font-bold text-text-secondary">Обрати з довідника послуг</label>
                <select
                  value={selectedServiceId}
                  onChange={(e) => handleSelectServiceChange(e.target.value)}
                  className="w-full rounded-xl border border-iris/20 bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                >
                  <option value="">-- Інша / Власна послуга --</option>
                  {availableServices.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.price} ₴
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-4">
                <label className="mb-1 block text-[10px] font-bold text-text-secondary">Назва послуги / роботи</label>
                <input
                  type="text"
                  placeholder="напр. Прошивка, Розблокування"
                  value={serviceNameInput}
                  onChange={(e) => setServiceNameInput(e.target.value)}
                  className="w-full rounded-xl border border-iris/20 bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[10px] font-bold text-text-secondary">Ціна (₴)</label>
                <input
                  type="number"
                  min="0"
                  value={servicePriceInput}
                  onChange={(e) => setServicePriceInput(Number(e.target.value))}
                  className="w-full rounded-xl border border-iris/20 bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet text-right font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={isSubmittingService || !serviceNameInput.trim()}
                  className="w-full btn-press flex items-center justify-center rounded-xl bg-violet py-2 text-xs font-semibold text-white transition-colors hover:bg-violet-hover disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingService ? "..." : "Додати"}
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Customer Comment for Public Tracking */}
        <div className="card p-5 space-y-3 md:col-span-2">
          <div className="flex items-center justify-between gap-2 border-b border-warm-border pb-3">
            <div className="flex items-center gap-2">
              <span className="text-violet"><MessageSquarePlus className="h-4 w-4" /></span>
              <h3 className="font-semibold text-sm text-text-primary tracking-tight">
                Коментар для клієнта (видно в трекінгу)
              </h3>
            </div>
            {noteSuccess && (
              <span className="text-[11px] font-medium text-emerald">Додано в трекінг</span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              "Очікуємо доставку деталі",
              "Затримка постачання запчастини",
              "Потрібне узгодження по ремонту",
              "Пристрій на фінальному тестуванні",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setCustomerNote(preset);
                  setNoteError("");
                  setNoteSuccess(false);
                }}
                className="rounded-full border border-warm-border bg-warm-bg px-2.5 py-1 text-[11px] text-text-secondary transition-colors hover:border-violet/40 hover:text-text-primary"
              >
                {preset}
              </button>
            ))}
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setNoteError("");
              setNoteSuccess(false);
              setIsSavingNote(true);
              const res = await addRepairCustomerNote(repair.id, customerNote);
              setIsSavingNote(false);
              if (!res.success) {
                setNoteError(res.error || "Не вдалося додати коментар");
                return;
              }
              setCustomerNote("");
              setNoteSuccess(true);
              await loadLogs();
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input
              label="Коментар для клієнта"
              value={customerNote}
              onChange={(e) => {
                setCustomerNote(e.target.value);
                if (noteError) setNoteError("");
                if (noteSuccess) setNoteSuccess(false);
              }}
              placeholder="Наприклад: Деталь затримується на 1 день, орієнтовно будемо готові завтра"
              disabled={isSavingNote}
              className="flex-1"
            />
            <Button
              type="submit"
              isLoading={isSavingNote}
              disabled={!customerNote.trim()}
              className="sm:self-end"
            >
              Додати в трекінг
            </Button>
          </form>
          {noteError && (
            <InlineError message={noteError} onClose={() => setNoteError("")} />
          )}
        </div>

        {/* Timeline Logs Card */}
        <div className="card p-5 space-y-4 md:col-span-2">
          <div className="flex items-center gap-2 border-b border-warm-border pb-3">
            <span className="text-violet"><IconBox size={18} /></span>
            <h3 className="font-semibold text-sm text-text-primary tracking-tight">Хронологія ремонтних робіт</h3>
          </div>
          {loadingLogs ? (
            <div className="flex items-center justify-center py-6 text-violet">
              <IconSpinner className="animate-spin" />
            </div>
          ) : logs.length === 0 ? (
            <p className="text-xs text-text-secondary text-center py-4">Немає зареєстрованих дій</p>
          ) : (
            <div className="relative border-l border-warm-border ml-2 pl-4 py-2 space-y-5 text-xs">
              {logs.map((log) => {
                const date = new Date(log.created_at);
                const timeStr = format(date, "dd.MM.yyyy HH:mm");
                return (
                  <div key={log.id} className="relative">
                    <span className="absolute -left-[22px] top-1.5 h-2.5 w-2.5 rounded-full bg-border-strong" />
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Стрічка — це історія, у ній трапляється скасований
                            статус «Виконано». Тому окрема мапа з архівним
                            ключем, а не та, з якої будується випадайка. */}
                        <StatusPill map={repairStatusLog} value={log.to_status} />
                        {log.from_status && (
                          <span className="text-[10px] text-text-muted">
                            із &ldquo;{labelOf(repairStatusLog, log.from_status).label}&rdquo;
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-text-muted">{timeStr}</span>
                      {log.notes && <p className="mt-1 text-text-secondary italic bg-warm-bg rounded-lg p-2">{log.notes}</p>}
                      {log.profiles && (
                        <span className="text-[9px] text-text-muted mt-0.5">
                          Виконавець: {log.profiles.full_name} ({log.profiles.role === "owner" ? "Власник" : log.profiles.role === "technician" ? "Технік" : "Менеджер"})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Print Layout Trigger Buttons */}
        <div className="card p-5 space-y-3 md:col-span-2">
          <h4 className="font-semibold text-xs text-text-primary">Друк квитанцій та документів</h4>
          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => handlePrint("acceptance")}
              className="btn-press flex items-center gap-1.5 rounded-xl bg-violet text-white hover:bg-violet-hover px-4 py-2.5 text-xs font-semibold cursor-pointer transition-colors"
            >
              Друк квитанції приймання
            </button>
            <button
              onClick={() => handlePrint("warranty")}
              className="btn-press flex items-center gap-1.5 rounded-xl border border-warm-border bg-surface hover:bg-warm-hover px-4 py-2.5 text-xs font-semibold text-text-primary cursor-pointer transition-colors"
            >
              Друк гарантійного чеку ремонту
            </button>
          </div>
        </div>

        {deleteError && (
          <div className="md:col-span-2">
            <InlineError message={deleteError} onClose={() => setDeleteError("")} />
          </div>
        )}

        {/* Danger Zone */}
        <div className="card p-5 border border-rose/20 bg-rose/[0.02] flex justify-between items-center md:col-span-2">
          <div>
            <p className="font-semibold text-rose text-sm">Небезпечна зона</p>
            <p className="text-[10px] text-text-secondary mt-0.5">Повне видалення ремонту, повернення деталей на склад та оновлення статусу пристрою</p>
          </div>
          <button
            disabled={isDeleting}
            onClick={handleDeleteRepair}
            className="btn-press rounded-xl bg-rose hover:bg-rose/90 disabled:opacity-50 text-white px-4 py-2.5 text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1.5"
          >
            {isDeleting ? (
              <>
                <IconSpinner size={14} className="animate-spin" />
                Видалення...
              </>
            ) : (
              <>
                <IconDelete size={14} />
                Видалити ремонт
              </>
            )}
          </button>
        </div>

      </div>

      {/* Reusable Print Modal for Repair Receipts */}
      <ReceiptPrintModal
        isOpen={isPrintOpen}
        onClose={() => setIsPrintOpen(false)}
        type={printType}
        data={{
          id: repair.id,
          created_at: repair.created_at,
          customer_name: repair.customer_name,
          customer_phone: repair.customer_phone,
          seller_name: logs.find(log => log.to_status === "received")?.profiles?.full_name || "майстер Олександр",
          device_name: repair.device_name,
          device_imei: repair.device_imei,
          device_accessories_included: repair.device_accessories_included,
          device_condition: repair.device_condition_description || repair.device_condition,
          issue: repair.issue,
          warranty_months: repair.warranty_months,
          tracking_token: repair.tracking_token,
          public_token: repair.public_token,
          price: repair.price,
          repairItems: warrantyReceiptItems,
        }}
      />

      {/* AI Copilot Drawer */}
      <AICopilotDrawer
        isOpen={isCopilotOpen}
        onClose={() => setIsCopilotOpen(false)}
        entityType="repair"
        entityId={repair.id}
        entityName={repair.device_name}
      />

      {/* Модальне вікно прийому оплати/доплати */}
      <Modal
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        title="Прийняти оплату за ремонт"
        description={`${repair.device_name} · до сплати ${owedAmount.toLocaleString()} ₴`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsPayModalOpen(false)}>
              Скасувати
            </Button>
            <Button
              isLoading={isPayPending}
              disabled={
                !Number.isFinite(Number(payAmountInput)) ||
                Number(payAmountInput) <= 0 ||
                Number(payAmountInput) > owedAmount ||
                !payRegisterId
              }
              onClick={async () => {
                if (!payRegisterId || !Number(payAmountInput)) return;
                setIsPayPending(true);
                try {
                  const res = await payRepair(
                    repair.id,
                    payRegisterId,
                    Number(payAmountInput),
                    payCashlessChannel,
                  );
                  if (res.success) {
                    setIsPayModalOpen(false);
                    await loadPayments();
                    router.refresh();
                  } else {
                    alert(res.error || "Не вдалося прийняти оплату");
                  }
                } catch (err) {
                  alert(parseError(err));
                } finally {
                  setIsPayPending(false);
                }
              }}
            >
              Прийняти {Number.isFinite(Number(payAmountInput)) ? `${Number(payAmountInput).toLocaleString()} ₴` : ""}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Сума оплати"
            type="number"
            inputMode="numeric"
            min={1}
            max={owedAmount}
            value={payAmountInput}
            onChange={(e) => setPayAmountInput(e.target.value)}
            hint={`Залишок за ремонтом — ${owedAmount.toLocaleString()} ₴.`}
          />
          <div>
            <p className="mb-1.5 block text-xs font-medium text-muted">Спосіб оплати</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Спосіб оплати">
              {([
                { key: "cash", label: "Готівкою", type: "repairs" },
                { key: "card", label: "Карткою", type: CASHLESS_REGISTER_TYPE },
              ] as const).map((opt) => {
                const target = cashRegisters.find((c) => c.type === opt.type);
                const selected = payRegisterId === target?.id;
                return (
                  <Button
                    key={opt.key}
                    type="button"
                    variant={selected ? "primary" : "secondary"}
                    disabled={!target}
                    aria-pressed={selected}
                    onClick={() => target && setPayRegisterId(target.id)}
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
            {cashRegisters.find((c) => c.id === payRegisterId)?.type === CASHLESS_REGISTER_TYPE && (
              <div className="mt-2.5">
                <CashlessChannelPicker
                  value={payCashlessChannel}
                  onChange={setPayCashlessChannel}
                  amount={Number(payAmountInput) || 0}
                  compact
                />
              </div>
            )}
          </div>
        </div>
      </Modal>

      {/* Модальне вікно повернення переплати з каси */}
      <Modal
        isOpen={isRefundModalOpen}
        onClose={() => setIsRefundModalOpen(false)}
        title="Повернути переплату клієнту"
        description={`${repair.device_name} · сума переплати ${overpaidAmount.toLocaleString()} ₴`}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setIsRefundModalOpen(false)}>
              Скасувати
            </Button>
            <Button
              isLoading={isRefundPending}
              variant="danger"
              disabled={
                !Number.isFinite(Number(refundAmountInput)) ||
                Number(refundAmountInput) <= 0 ||
                Number(refundAmountInput) > overpaidAmount ||
                !refundRegisterId
              }
              onClick={async () => {
                if (!refundRegisterId || !Number(refundAmountInput)) return;
                setIsRefundPending(true);
                try {
                  const res = await refundRepairExcess(repair.id, refundRegisterId, Number(refundAmountInput));
                  if (res.success) {
                    setIsRefundModalOpen(false);
                    await loadPayments();
                    router.refresh();
                  } else {
                    alert(res.error || "Не вдалося повернути кошти з каси");
                  }
                } catch (err) {
                  alert(parseError(err));
                } finally {
                  setIsRefundPending(false);
                }
              }}
            >
              Видати з каси {Number.isFinite(Number(refundAmountInput)) ? `${Number(refundAmountInput).toLocaleString()} ₴` : ""}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <Input
            label="Сума повернення"
            type="number"
            inputMode="numeric"
            min={1}
            max={overpaidAmount}
            value={refundAmountInput}
            onChange={(e) => setRefundAmountInput(e.target.value)}
            hint={`Сплачено ${totalPaid.toLocaleString()} ₴, нова вартість — ${repair.price.toLocaleString()} ₴. До повернення: ${overpaidAmount.toLocaleString()} ₴.`}
          />
          <div>
            <p className="mb-1.5 block text-xs font-medium text-muted">З якої каси видати</p>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Каса повернення">
              {([
                { key: "cash", label: "Готівкою", type: "repairs" },
                { key: "card", label: "Карткою/Переказом", type: CASHLESS_REGISTER_TYPE },
              ] as const).map((opt) => {
                const target = cashRegisters.find((c) => c.type === opt.type);
                const selected = refundRegisterId === target?.id;
                return (
                  <Button
                    key={opt.key}
                    type="button"
                    variant={selected ? "primary" : "secondary"}
                    disabled={!target}
                    aria-pressed={selected}
                    onClick={() => target && setRefundRegisterId(target.id)}
                  >
                    {opt.label}
                  </Button>
                );
              })}
            </div>
            {cashRegisters.find((c) => c.id === payRegisterId)?.type === CASHLESS_REGISTER_TYPE && (
              <div className="mt-2.5">
                <CashlessChannelPicker
                  value={payCashlessChannel}
                  onChange={setPayCashlessChannel}
                  amount={Number(payAmountInput) || 0}
                  compact
                />
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}


