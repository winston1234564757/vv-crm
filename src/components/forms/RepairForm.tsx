"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { createRepair } from "@/lib/actions/repairs";
import { createCustomer } from "@/lib/actions/customers";
import { createClient } from "@/lib/supabase/client";
import ReceiptPrintModal from "@/components/ui/ReceiptPrintModal";
import { Input, FieldLabel, fieldClass } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { InlineError } from "@/components/ui/InlineError";
import {
  IconEye,
  IconEyeOff,
  IconChevronDown,
  IconSearch,
  IconPlus,
  IconClose,
  IconCustomer,
  IconCheck,
  IconDevice,
} from "@/components/icons";
import { downscaleImages, totalBytes, TOTAL_BUDGET_BYTES } from "@/lib/utils/image";
import { phoneKey } from "@/lib/utils/phone";
import { cn } from "@/lib/utils/cn";
import {
  isStaleDeploymentError,
  reloadForLatestDeployment,
  STALE_DEPLOYMENT_FORM_MESSAGE,
} from "@/lib/utils/deployment-skew";
import { parseError } from "@/lib/utils/errors";

interface Customer {
  id: string;
  name: string;
  phone: string;
  notes?: string | null;
}

interface CreatedRepair {
  id: string;
  tracking_token: string;
  public_token: string;
  issue: string;
  price: number;
}

const DEVICE_BRAND_CHIPS = [
  { label: "Redmi", query: "Redmi " },
  { label: "Samsung", query: "Samsung " },
  { label: "iPhone", query: "iPhone " },
  { label: "Poco", query: "Poco " },
  { label: "Infinix", query: "Infinix " },
  { label: "Realme", query: "Realme " },
  { label: "Tecno", query: "Tecno " },
  { label: "Epson", query: "Epson " },
];

/**
 * Усі моделі, витягнуті та нормалізовані з бази ремонтів (`repairs`) і складу (`devices`).
 * Нові моделі з таблиці `repairs` також довантажуються автоматично при відкритті форми.
 */
