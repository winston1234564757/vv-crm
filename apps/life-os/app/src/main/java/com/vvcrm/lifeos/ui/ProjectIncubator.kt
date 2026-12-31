package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import kotlinx.coroutines.delay
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

@Composable
internal fun ProjectIncubator(
    day: DayPlan, projects: List<LifeProject>, tasks: List<LifeTask>, enabled: Boolean,
    vm: LifeViewModel, select: (String) -> Unit,
) {
    val data = day.body.incubator
    val ideas = data.pending(projects)
    val active = projects.filter { it.archivedAt == null && (day.histories[it.id]?.state?:"active")=="active" }
    var show by rememberSaveable { mutableStateOf(false) }
    var limit by rememberSaveable(data.limit) { mutableStateOf(data.limit.toString()) }
    var name by rememberSaveable { mutableStateOf("") }
    var confirm by rememberSaveable { mutableStateOf("") }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) { now = System.currentTimeMillis(); delay(60000) }
    }
    fun save(list: List<ProjectIdea>, max: Int = data.limit, done: () -> Unit = {}) {
        vm.savePlan(day.revision, day.body.copy(incubator = Incubator(max,list)), done)
    }
    val ready = ideas.count { it.reviewAt <= now }
    TextButton({ show = !show }) {
        Text("Інкубатор · ${ideas.size}   /   У роботі ${active.size} з ${data.limit}" +
            if (ready > 0) "\nДо перегляду · $ready" else "")
    }
    if (!show) return
    val ids = active.map { it.id }.toSet()
    val open = tasks.count { it.projectId in ids && it.parentTaskId == null && it.status == "todo" }
    val deadline = active.mapNotNull { it.passport?.deadline?.takeIf(String::isNotEmpty) }.minOrNull()
    Text("Відкритих задач · $open" + (deadline?.let { "\nНайближчий строк проєкту · $it" } ?: ""))
    if (active.size >= data.limit) Text("Орієнтир досягнуто. Перед стартом перевір, коли матимеш час на першу дію.")
    OutlinedTextField(limit,{ limit = it.filter(Char::isDigit).take(2) }, Modifier.fillMaxWidth(),
        label = { Text("Орієнтир активних проєктів") }, singleLine = true, enabled = enabled,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
    val max = limit.toIntOrNull() ?: 0
    if (max != data.limit) TextButton({ save(ideas,max) }, enabled = enabled && max in 1..99) { Text("Змінити орієнтир") }
    OutlinedTextField(name,{ name = it.take(150) }, Modifier.fillMaxWidth(), label = { Text("Ідея проєкту") },
        singleLine = true, enabled = enabled)
    Button({ save(ideas + ProjectIdea(name.trim())) { name = "" } },
        enabled = enabled && name.isNotBlank() && ideas.size < 100) { Text("Зберегти ідею") }
    if (ideas.size >= 100) Text("В інкубаторі 100 ідей. Переглянь їх перед додаванням нової.")
    ideas.forEach { idea ->
        val deferred = idea.reviewAt > now
        HorizontalDivider()
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(idea.name, style = MaterialTheme.typography.titleMedium)
            Text(if (deferred) "Переглянути " + Instant.ofEpochMilli(idea.reviewAt)
                .atZone(ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm")) else "Можна переглянути")
            if (confirm == idea.id) {
                TextButton({ save(ideas.filterNot { it.id == idea.id }) { confirm = "" } }, enabled = enabled) { Text("Видалити ідею") }
                TextButton({ confirm = "" }) { Text("Скасувати") }
            } else {
                OutlinedButton({
                    vm.createProject(idea.name, id = idea.id) { select(idea.id); show = false }
                }, enabled = enabled) { Text("Почати проєкт") }
                TextButton({
                    val new = if (deferred) idea.copy(reviewAt = 0L) else idea.defer(System.currentTimeMillis())
                    save(ideas.map { if (it.id == idea.id) new else it })
                }, enabled = enabled) { Text(if (deferred) "Повернути зараз" else "Відкласти на 72 год") }
                TextButton({ confirm = idea.id }, enabled = enabled) { Text("Прибрати") }
            }
        }
    }
}
