package com.vvcrm.diagnostics.client

import android.app.Application
import android.os.Build
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed class ClientUiState {
    data object Loading : ClientUiState()
    data class NeedsActivation(
        val errorMessage: String? = null,
        val isSubmitting: Boolean = false,
        val boundStockDevice: StockDeviceDto? = null,
        val candidateDevices: List<StockDeviceDto> = emptyList(),
    ) : ClientUiState()

    data class Active(
        val passport: ClientPassportPayload,
        val isOffline: Boolean = false,
        val cachedAtMillis: Long = 0L,
        val isRefreshing: Boolean = false,
        val bannerMessage: String? = null,
    ) : ClientUiState()
}

class ClientViewModel(application: Application) : AndroidViewModel(application) {
    private val storage = ClientStorage(application)
    private val api = ClientApiClient()

    private val _uiState = MutableStateFlow<ClientUiState>(ClientUiState.Loading)
    val uiState: StateFlow<ClientUiState> = _uiState.asStateFlow()

    private var installationId: String = ""
    private var sessionToken: String? = null

    init {
        viewModelScope.launch {
            val cached = storage.loadSession()
            installationId = cached.installationId
            sessionToken = cached.sessionToken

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

            // Check if this phone is already bound to an in_stock or just-sold device
            when (val statusRes = api.checkDeviceStatus(installationId)) {
                is ApiResult.Success -> {
                    when (statusRes.data.state) {
                        "sold" -> {
                            val tok = statusRes.data.sessionToken
                            val p = statusRes.data.passport
                            if (!tok.isNullOrBlank() && p != null) {
                                sessionToken = tok
                                storage.saveSession(tok, p)
                                _uiState.value = ClientUiState.Active(
                                    passport = p,
                                    isOffline = false,
                                    cachedAtMillis = System.currentTimeMillis(),
                                )
                                return@launch
                            }
                        }
                        "in_stock" -> {
                            _uiState.value = ClientUiState.NeedsActivation(
                                boundStockDevice = statusRes.data.device
                            )
                            startPollingSaleStatus()
                            return@launch
                        }
                    }
                }
                is ApiResult.Error -> Unit
            }

            // Auto-detect matching device in CRM stock by brand + model
            autoDetectDevice()
        }
    }

    fun autoDetectDevice(deviceId: String? = null, imei: String? = null) {
        viewModelScope.launch {
            val current = _uiState.value as? ClientUiState.NeedsActivation
            _uiState.value = (current ?: ClientUiState.NeedsActivation()).copy(
                isSubmitting = true,
                errorMessage = null,
            )
            when (
                val res = api.autoBind(
                    brand = Build.MANUFACTURER,
                    model = Build.MODEL,
                    installationId = installationId,
                    deviceId = deviceId,
                    imei = imei,
                )
            ) {
                is ApiResult.Success -> {
                    when (res.data.state) {
                        "in_stock" -> {
                            _uiState.value = ClientUiState.NeedsActivation(
                                boundStockDevice = res.data.device,
                                isSubmitting = false,
                            )
                            startPollingSaleStatus()
                        }
                        "multiple" -> {
                            _uiState.value = ClientUiState.NeedsActivation(
                                candidateDevices = res.data.devices,
                                isSubmitting = false,
                            )
                        }
                        else -> {
                            _uiState.value = ClientUiState.NeedsActivation(isSubmitting = false)
                        }
                    }
                }
                is ApiResult.Error -> {
                    _uiState.value = ClientUiState.NeedsActivation(
                        errorMessage = res.message,
                        isSubmitting = false,
                    )
                }
            }
        }
    }

    fun checkSaleStatusOnce() {
        viewModelScope.launch {
            val res = api.checkDeviceStatus(installationId)
            if (res is ApiResult.Success && res.data.state == "sold") {
                val tok = res.data.sessionToken
                val p = res.data.passport
                if (!tok.isNullOrBlank() && p != null) {
                    sessionToken = tok
                    storage.saveSession(tok, p)
                    _uiState.value = ClientUiState.Active(
                        passport = p,
                        isOffline = false,
                        cachedAtMillis = System.currentTimeMillis(),
                    )
                }
            }
        }
    }

    private fun startPollingSaleStatus() {
        viewModelScope.launch {
            while (true) {
                delay(5_000)
                val current = _uiState.value as? ClientUiState.NeedsActivation ?: break
                if (current.boundStockDevice == null) break
                val res = api.checkDeviceStatus(installationId)
                if (res is ApiResult.Success && res.data.state == "sold") {
                    val tok = res.data.sessionToken
                    val p = res.data.passport
                    if (!tok.isNullOrBlank() && p != null) {
                        sessionToken = tok
                        storage.saveSession(tok, p)
                        _uiState.value = ClientUiState.Active(
                            passport = p,
                            isOffline = false,
                            cachedAtMillis = System.currentTimeMillis(),
                        )
                        break
                    }
                }
            }
        }
    }

    fun activate(rawToken: String) {
        val trimmed = rawToken.trim()
        if (trimmed.length < 8) {
            _uiState.value = ClientUiState.NeedsActivation("Введіть коректний код або відскануйте QR з чека")
            return
        }

        viewModelScope.launch {
            _uiState.value = ClientUiState.NeedsActivation(isSubmitting = true)
            when (val res = api.activate(trimmed, installationId)) {
                is ApiResult.Success -> {
                    sessionToken = res.data.sessionToken
                    storage.saveSession(res.data.sessionToken, res.data.passport)
                    _uiState.value = ClientUiState.Active(
                        passport = res.data.passport,
                        isOffline = false,
                        cachedAtMillis = System.currentTimeMillis(),
                    )
                }
                is ApiResult.Error -> {
                    _uiState.value = ClientUiState.NeedsActivation(errorMessage = res.message, isSubmitting = false)
                }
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
                        _uiState.value = ClientUiState.NeedsActivation(errorMessage = res.message)
                    } else if (current != null) {
                        _uiState.value = current.copy(
                            isOffline = true,
                            isRefreshing = false,
                            bannerMessage = null,
                        )
                    } else {
                        _uiState.value = ClientUiState.NeedsActivation(errorMessage = res.message)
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
        val token = sessionToken ?: return
        viewModelScope.launch {
            when (val res = api.createServiceRequest(token, category, description, contactPhone, selfCheckSummary, contactName)) {
                is ApiResult.Success -> {
                    refreshPassport()
                    onResult(true, "Заявку надіслано! Менеджер зв'яжеться з вами.")
                }
                is ApiResult.Error -> onResult(false, res.message)
            }
        }
    }

    fun updateServiceRequest(
        description: String,
        contactPhone: String?,
        onResult: (Boolean, String) -> Unit,
    ) {
        val token = sessionToken ?: return
        viewModelScope.launch {
            when (val res = api.updateServiceRequest(token, description, contactPhone)) {
                is ApiResult.Success -> {
                    refreshPassport()
                    onResult(true, "Заявку оновлено")
                }
                is ApiResult.Error -> onResult(false, res.message)
            }
        }
    }

    fun cancelServiceRequest(onResult: (Boolean, String) -> Unit) {
        val token = sessionToken ?: return
        viewModelScope.launch {
            when (val res = api.cancelServiceRequest(token)) {
                is ApiResult.Success -> {
                    refreshPassport()
                    onResult(true, "Заявку скасовано")
                }
                is ApiResult.Error -> onResult(false, res.message)
            }
        }
    }

    fun resetSession() {
        viewModelScope.launch {
            storage.clearSession()
            sessionToken = null
            autoDetectDevice()
        }
    }
}
