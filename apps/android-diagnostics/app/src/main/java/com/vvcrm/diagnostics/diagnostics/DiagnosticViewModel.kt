package com.vvcrm.diagnostics.diagnostics

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vvcrm.diagnostics.BuildConfig
import com.vvcrm.diagnostics.model.ConditionGrade
import com.vvcrm.diagnostics.model.DeviceIntakeDto
import com.vvcrm.diagnostics.model.DiagnosticReportPayload
import com.vvcrm.diagnostics.model.DiagnosticTestItem
import com.vvcrm.diagnostics.model.DiagnosticTestResultDto
import com.vvcrm.diagnostics.model.SystemInfoSnapshot
import com.vvcrm.diagnostics.model.TestCategory
import com.vvcrm.diagnostics.model.TestStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

sealed class SyncState {
    data object Idle : SyncState()
    data object Loading : SyncState()
    data class Success(val message: String) : SyncState()
    data class Error(val message: String) : SyncState()
}

class DiagnosticViewModel(application: Application) : AndroidViewModel(application) {

    private val prefs = application.getSharedPreferences("vv_diagnostics_prefs", Context.MODE_PRIVATE)
    private val json = Json {
        prettyPrint = true
        ignoreUnknownKeys = true
        encodeDefaults = true
    }

    private val _systemInfo = MutableStateFlow(SystemInfoCollector.placeholder())
    val systemInfo: StateFlow<SystemInfoSnapshot> = _systemInfo.asStateFlow()

    private val _tests = MutableStateFlow(loadInitialTests())
    val tests: StateFlow<List<DiagnosticTestItem>> = _tests.asStateFlow()

    // Device Intake (for sale) fields
    private val _createDevice = MutableStateFlow(true)
    val createDevice: StateFlow<Boolean> = _createDevice.asStateFlow()

    private val _costPrice = MutableStateFlow(prefs.getString("cost_price", "") ?: "")
    val costPrice: StateFlow<String> = _costPrice.asStateFlow()

    private val _salePrice = MutableStateFlow(prefs.getString("sale_price", "") ?: "")
    val salePrice: StateFlow<String> = _salePrice.asStateFlow()

    private val _conditionGrade = MutableStateFlow(ConditionGrade.GOOD)
    val conditionGrade: StateFlow<ConditionGrade> = _conditionGrade.asStateFlow()

    private val _color = MutableStateFlow(prefs.getString("device_color", "") ?: "")
    val color: StateFlow<String> = _color.asStateFlow()

    private val _ramLabel = MutableStateFlow("")
    val ramLabel: StateFlow<String> = _ramLabel.asStateFlow()

    private val _storageLabel = MutableStateFlow("")
    val storageLabel: StateFlow<String> = _storageLabel.asStateFlow()

    private val _batteryHealthPct = MutableStateFlow("100")
    val batteryHealthPct: StateFlow<String> = _batteryHealthPct.asStateFlow()

    // Optional linking fields
    private val _repairId = MutableStateFlow(prefs.getString("repair_id", "") ?: "")
    val repairId: StateFlow<String> = _repairId.asStateFlow()

    private val _deviceId = MutableStateFlow(prefs.getString("device_id", "") ?: "")
    val deviceId: StateFlow<String> = _deviceId.asStateFlow()

    private val _imei = MutableStateFlow(prefs.getString("imei", "") ?: "")
    val imei: StateFlow<String> = _imei.asStateFlow()

    private val _testerName = MutableStateFlow(prefs.getString("tester_name", "") ?: "")
    val testerName: StateFlow<String> = _testerName.asStateFlow()

    private val _notes = MutableStateFlow(prefs.getString("notes", "") ?: "")
    val notes: StateFlow<String> = _notes.asStateFlow()

    private val _serverUrl = MutableStateFlow(
        prefs.getString("server_url", null)?.ifBlank { null } ?: BuildConfig.DEFAULT_CRM_URL
    )
    val serverUrl: StateFlow<String> = _serverUrl.asStateFlow()

    private val _apiKey = MutableStateFlow(
        prefs.getString("api_key", null)?.ifBlank { null } ?: BuildConfig.DEFAULT_API_KEY
    )
    val apiKey: StateFlow<String> = _apiKey.asStateFlow()

