package com.vvcrm.diagnostics.client

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class ClientDeviceDto(
    val brand: String = "",
    val model: String = "",
    val color: String? = null,
    val ram: String? = null,
    val storage: String? = null,
    val imei: String? = null,
    @SerialName("serial_number") val serialNumber: String? = null,
)

@Serializable
data class DiagnosticCategoryDto(
    val id: String,
    val name: String,
    val category: String,
    val status: String,
)

@Serializable
data class DiagnosticCertificateDto(
    val id: String,
    @SerialName("checked_at") val checkedAt: String,
    @SerialName("repair_id") val repairId: String? = null,
    @SerialName("overall_status") val overallStatus: String,
    @SerialName("passed_count") val passedCount: Int = 0,
    @SerialName("failed_count") val failedCount: Int = 0,
    @SerialName("skipped_count") val skippedCount: Int = 0,
    val categories: List<DiagnosticCategoryDto> = emptyList(),
)

@Serializable
data class ReplacedModuleDto(
    val name: String,
    val node: String = "other",
    @SerialName("node_label") val nodeLabel: String = "Сервісний вузол",
    @SerialName("origin_type") val originType: String? = null,
    val quantity: Int = 1,
)

@Serializable
data class RepairSummaryDto(
    @SerialName("repair_id") val repairId: String,
    @SerialName("tracking_token") val trackingToken: String? = null,
    @SerialName("public_token") val publicToken: String = "",
    val status: String = "",
    val issue: String = "",
    @SerialName("diagnosis_result") val diagnosisResult: String? = null,
    @SerialName("completed_at") val completedAt: String? = null,
    @SerialName("warranty_months") val warrantyMonths: Int = 3,
    @SerialName("replaced_modules") val replacedModules: List<ReplacedModuleDto> = emptyList(),
)

@Serializable
data class MarketingOfferItemDto(
    val title: String,
    val subtitle: String,
    val tag: String = "",
    val category: String = "",
    val url: String = "https://mobimarket-ua.vercel.app/shop",
)

@Serializable
data class MarketingBlockDto(
    @SerialName("content_version") val contentVersion: Int = 1,
    val headline: String = "",
    val subcopy: String = "",
    @SerialName("promo_code") val promoCode: String = "",
    @SerialName("promo_badge") val promoBadge: String = "",
    @SerialName("promo_terms") val promoTerms: String = "",
    @SerialName("shop_url") val shopUrl: String = "https://mobimarket-ua.vercel.app/shop",
    val items: List<MarketingOfferItemDto> = emptyList(),
)

@Serializable
data class ClientRepairDto(
    val id: String,
    val status: String,
    val issue: String? = null,
    @SerialName("created_at") val createdAt: String,
    @SerialName("updated_at") val updatedAt: String,
)

@Serializable
data class ServiceRequestDto(
    val id: String,
    val status: String,
    @SerialName("issue_category") val issueCategory: String,
    val description: String,
    @SerialName("contact_phone") val contactPhone: String? = null,
    @SerialName("created_at") val createdAt: String,
    @SerialName("updated_at") val updatedAt: String,
)

@Serializable
data class SupportInfoDto(
    @SerialName("telegram_url") val telegramUrl: String = "https://mobimarket-ua.vercel.app/shop/contacts",
    val phone: String = "",
    @SerialName("working_hours") val workingHours: String = "Пн–Сб 10:00–19:00",
)

@Serializable
data class AppVersionStatusDto(
    @SerialName("update_required") val updateRequired: Boolean = false,
    @SerialName("min_supported_version_code") val minSupportedVersionCode: Int = 1,
)

@Serializable
data class ClientPassportPayload(
    @SerialName("passport_id") val passportId: String,
    @SerialName("passport_type") val passportType: String = "sale",
    val status: String,
    @SerialName("revoked_reason") val revokedReason: String? = null,
    @SerialName("warranty_start") val warrantyStart: String,
    @SerialName("warranty_end") val warrantyEnd: String,
    @SerialName("days_total") val daysTotal: Int = 365,
    @SerialName("days_remaining") val daysRemaining: Int = 0,
    @SerialName("warranty_terms") val warrantyTerms: String? = null,
    @SerialName("purchase_price") val purchasePrice: Double? = null,
    @SerialName("activated_at") val activatedAt: String? = null,
    @SerialName("server_time_utc") val serverTimeUtc: String = "",
    @SerialName("customer_name") val customerName: String? = null,
    @SerialName("customer_phone") val customerPhone: String? = null,
    val device: ClientDeviceDto = ClientDeviceDto(),
    @SerialName("diagnostic_certificate") val diagnosticCertificate: DiagnosticCertificateDto? = null,
    @SerialName("repair_summary") val repairSummary: RepairSummaryDto? = null,
    @SerialName("repair_history") val repairHistory: List<RepairSummaryDto> = emptyList(),
    @SerialName("active_repairs") val activeRepairs: List<ClientRepairDto> = emptyList(),
    @SerialName("open_service_request") val openServiceRequest: ServiceRequestDto? = null,
    val marketing: MarketingBlockDto? = null,
    val support: SupportInfoDto = SupportInfoDto(),
    @SerialName("app_version_status") val appVersionStatus: AppVersionStatusDto = AppVersionStatusDto(),
)

@Serializable
data class ActivateResponse(
    @SerialName("session_token") val sessionToken: String,
    val passport: ClientPassportPayload,
)

@Serializable
data class PassportResponse(
    val passport: ClientPassportPayload,
)

@Serializable
data class ServiceRequestResponse(
    val request: ServiceRequestDto,
)

@Serializable
data class ApiErrorResponse(
    val error: String? = null,
)

@Serializable
data class StockDeviceDto(
    val id: String,
    val brand: String? = null,
    val model: String? = null,
    val color: String? = null,
    val ram: String? = null,
    val storage: String? = null,
    val imei: String? = null,
    val price: Double = 0.0,
    @SerialName("warranty_months") val warrantyMonths: Int = 12,
    val status: String = "in_stock",
)

@Serializable
data class RepairCandidateDto(
    val id: String,
    @SerialName("tracking_token") val trackingToken: String? = null,
    @SerialName("device_name") val deviceName: String = "",
    @SerialName("device_imei") val deviceImei: String? = null,
    val issue: String = "",
    val status: String = "received",
    val price: Double = 0.0,
    @SerialName("warranty_months") val warrantyMonths: Int = 3,
)

@Serializable
data class AutoBindResponse(
    val state: String,
    val message: String? = null,
    val device: StockDeviceDto? = null,
    val repair: RepairCandidateDto? = null,
    val repairs: List<RepairCandidateDto> = emptyList(),
    @SerialName("session_token") val sessionToken: String? = null,
    val passport: ClientPassportPayload? = null,
)

@Serializable
data class DeviceStatusResponse(
    val state: String,
    val message: String? = null,
    val device: StockDeviceDto? = null,
    val repair: RepairCandidateDto? = null,
    @SerialName("session_token") val sessionToken: String? = null,
    val passport: ClientPassportPayload? = null,
)

@Serializable
data class AttachRepairResponse(
    val state: String, // "attached" | "multiple_repairs"
    val passport: ClientPassportPayload? = null,
    val repairs: List<RepairCandidateDto> = emptyList(),
)
