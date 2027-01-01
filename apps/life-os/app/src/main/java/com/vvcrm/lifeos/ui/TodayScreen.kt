package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.sizeIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.NotificationsActive
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.data.LifeTask
import com.vvcrm.lifeos.util.DateTimeUtils
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Composable
fun TodayScreen(
    vm: com.vvcrm.lifeos.LifeViewModel,
    navigate: (String) -> Unit,
    state: LifeUiState,
    onRetry: () -> Unit,
    onNew: () -> Unit,
    onOpenTask: (String) -> Unit,
    onToggleTask: (LifeTask) -> Unit,
) {
    val error = state.error
    val bootstrap = state.bootstrap
    val today = state.today
    val profileZone = remember(bootstrap?.settings?.timezone) {
        runCatching { ZoneId.of(bootstrap?.settings?.timezone ?: "Europe/Kyiv") }
            .getOrElse { ZoneId.systemDefault() }
    }
    val now = rememberPlanTime()
    val localTime = now.atZone(profileZone)
    val date = localTime.toLocalDate().toString()
    val stale = today != null && today.date != date
    var returning by rememberSaveable(state.email, date) { mutableStateOf(false) }
    val visits=androidx.compose.ui.platform.LocalContext.current.getSharedPreferences("life_day_visits",android.content.Context.MODE_PRIVATE)
    LaunchedEffect(state.email,date,stale,state.offline,today?.date){
        if(state.email.isNotEmpty()&&!state.offline&&!stale&&today?.date==date){
            val previous=visits.getString(state.email,null)
            if(previous!=null && previous<=localTime.toLocalDate().minusDays(7).toString())returning=true
            visits.edit().putString(state.email,date).apply()
        }
    }
    var deferredOpen by rememberSaveable(state.email, date) { mutableStateOf(false) }
    LaunchedEffect(date, stale) {
        if (stale && !state.offline && !state.loading) onRetry()
    }
    val projects = bootstrap?.projects
    val archived = remember(projects) {
        projects.orEmpty().filter { it.archivedAt != null }.map { it.id }.toSet()
    }
    val projectNames = remember(projects) {
        projects?.associate { it.id to it.name }.orEmpty()
    }
    val controlsEnabled = !state.offline && !state.saving && !state.loading

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 0.dp, end = 0.dp, top = 0.dp, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (state.offline) {
            item(key = "offline_banner", contentType = "banner") {
                OfflineBanner(cachedAtMillis = state.cachedAtMillis)
            }
        }
        if (error != null) {
            item(key = "error_banner", contentType = "banner") {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        error,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.padding(12.dp),
                    )
                }
            }
        }

        if (bootstrap != null) {
            item(key = "dashboard") {
                Morning(state,vm,now,profileZone,archived,navigate,onOpenTask,returning) {
                    if(state.tasksCachedAtMillis != null && error==null){
                        if(!returning)NextActionCard(state.tasks, archived, now, profileZone, controlsEnabled, onOpenTask, onToggleTask, onNew) {
                            vm.createTask(com.vvcrm.lifeos.data.TaskFormData(title=it, dueDate=date))
                        }
                        ReturnOverview(vm, state, archived, now, profileZone, onOpenTask, returning) { returning = !returning }
                    }
                }
            }
        }
        val overdue = today?.tasksOverdue.orEmpty()
        if (overdue.isNotEmpty()) {
            item(key = "sec_overdue", contentType = "section") {
                OutlinedButton(onClick = { deferredOpen = !deferredOpen }, modifier = Modifier.fillMaxWidth()) {
                    Text(if (deferredOpen) "Згорнути · ${overdue.size}" else "Розібрати пізніше · ${overdue.size}")
                }
            }
            if (deferredOpen) items(overdue, key = { "ov_${it.id}" }, contentType = { "task_row" }) { task ->
                TaskRowCard(
                    task = task,
                    projectName = task.projectId?.let { projectNames[it] },
                    enabled = controlsEnabled,
                    onOpen = { onOpenTask(task.id) },
                    onToggle = { onToggleTask(task) },
                )
            }
        }
        val plan = state.plan
        item(key="offline_thoughts"){OfflineThoughts(state,vm)}
        if(plan!=null && !state.offline && !state.planError && plan.date==date){
            item(key="area_commitments") {
                DayCommitments(plan,"",controlsEnabled,navigate){ vm.savePlan(plan.revision,it) }
            }
            item(key="day_guide"){DayGuideCard(plan,vm,!state.loading&&!state.saving,navigate)}
            item(key="my_areas"){Column(Modifier.padding(horizontal=12.dp)){AreaBoard(plan,navigate,home=true)}}
            item(key="day_setup"){SetupSteps(plan.body,!state.loading&&!state.saving,navigate){next->
                vm.savePlan(plan.revision,next){}
            }}
        }
        if (state.email.isNotBlank() && !state.offline && error == null && today?.date == date && plan?.date == date &&
            date !in plan.body.rhythm.shifts && plan.guide?.focusId!="rest") {
            item(key = "evening_review") {
                EveningReviewCard(state.email, localTime.toLocalTime(), date, plan.completed, today.tasksDue.size)
            }
        }
        if (stale) {
            item(key = "stale_day") {
                EmptySectionHint("Нижче — збережений план за ${DateTimeUtils.formatDueDate(today?.date)}")
            }
        }

        if (state.loading && today == null) {
            item(key = "loading", contentType = "loading") {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(24.dp),
                    horizontalArrangement = Arrangement.Center,
                ) {
                    CircularProgressIndicator()
                }
            }
        } else {
            val timeBlocks = today?.timeBlocks.orEmpty()
            if (timeBlocks.isNotEmpty()) {
                item(key = "sec_time_blocks", contentType = "section") {
                    SectionHeader("Тайм-блоки", timeBlocks.size)
                }
                items(
                    items = timeBlocks,
                    key = { "tb_${it.id}" },
                    contentType = { "time_block" },
                ) { task ->
                    TimeBlockCard(
                        task = task,
                        zone = profileZone,
                        projectName = task.projectId?.let { projectNames[it] },
                        onClick = { onOpenTask(task.id) },
                    )
                }
            }

            val dueToday = today?.tasksDue.orEmpty()
            item(key = "sec_due", contentType = "section") {
                if (dueToday.isNotEmpty()) SectionHeader("На сьогодні", dueToday.size)
            }
            if (dueToday.isEmpty()) {
                item(key = "empty_due", contentType = "empty") {
                    if (state.tasksCachedAtMillis == null) EmptySectionHint("На сьогодні задач немає")
                }
            } else {
                items(
                    items = dueToday,
                    key = { "due_${it.id}" },
                    contentType = { "task_row" },
                ) { task ->
                    TaskRowCard(
                        task = task,
                        projectName = task.projectId?.let { projectNames[it] },
                        enabled = controlsEnabled,
                        onOpen = { onOpenTask(task.id) },
                        onToggle = { onToggleTask(task) },
                    )
                }
            }

            val noDate = today?.tasksNoDate.orEmpty()
            if (noDate.isNotEmpty()) {
                item(key = "sec_no_date", contentType = "section") {
                    SectionHeader("Без дати", noDate.size)
                }
                items(
                    items = noDate,
                    key = { "nd_${it.id}" },
                    contentType = { "task_row" },
                ) { task ->
                    TaskRowCard(
                        task = task,
                        projectName = task.projectId?.let { projectNames[it] },
                        enabled = controlsEnabled,
                        onOpen = { onOpenTask(task.id) },
                        onToggle = { onToggleTask(task) },
                    )
                }
            }
        }

        if (state.offline || error != null) {
            item(key = "retry_btn", contentType = "action") {
                Spacer(Modifier.height(4.dp))
                Button(onClick = onRetry, modifier = Modifier.fillMaxWidth()) {
                    Text("Оновити")
                }
            }
        }
    }
}

