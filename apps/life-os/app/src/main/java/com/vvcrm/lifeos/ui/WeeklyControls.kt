package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.DayPlan
import com.vvcrm.lifeos.data.WeeklyRhythm

@Composable
internal fun WeeklyControls(day: DayPlan, enabled: Boolean, save: (WeeklyRhythm) -> Unit) {
    val rhythm = day.body.rhythm
    val heavy = day.date in rhythm.shifts
    val count = day.shop?.todayCount ?: 0
    var expanded by remember(day.date) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth()) {
        if (heavy) Text("Мінімум дня виконано. Вечір вільний.", style = MaterialTheme.typography.titleMedium)
        else if (count > 0) Text("Чеків у CRM сьогодні · $count", style = MaterialTheme.typography.bodySmall)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            TextButton({ save(rhythm.changeShift(day.date)) }, enabled = enabled) {
                Text(if (heavy) "Скасувати позначку" else "Важка зміна")
            }
            TextButton({ expanded = !expanded }) {
                Text("Тиждень · ${rhythm.completed(day.date)}/${rhythm.blocks}")
            }
        }
        if (expanded) {
            Text("Стратегічні справи · ${rhythm.blocks} × ${rhythm.minutes} хв")
            Row {
                TextButton({ save(rhythm.addBlock(day.date)) }, enabled = enabled) { Text("Блок виконано") }
                if (day.date in rhythm.sessions) TextButton({ save(rhythm.undoBlock(day.date)) }, enabled = enabled) { Text("Скасувати") }
            }
            var blocks by remember(rhythm.blocks) { mutableIntStateOf(rhythm.blocks) }
            var minutes by remember(rhythm.minutes) { mutableIntStateOf(rhythm.minutes) }
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                TextButton({ blocks-- }, enabled = blocks > 1) { Text("−") }
                Text("Блоків · $blocks", Modifier.weight(1f))
                TextButton({ blocks++ }, enabled = blocks < 14) { Text("+") }
            }
            Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                TextButton({ minutes -= 5 }, enabled = minutes > 5) { Text("−") }
                Text("$minutes хв", Modifier.weight(1f))
                TextButton({ minutes += 5 }, enabled = minutes < 180) { Text("+") }
            }
            if (blocks != rhythm.blocks || minutes != rhythm.minutes)
                Button({ save(rhythm.copy(blocks=blocks, minutes=minutes)) }, enabled=enabled) { Text("Зберегти план") }
            Spacer(Modifier.height(8.dp))
        }
    }
}
