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
    val fieldErrors: Map<String, String> = emptyMap(),
)

@Serializable
data class LifeSettings(
    val timezone: String = "Europe/Kyiv",
    @SerialName("week_starts_on") val weekStartsOn: Int = 1,
    val today: String = "",
)

@Serializable
data class RecurrenceRule(
    val freq: String = "daily",
    val interval: Int = 1,
)

@Serializable
data class LifeProject(
    val id: String,
    val name: String,
    val color: String? = null,
    @SerialName("sort_order") val sortOrder: Int = 0,
    @SerialName("archived_at") val archivedAt: String? = null,
    val passport: ProjectPassport? = null,
)

@Serializable data class ProjectCheckpoint(val title: String, val done: Boolean = false)
@Serializable data class ProjectField(val label: String, val value: String = "")

@Serializable data class ProjectPassport(
    val result: String = "",
    val criteria: List<ProjectCheckpoint> = emptyList(),
    val stages: List<ProjectCheckpoint> = emptyList(),
    @SerialName("budget_minor") val budgetMinor: Long? = null,
    @SerialName("next_action") val nextAction: String = "",
    @SerialName("pause_reason") val pauseReason: String = "",
    val metric: String = "",
    val description: String = "",
    val deadline: String = "",
    val resources: String = "",
    val risks: String = "",
    val notes: String = "",
    val hidden: List<String> = emptyList(),
    val baseline: List<String> = emptyList(),
    val later: List<ProjectCheckpoint> = emptyList(),
    val fields: List<ProjectField> = emptyList(),
)

fun ProjectPassport.asTemplate() = ProjectPassport(
    criteria = criteria.map { it.copy(done = false) },
    stages = stages.map { it.copy(done = false) },
    hidden = hidden, fields = fields.map { ProjectField(it.label) },
)

data class ProjectScope(val added: List<Int>, val removed: List<String>)
fun ProjectPassport.scopeChanges(): ProjectScope {
    val removed = baseline.toMutableList()
    val added = criteria.indices.filter { i ->
        val title = criteria[i].title.trim()
        baseline.isNotEmpty() && title.isNotEmpty() && !removed.remove(title)
    }
    return ProjectScope(added, removed)
}

@Serializable
data class LifeTask(
    val id: String,
    @SerialName("project_id") val projectId: String? = null,
    @SerialName("parent_task_id") val parentTaskId: String? = null,
    val title: String,
    val notes: String? = null,
    val status: String = "todo",
    val priority: Int = 0,
    @SerialName("due_date") val dueDate: String? = null,
    @SerialName("postponement_count") val postponementCount: Int = 0,
    @SerialName("postponement_reason") val postponementReason: String? = null,
    @SerialName("remind_at") val remindAt: String? = null,
    @SerialName("scheduled_start") val scheduledStart: String? = null,
    @SerialName("scheduled_end") val scheduledEnd: String? = null,
    @SerialName("recurrence_rule") val recurrenceRule: RecurrenceRule? = null,
    @SerialName("recurrence_series_id") val recurrenceSeriesId: String? = null,
    @SerialName("recurrence_anchor_date") val recurrenceAnchorDate: String? = null,
    @SerialName("completed_at") val completedAt: String? = null,
    @SerialName("sort_order") val sortOrder: Int = 0,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
)

internal fun LifeTask.needsPostponementReview() =
    status == "todo" && priority == 3 && postponementCount >= 3 && postponementReason == null

@Serializable
data class LifeTasksResponse(
    val tasks: List<LifeTask> = emptyList(),
)

@Serializable
data class LifeTaskDetailResponse(
    val task: LifeTask,
    val subtasks: List<LifeTask> = emptyList(),
)

@Serializable
data class LifeTaskMutationResponse(
    val task: LifeTask,
    @SerialName("next_task") val nextTask: LifeTask? = null,
)

@Serializable
data class LifeProjectsResponse(
    val projects: List<LifeProject> = emptyList(),
)

@Serializable
data class LifeProjectResponse(
    val project: LifeProject,
)

@Serializable
data class LifeDeleteResponse(
    val deleted: Boolean = true,
)

@Serializable
data class LifeBootstrapResponse(
    val settings: LifeSettings,
    val accounts: List<JsonElement> = emptyList(),
    val categories: List<JsonElement> = emptyList(),
    val projects: List<LifeProject> = emptyList(),
    @SerialName("system_categories") val systemCategories: JsonElement? = null,
)

@Serializable
data class LifeTodayResponse(
    val date: String,
    @SerialName("tasks_due") val tasksDue: List<LifeTask> = emptyList(),
    @SerialName("tasks_overdue") val tasksOverdue: List<LifeTask> = emptyList(),
    @SerialName("tasks_no_date") val tasksNoDate: List<LifeTask> = emptyList(),
    @SerialName("time_blocks") val timeBlocks: List<LifeTask> = emptyList(),
    @SerialName("finance_summary") val financeSummary: JsonElement? = null,
    @SerialName("recurring_due") val recurringDue: List<JsonElement> = emptyList(),
    @SerialName("debts_upcoming") val debtsUpcoming: List<JsonElement> = emptyList(),
    @SerialName("net_worth_summary") val netWorthSummary: JsonElement? = null,
)
