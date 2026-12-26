package com.vvcrm.diagnostics.client

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

sealed class ClientUiState {
    data object Loading : ClientUiState()
    data class NeedsActivation(
        val careMode: String = "sale", // "sale" | "repair"
        val errorMessage: String? = null,
        val isSubmitting: Boolean = false,
        val isCheckingStatus: Boolean = false,
        val boundStockDevice: StockDeviceDto? = null,
        val waitingForSaleRecord: Boolean = false,
        val boundRepair: RepairCandidateDto? = null,
    ) : ClientUiState()

    data class Active(
        val passport: ClientPassportPayload,
        val isOffline: Boolean = false,
        val cachedAtMillis: Long = 0L,
        val isRefreshing: Boolean = false,
        val bannerMessage: String? = null,
    ) : ClientUiState()
}

sealed class AttachRepairResult {
    data object Attached : AttachRepairResult()
    data class Error(val message: String) : AttachRepairResult()
}

class ClientViewModel(application: Application) : AndroidViewModel(application) {
    private val storage = ClientStorage(application)
    private val api = ClientApiClient()

    private val _uiState = MutableStateFlow<ClientUiState>(ClientUiState.Loading)
    val uiState: StateFlow<ClientUiState> = _uiState.asStateFlow()

    private var installationId: String = ""
    private var currentCareMode: String = "sale"
    private var sessionToken: String? = null
    private var pollingJob: Job? = null
    private var pendingIncomingUrl: String? = null
    private val statusMutex = Mutex()

    init {
        viewModelScope.launch {
            val cached = storage.loadSession()
            installationId = cached.installationId
            currentCareMode = cached.careMode
            sessionToken = cached.sessionToken

            val deepLink = pendingIncomingUrl
            pendingIncomingUrl = null
            if (!deepLink.isNullOrBlank()) {
                handleIncomingUrlInternal(deepLink)
                return@launch
            }

            if (!cached.sessionToken.isNullOrBlank()) {
                if (cached.cachedPassport != null) {
                    _uiState.value = ClientUiState.Active(
                        passport = cached.cachedPassport,
                        isOffline = false,
                        cachedAtMillis = cached.cachedAtMillis,
                        isRefreshing = true,
                    )
                }
                refreshPassport()
                return@launch
            }

            if (checkAndHandleBoundStatus(currentCareMode)) {
                return@launch
            }

            _uiState.value = ClientUiState.NeedsActivation(careMode = currentCareMode)
        }
    }

    fun handleIncomingUrl(url: String?) {
        if (url.isNullOrBlank()) return
        if (installationId.isBlank()) {
            pendingIncomingUrl = url
            return
        }
        viewModelScope.launch {
            handleIncomingUrlInternal(url)
        }
    }

    private suspend fun handleIncomingUrlInternal(url: String) {
        val parsed = runCatching { Uri.parse(url) }.getOrNull() ?: return
        val path = parsed.path.orEmpty()
        val queryToken = parsed.getQueryParameter("t")?.trim()
        val hasActiveSession = _uiState.value is ClientUiState.Active || !sessionToken.isNullOrBlank()
        if (path.startsWith("/care") && !queryToken.isNullOrBlank()) {
            activateSaleToken(url, preserveActiveOnError = hasActiveSession)
        } else if (path.startsWith("/care/repair/") || path.startsWith("/track/")) {
            val lastSeg = parsed.lastPathSegment?.trim().orEmpty()
            if (lastSeg.startsWith("r") && lastSeg.length >= 10) {
                if (hasActiveSession) {
                    val activeToken = sessionToken ?: return
                    when (val res = api.attachRepair(activeToken, url, null)) {
                        is ApiResult.Success -> {
                            val p = res.data.passport
                            if (res.data.state == "attached" && p != null) {
                                storage.updateCachedPassport(p)
                                _uiState.value = ClientUiState.Active(
                                    passport = p,
                                    isOffline = false,
                                    cachedAtMillis = System.currentTimeMillis(),
                                    isRefreshing = false,
                                    bannerMessage = "Ремонт додано до паспорта",
                                )
                            }
                        }
                        is ApiResult.Error -> {
                            if (res.code == 401) {
                                handleSessionExpired(res.message)
                            } else {
                                val current = _uiState.value as? ClientUiState.Active
                                if (current != null) {
                                    _uiState.value = current.copy(bannerMessage = res.message)
                                }
                            }
                        }
                    }
                } else {
                    runAutoBind(repairNumber = url, careMode = "repair")
                }
            }
        }
    }

    private suspend fun checkAndHandleBoundStatus(mode: String): Boolean {
        val handled = fetchDeviceStatus(mode)
        val current = _uiState.value as? ClientUiState.NeedsActivation
        if (current != null && current.tracksStatus()) startPollingStatus()
        return handled
    }

