package com.vvcrm.lifeos.ui

import android.app.DatePickerDialog
import android.app.TimePickerDialog
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Clear
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.needsPostponementReview
import com.vvcrm.lifeos.data.TaskFormData
import com.vvcrm.lifeos.util.DateTimeUtils
import com.vvcrm.lifeos.ui.theme.RhythmSection
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.UUID

@Composable
fun TaskEditorScreen(
    taskId: String?,
    state: LifeUiState,
    viewModel: LifeViewModel,
    onBack: () -> Unit,
    onOpenTask: (String) -> Unit,
    initialProject:String?=null,
) {
    val context = LocalContext.current
    val profileZone = state.bootstrap?.settings?.timezone
    val systemZone = remember(profileZone) {
        runCatching { profileZone?.let(ZoneId::of) }.getOrNull() ?: ZoneId.systemDefault()
    }
    val isNew = taskId == null
    val controlsEnabled = !state.offline && !state.saving && !state.loading
    val createId = rememberSaveable(taskId) { UUID.randomUUID().toString() }

    LaunchedEffect(taskId) {
        if (taskId != null) {
            viewModel.loadTaskDetail(taskId)
        } else {
            viewModel.clearTaskDetail()
        }
    }

    val existing = if (!isNew) state.detailTask?.takeIf { it.id == taskId } else null

    var title by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.title.orEmpty()) }
    var notes by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.notes.orEmpty()) }
    var projectId by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.projectId ?: initialProject) }
    var priority by rememberSaveable(taskId, existing?.updatedAt) { mutableIntStateOf(existing?.priority ?: 0) }
    var status by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.status ?: "todo") }
    var dueDate by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.dueDate) }
    var remindAt by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.remindAt) }
    var scheduledStart by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.scheduledStart) }
    var scheduledEnd by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.scheduledEnd) }
    var recurrenceEnabled by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.recurrenceRule != null) }
    var recurrenceFreq by rememberSaveable(taskId, existing?.updatedAt) { mutableStateOf(existing?.recurrenceRule?.freq ?: "daily") }
    var recurrenceInterval by rememberSaveable(taskId, existing?.updatedAt) {
        mutableStateOf((existing?.recurrenceRule?.interval ?: 1).toString())
    }
    var localError by remember { mutableStateOf<String?>(null) }
    var showDeleteConfirm by remember { mutableStateOf(false) }
    var newSubtaskTitle by remember { mutableStateOf("") }

    val projects = state.bootstrap?.projects.orEmpty()

    fun pickDate(current: String?, onPicked: (String) -> Unit) {
        val base = DateTimeUtils.parseIsoDateOrNull(current) ?: LocalDate.now()
        DatePickerDialog(
            context,
            { _, year, month, day ->
                onPicked(LocalDate.of(year, month + 1, day).toString())
            },
            base.year,
            base.monthValue - 1,
            base.dayOfMonth,
        ).show()
    }

    fun pickDateTime(currentIso: String?, onPicked: (String) -> Unit) {
        val baseInstant = DateTimeUtils.parseIsoInstantOrNull(currentIso)
        val base = baseInstant?.atZone(systemZone) ?: ZonedDateTime.now(systemZone).plusHours(1)
        DatePickerDialog(
            context,
            { _, year, month, day ->
                TimePickerDialog(
                    context,
                    { _, hour, minute ->
                        onPicked(DateTimeUtils.toUtcIso(LocalDate.of(year, month + 1, day), hour, minute, systemZone))
                    },
                    base.hour,
                    base.minute,
                    true,
                ).show()
            },
            base.year,
            base.monthValue - 1,
            base.dayOfMonth,
        ).show()
    }

    fun buildValidatedForm(): TaskFormData? {
        if (title.isBlank()) {
            localError = "Вкажіть назву задачі"
            return null
        }
        val hasStart = !scheduledStart.isNullOrBlank()
        val hasEnd = !scheduledEnd.isNullOrBlank()
        if (hasStart != hasEnd) {
            localError = "Для тайм-блоку вкажіть і початок, і кінець"
            return null
        }
        if (hasStart && hasEnd) {
            val s = DateTimeUtils.parseIsoInstantOrNull(scheduledStart)
            val e = DateTimeUtils.parseIsoInstantOrNull(scheduledEnd)
            if (s == null || e == null || !e.isAfter(s)) {
                localError = "Кінець тайм-блоку має бути пізніше за початок"
                return null
            }
        }
        val interval = recurrenceInterval.toIntOrNull() ?: 1
        if (recurrenceEnabled) {
            if (dueDate.isNullOrBlank()) {
                localError = "Для повторюваної задачі потрібна дата виконання"
                return null
            }
            if (interval !in 1..99) {
                localError = "Інтервал повторення має бути від 1 до 99"
                return null
            }
        }
        localError = null
        return TaskFormData(
            title = title.trim(),
            notes = notes.trim().takeIf { it.isNotEmpty() },
            projectId = projectId,
            priority = priority,
            dueDate = dueDate,
            remindAt = remindAt,
            scheduledStart = scheduledStart,
            scheduledEnd = scheduledEnd,
            recurrenceFreq = if (recurrenceEnabled) recurrenceFreq else null,
            recurrenceInterval = interval.coerceIn(1, 99),
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (state.offline) {
            OfflineBanner(cachedAtMillis = state.cachedAtMillis)
        }
        if (!isNew && state.detailLoading && existing == null) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(24.dp),
                horizontalArrangement = Arrangement.Center,
            ) {
                CircularProgressIndicator()
            }
            return@Column
        }
        if (localError != null) {
            Text(localError!!, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }
        if (existing?.parentTaskId != null) {
            val parentTitle = state.tasks.find { it.id == existing.parentTaskId }?.title ?: "Батьківська задача"
            OutlinedButton(onClick = { onOpenTask(existing.parentTaskId) }, modifier = Modifier.fillMaxWidth()) {
                Text("↑ $parentTitle")
            }
        }

        SectionLead(com.vvcrm.lifeos.ui.theme.RhythmSection.Tasks, if (isNew) "Нова задача" else "Задача",
            when (status) { "done" -> "Виконана"; "cancelled" -> "Скасована"; else -> "Активна" } +
                " · " + (dueDate?.split("-")?.reversed()?.joinToString(".") ?: "Без дати"))
        if (existing?.needsPostponementReview() == true) {
            PostponementReviewCard(existing, controlsEnabled) { viewModel.savePostponementReason(existing, it) }
        } else if (existing?.status=="todo") {
            var help by rememberSaveable(existing.id) { mutableStateOf(false) }
            TextButton({help=!help}) {Text(if(help)"Згорнути підказку" else "Я застряг")}
            if(help) PostponementReviewCard(existing, true, manual=true) {}
        }

        OutlinedTextField(
            value = title,
            onValueChange = { title = it },
            label = { Text("Назва задачі") },
            modifier = Modifier.fillMaxWidth(),
            enabled = controlsEnabled,
            singleLine = true,
        )

        OutlinedTextField(
            value = notes,
            onValueChange = { notes = it },
            label = { Text("Нотатки") },
            modifier = Modifier.fillMaxWidth(),
            enabled = controlsEnabled,
            minLines = 3,
        )

        if (!isNew) {
            Text("Статус", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                listOf("todo" to "В роботі", "done" to "Виконано", "cancelled" to "Скасовано").forEach { (k, label) ->
                    FilterChip(
                        selected = status == k,
                        onClick = { status = k },
                        enabled = controlsEnabled,
                        label = { Text(label) },
                    )
                }
            }
        }

        Text("Пріоритет", style = MaterialTheme.typography.labelLarge)
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            listOf(0 to "Немає", 1 to "Низький", 2 to "Середній", 3 to "Високий").forEach { (level, label) ->
                FilterChip(
                    selected = priority == level,
                    onClick = { priority = level },
                    enabled = controlsEnabled,
                    label = { Text(label) },
                )
            }
        }

        if (projects.isNotEmpty() && existing?.parentTaskId == null) {
            Text("Проєкт", style = MaterialTheme.typography.labelLarge)
            Row(
                modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                FilterChip(
                    selected = projectId == null,
                    onClick = { projectId = null },
                    enabled = controlsEnabled,
                    label = { Text("Без проєкту") },
                )
                projects.forEach { project ->
                    FilterChip(
                        selected = projectId == project.id,
                        onClick = { projectId = project.id },
                        enabled = controlsEnabled,
                        label = { Text(project.name) },
                    )
                }
            }
        }

        DateTimePickerRow(
            label = "Дата виконання",
            value = dueDate?.let(DateTimeUtils::formatDueDate) ?: "Не задано",
            hasValue = dueDate != null,
            enabled = controlsEnabled,
            onPick = { pickDate(dueDate) { dueDate = it } },
            onClear = { dueDate = null },
        )

        DateTimePickerRow(
            label = "Нагадування",
            value = remindAt?.let { DateTimeUtils.toLocalDateTime(it, systemZone) } ?: "Не задано",
            hasValue = remindAt != null,
            enabled = controlsEnabled,
            onPick = { pickDateTime(remindAt) { remindAt = it } },
            onClear = { remindAt = null },
        )

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Тайм-блок", style = MaterialTheme.typography.titleSmall)
                DateTimePickerRow(
                    label = "Початок",
                    value = scheduledStart?.let { DateTimeUtils.toLocalDateTime(it, systemZone) } ?: "Не задано",
                    hasValue = scheduledStart != null,
                    enabled = controlsEnabled,
                    onPick = { pickDateTime(scheduledStart) { scheduledStart = it } },
                    onClear = { scheduledStart = null },
                )
                DateTimePickerRow(
                    label = "Кінець",
                    value = scheduledEnd?.let { DateTimeUtils.toLocalDateTime(it, systemZone) } ?: "Не задано",
                    hasValue = scheduledEnd != null,
                    enabled = controlsEnabled,
                    onPick = { pickDateTime(scheduledEnd ?: scheduledStart) { scheduledEnd = it } },
                    onClear = { scheduledEnd = null },
                )
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Повторення", style = MaterialTheme.typography.titleSmall)
                    Switch(
                        checked = recurrenceEnabled,
                        onCheckedChange = { recurrenceEnabled = it },
                        enabled = controlsEnabled,
                    )
                }
                if (recurrenceEnabled) {
                    Row(
                        modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        listOf(
                            "daily" to "Щодня",
                            "weekly" to "Щотижня",
                            "monthly" to "Щомісяця",
                            "yearly" to "Щороку",
                        ).forEach { (freq, label) ->
                            FilterChip(
                                selected = recurrenceFreq == freq,
                                onClick = { recurrenceFreq = freq },
                                enabled = controlsEnabled,
                                label = { Text(label) },
                            )
                        }
                    }
                    OutlinedTextField(
                        value = recurrenceInterval,
                        onValueChange = { recurrenceInterval = it.filter(Char::isDigit).take(2) },
                        label = { Text("Інтервал (1–99)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        enabled = controlsEnabled,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Text(
                        "Наступний екземпляр створюється після позначення задачі як виконаної.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (!isNew && existing?.recurrenceRule != null && recurrenceEnabled) {
                    TextButton(
                        onClick = { recurrenceEnabled = false },
                        enabled = controlsEnabled,
                    ) {
                        Text("Зупинити повторення")
                    }
                }
            }
        }

        RhythmAction(
            label = if (state.saving) "Зберігаємо…" else if (isNew) "Створити задачу" else "Зберегти зміни",
            onClick = {
                val form = buildValidatedForm() ?: return@RhythmAction
                if (isNew) {
                    viewModel.createTask(form, id = createId, onDone = onBack)
                } else {
                    viewModel.updateTask(taskId, form, status = status, onDone = onBack)
                }
            },
            enabled = controlsEnabled,
            modifier = Modifier.fillMaxWidth(),
            section = RhythmSection.Tasks,
        )

        if (!isNew && existing != null) {
            if (existing.parentTaskId == null) {
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Підзадачі (${state.detailSubtasks.size})", style = MaterialTheme.typography.titleSmall)
                        state.detailSubtasks.forEach { sub ->
                            TaskRowCard(
                                task = sub,
                                projectName = null,
                                enabled = controlsEnabled,
                                onOpen = { onOpenTask(sub.id) },
                                onToggle = {
                                    val next = if (sub.status == "done") "todo" else "done"
                                    viewModel.setTaskStatus(sub.id, next, reloadDetailId = existing.id)
                                },
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            OutlinedTextField(
                                value = newSubtaskTitle,
                                onValueChange = { newSubtaskTitle = it },
                                label = { Text("Нова підзадача") },
                                singleLine = true,
                                enabled = controlsEnabled,
                                modifier = Modifier.weight(1f),
                            )
                            Button(
                                onClick = {
                                    viewModel.createSubtask(existing.id, newSubtaskTitle) {
                                        newSubtaskTitle = ""
                                    }
                                },
                                enabled = controlsEnabled && newSubtaskTitle.isNotBlank(),
                            ) {
                                Text("Додати")
                            }
                        }
                    }
                }
            }

            OutlinedButton(
                onClick = { showDeleteConfirm = true },
                enabled = controlsEnabled,
                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text("Видалити задачу")
            }
        }

        Spacer(Modifier.height(24.dp))
    }

    if (showDeleteConfirm && taskId != null) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Видалити задачу?") },
            text = { Text("Задача та її підзадачі будуть видалені.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDeleteConfirm = false
                        viewModel.deleteTask(taskId, onDone = onBack)
                    }
                ) {
                    Text("Видалити", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) { Text("Скасувати") }
            },
        )
    }
}

@Composable
private fun DateTimePickerRow(
    label: String,
    value: String,
    hasValue: Boolean,
    enabled: Boolean,
    onPick: () -> Unit,
    onClear: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        OutlinedButton(
            onClick = onPick,
            enabled = enabled,
            modifier = Modifier.weight(1f),
        ) {
            Text("$label: $value")
        }
        if (hasValue) {
            IconButton(onClick = onClear, enabled = enabled) {
                Icon(Icons.Outlined.Clear, contentDescription = "Очистити $label")
            }
        }
    }
}
