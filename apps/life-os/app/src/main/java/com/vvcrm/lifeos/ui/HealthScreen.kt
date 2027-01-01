package com.vvcrm.lifeos.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.SleepDay
import com.vvcrm.lifeos.ui.theme.LocalRhythmDarkTheme
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

private val healthLocale = Locale.forLanguageTag("uk-UA")
private val dayShort = DateTimeFormatter.ofPattern("EE", healthLocale)
private val dayLong = DateTimeFormatter.ofPattern("EEEE, d MMMM", healthLocale)
private fun duration(minutes: Int?): String = minutes?.let { "${it / 60} год ${it % 60} хв" } ?: "Немає запису"

@Composable
internal fun HealthScreen(state: LifeUiState, vm: LifeViewModel) {
    val plan = state.plan
    val writable = !state.offline && !state.saving && !state.loading && !state.planError
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Rhythm.spaceLg),
        verticalArrangement = Arrangement.spacedBy(Rhythm.spaceMd),
    ) {
        if (state.offline) RhythmNotice("Офлайн. Запис сну й відмітки звичок відновляться після підключення.", error = false)
        if (plan == null || state.planError || state.offline) {
            if (state.planError) RhythmNotice("Не вдалося завантажити здоров’я.", error = true)
            RhythmAction("Оновити", vm::refreshData, section = RhythmSection.Health,
                enabled = !state.loading && !state.saving, secondary = true)
        }
        if (plan == null) return@Column
        if(!state.offline && !state.planError) MeasurementsCard(plan,state.bootstrap?.settings?.timezone?:"Europe/Kyiv",writable,vm)
        if(!state.offline && !state.planError) MealLog(plan,vm,writable)

        val today = LocalDate.parse(plan.date)
        val todayMinutes = plan.body.sleep.takeIf { plan.body.night == plan.date && it > 0 }
        val savedDays = plan.sleepWeek.associateBy(SleepDay::day)
        val week = (6L downTo 0L).map { offset ->
            val date = today.minusDays(offset).toString()
            savedDays[date] ?: SleepDay(date, todayMinutes.takeIf { date == plan.date })
        }
        var selectedDay by rememberSaveable(plan.date) { mutableStateOf(plan.date) }
        val selected = week.firstOrNull { it.day == selectedDay } ?: week.last()
        var edit by rememberSaveable(plan.date) { mutableStateOf(false) }
        val accent = if (LocalRhythmDarkTheme.current) RhythmSection.Health.darkAccent else RhythmSection.Health.accent
        RhythmSummary(RhythmSection.Health) {
            Text(LocalDate.parse(selected.day).format(dayLong), style = MaterialTheme.typography.labelLarge)
            Text(duration(selected.minutes), style = MaterialTheme.typography.headlineMedium)
        }
        val logged = week.mapNotNull { it.minutes }
        SectionStats(SectionStat("Середній сон", duration(if (logged.isEmpty()) null else logged.sum() / logged.size)),
            SectionStat("Днів із записом", logged.size.toString() + " із " + week.size))
        Text("Сон за сім днів", style = MaterialTheme.typography.titleMedium)
        val maxMinutes = (week.mapNotNull { it.minutes }.maxOrNull() ?: 0).coerceAtLeast(480)
        Row(
            Modifier.fillMaxWidth().selectableGroup().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(Rhythm.spaceXs),
        ) {
            week.forEach { entry ->
                val date = LocalDate.parse(entry.day)
                val active = selected.day == entry.day
                Column(
                    Modifier.width(Rhythm.minimumTarget).clip(MaterialTheme.shapes.small)
                        .background(if (active) MaterialTheme.colorScheme.surfaceVariant else MaterialTheme.colorScheme.background)
                        .selectable(active, role = Role.RadioButton) { selectedDay = entry.day }
                        .semantics { contentDescription = "${date.format(dayLong)} · ${duration(entry.minutes)}" }
                        .padding(vertical = Rhythm.spaceSm),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    val height = ((entry.minutes ?: 0) * 64f / maxMinutes).coerceIn(4f, 64f).dp
                    Box(Modifier.height(64.dp).width(20.dp), contentAlignment = Alignment.BottomCenter) {
                        Box(Modifier.fillMaxWidth().height(height).clip(MaterialTheme.shapes.extraSmall)
                            .background(if (entry.minutes == null) MaterialTheme.colorScheme.outlineVariant else accent))
                    }
                    Text(date.format(dayShort), style = MaterialTheme.typography.labelMedium, color = if (active) accent else MaterialTheme.colorScheme.onSurface)
                }
            }
        }
        if (week.none { it.minutes != null }) Text("Записів сну за цей тиждень ще немає.", style = MaterialTheme.typography.bodyMedium)
        RhythmAction(if (todayMinutes == null) "Записати сон за сьогодні" else "Виправити сон за сьогодні", { edit = true },
            section = RhythmSection.Health, enabled = writable)

        Text("Звички на сьогодні", style = MaterialTheme.typography.titleMedium)
        if (plan.body.habits.isEmpty()) Text("Додай звички в налаштуваннях дня.", style = MaterialTheme.typography.bodyMedium)
        plan.body.habits.forEach { habit ->
            val done = plan.date in habit.days
            Row(Modifier.fillMaxWidth().selectable(done, enabled = writable, role = Role.Checkbox) {
                vm.savePlan(plan.revision, plan.body.mark(habit.id, plan.date))
            }, verticalAlignment = Alignment.CenterVertically) {
                Checkbox(done, onCheckedChange = null, enabled = writable, modifier = Modifier.padding(Rhythm.spaceMd))
                Text(habit.title, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            }
        }

        if (edit) {
            var hours by rememberSaveable(plan.date) { mutableStateOf(todayMinutes?.div(60)?.toString().orEmpty()) }
            var minutes by rememberSaveable(plan.date) { mutableStateOf(todayMinutes?.rem(60)?.toString().orEmpty()) }
            val h = hours.ifBlank { "0" }.toIntOrNull()
            val m = minutes.ifBlank { "0" }.toIntOrNull()
            val total = if (h != null && m != null && h in 0..24 && m in 0..59) h * 60 + m else null
            val valid = total != null && total in 1..1440
            AlertDialog(
                onDismissRequest = { if (!state.saving) edit = false },
                title = { Text("Сон за сьогодні") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
                        OutlinedTextField(hours, { hours = it.filter(Char::isDigit).take(2) }, label = { Text("Години") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, enabled = writable)
                        OutlinedTextField(minutes, { minutes = it.filter(Char::isDigit).take(2) }, label = { Text("Хвилини") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), singleLine = true, enabled = writable)
                        if (!valid && (hours.isNotEmpty() || minutes.isNotEmpty())) Text("Вкажи тривалість від 1 хв до 24 год.")
                        state.actionMessage?.let { Text(it) }
                    }
                },
                confirmButton = {
                    RhythmAction("Зберегти", {
                        vm.savePlan(plan.revision, plan.body.copy(sleep = total ?: return@RhythmAction, night = plan.date)) {
                            selectedDay = plan.date
                            edit = false
                        }
                    }, section = RhythmSection.Health, enabled = writable && valid)
                },
                dismissButton = { TextButton({ edit = false }, enabled = !state.saving) { Text("Скасувати") } },
            )
        }
    }
}
