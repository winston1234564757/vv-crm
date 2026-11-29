package com.vvcrm.diagnostics.client

import com.vvcrm.diagnostics.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

sealed class ApiResult<out T> {
    data class Success<T>(val data: T) : ApiResult<T>()
    data class Error(val message: String, val code: Int = 0) : ApiResult<Nothing>()
}

class ClientApiClient(
    private val baseUrl: String = BuildConfig.DEFAULT_CRM_URL.trimEnd('/'),
) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    suspend fun activate(warrantyToken: String, installationId: String): ApiResult<ActivateResponse> =
        withContext(Dispatchers.IO) {
            val payload = buildJsonObject {
                put("warranty_token", warrantyToken)
                put("installation_id", installationId)
            }.toString()
            request("POST", "/api/client/activate", null, payload) { body ->
                json.decodeFromString<ActivateResponse>(body)
            }
        }

    suspend fun autoBind(
        brand: String,
        model: String,
        installationId: String,
        deviceId: String? = null,
        imei: String? = null,
    ): ApiResult<AutoBindResponse> = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("brand", brand)
            put("model", model)
            put("installation_id", installationId)
            if (!deviceId.isNullOrBlank()) put("device_id", deviceId)
            if (!imei.isNullOrBlank()) put("imei", imei)
        }.toString()
        request("POST", "/api/client/auto-bind", null, payload) { body ->
            json.decodeFromString<AutoBindResponse>(body)
        }
    }

    suspend fun checkDeviceStatus(installationId: String): ApiResult<DeviceStatusResponse> =
        withContext(Dispatchers.IO) {
            val payload = buildJsonObject {
                put("installation_id", installationId)
            }.toString()
            request("POST", "/api/client/device-status", null, payload) { body ->
                json.decodeFromString<DeviceStatusResponse>(body)
            }
        }

    suspend fun fetchPassport(sessionToken: String): ApiResult<PassportResponse> =
        withContext(Dispatchers.IO) {
            request("GET", "/api/client/passport", sessionToken, null) { body ->
                json.decodeFromString<PassportResponse>(body)
            }
        }

    suspend fun createServiceRequest(
        sessionToken: String,
        category: String,
        description: String,
        contactPhone: String?,
        selfCheckSummary: String?,
        contactName: String? = null,
    ): ApiResult<ServiceRequestResponse> = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("issue_category", category)
            put("description", description)
            if (!contactName.isNullOrBlank()) put("contact_name", contactName)
            if (!contactPhone.isNullOrBlank()) put("contact_phone", contactPhone)
            if (!selfCheckSummary.isNullOrBlank()) {
                put("self_check_summary", buildJsonObject { put("notes", selfCheckSummary) })
            }
        }.toString()
        request("POST", "/api/client/service-request", sessionToken, payload) { body ->
            json.decodeFromString<ServiceRequestResponse>(body)
        }
    }

    suspend fun updateServiceRequest(
        sessionToken: String,
        description: String,
        contactPhone: String?,
    ): ApiResult<ServiceRequestResponse> = withContext(Dispatchers.IO) {
        val payload = buildJsonObject {
            put("description", description)
            if (!contactPhone.isNullOrBlank()) put("contact_phone", contactPhone)
        }.toString()
        request("PATCH", "/api/client/service-request", sessionToken, payload) { body ->
            json.decodeFromString<ServiceRequestResponse>(body)
        }
    }

    suspend fun cancelServiceRequest(sessionToken: String): ApiResult<Unit> =
        withContext(Dispatchers.IO) {
            request("DELETE", "/api/client/service-request", sessionToken, null) { }
        }

    private fun <T> request(
        method: String,
        path: String,
        sessionToken: String?,
        jsonBody: String?,
        parse: (String) -> T,
    ): ApiResult<T> {
        return try {
            val conn = (URL("$baseUrl$path").openConnection() as HttpURLConnection).apply {
                requestMethod = method
                connectTimeout = 12_000
                readTimeout = 15_000
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                setRequestProperty("X-App-Version-Code", BuildConfig.VERSION_CODE.toString())
                if (!sessionToken.isNullOrBlank()) {
                    setRequestProperty("Authorization", "Bearer $sessionToken")
                }
                if (jsonBody != null) {
                    doOutput = true
                    OutputStreamWriter(outputStream, Charsets.UTF_8).use { it.write(jsonBody) }
                }
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.let { BufferedReader(InputStreamReader(it, Charsets.UTF_8)).readText() } ?: ""

            if (code in 200..299) {
                ApiResult.Success(parse(body))
            } else {
                val errMsg = runCatching {
                    json.decodeFromString<ApiErrorResponse>(body).error
                }.getOrNull() ?: "Помилка сервера ($code)"
                ApiResult.Error(errMsg, code)
            }
        } catch (e: Exception) {
            ApiResult.Error("Немає з'єднання з сервером MobiMarket", 0)
        }
    }
}
