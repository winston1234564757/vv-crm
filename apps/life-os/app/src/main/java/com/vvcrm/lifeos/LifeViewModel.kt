package com.vvcrm.lifeos

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeStorage
import com.vvcrm.lifeos.data.LifeTodayResponse
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.network.LifeApiClient
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json

data class LifeUiState(
    val bootstrapping: Boolean = true,
    val session: LifeSession? = null,
    val email: String = "",
    val today: LifeTodayResponse? = null,
    val bootstrap: LifeBootstrapResponse? = null,
    val cachedAtMillis: Long? = null,
    val offline: Boolean = false,
    val loading: Boolean = false,
    val error: String? = null,
)

class LifeViewModel(application: Application) : AndroidViewModel(application) {
    private val storage = LifeStorage(application)
    private val api = LifeApiClient()
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    private val _state = MutableStateFlow(LifeUiState())
    val state: StateFlow<LifeUiState> = _state.asStateFlow()

    init {
        restore()
    }

    private fun restore() {
        viewModelScope.launch {
            val session = storage.loadSession()
            if (session == null) {
                _state.value = LifeUiState(bootstrapping = false)
                return@launch
            }
            val cachedToday = storage.loadToday()
            val cachedBootstrap = storage.loadBootstrap()
            val today = cachedToday?.let { runCatching { json.decodeFromString<LifeTodayResponse>(it.raw) }.getOrNull() }
            val bootstrap = cachedBootstrap?.let { runCatching { json.decodeFromString<LifeBootstrapResponse>(it.raw) }.getOrNull() }
            val cachedAt = maxOf(cachedToday?.cachedAtMillis ?: 0L, cachedBootstrap?.cachedAtMillis ?: 0L).takeIf { it > 0L }
            _state.value = LifeUiState(
                bootstrapping = false,
                session = session,
                email = session.email,
                today = today,
                bootstrap = bootstrap,
                cachedAtMillis = cachedAt,
                offline = today != null || bootstrap != null,
            )
            refreshData()
        }
    }

    fun login(email: String, password: String) {
        if (email.isBlank() || password.isBlank()) {
            _state.value = _state.value.copy(error = "Вкажіть email і пароль")
            return
        }
        viewModelScope.launch {
            _state.value = _state.value.copy(loading = true, error = null)
            when (val result = api.login(email.trim(), password)) {
                is ApiResult.Success -> {
                    storage.saveSession(result.value)
                    _state.value = _state.value.copy(
                        session = result.value,
                        email = result.value.email,
                        loading = false,
                        error = null,
                        offline = false,
                    )
                    refreshData()
                }
                is ApiResult.Error -> {
                    _state.value = _state.value.copy(loading = false, error = result.message)
                }
            }
        }
    }

    fun refreshData() {
        viewModelScope.launch {
            val current = _state.value
            val initialSession = current.session ?: return@launch
            if (current.loading) return@launch
            _state.value = current.copy(loading = true, error = null)

            var session = ensureFreshSession(initialSession) ?: return@launch
            var todayResult = api.fetchToday(session.accessToken)
            if (todayResult is ApiResult.Error && todayResult.httpStatus == 401) {
                session = refreshSession(session) ?: return@launch
                todayResult = api.fetchToday(session.accessToken)
            }

            when (val finalToday = todayResult) {
                is ApiResult.Error -> {
                    if (finalToday.httpStatus == 401) {
                        signOutLocally("Сесія завершилася, увійдіть ще раз")
                    } else {
                        handleFetchError(finalToday)
                    }
                }
                is ApiResult.Success -> {
                    storage.saveToday(finalToday.value.second)
                    var bootstrapResult = api.fetchBootstrap(session.accessToken)
                    if (bootstrapResult is ApiResult.Error && bootstrapResult.httpStatus == 401) {
                        session = refreshSession(session) ?: return@launch
                        bootstrapResult = api.fetchBootstrap(session.accessToken)
                    }
                    when (val finalBootstrap = bootstrapResult) {
                        is ApiResult.Error -> {
                            if (finalBootstrap.httpStatus == 401) {
                                signOutLocally("Сесія завершилася, увійдіть ще раз")
                            } else {
                                handleFetchError(finalBootstrap)
                            }
                        }
                        is ApiResult.Success -> {
                            storage.saveBootstrap(finalBootstrap.value.second)
                            _state.value = _state.value.copy(
                                today = finalToday.value.first,
                                bootstrap = finalBootstrap.value.first,
                                cachedAtMillis = System.currentTimeMillis(),
                                offline = false,
                                loading = false,
                                error = null,
                                session = session,
                                email = session.email,
                            )
                        }
                    }
                }
            }
        }
    }

    private suspend fun ensureFreshSession(session: LifeSession): LifeSession? {
        val nowSeconds = System.currentTimeMillis() / 1000
        if (session.expiresAtSeconds - nowSeconds > 60) return session
        return refreshSession(session)
    }

    private suspend fun refreshSession(session: LifeSession): LifeSession? =
        when (val result = api.refresh(session.refreshToken)) {
            is ApiResult.Success -> {
                val updated = result.value.copy(email = result.value.email.ifBlank { session.email })
                storage.saveSession(updated)
                _state.value = _state.value.copy(session = updated, email = updated.email)
                updated
            }
            is ApiResult.Error -> {
                if (result.isNetwork) {
                    _state.value = _state.value.copy(loading = false, offline = true)
                } else {
                    signOutLocally("Сесія завершилася, увійдіть ще раз")
                }
                null
            }
        }

    private fun handleFetchError(error: ApiResult.Error) {
        if (error.isNetwork) {
            _state.value = _state.value.copy(loading = false, offline = true, error = null)
        } else {
            _state.value = _state.value.copy(loading = false, offline = false, error = error.message)
        }
    }

    fun logout() {
        viewModelScope.launch {
            val session = _state.value.session
            if (session != null) {
                api.logout(session.accessToken, session.refreshToken)
            }
            storage.clearSession()
            storage.clearCache()
            _state.value = LifeUiState(bootstrapping = false)
        }
    }

    private suspend fun signOutLocally(message: String) {
        storage.clearSession()
        storage.clearCache()
        _state.value = LifeUiState(bootstrapping = false, error = message)
    }
}
