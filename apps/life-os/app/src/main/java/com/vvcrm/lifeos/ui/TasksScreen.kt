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
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection

@Composable
fun TasksScreen(
    state: LifeUiState,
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
    val filteredTasks = remember(allTasks, statusFilter, projectFilter) {
        allTasks.filter { task ->
            val statusMatch = statusFilter == "all" || task.status == statusFilter
            val projectMatch = projectFilter == null || task.projectId == projectFilter
            statusMatch && projectMatch
        }
    }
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
        if (allTasks.isNotEmpty()) {
            item(key = "tasks_summary", contentType = "summary") {
                RhythmSummary(RhythmSection.Tasks) {
                    Text("Задачі", style = MaterialTheme.typography.labelLarge)
                    Text(
                        "${allTasks.count { it.status == "done" }} з ${allTasks.size} завершено",
                        style = MaterialTheme.typography.headlineMedium,
                    )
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
            items(
                items = filteredTasks,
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
