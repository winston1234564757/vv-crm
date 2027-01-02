package com.vvcrm.lifeos.network

import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.data.ApiErrorEnvelope
import com.vvcrm.lifeos.data.DataEnvelope
import com.vvcrm.lifeos.data.HealthSyncRequest
import com.vvcrm.lifeos.data.HealthSyncResponse
import com.vvcrm.lifeos.data.LifeBootstrapResponse
import com.vvcrm.lifeos.data.LifeProjectResponse
import com.vvcrm.lifeos.data.LifeSession
import com.vvcrm.lifeos.data.LifeTaskDetailResponse
import com.vvcrm.lifeos.data.LifeTaskMutationResponse
import com.vvcrm.lifeos.data.LifeTasksResponse
import com.vvcrm.lifeos.data.LifeTodayResponse
import com.vvcrm.lifeos.data.WebSessionResponse
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

sealed class ApiResult<out T> {
    data class Success<T>(val value: T) : ApiResult<T>()
    data class Error(
        val code: String,
        val message: String,
        val httpStatus: Int = 0,
        val fieldErrors: Map<String, String> = emptyMap(),
    ) : ApiResult<Nothing>() {
        val isNetwork: Boolean get() = code == "NETWORK"
    }
}

class LifeApiClient(
    private val baseUrl: String = BuildConfig.DEFAULT_LIFE_URL,
) {
    private val json = Json { ignoreUnknownKeys = true; isLenient = true; explicitNulls = false }

    suspend fun media(token:String,entry:String,attachment:com.vvcrm.lifeos.data.JournalFile?,remove:String?):ApiResult<com.vvcrm.lifeos.data.MediaResponse> {
        val method=when {remove!=null->"DELETE";attachment!=null->"POST";else->"GET"}
        val path="/api/life/media?entry=$entry"+(remove?.let{"&id=$it"}?:"")
        return requestJson(method,path,attachment?.let { json.encodeToString(it) },token)
    }

    suspend fun login(email: String, password: String): ApiResult<LifeSession> =
        requestJson("POST", "/api/life/auth/login", json.encodeToString(mapOf("email" to email, "password" to password)), null)

    suspend fun refresh(refreshToken: String): ApiResult<LifeSession> =
        requestJson("POST", "/api/life/auth/refresh", json.encodeToString(mapOf("refresh_token" to refreshToken)), null)

    suspend fun logout(accessToken: String, refreshToken: String): ApiResult<Unit> =
        when (val result = requestRaw("POST", "/api/life/auth/logout", json.encodeToString(mapOf("refresh_token" to refreshToken)), accessToken)) {
            is ApiResult.Success -> ApiResult.Success(Unit)
            is ApiResult.Error -> result
        }

    suspend fun createWebSession(
        accessToken: String,
        refreshToken: String,
    ): ApiResult<Pair<WebSessionResponse, List<String>>> =
        when (
            val raw = requestRawWithCookies(
                method = "POST",
                path = "/api/life/auth/web-session",
                body = json.encodeToString(mapOf("refresh_token" to refreshToken)),
                accessToken = accessToken,
            )
        ) {
            is ApiResult.Success -> when (val decoded = decode<WebSessionResponse>(raw.value.first)) {
                is ApiResult.Success -> ApiResult.Success(decoded.value to raw.value.second)
                is ApiResult.Error -> decoded
            }
            is ApiResult.Error -> raw
        }

    suspend fun syncHealthMeasurements(
        accessToken: String,
        request: HealthSyncRequest,
    ): ApiResult<HealthSyncResponse> =
        requestJson("POST", "/api/life/health/sync", json.encodeToString(HealthSyncRequest.serializer(), request), accessToken)

    suspend fun fetchWidgetSummary(accessToken: String): ApiResult<com.vvcrm.lifeos.data.WidgetSummaryData> =
        requestJson("GET", "/api/life/widget-summary", null, accessToken)

    suspend fun logHabitTier(
        accessToken: String,
        habitId: String,
        tierLevel: Int,
        day: String? = null,
    ): ApiResult<com.vvcrm.lifeos.data.WidgetHabitLogResponse> {
        val body = buildJsonObject {
            put("tier_level", tierLevel)
            if (!day.isNullOrBlank()) put("day", day)
        }
        return requestJson("POST", "/api/life/habits/$habitId/log", body.toString(), accessToken)
    }

    suspend fun setDayMode(
        accessToken: String,
        mode: String,
        day: String? = null,
    ): ApiResult<com.vvcrm.lifeos.data.WidgetDayModeResponse> {
        val body = buildJsonObject {
            put("mode", mode)
            if (!day.isNullOrBlank()) put("day", day)
        }
        return requestJson("POST", "/api/life/day-mode", body.toString(), accessToken)
    }

    suspend fun logTaskMinutes(
        accessToken: String,
        taskId: String,
        addMinutes: Int,
    ): ApiResult<com.vvcrm.lifeos.data.WidgetLogMinutesResponse> {
        val body = buildJsonObject {
            put("add_minutes", addMinutes)
        }
        return requestJson("POST", "/api/life/tasks/$taskId/log-minutes", body.toString(), accessToken)
    }

    suspend fun submitInboxThought(
        accessToken: String,
        id: String,
        day: String,
        title: String,
        text: String? = null,
        area: String? = null,
    ): ApiResult<JsonObject> {
        val body = buildJsonObject {
            put("id", id)
            put("day", day)
            put("title", title)
            if (!text.isNullOrBlank()) put("text", text)
            if (!area.isNullOrBlank()) put("area", area)
        }
        return requestJson("POST", "/api/life/inbox", body.toString(), accessToken)
    }

    suspend fun fetchBootstrap(accessToken: String): ApiResult<Pair<LifeBootstrapResponse, String>> =
        fetchWithRaw("/api/life/bootstrap", accessToken)

    suspend fun fetchToday(accessToken: String): ApiResult<Pair<LifeTodayResponse, String>> =
        fetchWithRaw("/api/life/today", accessToken)

    suspend fun planning(accessToken:String):ApiResult<com.vvcrm.lifeos.data.DayPlan> =
        requestJson("GET","/api/life/plan",null,accessToken)

    suspend fun wallet(accessToken: String): ApiResult<com.vvcrm.lifeos.data.Wallet> =
        requestJson("GET", "/api/life/overview", null, accessToken)

    suspend fun pendingPayouts(accessToken:String):ApiResult<List<com.vvcrm.lifeos.data.PendingPayout>> =
        requestJson("GET","/api/life/payouts",null,accessToken)

    suspend fun debtForecast(accessToken: String, strategy: String, extraMinor: Long): ApiResult<com.vvcrm.lifeos.data.DebtForecast> =
        requestJson("GET", "/api/life/debts/strategy?strategy=$strategy&extra_minor=$extraMinor", null, accessToken)

    suspend fun debtPaymentHistory(accessToken: String, id: String): ApiResult<com.vvcrm.lifeos.data.DebtPaymentHistory> =
        requestJson("GET", "/api/life/debts/$id", null, accessToken)

    suspend fun budget(accessToken: String): ApiResult<com.vvcrm.lifeos.data.BudgetPlan> =
        requestJson("GET", "/api/life/budget", null, accessToken)

    suspend fun saveBudget(accessToken: String, draft: com.vvcrm.lifeos.data.BudgetDraft): ApiResult<com.vvcrm.lifeos.data.BudgetRevision> =
        requestJson("POST", "/api/life/budget", json.encodeToString(com.vvcrm.lifeos.data.BudgetDraft.serializer(), draft), accessToken)

    suspend fun adaptiveDay(accessToken: String, request: com.vvcrm.lifeos.data.AdaptiveDayRequest): ApiResult<com.vvcrm.lifeos.data.AdaptiveDay> =
        requestJson("POST", "/api/life/adaptive-day", json.encodeToString(com.vvcrm.lifeos.data.AdaptiveDayRequest.serializer(), request), accessToken)

    suspend fun undoPayment(accessToken:String, id:String):ApiResult<JsonObject> =
        requestJson("DELETE", "/api/life/debt-payments/$id", null, accessToken)

    suspend fun record(accessToken: String, path: String, body: JsonObject): ApiResult<JsonObject> =
        requestJson("POST", "/api/life/$path", body.toString(), accessToken)

    suspend fun fetchTasks(accessToken: String, query: String = ""): ApiResult<Pair<LifeTasksResponse, String>> =
        fetchWithRaw("/api/life/tasks$query", accessToken)

    suspend fun fetchTask(accessToken: String, id: String): ApiResult<LifeTaskDetailResponse> =
        requestJson("GET", "/api/life/tasks/$id", null, accessToken)

    suspend fun createTask(accessToken: String, body: JsonObject): ApiResult<LifeTaskMutationResponse> =
        requestJson("POST", "/api/life/tasks", body.toString(), accessToken)

    suspend fun updateTask(accessToken: String, id: String, body: JsonObject): ApiResult<LifeTaskMutationResponse> =
        requestJson("PATCH", "/api/life/tasks/$id", body.toString(), accessToken)

    suspend fun deleteTask(accessToken: String, id: String): ApiResult<Unit> =
        when (val result = requestRaw("DELETE", "/api/life/tasks/$id", null, accessToken)) {
            is ApiResult.Success -> ApiResult.Success(Unit)
            is ApiResult.Error -> result
        }

    suspend fun createProject(accessToken: String, body: JsonObject): ApiResult<LifeProjectResponse> =
        requestJson("POST", "/api/life/projects", body.toString(), accessToken)

    suspend fun updateProject(accessToken: String, id: String, body: JsonObject): ApiResult<LifeProjectResponse> =
        requestJson("PATCH", "/api/life/projects/$id", body.toString(), accessToken)

    suspend fun deleteProject(accessToken: String, id: String): ApiResult<Unit> =
        when (val result = requestRaw("DELETE", "/api/life/projects/$id", null, accessToken)) {
            is ApiResult.Success -> ApiResult.Success(Unit)
            is ApiResult.Error -> result
        }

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
    ): ApiResult<String> = when (val res = requestRawWithCookies(method, path, body, accessToken)) {
        is ApiResult.Success -> ApiResult.Success(res.value.first)
        is ApiResult.Error -> res
    }

    private suspend fun requestRawWithCookies(
        method: String,
        path: String,
        body: String?,
        accessToken: String?,
    ): ApiResult<Pair<String, List<String>>> = withContext(Dispatchers.IO) {
        var conn: HttpURLConnection? = null
        try {
            val url = URL(baseUrl.trimEnd('/') + path)
            val isLoopback = url.host == "127.0.0.1" || url.host == "localhost"
            if (!url.protocol.equals("https", ignoreCase = true) && !isLoopback) {
                return@withContext ApiResult.Error("INSECURE_URL", "Дозволено лише захищене HTTPS-з’єднання", 0)
            }
            conn = (url.openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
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
            val setCookies = conn.headerFields.entries
                .filter { it.key.equals("Set-Cookie", ignoreCase = true) }
                .flatMap { it.value.orEmpty() }
            if (code in 200..299) {
                ApiResult.Success(text to setCookies)
            } else {
                val parsed = runCatching { json.decodeFromString<ApiErrorEnvelope>(text).error }.getOrNull()
                ApiResult.Error(
                    code = parsed?.code ?: "HTTP_$code",
                    message = parsed?.message ?: "Помилка сервера ($code)",
                    httpStatus = code,
                    fieldErrors = parsed?.fieldErrors.orEmpty(),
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
