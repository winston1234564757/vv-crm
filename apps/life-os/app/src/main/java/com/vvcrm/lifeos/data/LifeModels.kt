package com.vvcrm.lifeos.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

@Serializable
data class LifeSession(
    @SerialName("access_token") val accessToken: String,
    @SerialName("refresh_token") val refreshToken: String,
    @SerialName("expires_at") val expiresAtSeconds: Long,
    val email: String = "",
)

@Serializable
data class DataEnvelope<T>(val data: T)

@Serializable
data class ApiErrorEnvelope(val error: ApiErrorBody)

@Serializable
data class ApiErrorBody(
    val code: String = "INTERNAL",
    val message: String = "Помилка сервера",
)

@Serializable
data class LifeSettings(
    val timezone: String = "Europe/Kyiv",
    @SerialName("week_starts_on") val weekStartsOn: Int = 1,
    val today: String = "",
)

@Serializable
data class LifeBootstrapResponse(
    val settings: LifeSettings,
    val accounts: List<JsonElement> = emptyList(),
    val categories: List<JsonElement> = emptyList(),
    val projects: List<JsonElement> = emptyList(),
    @SerialName("system_categories") val systemCategories: JsonElement? = null,
)

@Serializable
data class LifeTodayResponse(
    val date: String,
    @SerialName("tasks_due") val tasksDue: List<JsonElement> = emptyList(),
    @SerialName("tasks_overdue") val tasksOverdue: List<JsonElement> = emptyList(),
    @SerialName("tasks_no_date") val tasksNoDate: List<JsonElement> = emptyList(),
    @SerialName("time_blocks") val timeBlocks: List<JsonElement> = emptyList(),
    @SerialName("finance_summary") val financeSummary: JsonElement? = null,
    @SerialName("recurring_due") val recurringDue: List<JsonElement> = emptyList(),
    @SerialName("debts_upcoming") val debtsUpcoming: List<JsonElement> = emptyList(),
    @SerialName("net_worth_summary") val netWorthSummary: JsonElement? = null,
)
