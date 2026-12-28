package com.vvcrm.lifeos.data

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

data class TaskFormData(
    val title: String,
    val notes: String? = null,
    val projectId: String? = null,
    val parentTaskId: String? = null,
    val priority: Int = 0,
    val dueDate: String? = null,
    val remindAt: String? = null,
    val scheduledStart: String? = null,
    val scheduledEnd: String? = null,
    val recurrenceFreq: String? = null,
    val recurrenceInterval: Int = 1,
)

fun taskRecurrenceJson(freq: String?, interval: Int): JsonElement {
    val cleanFreq = freq?.trim()?.takeIf { it.isNotEmpty() } ?: return JsonNull
    return buildJsonObject {
        put("freq", cleanFreq)
        put("interval", interval.coerceIn(1, 99))
    }
}

fun taskCreateJson(id: String, data: TaskFormData): JsonObject = buildJsonObject {
    put("id", id)
    put("title", data.title.trim())
    data.notes?.trim()?.takeIf { it.isNotEmpty() }?.let { put("notes", it) }
    data.projectId?.takeIf { it.isNotEmpty() }?.let { put("project_id", it) }
    data.parentTaskId?.takeIf { it.isNotEmpty() }?.let { put("parent_task_id", it) }
    put("priority", data.priority.coerceIn(0, 3))
    data.dueDate?.takeIf { it.isNotEmpty() }?.let { put("due_date", it) }
    data.remindAt?.takeIf { it.isNotEmpty() }?.let { put("remind_at", it) }
    data.scheduledStart?.takeIf { it.isNotEmpty() }?.let { put("scheduled_start", it) }
    data.scheduledEnd?.takeIf { it.isNotEmpty() }?.let { put("scheduled_end", it) }
    val rule = taskRecurrenceJson(data.recurrenceFreq, data.recurrenceInterval)
    if (rule !is JsonNull) {
        put("recurrence_rule", rule)
    }
}

fun taskUpdateJson(data: TaskFormData, status: String? = null): JsonObject = buildJsonObject {
    put("title", data.title.trim())
    put("notes", data.notes?.trim()?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull)
    put("project_id", data.projectId?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull)
    put("priority", data.priority.coerceIn(0, 3))
    put("due_date", data.dueDate?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull)
    put("remind_at", data.remindAt?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull)
    put("scheduled_start", data.scheduledStart?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull)
    put("scheduled_end", data.scheduledEnd?.takeIf { it.isNotEmpty() }?.let(::JsonPrimitive) ?: JsonNull)
    put("recurrence_rule", taskRecurrenceJson(data.recurrenceFreq, data.recurrenceInterval))
    if (status != null) {
        put("status", status)
    }
}

fun projectCreateJson(
    id: String,
    name: String,
    color: String? = null,
    sortOrder: Int = 0,
    passport: ProjectPassport? = null,
): JsonObject = buildJsonObject {
    put("id", id)
    put("name", name.trim())
    color?.trim()?.takeIf { it.isNotEmpty() }?.let { put("color", it) }
    put("sort_order", sortOrder)
    passport?.let { put("passport", passportJson.encodeToJsonElement(ProjectPassport.serializer(), it)) }
}

private val passportJson = kotlinx.serialization.json.Json { encodeDefaults = true }

fun projectUpdateJson(name: String? = null, archived: Boolean? = null, passport: ProjectPassport? = null): JsonObject = buildJsonObject {
    name?.trim()?.takeIf { it.isNotEmpty() }?.let { put("name", it) }
    if (archived != null) {
        put("archived", archived)
    }
    passport?.let { put("passport", passportJson.encodeToJsonElement(ProjectPassport.serializer(), it)) }
}
