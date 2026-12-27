package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel

private data class BottomItem(val route: String, val label: String, val icon: ImageVector)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LifeOsApp(
    state: LifeUiState,
    viewModel: LifeViewModel,
    openTaskId: String? = null,
    onOpenTaskHandled: () -> Unit = {},
) {
    if (state.bootstrapping) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }
    if (state.session == null) {
        LoginScreen(state = state, onLogin = viewModel::login)
        return
    }

    val navController = rememberNavController()
    val snackbarHostState = remember { SnackbarHostState() }
    val items = remember {
        listOf(
            BottomItem("today", "Сьогодні", Icons.Outlined.Today),
            BottomItem("tasks", "Задачі", Icons.Outlined.CheckCircle),
            BottomItem("plans", "Плани", androidx.compose.material.icons.Icons.Outlined.Flag),
            BottomItem("finance", "Фінанси", Icons.Outlined.AccountBalanceWallet),
            BottomItem("debts", "Борги", Icons.Outlined.CreditCard),
        )
    }
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: "today"
    val isTaskDetailOrNew = currentRoute.startsWith("new/") || currentRoute == "task/new" || currentRoute.startsWith("task/")
    val title = when {
        currentRoute == "today" -> "Сьогодні"
        currentRoute == "tasks" -> "Задачі"
        currentRoute == "plans" -> "Мої плани"
        currentRoute.startsWith("new/") -> "Нова задача"
        currentRoute == "task/new" -> "Нова задача"
        currentRoute.startsWith("task/") -> "Задача"
        currentRoute == "finance" -> "Фінанси"
        currentRoute == "debts" -> "Борги"
        currentRoute == "settings" -> "Налаштування"
        else -> "Life OS"
    }

    LaunchedEffect(openTaskId, state.session) {
        if (!openTaskId.isNullOrBlank()) {
            navController.navigate("task/$openTaskId") { launchSingleTop = true }
            onOpenTaskHandled()
        }
    }

    LaunchedEffect(state.actionMessage) {
        val message = state.actionMessage
        if (message != null) {
            snackbarHostState.showSnackbar(message)
            viewModel.clearActionMessage()
        }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
        topBar = {
            if(currentRoute!="today") TopAppBar(
                title = { Text(title, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold) },
                navigationIcon = {
                    if (isTaskDetailOrNew || currentRoute == "settings") {
                        IconButton(onClick = { navController.popBackStack() }) {
                            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Назад")
                        }
                    }
                },
                actions = {
                    if (currentRoute != "settings") {
                        IconButton(onClick = { navController.navigate("settings") { launchSingleTop = true } }) {
                            Icon(Icons.Outlined.Settings, contentDescription = "Налаштування")
                        }
                    }
                },
            )
        },
        floatingActionButton = {
            if ((currentRoute == "tasks") && !state.offline) {
                FloatingActionButton(
                      containerColor = MaterialTheme.colorScheme.primary,
                      contentColor = MaterialTheme.colorScheme.onPrimary,
                    onClick = { navController.navigate("task/new") { launchSingleTop = true } },
                ) {
                    Icon(Icons.Outlined.Add, contentDescription = "Нова задача")
                }
            }
        },
        bottomBar = {
              NavigationBar(containerColor=MaterialTheme.colorScheme.surface, tonalElevation=0.dp) {
                items.forEach { item ->
                    val selected = if (item.route == "tasks") {
                        currentRoute == "tasks" || isTaskDetailOrNew
                    } else {
                        currentRoute == item.route
                    }
                    NavigationBarItem(
                        selected = selected,
                        onClick = {
                            navController.navigate(item.route) {
                                popUpTo("today") { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(item.icon, contentDescription = item.label) },
                        label = { Text(item.label) },
                    )
                }
            }
        },
    ) { padding ->
        Box(modifier = Modifier.padding(padding).fillMaxSize()) {
            NavHost(navController = navController, startDestination = "today") {
                composable("today") {
                    TodayScreen(
                        vm = viewModel,
                        navigate = { navController.navigate(it) { launchSingleTop = true } },
                        state = state,
                        onRetry = viewModel::refreshData,
                        onNew = { navController.navigate("task/new") { launchSingleTop = true } },
                        onOpenTask = { id -> navController.navigate("task/$id") { launchSingleTop = true } },
                        onToggleTask = { task ->
                            val next = if (task.status == "done") "todo" else "done"
                            viewModel.setTaskStatus(task.id, next)
                        },
                    )
                }
                composable("plans") { PlansScreen(state,viewModel){ navController.navigate(it){launchSingleTop=true} } }
                composable("new/{project}") { entry ->
                    TaskEditorScreen(null,state,viewModel,{navController.popBackStack()},{navController.navigate("task/$it")},entry.arguments?.getString("project"))
                }
                composable("tasks") {
                    TasksScreen(
                        state = state,
                        onRetry = viewModel::refreshData,
                        onOpenTask = { id -> navController.navigate("task/$id") { launchSingleTop = true } },
                        onToggleTask = { task ->
                            val next = if (task.status == "done") "todo" else "done"
                            viewModel.setTaskStatus(task.id, next)
                        },
                        onCreateProject = { name -> viewModel.createProject(name) },
                        onArchiveProject = { id, archived -> viewModel.archiveProject(id, archived) },
                        onDeleteProject = { id -> viewModel.deleteProject(id) },
                    )
                }
                composable("task/new") {
                    TaskEditorScreen(
                        taskId = null,
                        state = state,
                        viewModel = viewModel,
                        onBack = { navController.popBackStack() },
                        onOpenTask = { id -> navController.navigate("task/$id") { launchSingleTop = true } },
                    )
                }
                composable(
                    route = "task/{taskId}",
                    arguments = listOf(navArgument("taskId") { type = NavType.StringType }),
                ) { entry ->
                    val taskId = entry.arguments?.getString("taskId")
                    TaskEditorScreen(
                        taskId = taskId,
                        state = state,
                        viewModel = viewModel,
                        onBack = { navController.popBackStack() },
                        onOpenTask = { id -> navController.navigate("task/$id") { launchSingleTop = true } },
                    )
                }
                composable("finance") {
                    WalletPanel(state,viewModel,"finance")
                }
                composable("debts") {
                    WalletPanel(state,viewModel,"debts")
                }
                composable("settings") {
                    SettingsScreen(state = state, onLogout = viewModel::logout)
                }
            }
        }
    }
}
