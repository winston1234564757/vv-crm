import type { MarketingBlock, ReplacedModuleInfo } from "@/lib/repair-modules";

export interface CareDeviceDto {
  brand: string;
  model: string;
  color: string | null;
  ram: string | null;
  storage: string | null;
  imei: string | null;
  serial_number: string | null;
}

export interface CareDiagnosticCategory {
  id: string;
  name: string;
  category: string;
  status: string;
}

export interface CareDiagnosticCertificate {
  id: string;
  repair_id: string | null;
  checked_at: string;
  overall_status: string;
  passed_count: number;
  failed_count: number;
  skipped_count: number;
  categories: CareDiagnosticCategory[];
}

export interface CareRepairSummary {
  repair_id: string;
  tracking_token: string | null;
  public_token: string;
  status: string;
  issue: string;
  diagnosis_result: string | null;
  completed_at: string | null;
  warranty_months: number;
  replaced_modules: ReplacedModuleInfo[];
}

export interface CareActiveRepair {
  id: string;
  status: string;
  issue: string | null;
  created_at: string;
  updated_at: string;
}

export interface CareServiceRequest {
  id: string;
  status: string;
  issue_category: string;
  description: string;
  contact_phone: string | null;
  created_at: string;
  updated_at: string;
}

export interface CareSupportInfo {
  telegram_url: string;
  phone: string;
  working_hours: string;
}

export interface CarePassportPayload {
  passport_id: string;
  passport_type: "sale" | "repair";
  status: "active" | "revoked" | "expired";
  revoked_reason: string | null;
  warranty_start: string;
  warranty_end: string;
  days_total: number;
  days_remaining: number;
  warranty_terms: string | null;
  purchase_price: number | null;
  activated_at: string | null;
  server_time_utc: string;
  customer_name: string | null;
  customer_phone: string | null;
  device: CareDeviceDto;
  diagnostic_certificate: CareDiagnosticCertificate | null;
  repair_summary: CareRepairSummary | null;
  repair_history: CareRepairSummary[];
  active_repairs: CareActiveRepair[];
  open_service_request: CareServiceRequest | null;
  marketing: MarketingBlock;
  support: CareSupportInfo;
}

export interface CareStockDevice {
  id: string;
  brand: string | null;
  model: string | null;
  color: string | null;
  ram: string | null;
  storage: string | null;
  imei: string | null;
  price: number;
  warranty_months: number;
  status: string;
}
