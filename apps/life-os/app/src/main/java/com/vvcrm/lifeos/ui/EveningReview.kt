package com.vvcrm.lifeos.ui

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import java.time.LocalTime

internal data class EveningWindow(val start: String = "18:00", val end: String = "22:00") {
    fun isValid(): Boolean = timePattern.matches(start) && timePattern.matches(end) && start < end
    fun contains(time: LocalTime): Boolean =
        isValid() && time >= LocalTime.parse(start) && time < LocalTime.parse(end)

    companion object {
        private val timePattern = Regex("(?:[01][0-9]|2[0-3]):[0-5][0-9]")
    }
}

private class EveningReviewPreferences(context: Context, account: String) {
    private val preferences = context.getSharedPreferences("life_os_evening_review", Context.MODE_PRIVATE)
    private val key = account.trim().lowercase(java.util.Locale.ROOT)
    fun window(): EveningWindow = EveningWindow(
        start = preferences.getString("$key:start", null) ?: "18:00",
        end = preferences.getString("$key:end", null) ?: "22:00",
    ).takeIf(EveningWindow::isValid) ?: EveningWindow()

    fun save(window: EveningWindow) {
        preferences.edit().putString("$key:start", window.start).putString("$key:end", window.end).apply()
    }

    fun hiddenOn(date: String): Boolean = preferences.getString("$key:hidden", null) == date
    fun hide(date: String) { preferences.edit().putString("$key:hidden", date).apply() }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun EveningReviewCard(account: String, time: LocalTime, date: String, completed: Int, remaining: Int) {
    val context = LocalContext.current
    val preferences = remember(context, account) { EveningReviewPreferences(context, account) }
    var hidden by remember(preferences, date) { mutableStateOf(preferences.hiddenOn(date)) }
    var open by remember(preferences, date) { mutableStateOf(false) }
    if (hidden || !preferences.window().contains(time)) return

    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Rhythm.spaceMd), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
            Text("Вечірній огляд", style = MaterialTheme.typography.titleMedium)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RhythmAction("Оглянути день", { open = true }, section = RhythmSection.Plans, secondary = true)
                TextButton(onClick = { open = false; preferences.hide(date); hidden = true }) { Text("Приховати на сьогодні") }
            }
        }
    }
    if (open) {
        AlertDialog(
            onDismissRequest = { open = false },
            title = { Text("Вечірній огляд") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Виконано сьогодні: $completed")
                    Text("Залишилося на сьогодні: $remaining")
                }
            },
            confirmButton = { TextButton(onClick = { open = false }) { Text("Закрити") } },
        )
    }
}

@Composable
internal fun EveningReviewSettingsCard(account: String) {
    val context = LocalContext.current
    val prefs = remember(context, account) { EveningReviewPreferences(context, account) }
    var draft by remember(prefs) { mutableStateOf(prefs.window()) }
    var saved by remember(prefs) { mutableStateOf(false) }

    Card(modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(Rhythm.spaceMd), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
            Text("Час вечірнього огляду", style = MaterialTheme.typography.titleMedium)
            OutlinedTextField(draft.start, { draft = draft.copy(start = it.take(5)); saved = false },
                label = { Text("З · ГГ:ХХ") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(draft.end, { draft = draft.copy(end = it.take(5)); saved = false },
                label = { Text("До · ГГ:ХХ") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            if (!draft.isValid()) Text("Вкажи час завершення пізніше за початок у межах дня.")
            RhythmAction("Зберегти час огляду", { prefs.save(draft); saved = true },
                section = RhythmSection.Settings, enabled = draft.isValid(), secondary = true)
            if (saved) Text("Час збережено")
        }
    }
}
