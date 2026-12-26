package com.vvcrm.lifeos.network

import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.data.ApiErrorEnvelope
import com.vvcrm.lifeos.data.DataEnvelope
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeTodayResponse
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

sealed class ApiResult<out T> {
    data class Success<T>(val value: T) : ApiResult<T>()
    data class Error(val code: String, val message: String, val httpStatus: Int = 0) : ApiResult<Nothing>() {
        val isNetwork: Boolean get() = code == "NETWORK"
    }
}

class LifeApiClient(
    private val baseUrl: String = BuildConfig.DEFAULT_LIFE_URL,
) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    suspend fun login(email: String, password: String): ApiResult<LifeSession> =
        requestJson("POST", "/api/life/auth/login", json.encodeToString(mapOf("email" to email, "password" to password)), null)

    suspend fun refresh(refreshToken: String): ApiResult<LifeSession> =
        requestJson("POST", "/api/life/auth/refresh", json.encodeToString(mapOf("refresh_token" to refreshToken)), null)

    suspend fun logout(accessToken: String, refreshToken: String): ApiResult<Unit> =
        when (val result = requestRaw("POST", "/api/life/auth/logout", json.encodeToString(mapOf("refresh_token" to refreshToken)), accessToken)) {
            is ApiResult.Success -> ApiResult.Success(Unit)
            is ApiResult.Error -> result
        }

    suspend fun fetchBootstrap(accessToken: String): ApiResult<Pair<LifeBootstrapResponse, String>> =
        fetchWithRaw("/api/life/bootstrap", accessToken)

    suspend fun fetchToday(accessToken: String): ApiResult<Pair<LifeTodayResponse, String>> =
        fetchWithRaw("/api/life/today", accessToken)

    private suspend inline fun <reified T> requestJson(
        method: String,
        path: String,
        body: String?,
        accessToken: String?,
    ): ApiResult<T> = when (val raw = requestRaw(method, path, body, accessToken)) {
        is ApiResult.Success -> decode<T>(raw.value)
        is ApiResult.Error -> raw
    }

    private suspend inline fun <reified T> fetchWithRaw(path: String, accessToken: String): ApiResult<Pair<T, String>> =
        when (val raw = requestRaw("GET", path, null, accessToken)) {
            is ApiResult.Success -> when (val decoded = decode<T>(raw.value)) {
                is ApiResult.Success -> ApiResult.Success(decoded.value to raw.value)
                is ApiResult.Error -> decoded
            }
            is ApiResult.Error -> raw
        }

    private inline fun <reified T> decode(raw: String): ApiResult<T> =
        runCatching { json.decodeFromString<DataEnvelope<T>>(raw).data }
            .fold(
                onSuccess = { ApiResult.Success(it) },
                onFailure = { ApiResult.Error("BAD_RESPONSE", "Некоректна відповідь сервера", 0) },
            )

    private suspend fun requestRaw(
        method: String,
        path: String,
        body: String?,
        accessToken: String?,
    ): ApiResult<String> = withContext(Dispatchers.IO) {
        var conn: HttpURLConnection? = null
        try {
            val url = URL(baseUrl.trimEnd('/') + path)
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 12_000
                readTimeout = 15_000
                setRequestProperty("Accept", "application/json")
                if (accessToken != null) setRequestProperty("Authorization", "Bearer $accessToken")
                if (body != null) {
                    doOutput = true
                    setRequestProperty("Content-Type", "application/json; charset=utf-8")
                }
            }
            if (body != null) {
                OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(body) }
            }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val text = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() }.orEmpty()
            if (code in 200..299) {
                ApiResult.Success(text)
            } else {
                val parsed = runCatching { json.decodeFromString<ApiErrorEnvelope>(text).error }.getOrNull()
                ApiResult.Error(
                    code = parsed?.code ?: "HTTP_$code",
                    message = parsed?.message ?: "Помилка сервера ($code)",
                    httpStatus = code,
                )
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            ApiResult.Error("NETWORK", "Немає зв'язку з сервером", 0)
        } finally {
            conn?.disconnect()
        }
    }
}