    private val _syncState = MutableStateFlow<SyncState>(SyncState.Idle)
    val syncState: StateFlow<SyncState> = _syncState.asStateFlow()

    init {
        refreshSystemInfo()
    }

    fun refreshSystemInfo() {
        viewModelScope.launch {
            val collected = withContext(Dispatchers.IO) {
                SystemInfoCollector.collect(getApplication())
            }
            _systemInfo.value = collected
            if (_ramLabel.value.isBlank() && collected.suggestedRamLabel.isNotBlank()) {
                _ramLabel.value = collected.suggestedRamLabel
            }
            if (_storageLabel.value.isBlank() && collected.suggestedStorageLabel.isNotBlank()) {
                _storageLabel.value = collected.suggestedStorageLabel
            }
            if (collected.batteryHealthPct != null && _batteryHealthPct.value == "100") {
                _batteryHealthPct.value = collected.batteryHealthPct.toString()
            }
            if (_imei.value.isBlank()) {
                SystemInfoCollector.tryReadImei(getApplication())?.let { detected ->
                    updateImei(detected)
                }
            }
        }
    }

    fun markTest(id: String, status: TestStatus, details: String? = null, durationMs: Long? = null) {
        val updated = _tests.value.map { item ->
            if (item.id == id) {
                item.copy(status = status, details = details ?: item.details, durationMs = durationMs ?: item.durationMs)
            } else {
                item
            }
        }
        _tests.value = updated
        saveTests(updated)
    }

    fun resetAllTests() {
        val reset = defaultTests()
        _tests.value = reset
        saveTests(reset)
        _syncState.value = SyncState.Idle
    }

    fun updateCreateDevice(value: Boolean) { _createDevice.value = value }
    fun updateCostPrice(value: String) {
        _costPrice.value = value
        prefs.edit().putString("cost_price", value).apply()
    }
    fun updateSalePrice(value: String) {
        _salePrice.value = value
        prefs.edit().putString("sale_price", value).apply()
    }
    fun updateConditionGrade(value: ConditionGrade) { _conditionGrade.value = value }
    fun updateColor(value: String) {
        _color.value = value
        prefs.edit().putString("device_color", value).apply()
    }
    fun updateRamLabel(value: String) { _ramLabel.value = value }
    fun updateStorageLabel(value: String) { _storageLabel.value = value }
    fun updateBatteryHealthPct(value: String) { _batteryHealthPct.value = value }

    fun updateRepairId(value: String) {
        _repairId.value = value
        prefs.edit().putString("repair_id", value).apply()
    }

    fun updateDeviceId(value: String) {
        _deviceId.value = value
        prefs.edit().putString("device_id", value).apply()
    }

    fun updateImei(value: String) {
        _imei.value = value
        prefs.edit().putString("imei", value).apply()
    }

    fun updateTesterName(value: String) {
        _testerName.value = value
        prefs.edit().putString("tester_name", value).apply()
    }

    fun updateNotes(value: String) {
        _notes.value = value
        prefs.edit().putString("notes", value).apply()
    }

    fun updateServerUrl(value: String) {
        _serverUrl.value = value
        prefs.edit().putString("server_url", value).apply()
    }

    fun updateApiKey(value: String) {
        _apiKey.value = value
        prefs.edit().putString("api_key", value).apply()
    }

    fun applyScannedQr(raw: String) {
        val trimmed = raw.trim()
        when {
            trimmed.startsWith("repair:", ignoreCase = true) -> updateRepairId(trimmed.substringAfter(":"))
            trimmed.startsWith("device:", ignoreCase = true) -> updateDeviceId(trimmed.substringAfter(":"))
            trimmed.contains("repair_id=") -> updateRepairId(trimmed.substringAfter("repair_id=").substringBefore("&"))
            trimmed.contains("device_id=") -> updateDeviceId(trimmed.substringAfter("device_id=").substringBefore("&"))
            trimmed.length in 14..17 && trimmed.all { it.isDigit() } -> updateImei(trimmed)
            else -> updateImei(trimmed)
        }
    }

