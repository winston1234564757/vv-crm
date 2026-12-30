package com.vvcrm.lifeos.ui

import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import com.vvcrm.lifeos.data.ProjectPassport
import com.vvcrm.lifeos.data.scopeChanges
import kotlinx.serialization.json.Json

internal val passportSaver = Saver<ProjectPassport, String>(
    save = { Json.encodeToString(ProjectPassport.serializer(), it) },
    restore = { Json.decodeFromString(ProjectPassport.serializer(), it) },
)

private val sections = mapOf(
    "description" to "Опис", "budget" to "Бюджет", "resources" to "Ресурси",
    "risks" to "Ризики", "notes" to "Рішення й нотатки", "stages" to "Етапи", "fields" to "Власні поля",
)

@Composable
internal fun PassportVisibility(data: ProjectPassport, update: (ProjectPassport) -> Unit) {
    var shown by rememberSaveable { mutableStateOf(false) }
    TextButton({ shown = !shown }) { Text(if (shown) "Згорнути налаштування" else "Видимі блоки") }
    if (shown) {
        Text("Приховані значення залишаться в паспорті.")
        sections.forEach { (key, label) ->
            val hidden = key in data.hidden
            FilterChip(!hidden, { update(data.copy(hidden = if (hidden) data.hidden - key else data.hidden + key)) },
                label = { Text(if (hidden) label else "✓  $label") })
        }
    }
}

@Composable
internal fun ProjectScopeEditor(data: ProjectPassport, update: (ProjectPassport) -> Unit) {
    if (data.baseline.isEmpty() && data.criteria.isNotEmpty()) {
        OutlinedButton({ update(data.copy(baseline = data.criteria.map { it.title.trim() })) },
            enabled = data.criteria.all { it.title.isNotBlank() }) { Text("Зафіксувати початкові критерії") }
    }
    if (data.baseline.isNotEmpty()) {
        var expanded by rememberSaveable { mutableStateOf(false) }
        TextButton({ expanded = !expanded }) { Text("На старті · ${data.baseline.size} / зараз · ${data.criteria.size}") }
        if (expanded) data.baseline.forEachIndexed { i, title -> Text("${i+1}. $title") }
        val changes = data.scopeChanges()
        changes.removed.forEach { Text("Вилучено або змінено · $it") }
        changes.added.forEach { i ->
            val row = data.criteria[i]
            Text("Додано · ${row.title}")
            TextButton({
                update(data.copy(criteria = data.criteria.filterIndexed { j, _ -> j != i }, later = data.later + row))
            }, enabled = data.later.size < 50) { Text("На наступний етап") }
        }
    }
    if (data.later.isNotEmpty()) Text("Наступний етап · ${data.later.size}", style = MaterialTheme.typography.titleSmall)
    data.later.forEachIndexed { i, row ->
        Text(row.title)
        TextButton({
            update(data.copy(criteria = data.criteria + row, later = data.later.filterIndexed { j, _ -> j != i }))
        }, enabled = data.criteria.size < 50) { Text("Повернути") }
    }
}
