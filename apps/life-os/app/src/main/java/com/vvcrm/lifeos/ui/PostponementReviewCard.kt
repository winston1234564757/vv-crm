package com.vvcrm.lifeos.ui

import android.os.SystemClock
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.LifeTask
import kotlinx.coroutines.delay

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun PostponementReviewCard(task: LifeTask, enabled: Boolean, manual:Boolean=false, saveReason: (String) -> Unit) {
    var hint by remember(task.id) { mutableStateOf("") }
    var deadline by remember(task.id, task.postponementCount) { mutableStateOf<Long?>(null) }
    var remaining by remember(task.id, task.postponementCount) { mutableStateOf(300) }
    LaunchedEffect(deadline) {
        val end = deadline ?: return@LaunchedEffect
        do {
            remaining = ((end - SystemClock.elapsedRealtime() + 999) / 1000).toInt().coerceAtLeast(0)
            if (remaining > 0) delay(250)
        } while (remaining > 0)
    }
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(if(manual)"Що зараз заважає?" else "Перенесень · ${task.postponementCount}", style = MaterialTheme.typography.titleMedium)
            if (deadline == null) {
                TextButton(enabled = enabled, onClick = {
                    remaining = 300
                    deadline = SystemClock.elapsedRealtime() + 300_000
                }) { Text("5 хв зараз") }
            } else {
                Text(if (remaining == 0) "П’ять хвилин минули"
                    else "${remaining / 60}:${(remaining % 60).toString().padStart(2, '0')}")
                TextButton(onClick = { deadline = null }) {
                    Text(if (remaining > 0) "Зупинити таймер" else "Закрити таймер")
                }
            }
            if(!manual) Text("Причина перенесення", style = MaterialTheme.typography.labelLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for ((reason, label) in listOf(
                    "customers" to "Клієнти", "tired" to "Втома",
                    "unclear" to "Не знаю, з чого почати", "not_needed" to "Уже не треба",
                )) {
                    TextButton(enabled = enabled, onClick = {
                        if(!manual) saveReason(reason) else hint=when(reason) {
                            "customers" -> "Запиши в підзадачі, де зупинився. Повернися після клієнта."
                            "tired" -> "Обери одну легку дію. Якщо сил немає, залиш задачу відкритою й відпочинь."
                            "unclear" -> "Що можна побачити через п’ять хвилин? Додай цей результат як першу підзадачу."
                            else -> "Переглянь ціль. Якщо справа втратила сенс, її можна скасувати в деталях."
                        }
                    }) { Text(label) }
                }
            }
            if(manual && hint.isNotEmpty()) Text(hint)
        }
    }
}