    private fun ClientUiState.NeedsActivation.tracksStatus(): Boolean =
        boundStockDevice != null || boundRepair != null || waitingForSaleRecord

    private suspend fun fetchDeviceStatus(mode: String): Boolean = statusMutex.withLock {
        if (_uiState.value is ClientUiState.Active) return@withLock true
        val result = api.checkDeviceStatus(installationId, mode)
        if (_uiState.value is ClientUiState.Active) return@withLock true

        val response = when (result) {
            is ApiResult.Success -> result.data
            is ApiResult.Error -> {
                val current = _uiState.value as? ClientUiState.NeedsActivation
                if (current != null) {
                    _uiState.value = current.copy(
                        errorMessage = result.message,
                        isSubmitting = false,
                        isCheckingStatus = false,
                    )
                }
                return@withLock false
            }
        }
        when (response.state) {
            "sold", "repair_ready" -> {
                val token = response.sessionToken
                val passport = response.passport
                if (token.isNullOrBlank() || passport == null) return@withLock false
                activateLoadedSession(token, passport)
                true
            }
            "in_stock" -> {
                currentCareMode = "sale"
                _uiState.value = ClientUiState.NeedsActivation(
                    careMode = "sale",
                    boundStockDevice = response.device,
                    isCheckingStatus = false,
                )
                true
            }
            "repair_in_progress" -> {
                currentCareMode = "repair"
                _uiState.value = ClientUiState.NeedsActivation(
                    careMode = "repair",
                    boundRepair = response.repair,
                    isCheckingStatus = false,
                )
                true
            }
            "sale_not_found" -> {
                currentCareMode = "sale"
                _uiState.value = ClientUiState.NeedsActivation(
                    careMode = "sale",
                    waitingForSaleRecord = true,
                    errorMessage = response.message,
                    isCheckingStatus = false,
                )
                true
            }
            else -> {
                val current = _uiState.value as? ClientUiState.NeedsActivation
                if (current != null && current.tracksStatus()) {
                    _uiState.value = ClientUiState.NeedsActivation(
                        careMode = current.careMode,
                        errorMessage = response.message,
                        isCheckingStatus = false,
                    )
                }
                false
            }
        }
    }

    private suspend fun activateLoadedSession(token: String, passport: ClientPassportPayload) {
        if (pollingJob != currentCoroutineContext()[Job]) pollingJob?.cancel()
        pollingJob = null
        sessionToken = token
        currentCareMode = if (passport.passportType == "repair") "repair" else "sale"
        storage.saveSession(token, passport)
        _uiState.value = ClientUiState.Active(
            passport = passport,
            isOffline = false,
            cachedAtMillis = System.currentTimeMillis(),
        )
    }

    fun submitScannedCode(rawCode: String) {
        val trimmed = rawCode.trim()
        if (trimmed.isEmpty()) return

        val digitsOnly = trimmed.filter(Char::isDigit)
        if (digitsOnly.length == 15 && trimmed == digitsOnly) {
            lookupStockImei(digitsOnly)
            return
        }

        val isRepairUrl = trimmed.contains("/track/") || trimmed.contains("/care/repair/")
        val isRawRepairToken = Regex("^r[A-Za-z0-9_-]{9,127}$").matches(trimmed)
        if (isRepairUrl || isRawRepairToken) {
            viewModelScope.launch {
                runAutoBind(repairNumber = trimmed, careMode = "repair")
            }
            return
        }

        viewModelScope.launch {
            activateSaleToken(trimmed)
        }
    }

    fun lookupRepair(repairNumber: String, phoneLast4: String) {
        val cleanNo = repairNumber.trim().removePrefix("#").removePrefix("№").trim()
        val cleanLast4 = phoneLast4.filter(Char::isDigit)
        if (cleanNo.isEmpty()) {
            _uiState.value = ClientUiState.NeedsActivation(
                careMode = "repair",
                errorMessage = "Введіть номер ремонту з квитанції (наприклад, 0146).",
            )
            return
        }
        val isPrivateToken = Regex("^r[A-Za-z0-9_-]{9,127}$").matches(cleanNo) || cleanNo.contains("/")
        if (!isPrivateToken && cleanLast4.length != 4) {
            _uiState.value = ClientUiState.NeedsActivation(
                careMode = "repair",
                errorMessage = "Введіть останні 4 цифри телефону клієнта.",
            )
            return
        }
        viewModelScope.launch {
            runAutoBind(
                repairNumber = cleanNo,
                phoneLast4 = cleanLast4.ifBlank { null },
                careMode = "repair",
            )
        }
    }