    fun buildPayload(): DiagnosticReportPayload {
        val sys = _systemInfo.value
        val failedCount = _tests.value.count { it.status == TestStatus.FAILED }
        val intakeDto = if (_createDevice.value) {
            DeviceIntakeDto(
                createDevice = true,
                costPrice = _costPrice.value.replace(",", ".").toDoubleOrNull(),
                price = _salePrice.value.replace(",", ".").toDoubleOrNull(),
                conditionGrade = _conditionGrade.value.apiValue,
                color = _color.value.trim().ifBlank { null },
                ram = _ramLabel.value.trim().ifBlank { null },
                storage = _storageLabel.value.trim().ifBlank { null },
                cpu = sys.hardware.ifBlank { sys.cpuAbi },
                batteryHealthPct = _batteryHealthPct.value.toIntOrNull(),
                needsRepair = failedCount > 0
            )
        } else null

        return DiagnosticReportPayload(
            repairId = _repairId.value.trim().ifBlank { null },
            deviceId = _deviceId.value.trim().ifBlank { null },
            imei = _imei.value.trim().ifBlank { null },
            deviceBrand = sys.brand,
            deviceModel = sys.model,
            androidVersion = sys.androidVersion,
            sdkInt = sys.sdkInt,
            batteryLevel = sys.batteryLevel.takeIf { it >= 0 },
            batteryHealth = sys.batteryHealth,
            batteryTempC = sys.batteryTempC,
            storageTotalGb = sys.storageTotalGb,
            storageFreeGb = sys.storageFreeGb,
            ramTotalGb = sys.ramTotalGb,
            isRooted = sys.isRooted,
            bootloaderStatus = sys.bootloaderStatus,
            usbDebuggingEnabled = sys.usbDebuggingEnabled,
            results = _tests.value.map {
                DiagnosticTestResultDto(
                    id = it.id,
                    name = it.name,
                    category = it.category.name,
                    status = it.status.apiValue,
                    details = it.details,
                    durationMs = it.durationMs
                )
            },
            systemInfo = sys,
            testerName = _testerName.value.trim().ifBlank { null },
            notes = _notes.value.trim().ifBlank { null },
            appVersion = BuildConfig.VERSION_NAME,
            intake = intakeDto
        )
    }

    fun buildReportJson(): String = json.encodeToString(buildPayload())

    fun buildPlainTextSummary(): String {
        val sys = _systemInfo.value
        val passed = _tests.value.count { it.status == TestStatus.PASSED }
        val failed = _tests.value.count { it.status == TestStatus.FAILED }
        val skipped = _tests.value.count { it.status == TestStatus.SKIPPED || it.status == TestStatus.PENDING }
        return buildString {
            appendLine("=== VV CRM Приймання та діагностика ===")
            appendLine("Пристрій: ${sys.brand} ${sys.model} (Android ${sys.androidVersion})")
            appendLine("Конфігурація: ${_ramLabel.value} / ${_storageLabel.value} | Стан: ${_conditionGrade.value.labelUk}")
            if (_salePrice.value.isNotBlank()) appendLine("Ціна продажу: ${_salePrice.value} ₴ | Закупівля: ${_costPrice.value} ₴")
            appendLine("Батарея: ${sys.batteryLevel}% | ${sys.batteryHealth} | ${sys.batteryTempC}°C")
            appendLine("Root: ${if (sys.isRooted) "ТАК" else "НІ"} | Bootloader: ${sys.bootloaderStatus}")
            if (_imei.value.isNotBlank()) appendLine("IMEI: ${_imei.value}")
            appendLine("Підсумок: Справні $passed | Несправні $failed | Пропущено $skipped")
            appendLine("--- Деталі тестів ---")
            _tests.value.forEach { t ->
                val mark = when (t.status) {
                    TestStatus.PASSED -> "[OK]"
                    TestStatus.FAILED -> "[FAIL]"
                    TestStatus.SKIPPED -> "[SKIP]"
                    TestStatus.PENDING -> "[...]"
                }
                appendLine("$mark ${t.name}${t.details?.let { " — $it" } ?: ""}")
            }
        }
    }

