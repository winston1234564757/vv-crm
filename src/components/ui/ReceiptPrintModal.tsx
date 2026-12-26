/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { uk } from "date-fns/locale";
import { IconClose, IconDownload, IconSpinner } from "@/components/icons";
import { createClient } from "@/lib/supabase/client";
import { toJpeg } from "html-to-image";
import type { ReceiptSettings } from "@/lib/data-settings";
import { supabaseCast } from "@/lib/utils/supabase";
import {
  DEFAULT_PRINTER_CONFIG,
  PrinterError,
  printReceipt,
  toPrinterConfig,
  type PrinterConfig,
  type ResolvedReceipt,
} from "@/lib/printer";
import {
  composeWarrantyText,
  getConditionLabel,
  getFallbackTitle,
  type SaleItemCategory,
  type SaleWarrantyByCategory,
} from "@/lib/printer/receipt-content";
import { labelOf, orderStatus } from "@/lib/domain-labels";

interface ReceiptPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: "sale" | "repair_acceptance" | "repair_warranty" | "order";
  data: {
    id: string;
    created_at?: string;
    customer_name: string;
    customer_phone?: string;
    seller_name?: string;
    // For client orders:
    order_no?: string;
    order_items?: Array<{ item_name: string; quantity: number; unit_price: number }>;
    agreed_price?: number;
    deposit?: number;
    deadline?: string | null;
    order_status?: string;
    // For sale:
    /* `item_type` вирішує, які гарантійні умови друкувати. Необов'язкове:
       старий продаж без рядків позицій і швидкий продаж без вибраної категорії
       його не мають — тоді друкується загальний текст із налаштувань. */
    items?: Array<{
      name: string;
      quantity: number;
      unit_price: number;
      total_price: number;
      item_type?: SaleItemCategory;
    }>;
    total_amount?: number;
    discount?: number;
    warranty_end?: string | null;
    register_name?: string;
    // For repairs:
    device_name?: string;
    device_imei?: string | null;
    device_accessories_included?: string | null;
    device_condition?: string | null;
    issue?: string;
    warranty_months?: number;
    tracking_token?: string | null;
    public_token?: string | null;
    price?: number;
    // For warranty receipt — list of parts/services performed:
    repairItems?: Array<{ name: string; quantity: number; unit_price: number }>;
  };
}

/** Унікальні категорії позицій, у порядку появи; дублі й `undefined` відкидаються. */
function saleCategoriesOf(items: ReceiptPrintModalProps["data"]["items"]): SaleItemCategory[] {
  if (!items) return [];
  return [...new Set(items.map((i) => i.item_type).filter((t): t is SaleItemCategory => !!t))];
}

function buildQrData(type: ReceiptPrintModalProps["type"], data: ReceiptPrintModalProps["data"], hasCareDevices: boolean) {
  if (type === "sale") return hasCareDevices ? "" : `VV-CRM-SALE-${data.id}`;
  const token = data.public_token || data.tracking_token;
  if (!token) return `VV-CRM-REPAIR-${data.id}`;

  const origin = typeof window === "undefined" ? "https://mobimarket-ua.vercel.app" : window.location.origin;
  return `${origin}/track/${encodeURIComponent(token)}`;
}

interface ReceiptCarePassport {
  sale_item_id: string;
  device_label: string;
  imei: string | null;
  qr_data: string;
  already_activated: boolean;
  can_reissue: boolean;
  dataUrl: string;
}

async function loadCarePassports(saleId: string, saleItemId?: string): Promise<ReceiptCarePassport[]> {
  const response = await fetch("/api/admin/passports/issue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sale_id: saleId,
      ...(saleItemId ? { sale_item_id: saleItemId, reissue: true } : {}),
    }),
  });
  const body: { passports?: Omit<ReceiptCarePassport, "dataUrl">[]; error?: string } = await response.json();
  if (!response.ok || !body.passports) throw new Error(body.error ?? "Не вдалося отримати QR Care.");

  const QRCode = await import("qrcode");
  return Promise.all(body.passports.map(async (passport) => ({
    ...passport,
    dataUrl: passport.qr_data
      ? await QRCode.toDataURL(passport.qr_data, { margin: 0, width: 240, errorCorrectionLevel: "M" })
      : "",
  })));
}

