package com.vvcrm.diagnostics.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

enum class TestCategory(val labelUk: String) {
    DISPLAY("Екран та тач"),
    AUDIO("Звук та мікрофон"),
    CAMERA("Камери та спалах"),
    HARDWARE("Кнопки та вібро"),
    SENSORS("Сенсори"),
    CONNECTIVITY("Мережа та GPS")
}

enum class TestStatus(val apiValue: String, val labelUk: String) {
    PENDING("pending", "Не перевірено"),
    PASSED("passed", "Справний"),
    FAILED("failed", "Несправний"),
    SKIPPED("skipped", "Пропущено")
}

enum class ConditionGrade(val apiValue: String, val labelUk: String) {
    PERFECT("perfect", "Ідеал"),
    GOOD("good", "Добрий"),
    FAIR("fair", "Задовільний"),
    POOR("poor", "Слабкий"),
    DAMAGED("damaged", "Пошкоджений")
}

data class DiagnosticTestItem(
    val id: String,
    val name: String,
    val description: String,
    val category: TestCategory,
    val status: TestStatus = TestStatus.PENDING,
    val details: String? = null,
    val durationMs: Long? = null
)

@Serializable
data class SystemInfoSnapshot(
    val brand: String,
    val model: String,
    val rawModelCode: String = "",
    val manufacturer: String,
    val device: String,
    val hardware: String,
    val androidVersion: String,
    val sdkInt: Int,
    val securityPatch: String,
    val cpuAbi: String,
    val cpuCores: Int,
    val ramTotalGb: Double,
    val ramAvailableGb: Double,
    val storageTotalGb: Double,
    val storageFreeGb: Double,
    val batteryLevel: Int,
    val batteryHealth: String,
    val batteryStatus: String,
    val batteryTempC: Double,
    val batteryVoltageMv: Int,
    val batteryTechnology: String,
    val batteryDesignMah: Int? = null,
    val batteryEstimatedFullMah: Int? = null,
    val batteryHealthPct: Int? = null,
    val batteryCycleCount: Int? = null,
    val batteryCurrentMa: Int? = null,
    val batteryAverageCurrentMa: Int? = null,
    val batteryChargeCounterMah: Int? = null,
    val batteryEnergyMwh: Int? = null,
    val batteryPlugged: String = "Battery",
    val batteryNegotiatedWatts: Double? = null,
    val batteryBusVoltageV: Double? = null,
    val batteryCurrentSource: String = "",
    val batteryMaxDesignVoltageMv: Int? = null,
    val batteryEstimateSource: String = "",
    val batteryInternalResistanceMohm: Int? = null,
    val batteryIsSyntheticCounter: Boolean = false,
    val batteryConfidenceGrade: String = "NONE",
    val batteryMeasurementMethod: String = "",
    val batteryDcirNormalizedMohm: Int? = null,
    val batteryDcirPowerGrade: String = "",
    val batteryCalibrationR2: Double? = null,
    val batteryCalibrationDeltaPct: Int? = null,
    val batteryIsDualCell: Boolean = false,
    val batteryWarningFlags: List<String> = emptyList(),
    val isRooted: Boolean,
    val rootIndicators: List<String>,
    val bootloaderStatus: String,
    val usbDebuggingEnabled: Boolean,
    val suggestedRamLabel: String = "",
    val suggestedStorageLabel: String = "",
    val widevineLevel: String = "Невідомо",
    val knoxWarrantyBit: String = "N/A",
    val mdmAdminCount: Int = 0,
    val simSlotCount: Int = 1,
    val hasEsim: Boolean = false,
    val hasNfc: Boolean = false,
    val nfcEnabled: Boolean = false,
    val biometricStatus: String = "Невідомо",
    val cameraCount: Int = 0
)

@Serializable
data class DiagnosticTestResultDto(
    val id: String,
    val name: String,
    val category: String,
    val status: String,
    val details: String? = null,
    val durationMs: Long? = null
)

@Serializable
data class DeviceIntakeDto(
    @SerialName("create_device") val createDevice: Boolean = true,
    @SerialName("update_existing") val updateExisting: Boolean = true,
    @SerialName("cost_price") val costPrice: Double? = null,
    val price: Double? = null,
    @SerialName("condition_grade") val conditionGrade: String? = null,
    val color: String? = null,
    val ram: String? = null,
    val storage: String? = null,
    val cpu: String? = null,
    @SerialName("battery_health_pct") val batteryHealthPct: Int? = null,
    @SerialName("needs_repair") val needsRepair: Boolean? = null,
    @SerialName("condition_description") val conditionDescription: String? = null,
    @SerialName("source_type") val sourceType: String? = null,
    @SerialName("source_id") val sourceId: String? = null,
    @SerialName("payment_method") val paymentMethod: String? = null
)

@Serializable
data class CrmAccountDto(
    val id: String,
    val name: String,
    val type: String,
    val balance: Int = 0
)

@Serializable
data class CrmInventoryDeviceDto(
    val id: String,
    val brand: String? = null,
    val model: String? = null,
    val storage: String? = null,
    val ram: String? = null,
    val color: String? = null,
    val imei: String? = null,
    @SerialName("serial_number") val serialNumber: String? = null,
    val price: Double = 0.0,
    @SerialName("cost_price") val costPrice: Double = 0.0,
    @SerialName("condition_grade") val conditionGrade: String? = null,
    @SerialName("battery_health") val batteryHealth: Int? = null,
    val status: String = "in_stock"
)

@Serializable
data class CrmInventoryResponseDto(
    val devices: List<CrmInventoryDeviceDto> = emptyList(),
    val accounts: List<CrmAccountDto> = emptyList()
)

@Serializable
data class DiagnosticReportPayload(
    @SerialName("repair_id") val repairId: String? = null,
    @SerialName("device_id") val deviceId: String? = null,
    val imei: String? = null,
    @SerialName("serial_number") val serialNumber: String? = null,
    @SerialName("device_brand") val deviceBrand: String,
    @SerialName("device_model") val deviceModel: String,
    @SerialName("android_version") val androidVersion: String,
    @SerialName("sdk_int") val sdkInt: Int,
    @SerialName("battery_level") val batteryLevel: Int? = null,
    @SerialName("battery_health") val batteryHealth: String? = null,
    @SerialName("battery_temp_c") val batteryTempC: Double? = null,
    @SerialName("storage_total_gb") val storageTotalGb: Double? = null,
    @SerialName("storage_free_gb") val storageFreeGb: Double? = null,
    @SerialName("ram_total_gb") val ramTotalGb: Double? = null,
    @SerialName("is_rooted") val isRooted: Boolean = false,
    @SerialName("bootloader_status") val bootloaderStatus: String? = null,
    @SerialName("usb_debugging_enabled") val usbDebuggingEnabled: Boolean = false,
    val results: List<DiagnosticTestResultDto>,
    @SerialName("system_info") val systemInfo: SystemInfoSnapshot,
    @SerialName("tester_name") val testerName: String? = null,
    val notes: String? = null,
    @SerialName("app_version") val appVersion: String = "1.1.0",
    @SerialName("certificate_image_base64") val certificateImageBase64: String? = null,
    val intake: DeviceIntakeDto? = null
)
