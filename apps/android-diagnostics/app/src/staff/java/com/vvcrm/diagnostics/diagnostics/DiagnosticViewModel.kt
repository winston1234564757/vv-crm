package com.vvcrm.diagnostics.diagnostics

import android.app.Application
import android.content.Context
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vvcrm.diagnostics.BuildConfig
import com.vvcrm.diagnostics.model.ConditionGrade
import com.vvcrm.diagnostics.model.CrmAccountDto
import com.vvcrm.diagnostics.model.CrmInventoryDeviceDto
import com.vvcrm.diagnostics.model.CrmInventoryResponseDto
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
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerialName
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import kotlinx.serialization.json.Json
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import kotlin.math.roundToInt

sealed class SyncState {
    data object Idle : SyncState()
    data object Loading : SyncState()
    data class Success(val message: String) : SyncState()
    data class Error(val message: String) : SyncState()
}

@Serializable
private data class DiagSession(
    @SerialName("access_token") val accessToken: String,
    val role: String,
) {
    val canManageStock: Boolean get() = role == "owner" || role == "manager"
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
    private val _createDevice = MutableStateFlow(false)
    val createDevice: StateFlow<Boolean> = _createDevice.asStateFlow()

    private val _costPrice = MutableStateFlow(prefs.getString("cost_price", "") ?: "")
    val costPrice: StateFlow<String> = _costPrice.asStateFlow()

    private val _salePrice = MutableStateFlow(prefs.getString("sale_price", "") ?: "")
    val salePrice: StateFlow<String> = _salePrice.asStateFlow()

    private val _conditionGrade = MutableStateFlow(ConditionGrade.GOOD)
    val conditionGrade: StateFlow<ConditionGrade> = _conditionGrade.asStateFlow()

    private val _color = MutableStateFlow(prefs.getString("device_color", "") ?: "")
    val color: StateFlow<String> = _color.asStateFlow()

    private val _marketingModel = MutableStateFlow("")
    val marketingModel: StateFlow<String> = _marketingModel.asStateFlow()

    private val _ramLabel = MutableStateFlow("")
    val ramLabel: StateFlow<String> = _ramLabel.asStateFlow()

    private val _storageLabel = MutableStateFlow("")
    val storageLabel: StateFlow<String> = _storageLabel.asStateFlow()

    private val _batteryHealthPct = MutableStateFlow("")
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

    private var session: DiagSession? = null
    private val _signedIn = MutableStateFlow(false)
    val signedIn: StateFlow<Boolean> = _signedIn.asStateFlow()
    private val _canManageStock = MutableStateFlow(false)
    val canManageStock: StateFlow<Boolean> = _canManageStock.asStateFlow()

    private val _syncState = MutableStateFlow<SyncState>(SyncState.Idle)
    val syncState: StateFlow<SyncState> = _syncState.asStateFlow()

    private val _inventoryDevices = MutableStateFlow<List<CrmInventoryDeviceDto>>(emptyList())
    val inventoryDevices: StateFlow<List<CrmInventoryDeviceDto>> = _inventoryDevices.asStateFlow()

    private val _inventoryAccounts = MutableStateFlow<List<CrmAccountDto>>(emptyList())
    val inventoryAccounts: StateFlow<List<CrmAccountDto>> = _inventoryAccounts.asStateFlow()

    private val _selectedAccountId = MutableStateFlow<String?>(null)
    val selectedAccountId: StateFlow<String?> = _selectedAccountId.asStateFlow()

    private val _isInventoryLoading = MutableStateFlow(false)
    val isInventoryLoading: StateFlow<Boolean> = _isInventoryLoading.asStateFlow()

    init {
        prefs.edit().remove("api_key").remove("server_url").apply()
        refreshSystemInfo()
        fetchInventoryDevices()
    }

    fun refreshSystemInfo() {
        viewModelScope.launch {
            val collected = withContext(Dispatchers.IO) {
                SystemInfoCollector.collect(getApplication())
            }
            _systemInfo.value = collected
            if (_marketingModel.value.isBlank() && collected.model.isNotBlank()) {
                _marketingModel.value = collected.model
            }
            if (_ramLabel.value.isBlank() && collected.suggestedRamLabel.isNotBlank()) {
                _ramLabel.value = collected.suggestedRamLabel
            }
            if (_storageLabel.value.isBlank() && collected.suggestedStorageLabel.isNotBlank()) {
                _storageLabel.value = collected.suggestedStorageLabel
            }
            if (collected.batteryHealthPct != null && _batteryHealthPct.value.isBlank()) {
                _batteryHealthPct.value = collected.batteryHealthPct.toString()
            }
            if (_imei.value.isBlank()) {
                SystemInfoCollector.tryReadImei(getApplication())?.let { detected ->
                    updateImei(detected)
                }
            }
            tryAutoMatchInventoryDevice()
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
    fun updateSelectedAccountId(id: String) { _selectedAccountId.value = id }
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
    fun updateMarketingModel(value: String) { _marketingModel.value = value }
    fun updateRamLabel(value: String) { _ramLabel.value = value }
    fun updateStorageLabel(value: String) { _storageLabel.value = value }
    fun updateBatteryHealthPct(value: String) {
        _batteryHealthPct.value = value
        val parsed = value.toIntOrNull()
        if (parsed != null) {
            _systemInfo.value = _systemInfo.value.copy(batteryHealthPct = parsed)
        }
    }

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
        val clean = value.trim()
        if (clean.length >= 8 && _deviceId.value.isBlank()) {
            val matched = _inventoryDevices.value.firstOrNull {
                it.imei?.trim().equals(clean, ignoreCase = true) ||
                    it.serialNumber?.trim().equals(clean, ignoreCase = true)
            }
            if (matched != null) {
                selectExistingDevice(matched)
            }
        }
    }

    fun selectExistingDevice(device: CrmInventoryDeviceDto?) {
        if (device == null) {
            updateDeviceId("")
            _marketingModel.value = _systemInfo.value.model
            return
        }
        updateDeviceId(device.id)
        if (!device.model.isNullOrBlank()) {
            _marketingModel.value = device.model.trim()
        }
        if (device.price > 0) {
            updateSalePrice(device.price.roundToInt().toString())
        }
        if (device.costPrice > 0) {
            updateCostPrice(device.costPrice.roundToInt().toString())
        }
        if (!device.color.isNullOrBlank()) {
            updateColor(device.color)
        }
        if (!device.imei.isNullOrBlank() && _imei.value.isBlank()) {
            _imei.value = device.imei
            prefs.edit().putString("imei", device.imei).apply()
        }
        ConditionGrade.entries.firstOrNull { it.apiValue == device.conditionGrade }?.let {
            _conditionGrade.value = it
        }
    }

    private fun normalizeModelComparison(s: String?): String =
        s.orEmpty().lowercase().replace(Regex("[^a-z0-9+]"), "")

    private fun tryAutoMatchInventoryDevice() {
        if (_deviceId.value.isNotBlank()) return
        val list = _inventoryDevices.value
        if (list.isEmpty()) return

        val currentImei = _imei.value.trim()
        if (currentImei.isNotBlank()) {
            list.firstOrNull { it.imei?.trim().equals(currentImei, ignoreCase = true) }?.let {
                selectExistingDevice(it)
                return
            }
        }

        val sys = _systemInfo.value
        val targetBrand = sys.brand.trim().lowercase()
        val targetModelNorm = normalizeModelComparison(_marketingModel.value.ifBlank { sys.model })
        if (targetBrand.isBlank() || targetModelNorm.length < 2) return

        val matches = list.filter { item ->
            val itemBrand = item.brand.orEmpty().trim().lowercase()
            val itemModelNorm = normalizeModelComparison(item.model)
            itemBrand == targetBrand &&
                (itemModelNorm == targetModelNorm ||
                    (itemModelNorm.length >= 4 && targetModelNorm.length >= 4 &&
                        (itemModelNorm.contains(targetModelNorm) || targetModelNorm.contains(itemModelNorm))))
        }
        if (matches.size == 1) {
            selectExistingDevice(matches.first())
        }
    }

    fun fetchInventoryDevices() {
        val base = BuildConfig.DEFAULT_CRM_URL.trimEnd('/')
        val activeSession = session ?: return

        _isInventoryLoading.value = true
        viewModelScope.launch {
            val loaded = withContext(Dispatchers.IO) {
                runCatching {
                    val url = URL("$base/api/diagnostics?mode=inventory")
                    val conn = (url.openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        connectTimeout = 10000
                        readTimeout = 10000
                        instanceFollowRedirects = false
                        setRequestProperty("Authorization", "Bearer ${activeSession.accessToken}")
                    }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val responseText = stream?.bufferedReader()?.readText().orEmpty()
                    conn.disconnect()
                    if (code !in 200..299) {
                        if (code == 401 || code == 403) throw SecurityException()
                        throw IllegalStateException("HTTP $code")
                    }
                    json.decodeFromString<CrmInventoryResponseDto>(responseText)
                }
            }
            if (session !== activeSession) {
                _isInventoryLoading.value = false
                return@launch
            }
            if (loaded.exceptionOrNull() is SecurityException) {
                signOut()
                _syncState.value = SyncState.Error("Сесія закінчилася. Увійдіть у CRM знову.")
            }
            val inventory = loaded.getOrNull()
            if (inventory != null) {
                _inventoryDevices.value = inventory.devices
                val spendable = inventory.accounts.filter { it.type == "repairs" || it.type == "cashless" }
                    .ifEmpty { inventory.accounts }
                _inventoryAccounts.value = spendable
                if (_selectedAccountId.value == null && spendable.isNotEmpty()) {
                    _selectedAccountId.value = (spendable.firstOrNull { it.type == "repairs" } ?: spendable.first()).id
                }
            }
            _isInventoryLoading.value = false
            tryAutoMatchInventoryDevice()
        }
    }

    fun updateTesterName(value: String) {
        _testerName.value = value
        prefs.edit().putString("tester_name", value).apply()
    }

    fun updateNotes(value: String) {
        _notes.value = value
        prefs.edit().putString("notes", value).apply()
    }

    fun signIn(email: String, password: String) {
        if (_syncState.value is SyncState.Loading) return
        _syncState.value = SyncState.Loading
        viewModelScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val url = URL("${BuildConfig.DEFAULT_CRM_URL.trimEnd('/')}/api/diagnostics/session")
                    require(url.protocol == "https") { "Для входу в CRM потрібен HTTPS." }
                    val conn = (url.openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 10000
                        readTimeout = 10000
                        instanceFollowRedirects = false
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                    }
                    try {
                        val payload = buildJsonObject {
                            put("email", email.trim())
                            put("password", password)
                        }
                        conn.outputStream.bufferedWriter(Charsets.UTF_8).use { it.write(payload.toString()) }
                        val code = conn.responseCode
                        if (code !in 200..299) {
                            val message = when (code) {
                                401 -> "Перевірте пошту й пароль."
                                403 -> "Обліковий запис не має доступу до MobiMarket Diag."
                                429 -> "Забагато спроб. Спробуйте за хвилину."
                                else -> "Не вдалося увійти в CRM."
                            }
                            error(message)
                        }
                        val response = conn.inputStream.bufferedReader().use { it.readText() }
                        json.decodeFromString<DiagSession>(response)
                    } finally {
                        conn.disconnect()
                    }
                }
            }
            result.onSuccess {
                session = it
                _canManageStock.value = it.canManageStock
                _createDevice.value = it.canManageStock
                _signedIn.value = true
                _syncState.value = SyncState.Idle
                fetchInventoryDevices()
            }.onFailure {
                _syncState.value = SyncState.Error(it.message ?: "Не вдалося увійти в CRM.")
            }
        }
    }

    fun signOut() {
        session = null
        _signedIn.value = false
        _canManageStock.value = false
        _createDevice.value = false
        _inventoryDevices.value = emptyList()
        _inventoryAccounts.value = emptyList()
        _selectedAccountId.value = null
        _syncState.value = SyncState.Idle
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

    fun buildPayload(includeCertificate: Boolean = false): DiagnosticReportPayload {
        val rawSys = _systemInfo.value
        val effectiveModelName = _marketingModel.value.trim().ifBlank { rawSys.model }
        val sys = rawSys.copy(model = effectiveModelName)
        val failedCount = _tests.value.count { it.status == TestStatus.FAILED }
        val resolvedBatPct = _batteryHealthPct.value.toIntOrNull() ?: sys.batteryHealthPct
        val hasLinkedDevice = _deviceId.value.trim().isNotBlank()
        val selectedAcct = _inventoryAccounts.value.firstOrNull { it.id == _selectedAccountId.value }
        val intakeDto = if (_createDevice.value || hasLinkedDevice) {
            DeviceIntakeDto(
                createDevice = _createDevice.value && !hasLinkedDevice,
                updateExisting = true,
                costPrice = _costPrice.value.takeIf { _canManageStock.value }.orEmpty().replace(",", ".").toDoubleOrNull(),
                price = _salePrice.value.takeIf { _canManageStock.value }.orEmpty().replace(",", ".").toDoubleOrNull(),
                conditionGrade = _conditionGrade.value.apiValue,
                color = _color.value.trim().ifBlank { null },
                ram = _ramLabel.value.trim().ifBlank { null },
                storage = _storageLabel.value.trim().ifBlank { null },
                cpu = sys.hardware.ifBlank { sys.cpuAbi },
                batteryHealthPct = resolvedBatPct,
                needsRepair = failedCount > 0,
                sourceType = if (selectedAcct != null) "cash_register" else null,
                sourceId = selectedAcct?.id.takeIf { _canManageStock.value },
                paymentMethod = if (selectedAcct?.type == "cashless") "cashless" else "cash"
            )
        } else null

        val certBase64 = if (includeCertificate) {
            CertificateGenerator.generateCertificateBase64(
                systemInfo = sys,
                tests = _tests.value,
                ramLabel = _ramLabel.value,
                storageLabel = _storageLabel.value,
                batteryHealthPct = (resolvedBatPct?.toString() ?: _batteryHealthPct.value),
                imei = _imei.value,
                salePrice = _salePrice.value
            )
        } else null

        return DiagnosticReportPayload(
            repairId = _repairId.value.trim().ifBlank { null },
            deviceId = _deviceId.value.trim().ifBlank { null },
            imei = _imei.value.trim().ifBlank { null },
            deviceBrand = sys.brand,
            deviceModel = effectiveModelName,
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
            certificateImageBase64 = certBase64,
            intake = intakeDto
        )
    }

    fun buildReportJson(includeCertificate: Boolean = false): String =
        json.encodeToString(buildPayload(includeCertificate = includeCertificate))

    fun buildPlainTextSummary(): String {
        val sys = _systemInfo.value
        val passed = _tests.value.count { it.status == TestStatus.PASSED }
        val failed = _tests.value.count { it.status == TestStatus.FAILED }
        val skipped = _tests.value.count { it.status == TestStatus.SKIPPED || it.status == TestStatus.PENDING }
        return buildString {
            appendLine("=== MobiMarket Diag • Звіт діагностики ===")
            appendLine("Пристрій: ${sys.brand} ${sys.model} (Android ${sys.androidVersion})")
            appendLine("Конфігурація: ${_ramLabel.value} / ${_storageLabel.value} | Стан: ${_conditionGrade.value.labelUk}")
            if (_salePrice.value.isNotBlank()) appendLine("Ціна продажу: ${_salePrice.value} ₴ | Закупівля: ${_costPrice.value} ₴")
            val batHealthLine = buildString {
                append("Батарея: ${sys.batteryLevel}% | ${sys.batteryHealth} | ${sys.batteryTempC}°C")
                val pct = _batteryHealthPct.value.toIntOrNull() ?: sys.batteryHealthPct
                if (pct != null) append(" | SoH: $pct% (${sys.batteryConfidenceGrade})")
                if (sys.batteryDcirNormalizedMohm != null) append(" | DCIR: ${sys.batteryDcirNormalizedMohm} mΩ (${sys.batteryDcirPowerGrade})")
            }
            appendLine(batHealthLine)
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
        val base = BuildConfig.DEFAULT_CRM_URL.trimEnd('/')
        val activeSession = session ?: run {
            _syncState.value = SyncState.Error("Увійдіть у CRM, щоб синхронізувати звіт.")
            return
        }

        val isUpdatingExisting = _deviceId.value.trim().isNotBlank()
        if (_createDevice.value && !isUpdatingExisting && _salePrice.value.replace(",", ".").toDoubleOrNull() == null) {
            _syncState.value = SyncState.Error("Вкажіть ціну продажу для нового пристрою або оберіть існуючий телефон зі списку складу")
            return
        }

        _syncState.value = SyncState.Loading
        viewModelScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    val url = URL("$base/api/diagnostics")
                    val conn = (url.openConnection() as HttpURLConnection).apply {
                        requestMethod = "POST"
                        connectTimeout = 20000
                        readTimeout = 20000
                        doOutput = true
                        setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                        instanceFollowRedirects = false
                        setRequestProperty("Authorization", "Bearer ${activeSession.accessToken}")
                    }
                    val body = buildReportJson(includeCertificate = true)
                    OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                        writer.write(body)
                        writer.flush()
                    }
                    val code = conn.responseCode
                    val stream = if (code in 200..299) conn.inputStream else conn.errorStream
                    val responseText = stream?.bufferedReader()?.readText().orEmpty()
                    conn.disconnect()
                    if (code !in 200..299) {
                        if (code == 401) throw SecurityException("Сесія закінчилася. Увійдіть у CRM знову.")
                        throw IllegalStateException("HTTP $code: $responseText")
                    }
                    responseText
                }
            }
            _syncState.value = result.fold(
                onSuccess = { resp ->
                    fetchInventoryDevices()
                    when {
                        resp.contains("\"action\":\"updated\"") || isUpdatingExisting ->
                            SyncState.Success("Дані телефону в базі оновлено + фото сертифіката MobiMarket Diag завантажено!")
                        _createDevice.value ->
                            SyncState.Success("Новий телефон прийнято на склад + фото сертифіката MobiMarket Diag завантажено!")
                        else ->
                            SyncState.Success("Звіт та фото сертифіката MobiMarket Diag збережено в базу!")
                    }
                },
                onFailure = {
                    if (it is SecurityException) signOut()
                    SyncState.Error(it.message ?: "Помилка з'єднання")
                }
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
