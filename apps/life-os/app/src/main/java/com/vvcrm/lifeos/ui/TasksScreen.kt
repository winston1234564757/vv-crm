package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.material.icons.outlined.ExpandMore
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Archive
import androidx.compose.material.icons.outlined.Delete
import androidx.compose.material.icons.outlined.Folder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.data.LifeProject
import com.vvcrm.lifeos.data.LifeTask
import com.vvcrm.lifeos.data.TaskCollection
import com.vvcrm.lifeos.data.nextActions
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.ui.platform.LocalContext
import java.time.Instant
import java.time.ZoneId
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection

@Composable
fun TasksScreen(
    state: LifeUiState,
    vm: com.vvcrm.lifeos.LifeViewModel,
    onRetry: () -> Unit,
    onOpenTask: (String) -> Unit,
    onToggleTask: (LifeTask) -> Unit,
    onCreateProject: (String) -> Unit,
    onArchiveProject: (String, Boolean) -> Unit,
    onDeleteProject: (String) -> Unit,
) {
    var statusFilter by rememberSaveable { mutableStateOf("todo") }
    var projectFilter by rememberSaveable { mutableStateOf<String?>(null) }
    var showProjectsDialog by rememberSaveable { mutableStateOf(false) }

    val projects = state.bootstrap?.projects.orEmpty()
    val projectNames = remember(projects) { projects.associate { it.id to it.name } }
    val allTasks = state.tasks
    val preferences=LocalContext.current.getSharedPreferences("life_navigation",0)
    var group by rememberSaveable { mutableStateOf(preferences.getString("group","date") ?: "date") }
    var search by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    var important by rememberSaveable { mutableStateOf(false) }
    var readyOnly by rememberSaveable { mutableStateOf(false) }
    var manage by remember { mutableStateOf(false) }
    val zone=runCatching { ZoneId.of(state.bootstrap?.settings?.timezone ?: "Europe/Kyiv") }.getOrDefault(ZoneId.systemDefault())
    val now by androidx.compose.runtime.produceState(Instant.now(), zone) {
        while(true) { kotlinx.coroutines.delay(60000); value=Instant.now() }
    }
    val today=now.atZone(zone).toLocalDate().toString()
    val ready=remember(allTasks,projects,now,zone) {
        nextActions(allTasks,projects.filter { it.archivedAt!=null }.map { it.id }.toSet(),now,zone).ready
    }
    val available=ready.flatMap { listOfNotNull(it.task.id,it.parent?.id) }.toSet()
    val rule=TaskCollection("",name.trim(),search,statusFilter,projectFilter.orEmpty(),readyOnly,important)
    val filteredTasks=allTasks.filter { rule.matches(it,projectNames[it.projectId],available) }
    val ids=filteredTasks.map { it.id }.toSet()
    val children=filteredTasks.groupBy { it.parentTaskId }
    val headings=listOf("Прострочені","Сьогодні","Далі","Без дати","Виконані","Скасовані","Можна зараз","Пізніше","Закрито")
    val groups=filteredTasks.filter { it.parentTaskId !in ids }.groupBy { t ->
        when {
            group=="project" -> t.projectId.orEmpty()
            group=="ready" -> if(t.status!="todo") headings[8] else if(t.id in available) headings[6] else headings[7]
            t.status=="done" -> headings[4]
            t.status=="cancelled" -> headings[5]
            t.dueDate==null -> headings[3]
            t.dueDate<today -> headings[0]
            t.dueDate==today -> headings[1]
            else -> headings[2]
        }
    }.entries.sortedBy { headings.indexOf(it.key) }
    val controlsEnabled = !state.offline && !state.saving && !state.loading

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = Rhythm.spaceLg, end = Rhythm.spaceLg, top = Rhythm.spaceMd, bottom = 96.dp),
        verticalArrangement = Arrangement.spacedBy(Rhythm.spaceMd),
    ) {
        if (state.offline) {
            item(key = "offline_banner", contentType = "banner") {
                OfflineBanner(cachedAtMillis = state.cachedAtMillis)
            }
        }
        if (state.error != null) {
            item(key = "error_banner", contentType = "banner") {
                Text(
                    state.error,
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
        item(key="overview") {
            val next = ready.firstOrNull { it.task.id in ids }?.task
            val active = filteredTasks.filter { it.status == "todo" }
            SectionBoard(com.vvcrm.lifeos.ui.theme.RhythmSection.Tasks, if (next != null) "Можна зараз" else "У вибірці · " + filteredTasks.size,
                next?.title ?: if (filteredTasks.isEmpty()) "Немає збігів" else "Немає готової дії",
                SectionStat("На сьогодні", active.count { it.dueDate == today }.toString()),
                SectionStat("Строк минув", active.count { t -> t.dueDate?.let { it < today } == true }.toString()),
                next?.let { task -> { onOpenTask(task.id) } })
        }
        item(key="collections") {
            Column {
                OutlinedTextField(search,{search=it.take(120)},Modifier.fillMaxWidth(),singleLine=true,
                    label={Text("Знайти задачу")})
                Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    listOf("date" to "Строк","project" to "Проєкт","ready" to "Готовність").forEach { (id,label) ->
                        FilterChip(group==id,{group=id;preferences.edit().putString("group",id).apply()},{Text(label)})
                    }
                }
                Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    FilterChip(readyOnly,{readyOnly=!readyOnly},{Text("Можна зараз")})
                    FilterChip(important,{important=!important},{Text("Високий пріоритет")})
                }
                state.plan?.let { plan ->
                    val saved=plan.body.collections
                    Row(Modifier.horizontalScroll(rememberScrollState())) {
                        TextButton({manage=!manage}) {Text("Мої добірки")}
                        saved.forEach { c ->
                            TextButton({search=c.query; statusFilter=c.status; projectFilter=c.projectId.ifEmpty{null}
                                readyOnly=c.readyOnly;important=c.important}) { Text(c.name) }
                        }
                    }
                    if(manage) {
                        OutlinedTextField(name,{name=it.take(60)},Modifier.fillMaxWidth(),singleLine=true,label={Text("Назва добірки")})
                        TextButton({
                            val c=rule.copy(id=java.util.UUID.randomUUID().toString())
                            vm.savePlan(plan.revision,plan.body.copy(collections=saved+c)){name="";manage=false}
                        },enabled=controlsEnabled && name.isNotBlank() && saved.size<30) { Text("Зберегти умови") }
                        saved.forEach { c ->
                            TextButton({vm.savePlan(plan.revision,plan.body.copy(collections=saved-c))},enabled=controlsEnabled) {
                                Text("Прибрати добірку «${c.name}»")
                            }
                        }
                    }
                }
            }
        }

        item(key = "task_overview") {
            var which by remember { mutableStateOf("") }
            val statuses=listOf("todo" to "Активні","done" to "Виконані","cancelled" to "Скасовані","all" to "Усі")
            val scoped = allTasks.filter { projectFilter == null || it.projectId == projectFilter }
            val total = scoped.count { it.status!="cancelled" }
            val complete = scoped.count { it.status=="done" }
            Surface(shape=RoundedCornerShape(22.dp),color=MaterialTheme.colorScheme.surface) {
                Column(Modifier.fillMaxWidth().padding(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment=Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(projectNames[projectFilter] ?: "Усі проєкти",style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                            Text("Виконано $complete із $total",style=MaterialTheme.typography.bodyMedium,color=MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        IconButton(onClick={showProjectsDialog=true},enabled=controlsEnabled) {
                            Icon(Icons.Outlined.Folder,contentDescription="Керувати проєктами",tint=MaterialTheme.colorScheme.primary)
                        }
                    }
                    LinearProgressIndicator(progress={complete.toFloat()/total.coerceAtLeast(1)},modifier=Modifier.fillMaxWidth().height(6.dp),
                        trackColor=MaterialTheme.colorScheme.primaryContainer)
                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        listOf("status","project").forEach { key ->
                            val status=key=="status"
                            Box(Modifier.weight(1f)) {
                                Surface(onClick={which=key},shape=RoundedCornerShape(14.dp),
                                    color=if(status) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.background,
                                    modifier=Modifier.fillMaxWidth().heightIn(min=48.dp)) {
                                    Row(Modifier.padding(horizontal=10.dp,vertical=8.dp),verticalAlignment=Alignment.CenterVertically) {
                                        Text(if(status) statuses.first{it.first==statusFilter}.second else "Проєкт",
                                            Modifier.weight(1f),fontWeight=FontWeight.SemiBold,style=MaterialTheme.typography.labelLarge)
                                        Icon(Icons.Outlined.ExpandMore,null,Modifier.size(18.dp))
                                    }
                                }
                                DropdownMenu(expanded=which==key,onDismissRequest={which=""}) {
                                    if(status) statuses.forEach { (id,label) ->
                                        DropdownMenuItem(text={Text(label+"  ·  "+scoped.count { id=="all" || it.status==id })},
                                            onClick={statusFilter=id;which=""})
                                    } else {
                                        DropdownMenuItem(text={Text("Усі проєкти")},onClick={projectFilter=null;which=""})
                                        projects.forEach { project ->
                                            DropdownMenuItem(text={Text(project.name)},onClick={projectFilter=project.id;which=""})
                                        }
                                        DropdownMenuItem(text={Text("Керувати проєктами")},onClick={which="";showProjectsDialog=true})
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (state.loading && allTasks.isEmpty()) {
            item(key = "loading", contentType = "loading") {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(24.dp),
                    horizontalArrangement = Arrangement.Center,
                ) {
                    CircularProgressIndicator()
                }
            }
        } else if (filteredTasks.isEmpty()) {
            item(key = "empty_tasks", contentType = "empty") {
                EmptySectionHint(
                    if (allTasks.isEmpty()) "Задач поки немає. Натисніть «+», щоб додати першу."
                    else "За обраними фільтрами задач немає."
                )
            }
        } else {
            groups.forEach { (groupKey,rows) ->
            item(key="group:$groupKey") {
                SectionHeader(if(group=="project") projectNames[groupKey] ?: "Без проєкту" else groupKey,rows.size)
            }
            items(
                items = rows,
                key = { it.id },
                contentType = { "task_row" },
            ) { task ->
                TaskRowCard(
                    task = task,
                    projectName = task.projectId?.let { projectNames[it] },
                    enabled = controlsEnabled,
                    onOpen = { onOpenTask(task.id) },
                    onToggle = { onToggleTask(task) },
                )
                children[task.id]?.let { steps ->
                    var expanded by rememberSaveable(task.id) { mutableStateOf(false) }
                    val first=ready.find { it.parent?.id==task.id }?.task
                    if(first!=null && first.id in ids) TextButton({onOpenTask(first.id)}) {Text("Далі · "+first.title)}
                    TextButton({expanded=!expanded}) { Text(if(expanded)"Згорнути" else "Підзадачі · ${steps.size}") }
                    if(expanded) Column(Modifier.padding(start=16.dp)) {
                        steps.forEach { step ->
                            TaskRowCard(task=step,projectName=null,enabled=controlsEnabled,
                                onOpen={onOpenTask(step.id)},onToggle={onToggleTask(step)})
                        }
                    }
                }
            }
            }
        }

        if (state.offline || state.error != null) {
            item(key = "retry_btn", contentType = "action") {
                RhythmAction("Оновити", onRetry, Modifier.fillMaxWidth(), RhythmSection.Tasks,
                    enabled = !state.loading && !state.saving, secondary = true)
            }
        }
    }

    if (showProjectsDialog) {
        ProjectsDialog(
            projects = projects,
            enabled = controlsEnabled,
            onDismiss = { showProjectsDialog = false },
            onCreate = onCreateProject,
            onArchive = onArchiveProject,
            onDelete = onDeleteProject,
        )
    }
}

@Composable
private fun ProjectsDialog(
    projects: List<LifeProject>,
    enabled: Boolean,
    onDismiss: () -> Unit,
    onCreate: (String) -> Unit,
    onArchive: (String, Boolean) -> Unit,
    onDelete: (String) -> Unit,
) {
    var newName by remember { mutableStateOf("") }
    var deleteConfirmProject by remember { mutableStateOf<LifeProject?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Проєкти") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    OutlinedTextField(
                        value = newName,
                        onValueChange = { newName = it },
                        label = { Text("Новий проєкт") },
                        singleLine = true,
                        modifier = Modifier.weight(1f),
                        enabled = enabled,
                    )
                    Button(
                        onClick = {
                            if (newName.isNotBlank()) {
                                onCreate(newName)
                                newName = ""
                            }
                        },
                        enabled = enabled && newName.isNotBlank(),
                    ) {
                        Text("Додати")
                    }
                }
                if (projects.isEmpty()) {
                    Text(
                        "Активних проєктів поки немає.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else {
                    projects.forEach { project ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(
                                project.name,
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.weight(1f),
                            )
                            IconButton(
                                onClick = { onArchive(project.id, true) },
                                enabled = enabled,
                            ) {
                                Icon(Icons.Outlined.Archive, contentDescription = "Архівувати проєкт")
                            }
                            IconButton(
                                onClick = { deleteConfirmProject = project },
                                enabled = enabled,
                            ) {
                                Icon(
                                    Icons.Outlined.Delete,
                                    contentDescription = "Видалити проєкт",
                                    tint = MaterialTheme.colorScheme.error,
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismiss) { Text("Закрити") }
        },
    )

    val toDelete = deleteConfirmProject
    if (toDelete != null) {
        AlertDialog(
            onDismissRequest = { deleteConfirmProject = null },
            title = { Text("Видалити проєкт?") },
            text = { Text("«${toDelete.name}». Якщо у проєкті є задачі, сервер попросить спочатку архівувати його.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        onDelete(toDelete.id)
                        deleteConfirmProject = null
                    }
                ) {
                    Text("Видалити", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { deleteConfirmProject = null }) { Text("Скасувати") }
            },
        )
    }
}