const BASE_DEVICE_MODELS: string[] = [
  // Redmi A-серія (2022–2026)
  "Redmi A1",
  "Redmi A1+",
  "Redmi A2",
  "Redmi A2+",
  "Redmi A3",
  "Redmi A3x",
  "Redmi A4",
  "Redmi A5",
  // Redmi базова лінійка (2020–2026)
  "Redmi 7A",
  "Redmi 8",
  "Redmi 8A",
  "Redmi 9",
  "Redmi 9A",
  "Redmi 9AT",
  "Redmi 9C",
  "Redmi 9C NFC",
  "Redmi 9T",
  "Redmi 10",
  "Redmi 10 2022",
  "Redmi 10 5G",
  "Redmi 10A",
  "Redmi 10C",
  "Redmi 12",
  "Redmi 12 5G",
  "Redmi 12C",
  "Redmi 13",
  "Redmi 13C",
  "Redmi 13C 5G",
  "Redmi 14C",
  "Redmi 15",
  "Redmi 15C",
  // Redmi Note лінійка (2020–2026)
  "Redmi Note 5",
  "Redmi Note 7",
  "Redmi Note 8",
  "Redmi Note 8T",
  "Redmi Note 8 Pro",
  "Redmi Note 8 2021",
  "Redmi Note 9",
  "Redmi Note 9S",
  "Redmi Note 9 Pro",
  "Redmi Note 9T",
  "Redmi Note 10",
  "Redmi Note 10 5G",
  "Redmi Note 10S",
  "Redmi Note 10 Pro",
  "Redmi Note 11",
  "Redmi Note 11 NFC",
  "Redmi Note 11S",
  "Redmi Note 11 Pro",
  "Redmi Note 11 Pro 5G",
  "Redmi Note 11 Pro+ 5G",
  "Redmi Note 12",
  "Redmi Note 12 5G",
  "Redmi Note 12S",
  "Redmi Note 12 Pro 4G",
  "Redmi Note 12 Pro 5G",
  "Redmi Note 12 Pro+ 5G",
  "Redmi Note 13 4G",
  "Redmi Note 13 5G",
  "Redmi Note 13 Pro 4G",
  "Redmi Note 13 Pro 5G",
  "Redmi Note 13 Pro+ 5G",
  "Redmi Note 14 4G",
  "Redmi Note 14 5G",
  "Redmi Note 14 Pro 4G",
  "Redmi Note 14 Pro 5G",
  "Redmi Note 14 Pro+ 5G",
  // Poco (C / M / X серії 2020–2026)
  "Poco C31",
  "Poco C40",
  "Poco C50",
  "Poco C51",
  "Poco C55",
  "Poco C61",
  "Poco C65",
  "Poco C75",
  "Poco M3",
  "Poco M3 Pro",
  "Poco M4 Pro",
  "Poco M4 5G",
  "Poco M5",
  "Poco M5s",
  "Poco M6",
  "Poco M6 Pro",
  "Poco X3 NFC",
  "Poco X3 Pro",
  "Poco X4 Pro 5G",
  "Poco X5",
  "Poco X5 Pro",
  "Poco X6",
  "Poco X6 Pro",
  "Poco X7",
  "Poco X8 Pro",
  "Xiaomi Mi 9",
  "Xiaomi Pad 5",
  // Samsung Galaxy A0x (2020–2026)
  "Samsung A01 (A015)",
  "Samsung A01 Core (A013)",
  "Samsung A02 (A022)",
  "Samsung A02s (A025)",
  "Samsung A03 (A035)",
  "Samsung A03s (A037)",
  "Samsung A03 Core (A032)",
  "Samsung A04 (A045)",
  "Samsung A04s (A047)",
  "Samsung A04e (A042)",
  "Samsung A05 (A055)",
  "Samsung A05s (A057)",
  "Samsung A06 (A065)",
  "Samsung A07",
  // Samsung Galaxy A1x (2020–2026)
  "Samsung A10 (A105)",
  "Samsung A10s (A107)",
  "Samsung A11 (A115)",
  "Samsung A12 (A125 / A127)",
  "Samsung A13 (A135 / A137)",
  "Samsung A13 5G (A136)",
  "Samsung A14 (A145)",
  "Samsung A14 5G (A146)",
  "Samsung A15 (A155)",
  "Samsung A15 5G (A156)",
  "Samsung A16 (A165)",
  "Samsung A16 5G (A166)",
  // Samsung Galaxy A2x (2020–2026)
  "Samsung A20 (A205)",
  "Samsung A20s (A207)",
  "Samsung A21s (A217)",
  "Samsung A22 (A225)",
  "Samsung A22 5G (A226)",
  "Samsung A23 (A235)",
  "Samsung A23 5G (A236)",
  "Samsung A24 (A245)",
  "Samsung A25 5G (A256)",
  "Samsung A26 5G (A266)",
  // Samsung Galaxy A3x (2020–2026)
  "Samsung A30 (A305)",
  "Samsung A30s (A307)",
  "Samsung A31 (A315)",
  "Samsung A32 (A325)",
  "Samsung A32 5G (A326)",
  "Samsung A33 5G (A336)",
  "Samsung A34 5G (A346)",
  "Samsung A35 5G (A356)",
  "Samsung A36 5G (A366)",
  // Samsung Galaxy A5x / A7x (2020–2026)
  "Samsung A50 (A505)",
  "Samsung A51 (A515)",
  "Samsung A52 (A525)",
  "Samsung A52s 5G (A528)",
  "Samsung A53 5G (A536)",
  "Samsung A54 5G (A546)",
  "Samsung A55 5G (A556)",
  "Samsung A56 5G (A566)",
  "Samsung A71 (A715)",
  "Samsung A72 (A725)",
  "Samsung A73 5G (A736)",
  // Samsung Galaxy M-серія (2020–2026)
  "Samsung M11 (M115)",
  "Samsung M12 (M127)",
  "Samsung M13 (M135)",
  "Samsung M14 5G (M146)",
  "Samsung M15 5G (M156)",
  "Samsung M21 (M215)",
  "Samsung M22 (M225)",
  "Samsung M23 5G (M236)",
  "Samsung M31 (M315)",
  "Samsung M31s (M317)",
  "Samsung M32 (M325)",
  "Samsung M33 5G (M336)",
  "Samsung M34 5G (M346)",
  "Samsung M35 5G (M356)",
  "Samsung M51 (M515)",
  "Samsung M52 5G (M526)",
  "Samsung M53 5G (M536)",
  "Samsung M54 5G (M546)",
  // Samsung S / Fold / Flip
  "Samsung S7 Edge",
  "Samsung S20 FE (G780)",
  "Samsung S21 FE (G990)",
  "Samsung S22",
  "Samsung S23",
  "Samsung S23 Ultra",
  "Samsung S24",
  "Samsung Galaxy Z Flip 4",
  // Apple iPhone / iPad
  "iPhone 7 Plus",
  "iPhone 8 Plus",
  "iPhone X",
  "iPhone XR",
  "iPhone 11",
  "iPhone 11 Pro",
  "iPhone 12",
  "iPhone 12 Pro",
  "iPhone 13",
  "iPhone 13 Pro",
  "iPhone 13 Pro Max",
  "iPhone 14 Pro",
  "iPad 6 WiFi",
  "iPad Air",
  // Infinix / Tecno
  "Infinix Smart 8",
  "Infinix Smart 9",
  "Infinix Hot 30",
  "Infinix Hot 40",
  "Infinix Hot 40i",
  "Tecno Spark 4",
  "Tecno Spark 6 Go",
  "Tecno Spark 8P",
  "Tecno Spark Go 2025",
  // Realme / Oppo / Vivo / Moto / ZTE / Honor / OnePlus
  "Realme C11",
  "Realme C21Y",
  "Realme C53",
  "Realme C71",
  "Realme Note 50",
  "Oppo A3",
  "Oppo A17",
  "Oppo Reno 5 Lite",
  "Oppo Reno 7",
  "Vivo V21e",
  "Vivo X60 Pro+",
  "Moto E15",
  "Moto G06",
  "Moto G84 5G",
  "ZTE Blade A5 2020",
  "ZTE Blade A71",
  "ZTE Blade A75",
  "ZTE Blade V30",
  "Honor X6a",
  "Huawei Honor 8X",
  "OnePlus 10R",
  "OnePlus 13",
  "Nubia V70",
  "Umidigi A9 Pro",
  // Ноутбуки / ПК / Планшети / Консолі
  "ПК",
  "Lenovo",
  "Lenovo Tab",
  "Asus FA506N",
  "Asus Gaming",
  "Acer Aspire",
  "Acer EX2519",
  "Acer Nitro",
  "Dell Latitude 5480",
  "Dell Latitude 5540",
  "Dell Inspiron 15",
  "HP EliteBook 725 G3",
  "HP EliteBook 745 G3",
  "HP ProBook G6",
  "HP Pavilion",
  "HP XP15",
  "Pixus Laptop",
  "Oscal Pad 13",
  "Oscal Pad 30",
  "Blackview Tab 70 WiFi",
  "PS5 Slim",
  // Принтери Epson / Canon
  "Epson L121",
  "Epson L382",
  "Epson L3100",
  "Epson L3350",
  "Epson XP-352",
  "Epson PX-045A",
  "Epson Stylus P50",
  "Canon Pixma TS3350",
  "Canon Pixma G1410",
];