@Composable
internal fun OfflineBanner(cachedAtMillis: Long?) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.tertiaryContainer),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(
                "Офлайн · дані станом на ${formatCacheTime(cachedAtMillis)}",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onTertiaryContainer,
            )
            Text(
                "Створення й редагування недоступні без мережі.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onTertiaryContainer,
            )
        }
    }
}

@Composable
internal fun SectionHeader(title: String, count: Int) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            title,
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.SemiBold,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Text(
            "$count",
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
internal fun EmptySectionHint(text: String) {
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Text(
            text,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(16.dp),
        )
    }
}

@Composable
private fun TimeBlockCard(
    task: LifeTask,
    zone: ZoneId,
    projectName: String?,
    onClick: () -> Unit,
) {
    val start = DateTimeUtils.formatTime(task.scheduledStart, zone)
    val end = DateTimeUtils.formatTime(task.scheduledEnd, zone)
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(12.dp).fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                text = "$start–$end",
                style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSecondaryContainer,
            )
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    task.title,
                    style = MaterialTheme.typography.bodyLarge,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    color = MaterialTheme.colorScheme.onSecondaryContainer,
                )
                if (projectName != null) {
                    Text(
                        projectName,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSecondaryContainer.copy(alpha = 0.8f),
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TaskRowCard(
    task: LifeTask,
    projectName: String?,
    enabled: Boolean,
    onOpen: () -> Unit,
    onToggle: () -> Unit,
) {
    val isDone = task.status == "done"
    val priorityLabel = when (task.priority) {
        3 -> "Високий"
        2 -> "Середній"
        1 -> "Низький"
        else -> null
    }
    Card(
        onClick = onOpen,
        colors = CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(18.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .sizeIn(minHeight = 56.dp)
                .padding(horizontal = 4.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            androidx.compose.material3.IconToggleButton(checked=isDone,onCheckedChange={onToggle()},enabled=enabled) {
                Surface(shape=CircleShape,modifier=Modifier.size(24.dp),
                    border=BorderStroke(2.dp,if(isDone) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline),
                    color=if(isDone) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.surface) {
                    if(isDone) Text("✓",color=MaterialTheme.colorScheme.onPrimary,fontWeight=FontWeight.Bold,
                        textAlign=androidx.compose.ui.text.style.TextAlign.Center)
                }
            }
            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                Text(
                    text = task.title,
                    fontWeight=FontWeight.SemiBold,
                    style = MaterialTheme.typography.bodyLarge,
                    textDecoration = if (isDone) TextDecoration.LineThrough else null,
                    color = if (isDone) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                FlowRow(
                    modifier = Modifier.padding(top = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    if (task.dueDate != null) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                        ) {
                            Icon(
                                Icons.Outlined.Event,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(15.dp),
                            )
                            Text(
                                DateTimeUtils.formatDueDate(task.dueDate),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                    if (projectName != null) {
                        Text(
                            projectName,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                    if (priorityLabel != null) {
                        Text(
                            priorityLabel,
                            style = MaterialTheme.typography.labelSmall,
                            color = if (task.priority == 3) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    if (task.recurrenceRule != null) {
                        Icon(
                            Icons.Outlined.Repeat,
                            contentDescription = "Повторювана задача",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    if (task.remindAt != null) {
                        Icon(
                            Icons.Outlined.NotificationsActive,
                            contentDescription = "Є нагадування",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

internal fun formatCacheTime(millis: Long?): String {
    if (millis == null || millis <= 0L) return "—"
    val formatter = DateTimeFormatter.ofPattern("dd.MM HH:mm")
    return Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).format(formatter)
}