    fun submitToCrm() {
        val base = _serverUrl.value.trim().trimEnd('/')
        if (base.isBlank()) {
            _syncState.value = SyncState.Error("Вкажіть URL сервера VV CRM")
            return
        }
        val key = _apiKey.value.trim()
        if (key.isBlank()) {
            _syncState.value = SyncState.Error("Вкажіть API ключ (DIAGNOSTICS_API_KEY)")
            return
        }
        if (_createDevice.value && _salePrice.value.replace(",", ".").toDoubleOrNull() == null) {
            _syncState.value = SyncState.Error("Вкажіть ціну продажу для приймання на склад")
            return
        }

        _syncState.value = SyncState.Loading
        viewModelScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val url = URL("$base/api/diagnostics")
                    val conn = (url.openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 15000
                        readTimeout = 15000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                        setRequestProperty("x-diagnostics-key", key)
                    }
                    val body = buildReportJson()
                    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                        writer.write(body)
                        writer.flush()
                    }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val responseText = stream?.bufferedReader()?.readText().orEmpty()
                    conn.disconnect()
                    if (code !in 200..299) {
                        throw IllegalStateException("HTTP $code: $responseText")
                    }
                    responseText
                }
            }
            _syncState.value = result.fold(
                onSuccess = {
                    if (_createDevice.value) {
                        SyncState.Success("Пристрій прийнято на склад VV CRM разом зі звітом!")
                    } else {
                        SyncState.Success("Звіт успішно збережено в VV CRM!")
                    }
                },
                onFailure = { SyncState.Error(it.message ?: "Помилка з'єднання") }
            )
        }
    }

    private fun saveTests(list: List<DiagnosticTestItem>) {
        val encoded = list.joinToString(";;") { "${it.id}|${it.status.name}|${it.details.orEmpty().replace("|", " ")}" }
        prefs.edit().putString("saved_tests", encoded).apply()
    }

    private fun loadInitialTests(): List<DiagnosticTestItem> {
        val base = defaultTests()
        val saved = prefs.getString("saved_tests", null) ?: return base
        val map = saved.split(";;").mapNotNull { entry ->
            val parts = entry.split("|")
            if (parts.size >= 2) {
                val status = runCatching { TestStatus.valueOf(parts[1]) }.getOrDefault(TestStatus.PENDING)
                val details = parts.getOrNull(2)?.ifBlank { null }
                parts[0] to (status to details)
            } else null
        }.toMap()

        return base.map { item ->
            val savedEntry = map[item.id]
            if (savedEntry != null) item.copy(status = savedEntry.first, details = savedEntry.second) else item
        }
    }

    private fun defaultTests(): List<DiagnosticTestItem> = listOf(
        DiagnosticTestItem("display_pixels", "Екран та биті пікселі", "RGB, білий, чорний та градієнти на весь екран", TestCategory.DISPLAY),
        DiagnosticTestItem("display_touch", "Тачскрін та мультитач", "Сітка дотику по всій площі екрана", TestCategory.DISPLAY),
        DiagnosticTestItem("audio_speaker", "Динаміки (верхній та нижній)", "Генерація тестового тону", TestCategory.AUDIO),
        DiagnosticTestItem("audio_mic", "Мікрофон", "Рівень сигналу та запис голосу", TestCategory.AUDIO),
        DiagnosticTestItem("camera_back", "Усі модулі основної камери", "Перевірка 0.5x / 1x / 3x об'єктивів та спалаху", TestCategory.CAMERA),
        DiagnosticTestItem("camera_front", "Фронтальна камера", "Прев'ю селфі-камери", TestCategory.CAMERA),
        DiagnosticTestItem("hw_charging", "Зарядний порт (USB-C / PD)", "Перевірка кабелю, струму mA та потужності W", TestCategory.HARDWARE),
        DiagnosticTestItem("hw_biometrics", "Біометрія (відбиток / обличчя)", "Тест апаратного сканера безпеки", TestCategory.HARDWARE),
        DiagnosticTestItem("hw_vibration", "Вібромотор", "Тест серії вібрацій", TestCategory.HARDWARE),
        DiagnosticTestItem("hw_buttons", "Фізичні кнопки", "Гучність +, Гучність -", TestCategory.HARDWARE),
        DiagnosticTestItem("hw_cpu_stress", "Процесор та стабільність", "Стрес-тест усіх ядер CPU та контроль температури", TestCategory.HARDWARE),
        DiagnosticTestItem("sensors_motion", "Датчики руху та світла", "Акселерометр, гіроскоп, наближення, освітлення", TestCategory.SENSORS),
        DiagnosticTestItem("conn_network", "Зв'язок: Wi-Fi, BT, SIM, GPS", "Перемикачі та детальна діагностика мереж", TestCategory.CONNECTIVITY)
    )
}