const QUICK_ISSUES = [
  "Заміна дисплея",
  "Заміна акумулятора",
  "Роз'єм зарядки",
  "Не вмикається",
  "Після вологи",
  "Динамік / мікрофон",
];

const QUICK_CONDITIONS = [
  "Подряпини на екрані",
  "Потертий корпус",
  "Розбите скло",
  "Сколи на рамці",
  "Без чохла",
  "Без зауважень",
];

function togglePhrase(current: string, phrase: string): string {
  const parts = current
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const exists = parts.some((p) => p.toLowerCase() === phrase.toLowerCase());
  if (exists) {
    return parts.filter((p) => p.toLowerCase() !== phrase.toLowerCase()).join(", ");
  }
  return [...parts, phrase].join(", ");
}

function hasPhrase(current: string, phrase: string): boolean {
  return current
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .includes(phrase.toLowerCase());
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "btn-press cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        active
          ? "border-accent bg-accent text-on-accent"
          : "border-border bg-bg text-muted hover:border-border-strong hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

export function RepairForm({
  customers,
  onSuccess,
}: {
  customers: Customer[];
  onSuccess: () => void;
}) {
  const initialState: {
    success: boolean;
    error: string;
    data?: CreatedRepair;
    needsReload?: boolean;
  } = {
    success: false,
    error: "",
  };
  const [state, formAction, pending] = useActionState(action, initialState);

  const [custError, setCustError] = useState("");
  const [custNotice, setCustNotice] = useState("");
  const errorRef = useRef<HTMLDivElement>(null);

  // Merge prop customers (which may arrive lazily when opened from Dashboard)
  // with any customers created during this session.
  const [createdCustomers, setCreatedCustomers] = useState<Customer[]>([]);
  const allCustomers = useMemo(() => {
    const map = new Map<string, Customer>();
    for (const c of customers) map.set(c.id, c);
    for (const c of createdCustomers) map.set(c.id, c);
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "uk"));
  }, [customers, createdCustomers]);

  // Customer selection state
  const [selectedCustomerId, setSelectedCustomerId] = useState("");
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const customerBoxRef = useRef<HTMLDivElement>(null);
  const customerListRef = useRef<HTMLUListElement>(null);

  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");

  // Core repair fields
  const [deviceName, setDeviceName] = useState("");
  const [dbModels, setDbModels] = useState<string[]>([]);
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState(false);
  const [activeModelIndex, setActiveModelIndex] = useState(0);
  const modelBoxRef = useRef<HTMLDivElement>(null);
  const modelListRef = useRef<HTMLUListElement>(null);
  const modelInputRef = useRef<HTMLInputElement>(null);

  const [issue, setIssue] = useState("");
  const [conditionText, setConditionText] = useState("");
  const [price, setPrice] = useState("");

  // Extra fields (collapsed by default)
  const [showExtra, setShowExtra] = useState(false);
  const [devicePassword, setDevicePassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [deviceImei, setDeviceImei] = useState("");
  const [photoCount, setPhotoCount] = useState(0);

  const extraFilledCount =
    (devicePassword.trim() ? 1 : 0) +
    (deviceImei.trim() ? 1 : 0) +
    (photoCount > 0 ? 1 : 0);

  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);

  const createdData = state.success && state.data?.id ? state.data : null;

  const selectedCustomer = useMemo(
    () => allCustomers.find((c) => c.id === selectedCustomerId) ?? null,
    [allCustomers, selectedCustomerId],
  );

  const filteredCustomers = useMemo(() => {
    const term = customerSearch.trim().toLowerCase();
    if (!term) return allCustomers;
    const digits = term.replace(/\D/g, "");
    return allCustomers.filter((c) => {
      if (c.name.toLowerCase().includes(term)) return true;
      if (c.phone.toLowerCase().includes(term)) return true;
      if (digits.length >= 2 && c.phone.replace(/\D/g, "").includes(digits)) return true;
      return false;
    });
  }, [allCustomers, customerSearch]);

  useEffect(() => {
    if (!isDropdownOpen) return;
    customerListRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, isDropdownOpen]);

  // Fetch any newly added device models from repairs table
  useEffect(() => {
    let cancelled = false;
    createClient()
      .from("repairs")
      .select("device_name")
      .then(({ data }) => {
        if (cancelled || !data) return;
        const names = data
          .map((r) => (r.device_name || "").replace(/\s+/g, " ").trim())
          .filter((n) => n.length >= 2);
        setDbModels(names);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allDeviceModels = useMemo(() => {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const m of [...BASE_DEVICE_MODELS, ...dbModels]) {
      const key = m.toLowerCase().replace(/\s+/g, " ").trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(m);
    }
    return result;
  }, [dbModels]);

  const filteredModels = useMemo(() => {
    const term = deviceName.trim().toLowerCase();
    if (!term) return allDeviceModels;
    const words = term.split(/\s+/).filter(Boolean);
    return allDeviceModels.filter((m) => {
      const lower = m.toLowerCase();
      return words.every((w) => lower.includes(w));
    });
  }, [allDeviceModels, deviceName]);

  useEffect(() => {
    if (!isModelDropdownOpen) return;
    modelListRef.current
      ?.querySelector<HTMLElement>(`[data-model-index="${activeModelIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeModelIndex, isModelDropdownOpen]);

  useEffect(() => {
    if (!state.error && !custError) return;
    errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [state.error, custError]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (customerBoxRef.current && !customerBoxRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
      if (modelBoxRef.current && !modelBoxRef.current.contains(e.target as Node)) {
        setIsModelDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (createdData) {
    return (
      <div className="animate-entry flex flex-col items-center justify-center gap-6 p-4 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-success-subtle text-success">
          <IconCheck size={30} />
        </div>

        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink text-balance">
            Ремонт прийнято
          </h2>
          <p className="mt-1 text-xs text-muted">Пристрій узято в роботу</p>
        </div>

        <div className="w-full space-y-2.5 rounded-[var(--radius-lg)] border border-border bg-bg p-4 text-left text-xs">
          <div className="flex justify-between gap-3">
            <span className="text-muted">Клієнт:</span>
            <span className="truncate font-medium text-ink">
              {selectedCustomer?.name || newCustName || "—"}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-muted">Пристрій:</span>
            <span className="max-w-[220px] truncate text-right font-medium text-ink">{deviceName}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-muted">Несправність:</span>
            <span className="max-w-[220px] truncate text-right font-medium text-ink">{createdData.issue}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-muted">Сума ремонту:</span>
            <span className="tabular font-medium text-ink">
              {createdData.price > 0 ? `${createdData.price.toLocaleString("uk-UA")} ₴` : "Після діагностики"}
            </span>
          </div>
          <div className="flex justify-between border-t border-border pt-2 text-sm">
            <span className="font-semibold text-ink">Код відстеження:</span>
            <span className="tabular font-semibold tracking-widest text-accent-ink">
              {createdData.tracking_token}
            </span>
          </div>
        </div>

        <div className="w-full space-y-2.5 pt-2">
          <Button fullWidth onClick={() => setIsPrintModalOpen(true)}>
            Роздрукувати чек з QR-кодом
          </Button>
          {(createdData.public_token || createdData.tracking_token) && (
            <a
              href={`/track/${createdData.public_token || createdData.tracking_token}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-10 w-full items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface px-4 text-xs font-medium text-ink transition-colors hover:bg-bg"
            >
              Відкрити трекінг ремонту →
            </a>
          )}
          <Button fullWidth variant="secondary" onClick={onSuccess}>
            Закрити
          </Button>
        </div>

        <ReceiptPrintModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          type="repair_acceptance"
          data={{
            id: createdData.id,
            customer_name: selectedCustomer?.name || newCustName || "Клієнт",
            customer_phone: selectedCustomer?.phone || newCustPhone || "",
            seller_name: "Адміністратор",
            device_name: deviceName,
            device_imei: deviceImei || null,
            device_condition: conditionText || null,
            tracking_token: createdData.tracking_token,
            public_token: createdData.public_token,
            issue: createdData.issue || "Не вказано",
            price: createdData.price || 0,
          }}
        />
      </div>
    );
  }

  function selectCustomer(c: Customer) {
    setSelectedCustomerId(c.id);
    setIsNewCustomer(false);
    setCustomerSearch("");
    setIsDropdownOpen(false);
    setCustError("");
    setCustNotice("");
  }

  function startNewCustomerWithPrefill(rawQuery?: string) {
    const q = (rawQuery ?? customerSearch).trim();
    setSelectedCustomerId("");
    setIsNewCustomer(true);
    setIsDropdownOpen(false);
    setCustError("");
    setCustNotice("");

    if (q) {
      const digits = q.replace(/\D/g, "");
      if (digits.length >= 5) {
        setNewCustPhone(q);
      } else {
        setNewCustName(q);
      }
    }
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIsDropdownOpen(true);
      setActiveIndex((i) => Math.min(i + 1, filteredCustomers.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (!isDropdownOpen) return;
      e.preventDefault();
      if (activeIndex < filteredCustomers.length) {
        const picked = filteredCustomers[activeIndex];
        if (picked) selectCustomer(picked);
      } else {
        startNewCustomerWithPrefill();
      }
    } else if (e.key === "Escape") {
      setIsDropdownOpen(false);
    }
  }

  async function resolveCustomerId(): Promise<{
    id: string | null;
    error?: string;
    needsReload?: boolean;
  }> {
    if (selectedCustomerId) {
      return { id: selectedCustomerId };
    }

    if (isNewCustomer || newCustName.trim() || newCustPhone.trim()) {
      const name = newCustName.trim();
      const phone = newCustPhone.trim();
      if (!name || !phone) {
        return { id: null, error: "Вкажіть ім'я та телефон нового клієнта" };
      }

      const key = phoneKey(phone);
      const existing = key ? allCustomers.find((c) => phoneKey(c.phone) === key) : undefined;
      if (existing) {
        setSelectedCustomerId(existing.id);
        setIsNewCustomer(false);
        setCustNotice(`Знайдено клієнта за номером: ${existing.name}`);
        return { id: existing.id };
      }

      const fd = new FormData();
      fd.set("name", name);
      fd.set("phone", phone);
      fd.set("email", "");
      try {
        const res = await createCustomer({ success: false, error: "" }, fd);
        if (res.success && res.data) {
          const created = res.data as Customer;
          setCreatedCustomers((prev) => [...prev, created]);
          setSelectedCustomerId(created.id);
          setIsNewCustomer(false);
          return { id: created.id };
        }
        return { id: null, error: res.error || "Не вдалося створити клієнта" };
      } catch (err) {
        if (isStaleDeploymentError(err)) {
          return { id: null, error: STALE_DEPLOYMENT_FORM_MESSAGE, needsReload: true };
        }
        return { id: null, error: parseError(err) };
      }
    }

    // Smart recovery: if the user typed into the search field without clicking an option
    const rawSearch = customerSearch.trim();
    if (rawSearch) {
      const searchPhoneKey = phoneKey(rawSearch);
      const byPhone = searchPhoneKey
        ? allCustomers.find((c) => phoneKey(c.phone) === searchPhoneKey)
        : undefined;
      if (byPhone) {
        setSelectedCustomerId(byPhone.id);
        return { id: byPhone.id };
      }
      if (filteredCustomers.length === 1) {
        setSelectedCustomerId(filteredCustomers[0].id);
        return { id: filteredCustomers[0].id };
      }
      startNewCustomerWithPrefill(rawSearch);
      return {
        id: null,
        error: "Клієнта не знайдено в базі — доповніть ім'я або телефон для створення",
      };
    }

    return { id: null, error: "Оберіть клієнта або додайте нового" };
  }

  async function action(_prevState: typeof initialState, formData: FormData) {
    setCustError("");

    const resolved = await resolveCustomerId();
    if (!resolved.id) {
      return {
        success: false,
        error: resolved.error || "Оберіть клієнта",
        needsReload: resolved.needsReload,
      };
    }

    formData.set("customer_id", resolved.id);
    formData.set("device_name", deviceName.trim());
    formData.set("issue", issue.trim());
    formData.set("device_condition_description", conditionText.trim());
    formData.set("price", price.trim() || "0");
    formData.set("device_imei", deviceImei.trim());
    formData.set("device_password", devicePassword);
    formData.set("inventory_device_id", "");
    formData.set("source", "walk_in");
    formData.set("warranty_months", "3");
    formData.set("issue_nodes", "[]");
    formData.set("issue_diagnostics", "[]");

    const photos = formData
      .getAll("device_condition_photos")
      .filter((f) => f instanceof File && f.size > 0) as File[];
    if (photos.length > 0) {
      const smaller = await downscaleImages(photos);
      const bytes = totalBytes(smaller);
      if (bytes > TOTAL_BUDGET_BYTES) {
        const mb = (bytes / 1024 / 1024).toFixed(1);
        return {
          success: false,
          error: `Фото заважкі (${mb} МБ) — приберіть частину. Ремонт можна зберегти й без них.`,
        };
      }
      formData.delete("device_condition_photos");
      for (const f of smaller) formData.append("device_condition_photos", f);
    }

    try {
      const res = await createRepair(null, formData);
      if (res.success) return { success: true, error: "", data: res.data };
      return { success: false, error: res.error || "Сталася помилка" };
    } catch (err) {
      if (isStaleDeploymentError(err)) {
        return {
          success: false,
          error: STALE_DEPLOYMENT_FORM_MESSAGE,
          needsReload: true,
        };
      }
      return { success: false, error: parseError(err) };
    }
  }

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <div ref={errorRef}>
        <InlineError message={state.error || custError} onClose={() => setCustError("")} />
        {state.needsReload && (
          <div className="-mt-2 mb-3 flex justify-end">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={reloadForLatestDeployment}
            >
              Оновити сторінку
            </Button>
          </div>
        )}
      </div>

      {/* 1. КЛІЄНТ */}
      <div className="flex flex-col gap-2" ref={customerBoxRef}>
        <div className="flex items-center justify-between">
          <FieldLabel htmlFor="repair-customer-search" required>
            Клієнт
          </FieldLabel>
          {!selectedCustomer && (
            <button
              type="button"
              onClick={() => {
                if (isNewCustomer) {
                  setIsNewCustomer(false);
                } else {
                  startNewCustomerWithPrefill();
                }
              }}
              className="btn-press flex cursor-pointer items-center gap-1 text-xs font-medium text-accent-ink transition-colors hover:text-accent"
            >
              {isNewCustomer ? (
                "Вибрати зі списку"
              ) : (
                <>
                  <IconPlus size={13} />
                  Новий клієнт
                </>
              )}
            </button>
          )}
        </div>

        {selectedCustomer ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-border bg-accent-subtle px-3.5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent-ink">
                  <IconCustomer size={16} />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-ink">{selectedCustomer.name}</p>
                  <p className="tabular text-xs text-muted">{selectedCustomer.phone}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomerId("");
                  setCustomerSearch("");
                }}
                aria-label="Змінити клієнта"
                className="btn-press flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-ink"
              >
                <IconClose size={14} />
              </button>
            </div>

            {selectedCustomer.notes && (
              <div className="rounded-[var(--radius-md)] border border-border bg-warning-subtle px-3 py-2 text-xs text-ink">
                <span className="font-semibold">Нотатка: </span>
                {selectedCustomer.notes}
              </div>
            )}
          </div>
        ) : isNewCustomer ? (
          <div className="animate-entry grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label="Ім'я"
              value={newCustName}
              onChange={(e) => setNewCustName(e.target.value)}
              placeholder="Напр. Олександр"
              required
              autoFocus
            />
            <Input
              label="Телефон"
              type="tel"
              value={newCustPhone}
              onChange={(e) => setNewCustPhone(e.target.value)}
              placeholder="+380..."
              required
            />
          </div>
        ) : (
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
              <IconSearch size={15} />
            </span>
            <input
              id="repair-customer-search"
              type="text"
              role="combobox"
              aria-expanded={isDropdownOpen}
              aria-autocomplete="list"
              aria-controls="repair-customer-listbox"
              aria-activedescendant={
                isDropdownOpen ? `repair-cust-opt-${activeIndex}` : undefined
              }
              autoComplete="off"
              value={customerSearch}
              onFocus={() => setIsDropdownOpen(true)}
              onChange={(e) => {
                setCustomerSearch(e.target.value);
                setActiveIndex(0);
                setIsDropdownOpen(true);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Введіть ім'я або телефон клієнта..."
              className={cn(fieldClass, "border-border pl-9")}
            />

            {isDropdownOpen && (
              <div className="animate-entry absolute left-0 right-0 z-[var(--z-dropdown)] mt-1.5 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface p-1.5 shadow-[0_4px_14px_oklch(0%_0_0/0.08)]">
                {filteredCustomers.length > 0 ? (
                  <ul
                    ref={customerListRef}
                    id="repair-customer-listbox"
                    role="listbox"
                    className="max-h-56 space-y-0.5 overflow-y-auto"
                  >
                    {filteredCustomers.map((c, idx) => (
                      <li
                        key={c.id}
                        id={`repair-cust-opt-${idx}`}
                        data-index={idx}
                        role="option"
                        aria-selected={idx === activeIndex}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => selectCustomer(c)}
                        className={cn(
                          "flex cursor-pointer items-center justify-between rounded-[var(--radius-sm)] px-3 py-2 text-xs transition-colors",
                          idx === activeIndex ? "bg-hover text-ink" : "text-ink",
                        )}
                      >
                        <span className="font-medium">{c.name}</span>
                        <span className="tabular text-muted">{c.phone}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p id="repair-customer-listbox" className="px-3 py-2 text-xs text-muted">
                    Клієнта не знайдено
                  </p>
                )}

                <button
                  id={`repair-cust-opt-${filteredCustomers.length}`}
                  type="button"
                  onClick={() => startNewCustomerWithPrefill()}
                  onMouseEnter={() => setActiveIndex(filteredCustomers.length)}
                  className={cn(
                    "mt-1 flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border-t border-border px-3 py-2 text-left text-xs font-medium text-accent-ink transition-colors hover:bg-hover",
                    activeIndex === filteredCustomers.length && "bg-hover",
                  )}
                >
                  <IconPlus size={14} />
                  {customerSearch.trim()
                    ? `Створити «${customerSearch.trim()}»`
                    : "Додати нового клієнта"}
                </button>
              </div>
            )}
          </div>
        )}

        {custNotice && (
          <p className="text-xs text-muted" role="status">
            {custNotice}
          </p>
        )}
      </div>

      {/* 2. МОДЕЛЬ ТА НЕСПРАВНІСТЬ */}
      <div className="flex flex-col gap-2" ref={modelBoxRef}>
        <div className="relative">
          <FieldLabel htmlFor="repair-device-model" required>
            Модель пристрою
          </FieldLabel>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">
              <IconDevice size={15} />
            </span>
            <input
              ref={modelInputRef}
              id="repair-device-model"
              name="device_name"
              type="text"
              required
              role="combobox"
              aria-expanded={isModelDropdownOpen}
              aria-autocomplete="list"
              aria-controls="repair-model-listbox"
              aria-activedescendant={
                isModelDropdownOpen && filteredModels[activeModelIndex]
                  ? `repair-model-opt-${activeModelIndex}`
                  : undefined
              }
              autoComplete="off"
              value={deviceName}
              onFocus={() => setIsModelDropdownOpen(true)}
              onChange={(e) => {
                setDeviceName(e.target.value);
                setActiveModelIndex(0);
                setIsModelDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIsModelDropdownOpen(true);
                  setActiveModelIndex((i) => Math.min(i + 1, Math.max(filteredModels.length - 1, 0)));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActiveModelIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && isModelDropdownOpen && filteredModels[activeModelIndex]) {
                  e.preventDefault();
                  setDeviceName(filteredModels[activeModelIndex]);
                  setIsModelDropdownOpen(false);
                } else if (e.key === "Escape") {
                  setIsModelDropdownOpen(false);
                }
              }}
              placeholder="Оберіть зі списку або введіть модель..."
              className={cn(fieldClass, "border-border pl-9 pr-8")}
            />
            {deviceName ? (
              <button
                type="button"
                onClick={() => {
                  setDeviceName("");
                  setActiveModelIndex(0);
                  setIsModelDropdownOpen(true);
                  modelInputRef.current?.focus();
                }}
                aria-label="Очистити модель"
                className=" absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-full p-1 text-muted transition-colors hover:bg-hover hover:text-ink"
              >
                <IconClose size={13} />
              </button>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => setIsModelDropdownOpen((v) => !v)}
                aria-label="Показати список моделей"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-muted transition-colors hover:text-ink"
              >
                <IconChevronDown
                  size={14}
                  className={cn("transition-transform", isModelDropdownOpen && "rotate-180")}
                />
              </button>
            )}
          </div>

          {isModelDropdownOpen && filteredModels.length > 0 && (
            <div className="animate-entry absolute left-0 right-0 z-[var(--z-dropdown)] mt-1.5 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface p-1.5 shadow-[0_4px_14px_oklch(0%_0_0/0.08)]">
              <ul
                ref={modelListRef}
                id="repair-model-listbox"
                role="listbox"
                className="max-h-56 space-y-0.5 overflow-y-auto"
              >
                {filteredModels.map((model, idx) => {
                  const isSelected = deviceName.trim().toLowerCase() === model.toLowerCase();
                  return (
                    <li
                      key={model}
                      id={`repair-model-opt-${idx}`}
                      data-model-index={idx}
                      role="option"
                      aria-selected={isSelected}
                      onMouseEnter={() => setActiveModelIndex(idx)}
                      onClick={() => {
                        setDeviceName(model);
                        setIsModelDropdownOpen(false);
                      }}
                      className={cn(
                        "flex cursor-pointer items-center justify-between rounded-[var(--radius-sm)] px-3 py-2 text-xs transition-colors",
                        isSelected
                          ? "bg-accent text-on-accent font-medium"
                          : idx === activeModelIndex
                            ? "bg-hover text-ink"
                            : "text-ink",
                      )}
                    >
                      <span>{model}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {DEVICE_BRAND_CHIPS.map((b) => {
            const isActive = deviceName.toLowerCase().startsWith(b.label.toLowerCase());
            return (
              <Chip
                key={b.label}
                active={isActive}
                onClick={() => {
                  if (isActive) {
                    setDeviceName("");
                  } else {
                    setDeviceName(b.query);
                  }
                  setActiveModelIndex(0);
                  setIsModelDropdownOpen(true);
                  modelInputRef.current?.focus();
                }}
              >
                {b.label}
              </Chip>
            );
          })}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <Input
          label="Несправність"
          name="issue"
          required
          autoComplete="off"
          value={issue}
          onChange={(e) => setIssue(e.target.value)}
          placeholder="Що не працює або що потрібно зробити..."
        />
        <div className="flex flex-wrap gap-1.5">
          {QUICK_ISSUES.map((item) => (
            <Chip
              key={item}
              active={hasPhrase(issue, item)}
              onClick={() => setIssue((prev) => togglePhrase(prev, item))}
            >
              {item}
            </Chip>
          ))}
        </div>
      </div>

      {/* 3. СТАН ПРИСТРОЮ */}
      <div className="flex flex-col gap-2">
        <Input
          label="Стан"
          name="device_condition_description"
          autoComplete="off"
          value={conditionText}
          onChange={(e) => setConditionText(e.target.value)}
          placeholder="Подряпини на екрані, без чохла..."
        />
        <div className="flex flex-wrap gap-1.5">
          {QUICK_CONDITIONS.map((cond) => (
            <Chip
              key={cond}
              active={hasPhrase(conditionText, cond)}
              onClick={() => setConditionText((prev) => togglePhrase(prev, cond))}
            >
              {cond}
            </Chip>
          ))}
        </div>
      </div>

      {/* 4. СУМА РЕМОНТУ */}
      <Input
        label="Сума ремонту, ₴"
        name="price"
        type="number"
        inputMode="numeric"
        min={0}
        value={price}
        onChange={(e) => setPrice(e.target.value)}
        placeholder="0 — після діагностики"
      />

      {/* 5. ДОДАТКОВО (СПОЙЛЕР) */}
      <div className="border-t border-border pt-3">
        <button
          type="button"
          onClick={() => setShowExtra((v) => !v)}
          aria-expanded={showExtra}
          className="btn-press flex cursor-pointer items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-ink"
        >
          <IconChevronDown
            size={14}
            className={cn("transition-transform", showExtra && "rotate-180")}
          />
          <span>Додатково (пароль, IMEI, фото)</span>
          {extraFilledCount > 0 && (
            <span className="tabular rounded-full bg-accent-subtle px-1.5 py-0.5 text-[11px] font-semibold text-accent-ink">
              {extraFilledCount}
            </span>
          )}
        </button>

        {showExtra && (
          <div className="animate-entry mt-3.5 flex flex-col gap-3.5">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="device_password">Пароль пристрою</FieldLabel>
                <div className="relative">
                  <input
                    id="device_password"
                    name="device_password"
                    type={showPassword ? "text" : "password"}
                    value={devicePassword}
                    onChange={(e) => setDevicePassword(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Якщо потрібен"
                    className={cn(fieldClass, "border-border pr-10")}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? "Сховати пароль" : "Показати пароль"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 cursor-pointer text-muted transition-colors hover:text-ink"
                  >
                    {showPassword ? <IconEyeOff size={16} /> : <IconEye size={16} />}
                  </button>
                </div>
              </div>

              <Input
                label="IMEI / серійний номер"
                name="device_imei"
                value={deviceImei}
                onChange={(e) => setDeviceImei(e.target.value)}
                placeholder="Необов'язково"
              />
            </div>

            <div>
              <FieldLabel htmlFor="device_condition_photos">Фото стану</FieldLabel>
              <input
                id="device_condition_photos"
                type="file"
                name="device_condition_photos"
                multiple
                accept="image/*"
                onChange={(e) => setPhotoCount(e.target.files?.length ?? 0)}
                className="w-full text-xs text-ink file:mr-3 file:cursor-pointer file:rounded-[var(--radius-sm)] file:border-0 file:bg-accent file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-on-accent"
              />
            </div>
          </div>
        )}
      </div>

      <Button type="submit" size="lg" fullWidth isLoading={pending} className="mt-1">
        Прийняти в ремонт
      </Button>
    </form>
  );
}
