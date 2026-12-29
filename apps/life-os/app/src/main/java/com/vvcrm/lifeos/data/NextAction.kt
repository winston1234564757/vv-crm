package com.vvcrm.lifeos.data

import com.vvcrm.lifeos.util.DateTimeUtils
import java.time.Instant
import java.time.ZoneId

internal enum class FocusReason { ACTIVE, OVERDUE, MISSED, TODAY, BACKLOG }

internal data class Suggestion(
    val task: LifeTask,
    val reason: FocusReason,
    val parent: LifeTask? = null,
)

internal data class ActionPlan(val ready: List<Suggestion>, val upcoming: LifeTask?)

internal data class ReturnChoices(val previous: LifeTask?, val alternatives: List<LifeTask>, val primary: LifeTask?)

internal fun returnChoices(plan: ActionPlan, previousTaskId: String?): ReturnChoices {
    val available = plan.ready.map { it.task }
    val previous = available.firstOrNull { it.id == previousTaskId }
    val primary = previous ?: available.firstOrNull()
    return ReturnChoices(previous, available.filterNot { it.id == primary?.id }.take(2), primary)
}

private val focusOrder = compareBy<Suggestion> { it.reason }
    .thenByDescending { maxOf(it.task.priority, it.parent?.priority ?: 0) }
    .thenBy { it.task.sortOrder }
    .thenBy { it.task.createdAt }
    .thenBy { it.task.id }

// Keep in sync with next-action.ts via tests/fixtures/life-os/next-action.json.
internal fun nextActions(
    tasks: List<LifeTask>,
    archived: Set<String>,
    now: Instant,
    zone: ZoneId,
): ActionPlan {
    val day = now.atZone(zone).toLocalDate()
    val open = tasks.associateBy { it.id }.values.filter {
        it.status == "todo" && it.title.isNotBlank() && it.projectId !in archived
    }
    val children = open.groupBy { it.parentTaskId }
    val future = mutableListOf<Pair<Instant, LifeTask>>()

    fun reason(task: LifeTask): FocusReason? {
        var missed = false
        if (task.scheduledStart != null || task.scheduledEnd != null) {
            val start = DateTimeUtils.parseIsoInstantOrNull(task.scheduledStart) ?: return null
            val end = DateTimeUtils.parseIsoInstantOrNull(task.scheduledEnd) ?: return null
            if (start >= end) return null
            if (start > now) {
                if (start.atZone(zone).toLocalDate() == day) future.add(start to task)
                return null
            }
            if (now < end) return FocusReason.ACTIVE
            missed = true
        }
        val due = DateTimeUtils.parseIsoDateOrNull(task.dueDate)
        return when {
            due != null && due > day -> null
            due != null && due < day -> FocusReason.OVERDUE
            missed -> FocusReason.MISSED
            due != null -> FocusReason.TODAY
            else -> FocusReason.BACKLOG
        }
    }

    // Respect the parent window and surface only one unfinished step per task.
    val ready = children[null].orEmpty().mapNotNull { root ->
        val rootReason = reason(root) ?: return@mapNotNull null
        val steps = children[root.id] ?: return@mapNotNull Suggestion(root, rootReason)
        val first = steps.mapNotNull { step ->
            reason(step)?.let { Suggestion(step, it, root) }
        }.minWithOrNull(focusOrder) ?: return@mapNotNull null
        first.copy(reason = minOf(first.reason, rootReason))
    }
    val upcoming = future.minWithOrNull(
        compareBy<Pair<Instant, LifeTask>> { it.first }.thenBy { it.second.id }
    )?.second
    return ActionPlan(ready.sortedWith(focusOrder), upcoming)
}