    fun lookupStockImei(rawImei: String) {
        val digits = rawImei.filter(Char::isDigit)
        if (digits.length != 15) {
            _uiState.value = ClientUiState.NeedsActivation(
                careMode = "sale",
                errorMessage = "Введіть 15 цифр IMEI з коробки телефона.",
            )
            return
        }
        viewModelScope.launch {
            runAutoBind(imei = digits, careMode = "sale")
        }
    }

    private suspend fun runAutoBind(
        repairNumber: String? = null,
        phoneLast4: String? = null,
        imei: String? = null,
        careMode: String,
    ) {
        pollingJob?.cancel()
        currentCareMode = careMode
        storage.saveCareMode(careMode)
        _uiState.value = ClientUiState.NeedsActivation(
            careMode = careMode,
            isSubmitting = true,
            errorMessage = null,
        )
        when (
            val res = api.autoBind(
                installationId = installationId,
                careMode = careMode,
                repairNumber = repairNumber,
                phoneLast4 = phoneLast4,
                imei = imei,
            )
        ) {
            is ApiResult.Success -> {
                when (res.data.state) {
                    "sold", "repair_ready" -> {
                        val tok = res.data.sessionToken
                        val p = res.data.passport
                        if (!tok.isNullOrBlank() && p != null) {
                            activateLoadedSession(tok, p)
                        } else {
                            _uiState.value = ClientUiState.NeedsActivation(
                                careMode = careMode,
                                isSubmitting = false,
                            )
                        }
                    }
                    "in_stock" -> {
                        _uiState.value = ClientUiState.NeedsActivation(
                            careMode = "sale",
                            boundStockDevice = res.data.device,
                            isSubmitting = false,
                        )
                        startPollingStatus()
                    }
                    "repair_in_progress" -> {
                        _uiState.value = ClientUiState.NeedsActivation(
                            careMode = "repair",
                            boundRepair = res.data.repair,
                            isSubmitting = false,
                        )
                        startPollingStatus()
                    }
                    else -> {
                        _uiState.value = ClientUiState.NeedsActivation(
                            careMode = careMode,
                            errorMessage = res.data.message ?: "За цим запитом нічого не знайдено.",
                            isSubmitting = false,
                        )
                    }
                }
            }
            is ApiResult.Error -> {
                _uiState.value = ClientUiState.NeedsActivation(
                    careMode = careMode,
                    errorMessage = res.message,
                    isSubmitting = false,
                )
            }
        }
    }

    private suspend fun activateSaleToken(rawToken: String, preserveActiveOnError: Boolean = false) {
        val previousActive = _uiState.value as? ClientUiState.Active
        pollingJob?.cancel()
        if (!preserveActiveOnError || previousActive == null) {
            currentCareMode = "sale"
            storage.saveCareMode("sale")
            _uiState.value = ClientUiState.NeedsActivation(
                careMode = "sale",
                isSubmitting = true,
                errorMessage = null,
            )
        }
        when (val res = api.activate(rawToken.trim(), installationId, "sale")) {
            is ApiResult.Success -> {
                activateLoadedSession(res.data.sessionToken, res.data.passport)
            }
            is ApiResult.Error -> {
                if (preserveActiveOnError && previousActive != null) {
                    _uiState.value = previousActive.copy(bannerMessage = res.message)
                } else {
                    _uiState.value = ClientUiState.NeedsActivation(
                        careMode = "sale",
                        errorMessage = res.message,
                        isSubmitting = false,
                    )
                }
            }
        }
    }

    fun clearPendingBinding() {
        pollingJob?.cancel()
        viewModelScope.launch {
            installationId = storage.rotateInstallationId()
            _uiState.value = ClientUiState.NeedsActivation(careMode = currentCareMode)
        }
    }

    fun checkSaleStatusOnce() {
        viewModelScope.launch {
            val current = _uiState.value as? ClientUiState.NeedsActivation
            if (current != null) {
                _uiState.value = current.copy(isCheckingStatus = true, errorMessage = null)
            }
            checkAndHandleBoundStatus(currentCareMode)
        }
    }

    fun dismissBanner() {
        val current = _uiState.value as? ClientUiState.Active ?: return
        if (current.bannerMessage != null) {
            _uiState.value = current.copy(bannerMessage = null)
        }
    }

    private suspend fun handleSessionExpired(message: String) {
        pollingJob?.cancel()
        storage.clearSession()
        sessionToken = null
        _uiState.value = ClientUiState.NeedsActivation(
            careMode = currentCareMode,
            errorMessage = message,
        )
    }

    private fun startPollingStatus() {
        pollingJob?.cancel()
        pollingJob = viewModelScope.launch {
            while (true) {
                delay(5_000)
                val current = _uiState.value as? ClientUiState.NeedsActivation ?: break
                if (!current.tracksStatus()) break
                fetchDeviceStatus(current.careMode)
            }
        }
    }