export default function ReceiptPrintModal({ isOpen, onClose, type, data }: ReceiptPrintModalProps) {
  const [mounted, setMounted] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSendingToPrinter, setIsSendingToPrinter] = useState(false);
  const [printerNote, setPrinterNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [careReceipt, setCareReceipt] = useState<{
    saleId: string;
    passports: ReceiptCarePassport[];
    error?: string;
  } | null>(null);
  const [reissuingItem, setReissuingItem] = useState<string | null>(null);
  /* Falls back to the built-in config rather than blocking: if settings fail to
     load, printing with the defaults still beats not printing. */
  const [printerConfig, setPrinterConfig] = useState<PrinterConfig>(DEFAULT_PRINTER_CONFIG);

  // Editable receipt fields
  const [companyName, setCompanyName] = useState("");
  const [companySubtitle, setCompanySubtitle] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [footerText, setFooterText] = useState("");

  const [title, setTitle] = useState("");
  const [showSeller, setShowSeller] = useState(true);
  const [showBuyer, setShowBuyer] = useState(true);
  const [showQr, setShowQr] = useState(true);
  const [warrantyText, setWarrantyText] = useState("");

  // Customer custom details
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");

  // Custom metadata (e.g. employee)
  const [employeeName, setEmployeeName] = useState("");
  
  // Custom device parameters (only for repair type)
  const [deviceName, setDeviceName] = useState("");
  const [deviceImei, setDeviceImei] = useState("");
  const [deviceAccessories, setDeviceAccessories] = useState("");
  const [deviceCondition, setDeviceCondition] = useState("");
  const [issue, setIssue] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  // Fetch settings & populate initial states
  useEffect(() => {
    if (!isOpen) return;

    // Reset default customer and basic fields
    setCustomerName(data.customer_name || "Роздрібний покупець");
    setCustomerPhone(data.customer_phone || "");
    setEmployeeName(data.seller_name || "Адміністратор");

    if (type.startsWith("repair")) {
      setDeviceName(data.device_name || "");
      setDeviceImei(data.device_imei || "");
      setDeviceAccessories(data.device_accessories_included || "Тільки пристрій");
      setDeviceCondition(getConditionLabel(data.device_condition));
      setIssue(data.issue || "");
    }

    async function loadReceiptSettings() {
      try {
        const supabase = createClient();
        const { data: dbData, error } = await supabase
          .from("settings")
          .select("value")
          .eq("key", "receipt_settings")
          .single();

        if (error) throw error;
        
        if (dbData?.value) {
          const settings = supabaseCast<ReceiptSettings>(dbData.value);
          setPrinterConfig(toPrinterConfig(settings.printer));
          setCompanyName(settings.company_name || "VV CRM");
          setCompanySubtitle(settings.company_subtitle || "Магазин та сервісний центр");
          setAddress(settings.address || "м. Київ, вул. Хрещатик 1");
          setPhone(settings.phone || "+380 99 999 9999");
          setFooterText(settings.footer_text || "Дякуємо за покупку!\nЧекаємо Вас знову!");

          // "order" has no stored template — index only the keys that exist,
          // so an order falls through to loadFallbacks() below.
          const template = settings.templates?.[type as keyof NonNullable<typeof settings.templates>];
          if (template) {
            setTitle(template.title || getFallbackTitle(type));
            setShowSeller(template.show_seller ?? true);
            setShowBuyer(template.show_buyer ?? true);
            setShowQr(template.show_qr ?? true);
            setWarrantyText(
              warrantyTextFor(template.warranty_text, false, template.warranty_by_category),
            );
          } else {
            // Тип без збереженого шаблону (напр. "order"): лишаємо РЕАЛЬНІ
            // реквізити магазину, що вже підтягнулись вище, і застосовуємо лише
            // шаблонні дефолти. loadFallbacks() тут затирав би назву/адресу/
            // телефон хардкод-дефолтами — саме тому чек замовлення показував
            // "VV CRM / Хрещатик 1" замість збережених налаштувань.
            setTitle(getFallbackTitle(type));
            setShowSeller(true);
            setShowBuyer(true);
            setShowQr(true);
            setWarrantyText(warrantyTextFor(undefined, true));
          }
        } else {
          loadFallbacks();
        }
      } catch (err) {
        console.error("Failed to load receipt settings, loading fallbacks:", err);
        loadFallbacks();
      }
    }

    /* Shared by both paths so the warranty block cannot say one thing when a
       template exists and another when it does not. The wording itself lives in
       receipt-content.ts, which the ESC/POS builder reads too. */
    function warrantyTextFor(
      templateText: string | undefined,
      usingFallbackTemplate: boolean,
      saleWarrantyByCategory?: SaleWarrantyByCategory,
    ) {
      return composeWarrantyText({
        type,
        templateText,
        warrantyEndFormatted: data.warranty_end
          ? format(new Date(data.warranty_end), "dd.MM.yyyy")
          : null,
        warrantyMonths: data.warranty_months,
        usingFallbackTemplate,
        saleCategories: saleCategoriesOf(data.items),
        saleWarrantyByCategory,
      });
    }

    function loadFallbacks() {
      setCompanyName("VV CRM");
      setCompanySubtitle(type.startsWith("repair") ? "Сервісний центр" : "Магазин та сервісний центр");
      setAddress("м. Київ, вул. Хрещатик 1");
      setPhone("+380 99 999 9999");
      setFooterText("Дякуємо за покупку!\nЧекаємо Вас знову!");
      setTitle(getFallbackTitle(type));
      setShowSeller(true);
      setShowBuyer(true);
      setShowQr(true);
      setWarrantyText(warrantyTextFor(undefined, true));
    }

    loadReceiptSettings();
  }, [isOpen, type, data]);

  /* Both are read by the print handlers below as well as by the markup, so they
     sit above everything that closes over them rather than next to the JSX. */
  const currentCareReceipt = careReceipt?.saleId === data.id ? careReceipt : null;
  const carePassports = currentCareReceipt?.passports ?? [];
  const passportQrs = carePassports.filter((passport) => passport.dataUrl);
  const hasCareDevices = carePassports.length > 0 || Boolean(data.items?.some((item) => item.item_type === "device"));
  const loadingCare = type === "sale" && showQr && (!currentCareReceipt || reissuingItem !== null);
  const qrData = buildQrData(type, data, hasCareDevices);
  const formattedDate = data.created_at
    ? format(new Date(data.created_at), "dd MMMM yyyy 'о' HH:mm", { locale: uk })
    : format(new Date(), "dd MMMM yyyy 'о' HH:mm", { locale: uk });

  /* Generated locally rather than fetched from api.qrserver.com. The old
     `<img>` raced `window.print()`, which fired on a 150 ms timer regardless of
     whether the image had arrived — an uncached load printed a blank square.
     A data URL is ready before the markup that uses it exists. */
  useEffect(() => {
    if (!isOpen || !showQr || !qrData) {
      setQrDataUrl("");
      return;
    }

    let cancelled = false;
    import("qrcode")
      .then((QRCode) =>
        QRCode.toDataURL(qrData, { margin: 0, width: 240, errorCorrectionLevel: "M" }),
      )
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch((err) => console.error("Failed to render QR:", err));

    return () => {
      cancelled = true;
    };
  }, [isOpen, showQr, qrData]);

  useEffect(() => {
    if (!isOpen || type !== "sale" || !data.id) {
      setCareReceipt(null);
      return;
    }
    let cancelled = false;
    loadCarePassports(data.id)
      .then((passports) => {
        if (!cancelled) setCareReceipt({ saleId: data.id, passports });
      })
      .catch((error: Error) => {
        if (!cancelled) setCareReceipt({ saleId: data.id, passports: [], error: error.message });
      });
    return () => { cancelled = true; };
  }, [isOpen, type, data.id]);

  async function reissueCareQr(saleItemId: string) {
    const saleId = data.id;
    setReissuingItem(saleItemId);
    try {
      const [updated] = await loadCarePassports(saleId, saleItemId);
      if (!updated?.dataUrl) throw new Error("Для цього паспорта новий QR недоступний.");
      setCareReceipt((current) => current?.saleId === saleId ? {
        saleId,
        passports: current.passports.map((passport) => passport.sale_item_id === saleItemId ? updated : passport),
      } : current);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Не вдалося перевидати QR Care.";
      setCareReceipt((current) => current?.saleId === saleId ? { ...current, error: message } : current);
    } finally {
      setReissuingItem(null);
    }
  }

  const handlePrint = () => {
    setIsPrinting(true);
    // Give state a brief window to render the printable portal
    setTimeout(() => {
      window.print();
      setIsPrinting(false);
    }, 150);
  };

  /* Direct ESC/POS over USB — the printer sets the text in its own ROM font
     instead of receiving a grey antialiased bitmap from the Windows driver.
     Reads the edited state, not the props, so what the preview shows prints. */
  const handlePrintToPrinter = async () => {
    setIsSendingToPrinter(true);
    setPrinterNote(null);
    try {
      const receipt: ResolvedReceipt = {
        type,
        id: data.id,
        date: formattedDate,
        company: {
          name: companyName,
          subtitle: companySubtitle,
          address,
          phone,
        },
        title,
        footerText,
        showSeller,
        showBuyer,
        showQr,
        qrData,
        warrantyPassports: passportQrs.map((passport) => ({
          label: passport.device_label,
          imei: passport.imei,
          qrData: passport.qr_data,
        })),
        customerName,
        customerPhone,
        employeeName,
        registerName: data.register_name,
        warrantyText,
        items: data.items?.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unit_price,
          totalPrice: item.total_price,
        })),
        totalAmount: data.total_amount,
        discount: data.discount,
        /* `deposit` тут той самий, що й у замовленні: продаж, яким видали
           замовлення, зараховує внесений аванс, і чек має показати доплату. */
        prepaid: type === "sale" ? data.deposit : undefined,
        prepaidOrderNo: type === "sale" ? data.order_no : undefined,
        device: type.startsWith("repair")
          ? {
              name: deviceName,
              imei: deviceImei,
              accessories: deviceAccessories,
              condition: deviceCondition,
            }
          : undefined,
        issue: type.startsWith("repair") ? issue : undefined,
        trackingToken: data.tracking_token ?? undefined,
        repairItems: data.repairItems?.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPrice: item.unit_price,
          totalPrice: item.unit_price * item.quantity,
        })),
        price: data.price,
        order:
          type === "order"
            ? {
                orderNo: data.order_no ?? data.id.substring(0, 8),
                items: (data.order_items ?? []).map((it) => ({
                  name: it.item_name,
                  quantity: it.quantity,
                  unitPrice: it.unit_price,
                  totalPrice: it.unit_price * it.quantity,
                })),
                total: data.agreed_price ?? 0,
                deposit: data.deposit ?? 0,
                remaining: Math.max(0, (data.agreed_price ?? 0) - (data.deposit ?? 0)),
                deadline: data.deadline ? format(new Date(data.deadline), "dd.MM.yyyy") : undefined,
                statusLabel: labelOf(orderStatus, data.order_status).label,
              }
            : undefined,
      };

      const deviceLabel = await printReceipt(receipt, printerConfig);
      setPrinterNote({ ok: true, text: `Надіслано на ${deviceLabel}` });
    } catch (err) {
      const message = err instanceof PrinterError ? err.message : String(err);
      setPrinterNote({ ok: false, text: message });
    } finally {
      setIsSendingToPrinter(false);
    }
  };

  const handleDownloadImage = async () => {
    try {
      setIsDownloading(true);
      const el = document.getElementById("receipt-preview-container");
      if (!el) return;
      
      const dataUrl = await toJpeg(el, { quality: 1.0, backgroundColor: '#ffffff', pixelRatio: 3 });
      
      const link = document.createElement("a");
      link.download = `Receipt_${data.id.substring(0, 8)}.jpg`;
      link.href = dataUrl;
      link.click();
    } catch (err) {
      console.error("Failed to generate image:", err);
      alert("Не вдалося зберегти чек як зображення.");
    } finally {
      setIsDownloading(false);
    }
  };

  if (!mounted || !isOpen) return null;

  const renderReceiptContent = () => (
    <>
      {/* Company info */}
      <div className="text-center pb-2">
        <h3 className="text-xs font-bold uppercase tracking-wide tracking-tight">{companyName || "НАЗВА КОМПАНІЇ"}</h3>
        <p className="text-[9px] text-gray-500">{companySubtitle || "Сфера діяльності"}</p>
        <p className="text-[9px] text-gray-500 mt-0.5">{address || "Адреса"}</p>
        <p className="text-[9px] text-gray-500">{phone || "Телефон"}</p>
      </div>
      
      <div className="receipt-divider" />
      
      {/* Document Meta */}
      <div className="space-y-0.5 text-[9px]">
        <p className="font-bold">
          {title} №
          {type === "order" && data.order_no
            ? data.order_no
            : type.startsWith("repair") && data.tracking_token
              ? data.tracking_token
              : data.id.substring(0, 8)}
        </p>
        <p>Дата: {formattedDate}</p>
        {type === "sale" && data.register_name && (
          <p>Каса: {data.register_name}</p>
        )}
        {showSeller && (
          <p>
            {type === "repair_acceptance" ? "Прийняв" : type === "repair_warranty" ? "Видав" : type === "order" ? "Оформив" : "Продавець"}: {employeeName}
          </p>
        )}
      </div>
      
      <div className="receipt-divider" />
      
      {/* Buyer info */}
      {showBuyer && (
        <>
          <div className="space-y-0.5 text-[9px]">
            <p className="text-gray-400 uppercase font-bold">
              {type === "sale" ? "Покупець" : "Замовник"}
            </p>
            <p className="font-bold">{customerName}</p>
            {customerPhone && <p className="font-mono text-[9px]">{customerPhone}</p>}
          </div>
          <div className="receipt-divider" />
        </>
      )}

      {/* Sale Items / Device details */}
      <div className="space-y-1">
        {type === "sale" && (
          <>
            <p className="text-[9px] text-gray-400 uppercase font-bold mb-1">Перелік товарів</p>
            <table className="w-full table-fixed text-left text-[9px]">
              <colgroup>
                <col style={{ width: "58%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "27%" }} />
              </colgroup>
              <thead>
                <tr className="border-b border-black/20 font-bold">
                  <th className="py-0.5 pr-1">Назва</th>
                  <th className="py-0.5 text-center whitespace-nowrap">К-ть</th>
                  <th className="py-0.5 text-right whitespace-nowrap">Сума</th>
                </tr>
              </thead>
              <tbody>
                {/* Names wrap rather than truncate: 48 mm is too narrow to
                    truncate without losing the item, and a receipt has to stay
                    readable as a record of what was actually sold. */}
                {(!data.items || data.items.length === 0) ? (
                  <tr>
                    <td className="py-1 pr-1 break-words">Товар / послуга</td>
                    <td className="py-1 px-0.5 text-center align-top">1</td>
                    <td className="py-1 text-right align-top whitespace-nowrap">{(data.total_amount || 0).toLocaleString()} ₴</td>
                  </tr>
                ) : (
                  data.items.map((item, idx) => (
                    <tr key={idx} className="border-b border-black/10 last:border-0">
                      <td className="py-1 pr-1 break-words">{item.name}</td>
                      <td className="py-1 px-0.5 text-center align-top">{item.quantity}</td>
                      <td className="py-1 text-right align-top whitespace-nowrap">{item.total_price.toLocaleString()} ₴</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            
            <div className="receipt-divider" />

            <div className="text-right space-y-0.5 text-[9px]">
              {data.discount && data.discount > 0 ? (
                <p>Знижка: {data.discount}%</p>
              ) : null}
              {(data.deposit || 0) > 0 && (
                <>
                  <p>Разом: {(data.total_amount || 0).toLocaleString()} ₴</p>
                  <p>
                    Аванс{data.order_no ? ` (зам. №${data.order_no})` : ""}:{" "}
                    {(data.deposit || 0).toLocaleString()} ₴
                  </p>
                </>
              )}
              <p className="text-[11px] font-bold">
                РАЗОМ ДО СПЛАТИ:{" "}
                {Math.max(0, (data.total_amount || 0) - (data.deposit || 0)).toLocaleString()} ₴
              </p>
            </div>
          </>
        )}

        {type === "repair_acceptance" && (
          <>
            <p className="text-[9px] text-gray-400 uppercase font-bold">Інформація про пристрій</p>
            <div className="space-y-0.5 text-[9px]">
              <p><strong>Модель:</strong> {deviceName}</p>
              {deviceImei && <p><strong>IMEI/SN:</strong> {deviceImei}</p>}
              <p><strong>Комплект:</strong> {deviceAccessories}</p>
              <p><strong>Стан:</strong> {deviceCondition}</p>
            </div>
            
            <div className="receipt-divider" />
            
            <div className="space-y-0.5 text-[9px]">
              <p className="text-gray-400 uppercase font-bold">Заявлена несправність</p>
              <p className="font-bold leading-normal">{issue}</p>
            </div>

            <div className="receipt-divider" />

            <div className="flex justify-between items-baseline text-[9px]">
              <span className="text-gray-500 font-semibold">Орієнтовна сума:</span>
              <span className="font-bold">
                {data.price && data.price > 0
                  ? `${data.price.toLocaleString("uk-UA")} ₴`
                  : "Після діагностики"}
              </span>
            </div>
          </>
        )}

        {type === "repair_warranty" && (
          <>
            <p className="text-[9px] text-gray-400 uppercase font-bold">Деталі ремонту</p>
            <div className="space-y-0.5 text-[9px]">
              <p><strong>Модель:</strong> {deviceName}</p>
              {deviceImei && <p><strong>IMEI/SN:</strong> {deviceImei}</p>}
              {issue && <p><strong>Виконані роботи:</strong> {issue}</p>}
            </div>

            {/* Parts & Services table */}
            {data.repairItems && data.repairItems.length > 0 && (
              <>
                <div className="receipt-divider" />
                <p className="text-[9px] text-gray-400 uppercase font-bold">Виконані роботи / деталі</p>
                <table className="w-full table-fixed text-left text-[9px] mt-0.5">
                  <colgroup>
                    <col style={{ width: "58%" }} />
                    <col style={{ width: "15%" }} />
                    <col style={{ width: "27%" }} />
                  </colgroup>
                  <thead>
                    <tr className="border-b border-black/20 font-bold">
                      <th className="py-0.5 pr-1">Найменування</th>
                      <th className="py-0.5 text-center whitespace-nowrap">К-ть</th>
                      <th className="py-0.5 text-right whitespace-nowrap">Сума</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.repairItems.map((item, idx) => (
                      <tr key={idx} className="border-b border-black/10 last:border-0">
                        <td className="py-0.5 pr-1 break-words">{item.name}</td>
                        <td className="py-0.5 px-0.5 text-center align-top">{item.quantity}</td>
                        <td className="py-0.5 text-right align-top whitespace-nowrap">{(item.unit_price * item.quantity).toLocaleString()} ₴</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="text-right pt-0.5">
                  <span className="text-[10px] font-bold">
                    РАЗОМ: {(data.price || 0).toLocaleString()} ₴ (Сплачено)
                  </span>
                </div>
              </>
            )}

            {/* Fallback if no items */}
            {(!data.repairItems || data.repairItems.length === 0) && (
              <p className="font-bold text-[10px] mt-1">Сума до сплати: {(data.price || 0).toLocaleString()} ₴ (Сплачено)</p>
            )}
          </>
        )}

        {type === "order" && (
          <>
            <p className="text-[9px] text-gray-400 uppercase font-bold mb-1">Перелік товарів</p>
            <table className="w-full table-fixed text-left text-[9px]">
              <colgroup>
                <col style={{ width: "58%" }} />
                <col style={{ width: "15%" }} />
                <col style={{ width: "27%" }} />
              </colgroup>
              <thead>
                <tr className="border-b border-black/20 font-bold">
                  <th className="py-0.5 pr-1">Назва</th>
                  <th className="py-0.5 text-center whitespace-nowrap">К-ть</th>
                  <th className="py-0.5 text-right whitespace-nowrap">Сума</th>
                </tr>
              </thead>
              <tbody>
                {(data.order_items ?? []).map((item, idx) => (
                  <tr key={idx} className="border-b border-black/10 last:border-0">
                    <td className="py-1 pr-1 break-words">{item.item_name}</td>
                    <td className="py-1 px-0.5 text-center align-top">{item.quantity}</td>
                    <td className="py-1 text-right align-top whitespace-nowrap">{(item.unit_price * item.quantity).toLocaleString()} ₴</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="receipt-divider" />

            <div className="space-y-0.5 text-[9px]">
              {data.deadline && <p><strong>Термін:</strong> {format(new Date(data.deadline), "dd.MM.yyyy")}</p>}
              <p><strong>Статус:</strong> {labelOf(orderStatus, data.order_status).label}</p>
            </div>

            <div className="receipt-divider" />

            <div className="text-right space-y-0.5 text-[9px]">
              <p>Підсумок: {(data.agreed_price || 0).toLocaleString()} ₴</p>
              {(data.deposit || 0) > 0 ? (
                <>
                  <p>Аванс: {(data.deposit || 0).toLocaleString()} ₴</p>
                  <p className="text-[11px] font-bold">
                    ЗАЛИШОК: {Math.max(0, (data.agreed_price || 0) - (data.deposit || 0)).toLocaleString()} ₴
                  </p>
                </>
              ) : (
                <p className="text-[11px] font-bold">ДО СПЛАТИ: {(data.agreed_price || 0).toLocaleString()} ₴</p>
              )}
            </div>
          </>
        )}
      </div>

      {warrantyText && (
        <>
          <div className="receipt-divider" />
          <div className="space-y-0.5">
            <p className="text-[9px] text-gray-400 uppercase font-bold">
              {type === "repair_acceptance" ? "Умови ремонту" : type === "order" ? "Умови замовлення" : "Гарантійні зобов'язання"}
            </p>
            <p className="text-[9px] text-gray-700 leading-normal whitespace-pre-wrap">
              {warrantyText}
            </p>
          </div>
        </>
      )}

      {/* QR Code and Footer */}
      <div className="flex flex-col items-center justify-center text-center pt-2 space-y-1.5">
        {showQr && qrData && qrDataUrl && (
          <div className="flex flex-col items-center space-y-1">
            {type !== "sale" && (
              <p className="text-[9px] font-bold text-gray-800">
                {type === "order" ? "Відстежити замовлення онлайн:" : "Відстежити статус ремонту онлайн:"}
              </p>
            )}
            {/* Drawn at ~18 mm on a 203 dpi head, so the 240 px source is
               deliberately oversized; `pixelated` keeps the modules square
               instead of letting the browser blur them on the way down.
               Only the browser-print and JPG paths use this — printing over USB
               has the printer draw the symbol itself, with no image at all. */}
            <img
              src={qrDataUrl}
              alt="QR"
              className="w-[18mm] h-[18mm] bg-white [image-rendering:pixelated]"
            />
            {type !== "sale" && (
              <p className="text-[7.5px] font-mono text-gray-500 break-all leading-tight max-w-[44mm]">
                {qrData}
              </p>
            )}
          </div>
        )}
        {showQr &&
          passportQrs.map((p) => (
            <div key={p.sale_item_id} className="flex flex-col items-center space-y-1 pt-1.5 border-t border-dashed border-gray-300 w-full">
              <p className="text-[9px] font-bold text-gray-800">
                Гарантійний паспорт (Care):
              </p>
              <p className="text-[8.5px] text-gray-700 leading-tight">{p.device_label}</p>
              {p.imei && (
                <p className="text-[8px] font-mono text-gray-600">IMEI: {p.imei}</p>
              )}
              <img
                src={p.dataUrl}
                alt={`Care QR ${p.device_label}`}
                className="w-[18mm] h-[18mm] bg-white [image-rendering:pixelated]"
              />
            </div>
          ))}
        <div className="text-[9px] text-gray-600 leading-tight whitespace-pre-wrap">
          {footerText}
        </div>
      </div>
    </>
  );

  return createPortal(
    <>
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center p-4 overflow-y-auto no-print">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={onClose}
              className="fixed inset-0 bg-warm-bg/80 "
            />

            {/* Modal Body */}
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="relative bg-warm-surface border border-warm-border rounded-2xl w-full md:w-[80vw] shadow-2xl overflow-hidden flex flex-col md:flex-row h-[90vh] max-h-[750px] z-10"
            >
              {/* Left Side: Editor Form */}
              <div className="w-full md:w-3/5 p-6 overflow-y-auto border-r border-warm-border/50 flex flex-col justify-between">
                <div className="space-y-5">
                  <div className="flex justify-between items-center pb-2 border-b border-warm-border/40">
                    <div>
                      <h2 className="text-base font-bold text-text-primary text-balance tracking-tight">Редактор чека (WYSIWYG)</h2>
                      <p className="text-[10px] text-text-secondary">Зміни відображаються у правому прев&apos;ю миттєво</p>
                    </div>
                    <button
                      onClick={onClose}
                      className="btn-press flex h-8 w-8 items-center justify-center rounded-full bg-violet/5 text-text-secondary transition-colors hover:bg-violet/10 hover:text-violet cursor-pointer"
                    >
                      <IconClose size={16} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    {/* Company Name */}
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">Назва компанії</label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                      />
                    </div>
                    {/* Subtitle */}
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">Сфера діяльності</label>
                      <input
                        type="text"
                        value={companySubtitle}
                        onChange={(e) => setCompanySubtitle(e.target.value)}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                      />
                    </div>
                    {/* Address */}
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">Адреса</label>
                      <input
                        type="text"
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                      />
                    </div>
                    {/* Phone */}
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">Телефон</label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                      />
                    </div>
                    {/* Customer Name */}
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">
                        {type === "sale" ? "Ім'я покупця" : "Ім'я замовника"}
                      </label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                      />
                    </div>
                    {/* Customer Phone */}
                    <div>
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">Телефон клієнта</label>
                      <input
                        type="text"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                      />
                    </div>
                    {/* Document Title */}
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">Заголовок документа</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                      />
                    </div>

                    {/* Repair details */}
                    {type.startsWith("repair") && (
                      <>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-text-secondary">Модель пристрою</label>
                          <input
                            type="text"
                            value={deviceName}
                            onChange={(e) => setDeviceName(e.target.value)}
                            className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-text-secondary">IMEI / Серійний номер</label>
                          <input
                            type="text"
                            value={deviceImei}
                            onChange={(e) => setDeviceImei(e.target.value)}
                            className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-text-secondary">Комплектація</label>
                          <input
                            type="text"
                            value={deviceAccessories}
                            onChange={(e) => setDeviceAccessories(e.target.value)}
                            className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-text-secondary">Стан пристрою</label>
                          <input
                            type="text"
                            value={deviceCondition}
                            onChange={(e) => setDeviceCondition(e.target.value)}
                            className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="mb-1 block text-[10px] font-bold text-text-secondary">
                            {type === "repair_acceptance" ? "Заявлена несправність" : "Виконані роботи"}
                          </label>
                          <textarea
                            value={issue}
                            onChange={(e) => setIssue(e.target.value)}
                            rows={2}
                            className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet resize-none"
                          />
                        </div>
                      </>
                    )}

                    {/* Warranty Text */}
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">
                        {type === "repair_acceptance" ? "Умови ремонту" : "Гарантійні умови"}
                      </label>
                      <textarea
                        value={warrantyText}
                        onChange={(e) => setWarrantyText(e.target.value)}
                        rows={3}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet resize-none"
                      />
                    </div>
                    {/* Footer Text */}
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[10px] font-bold text-text-secondary">Текст підвалу чека</label>
                      <textarea
                        value={footerText}
                        onChange={(e) => setFooterText(e.target.value)}
                        rows={2}
                        className="w-full rounded-xl border border-warm-border bg-transparent px-3 py-2 text-xs text-text-primary outline-none focus:border-violet resize-none"
                      />
                    </div>

                    {/* Checkboxes */}
                    <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={showSeller}
                          onChange={(e) => setShowSeller(e.target.checked)}
                          className="rounded border-warm-border text-violet focus:ring-violet"
                        />
                        <span className="text-[11px] text-text-primary">Показувати продавця/майстра</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={showBuyer}
                          onChange={(e) => setShowBuyer(e.target.checked)}
                          className="rounded border-warm-border text-violet focus:ring-violet"
                        />
                        <span className="text-[11px] text-text-primary">Показувати покупця</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={showQr}
                          onChange={(e) => setShowQr(e.target.checked)}
                          className="rounded border-warm-border text-violet focus:ring-violet"
                        />
                        <span className="text-[11px] text-text-primary">Показувати QR-код</span>
                      </label>
                    </div>
                  </div>
                </div>

                {/* Lower Action Buttons */}
                <div className="pt-5 border-t border-warm-border/40 mt-5 space-y-2.5">
                  {type === "sale" && showQr && (
                    <div className="space-y-2" aria-live="polite">
                      {loadingCare && <p className="text-xs text-text-secondary">Готуємо QR Care…</p>}
                      {currentCareReceipt?.error && (
                        <p role="alert" className="text-xs text-red-700">{currentCareReceipt.error}</p>
                      )}
                      {carePassports.filter((passport) => passport.can_reissue && !passport.dataUrl).map((passport) => (
                        <div key={passport.sale_item_id} className="rounded-xl border border-warm-border p-3 space-y-2">
                          <p className="text-xs font-semibold text-text-primary">{passport.device_label}</p>
                          <p className="text-xs text-text-secondary">
                            {passport.already_activated
                              ? "Паспорт уже активовано. Для входу на іншому телефоні можна видати новий QR."
                              : "QR уже видавали. Для повторного друку можна видати новий код."}
                            {" "}Попередній QR втратить чинність.
                          </p>
                          <button
                            type="button"
                            onClick={() => void reissueCareQr(passport.sale_item_id)}
                            disabled={loadingCare}
                            className="inline-flex min-h-9 items-center rounded-lg bg-violet/10 px-3 text-xs font-semibold text-violet hover:bg-violet/15 disabled:opacity-50"
                          >
                            Видати новий QR Care
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {printerNote && (
                    <p
                      className={
                        "rounded-lg px-3 py-2 text-[11px] leading-snug " +
                        (printerNote.ok
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-red-50 text-red-800")
                      }
                    >
                      {printerNote.text}
                    </p>
                  )}

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={handlePrintToPrinter}
                      disabled={isSendingToPrinter || loadingCare}
                      className="flex-[2] btn-press flex items-center justify-center gap-1.5 rounded-xl bg-violet py-3 text-xs font-semibold text-white transition-colors hover:bg-violet-hover cursor-pointer disabled:opacity-50"
                    >
                      {isSendingToPrinter ? (
                        <IconSpinner size={14} className="animate-spin" />
                      ) : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="6 9 6 2 18 2 18 9" />
                          <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                          <rect x="6" y="14" width="12" height="8" />
                        </svg>
                      )}
                      <span>Друкувати на чековий принтер</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadImage}
                      disabled={isDownloading || loadingCare}
                      className="flex-1 btn-press flex items-center justify-center gap-1.5 rounded-xl bg-violet/10 py-3 text-xs font-semibold text-violet transition-colors hover:bg-violet/20 cursor-pointer disabled:opacity-50"
                    >
                      {isDownloading ? <IconSpinner size={14} className="animate-spin" /> : <IconDownload size={14} />}
                      <span>JPG</span>
                    </button>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={onClose}
                      className="flex-1 rounded-xl bg-white border border-warm-border hover:bg-warm-hover py-2.5 text-xs font-semibold text-text-primary transition-colors cursor-pointer"
                    >
                      Скасувати
                    </button>
                    {/* Kept as a secondary route, not removed: it is the only
                        way out if the printer is unplugged or bound back to the
                        Windows driver. Output is visibly worse — the driver
                        dithers grey text — so it is not the default. */}
                    <button
                      type="button"
                      onClick={handlePrint}
                      disabled={loadingCare}
                      className="flex-1 rounded-xl bg-white border border-warm-border hover:bg-warm-hover py-2.5 text-xs font-semibold text-text-secondary transition-colors cursor-pointer"
                    >
                      Друк через браузер
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Side: Virtual Receipt Preview */}
              <div className="w-full md:w-2/5 bg-warm-bg/70 p-6 flex flex-col items-center justify-center overflow-y-auto">
                <p className="text-[9px] font-bold text-text-secondary uppercase tracking-wider mb-1">
                  Емулятор 58 мм стрічки
                </p>
                <p className="text-[9px] text-text-secondary mb-3">
                  Друкована ширина — 48 мм (XP-58, 384 крапки)
                </p>
                {/* Reads the same custom properties as the @media print rules in
                    globals.css (--receipt-print-width / --receipt-print-padding),
                    so this preview is the actual printed width and cannot drift
                    from the paper. Tune the width there, not here. */}
                <div
                  id="receipt-preview-container"
                  className="w-[var(--receipt-print-width)] shrink-0 bg-white rounded-lg border border-warm-border shadow-md p-[var(--receipt-print-padding)] font-[family-name:var(--font-mono-receipt)] text-[9px] leading-[1.35] text-black relative overflow-hidden select-none [&>*+*]:mt-[5px]"
                >
                  {renderReceiptContent()}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Printable Area (rendered outside dialog when print is active) */}
      {(isOpen || isPrinting) && (
        <div id="reusable-print-container" className="printable-receipt hidden font-mono text-black">
          {renderReceiptContent()}
        </div>
      )}
    </>,
    document.body,
  );
}
