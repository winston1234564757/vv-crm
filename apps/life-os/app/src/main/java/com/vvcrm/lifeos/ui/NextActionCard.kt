package com.vvcrm.lifeos.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.vvcrm.lifeos.R
import com.vvcrm.lifeos.data.FocusReason
import com.vvcrm.lifeos.data.LifeTask
import com.vvcrm.lifeos.data.nextActions
import com.vvcrm.lifeos.util.DateTimeUtils
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.coroutines.delay

@Composable
internal fun rememberPlanTime(): Instant {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val time by produceState(Instant.now(), lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
            while (true) {
                value = Instant.now()
                delay(60_000L - value.toEpochMilli() % 60_000L)
            }
        }
    }
    return time
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun NextActionCard(
    tasks: List<LifeTask>,
    archived: Set<String>,
    now: Instant,
    zone: ZoneId,
    enabled: Boolean,
    onOpen: (String) -> Unit,
    onDone: (LifeTask) -> Unit,
    onNew: () -> Unit,
    onIdea: (String) -> Unit,
) {
    val plan = remember(tasks, archived, now, zone) { nextActions(tasks, archived, now, zone) }
    val firstId = plan.ready.firstOrNull()?.task?.id
    var choice by rememberSaveable(firstId) { mutableStateOf<String?>(null) }
    val index = plan.ready.indexOfFirst { it.task.id == choice }.coerceAtLeast(0)
    val current = plan.ready.getOrNull(index)
    val task = current?.task
    var stuck by rememberSaveable(task?.id) { mutableStateOf(false) }
    val upcoming = plan.upcoming
    var idea by rememberSaveable { mutableStateOf<String?>(null) }
    Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(MaterialTheme.colorScheme.surface,MaterialTheme.colorScheme.primaryContainer))).padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (current != null && task != null) {
                val reason = when (current.reason) {
                    FocusReason.ACTIVE -> "Зараз за планом"
                    FocusReason.OVERDUE -> "Термін минув"
                    FocusReason.MISSED -> "Часовий блок завершився"
                    FocusReason.TODAY -> "На сьогодні"
                    FocusReason.BACKLOG -> "Без дати"
                }
                val important = maxOf(task.priority, current.parent?.priority ?: 0) == 3
                Text(
                    if (important) "$reason · Високий пріоритет" else reason,
                    style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary,
                )
                current.parent?.let {
                    Text(it.title, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Text(task.title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                if (stuck) {
                    Text(if (current.parent != null) "Зосередься тільки на цьому кроці. Решту залиш на потім."
                         else "Спробуй попрацювати дві хвилини. Якщо справа завелика, відкрий її й додай одну підзадачу.")
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    Button(onClick = { onOpen(task.id) }, modifier = Modifier.heightIn(min = 48.dp)) {
                        Text("До справи")
                    }
                    TextButton(onClick = { stuck = !stuck }, modifier = Modifier.heightIn(min = 48.dp)) {
                        Text(if (stuck) "До плану" else "Я застряг")
                    }
                    IconButton(onClick = { onDone(task) }, enabled = enabled) {
                        Icon(Icons.Outlined.Check, contentDescription = "Завершити «${task.title}»")
                    }
                }
                if (stuck && plan.ready.size > 1) {
                    OutlinedButton(
                        onClick = { choice = plan.ready[(index + 1) % plan.ready.size].task.id },
                        modifier = Modifier.heightIn(min = 48.dp),
                    ) { Text("Інша справа") }
                }
            } else {
                Text(if (upcoming != null) "Є вікно до наступної справи" else "З чого почнемо?",style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                if (enabled) TextButton(onClick = onNew, modifier = Modifier.heightIn(min = 48.dp)) { Text("+ Своя задача") }
            }
            if (enabled && (task == null || stuck)) {
                Text("Є кілька вільних хвилин у магазині?",style=MaterialTheme.typography.bodyMedium)
                FlowRow(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    listOf("5 хв · OLX" to "Оновити ціну в одному оголошенні OLX",
                        "10 хв · Фото" to "Сфотографувати один товар для сайту",
                        "15 хв · Допис" to "Написати короткий допис про новинки магазину",
                        "30 хв · Сайт" to "Оновити картку товару на сайті").forEach { (label, title) ->
                        SuggestionChip(onClick={idea=title},label={Text(label)})
                    }
                }
            }
            if (upcoming != null) {
                HorizontalDivider()
                TextButton(onClick = { onOpen(upcoming.id) }, modifier = Modifier.heightIn(min = 48.dp)) {
                    Text("Далі о ${DateTimeUtils.formatTime(upcoming.scheduledStart, zone)} · ${upcoming.title}")
                }
            }
        }
    }
    idea?.let { value ->
        AlertDialog(onDismissRequest={idea=null},title={Text("Справа на сьогодні")},
            text={OutlinedTextField(value,{idea=it.take(200)},label={Text("Що зробити?")})},
            confirmButton={TextButton(enabled=enabled && value.isNotBlank(),onClick={
                onIdea(value.trim()); idea=null
            }){Text("Додати на сьогодні")}},
            dismissButton={TextButton(onClick={idea=null}){Text("Скасувати")}})
    }
}
