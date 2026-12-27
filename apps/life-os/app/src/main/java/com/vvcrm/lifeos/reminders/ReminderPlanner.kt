package com.vvcrm.lifeos.reminders

import com.vvcrm.lifeos.data.LifeTask
import com.vvcrm.lifeos.util.DateTimeUtils

data class TaskReminder(
    val taskId: String,
    val title: String,
    val triggerAtMillis: Long,
)

fun planTaskReminders(tasks: List<LifeTask>, nowMillis: Long): List<TaskReminder> =
    tasks.mapNotNull { task ->
        if (task.status != "todo") return@mapNotNull null
        val instant = DateTimeUtils.parseIsoInstantOrNull(task.remindAt) ?: return@mapNotNull null
        val triggerAt = instant.toEpochMilli()
        if (triggerAt <= nowMillis) return@mapNotNull null
        TaskReminder(
            taskId = task.id,
            title = task.title,
            triggerAtMillis = triggerAt,
        )
    }.sortedBy { it.triggerAtMillis }
