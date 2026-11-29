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
    @SerialName("overall_status") val overallStatus: String,
    @SerialName("passed_count") val passedCount: Int = 0,
    @SerialName("failed_count") val failedCount: Int = 0,
    @SerialName("skipped_count") val skippedCount: Int = 0,
    val categories: List<DiagnosticCategoryDto> = emptyList(),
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
    @SerialName("telegram_url") val telegramUrl: String = "https://t.me/mobimarket_ua",
    val phone: String = "+380930000000",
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
    @SerialName("active_repairs") val activeRepairs: List<ClientRepairDto> = emptyList(),
    @SerialName("open_service_request") val openServiceRequest: ServiceRequestDto? = null,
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
data class AutoBindResponse(
    val state: String, // "in_stock" | "multiple" | "not_found"
    val device: StockDeviceDto? = null,
    val devices: List<StockDeviceDto> = emptyList(),
)

@Serializable
data class DeviceStatusResponse(
    val state: String, // "in_stock" | "sold" | "unbound" | "other"
    val device: StockDeviceDto? = null,
    @SerialName("session_token") val sessionToken: String? = null,
    val passport: ClientPassportPayload? = null,
)