    fun refreshPassport() {
        val token = sessionToken ?: return
        viewModelScope.launch {
            val current = _uiState.value as? ClientUiState.Active
            if (current != null) {
                _uiState.value = current.copy(isRefreshing = true, bannerMessage = null)
            }

            when (val res = api.fetchPassport(token)) {
                is ApiResult.Success -> {
                    storage.updateCachedPassport(res.data.passport)
                    _uiState.value = ClientUiState.Active(
                        passport = res.data.passport,
                        isOffline = false,
                        cachedAtMillis = System.currentTimeMillis(),
                        isRefreshing = false,
                    )
                }
                is ApiResult.Error -> {
                    if (res.code == 401) {
                        storage.clearSession()
                        sessionToken = null
                        _uiState.value = ClientUiState.NeedsActivation(
                            careMode = currentCareMode,
                            errorMessage = res.message,
                        )
                    } else if (current != null) {
                        _uiState.value = current.copy(
                            isOffline = true,
                            isRefreshing = false,
                            bannerMessage = null,
                        )
                    } else {
                        _uiState.value = ClientUiState.NeedsActivation(
                            careMode = currentCareMode,
                            errorMessage = res.message,
                        )
                    }
                }
            }
        }
    }

    fun submitServiceRequest(
        category: String,
        description: String,
        contactPhone: String?,
        selfCheckSummary: String?,
        contactName: String? = null,
        onResult: (Boolean, String) -> Unit,
    ) {
        val token = sessionToken ?: run {
            onResult(false, "Сесію не знайдено. Пройдіть активацію повторно.")
            return
        }
        viewModelScope.launch {
            when (val res = api.createServiceRequest(token, category, description, contactPhone, selfCheckSummary, contactName)) {
                is ApiResult.Success -> {
                    refreshPassport()
                    onResult(true, "Заявку надіслано! Менеджер зв'яжеться з вами.")
                }
                is ApiResult.Error -> {
                    if (res.code == 401) handleSessionExpired(res.message)
                    onResult(false, res.message)
                }
            }
        }
    }

    fun updateServiceRequest(
        description: String,
        contactPhone: String?,
        onResult: (Boolean, String) -> Unit,
    ) {
        val token = sessionToken ?: run {
            onResult(false, "Сесію не знайдено. Пройдіть активацію повторно.")
            return
        }
        viewModelScope.launch {
            when (val res = api.updateServiceRequest(token, description, contactPhone)) {
                is ApiResult.Success -> {
                    refreshPassport()
                    onResult(true, "Заявку оновлено")
                }
                is ApiResult.Error -> {
                    if (res.code == 401) handleSessionExpired(res.message)
                    onResult(false, res.message)
                }
            }
        }
    }

    fun cancelServiceRequest(onResult: (Boolean, String) -> Unit) {
        val token = sessionToken ?: run {
            onResult(false, "Сесію не знайдено. Пройдіть активацію повторно.")
            return
        }
        viewModelScope.launch {
            when (val res = api.cancelServiceRequest(token)) {
                is ApiResult.Success -> {
                    refreshPassport()
                    onResult(true, "Заявку скасовано")
                }
                is ApiResult.Error -> {
                    if (res.code == 401) handleSessionExpired(res.message)
                    onResult(false, res.message)
                }
            }
        }
    }

    fun attachRepair(
        repairNumber: String,
        phoneLast4: String? = null,
        onResult: (AttachRepairResult) -> Unit,
    ) {
        val token = sessionToken ?: run {
            onResult(AttachRepairResult.Error("Сесію не знайдено"))
            return
        }
        viewModelScope.launch {
            when (val res = api.attachRepair(token, repairNumber, phoneLast4)) {
                is ApiResult.Success -> {
                    val p = res.data.passport
                    if (res.data.state == "attached" && p != null) {
                        storage.updateCachedPassport(p)
                        _uiState.value = ClientUiState.Active(
                            passport = p,
                            isOffline = false,
                            cachedAtMillis = System.currentTimeMillis(),
                            isRefreshing = false,
                        )
                        onResult(AttachRepairResult.Attached)
                    } else {
                        onResult(AttachRepairResult.Error("Не вдалося прив'язати ремонт"))
                    }
                }
                is ApiResult.Error -> {
                    if (res.code == 401) handleSessionExpired(res.message)
                    onResult(AttachRepairResult.Error(res.message))
                }
            }
        }
    }

    fun resetSession() {
        pollingJob?.cancel()
        viewModelScope.launch {
            storage.clearSession()
            sessionToken = null
            _uiState.value = ClientUiState.NeedsActivation(careMode = "sale")
        }
    }
}
