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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.TextButton
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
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
import com.vvcrm.lifeos.security.AppLockUiState
import com.vvcrm.lifeos.system.LifeDestination
import com.vvcrm.lifeos.system.SystemNavigationRequest
import com.vvcrm.lifeos.system.QuickCapturePreferences
import com.vvcrm.lifeos.ui.theme.LocalRhythmDarkTheme
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import androidx.compose.ui.graphics.compositeOver

private data class BottomItem(val route: String, val label: String, val icon: ImageVector, val section: RhythmSection)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun LifeOsApp(
    state: LifeUiState,
    viewModel: LifeViewModel,
    openTaskId: String? = null,
    onOpenTaskHandled: () -> Unit = {},
    systemRequest: SystemNavigationRequest? = null,
    onSystemRequestHandled: () -> Unit = {},
    lockState: AppLockUiState,
    onProtectionChanged: (Boolean) -> Unit,
    onOpenDeviceSecurity: () -> Unit,
    capturePreferences: QuickCapturePreferences,
    quickActionsEnabled: Boolean,
    onQuickActionsChanged: (Boolean) -> Unit,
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
            BottomItem("today", "Сьогодні", Icons.Outlined.Today, RhythmSection.Settings),
            BottomItem("tasks", "Задачі", Icons.Outlined.CheckCircle, RhythmSection.Tasks),
            BottomItem("plans", "Плани", Icons.Outlined.Flag, RhythmSection.Plans),
            BottomItem("finance", "Фінанси", Icons.Outlined.AccountBalanceWallet, RhythmSection.Finance),
            BottomItem("debts", "Борги", Icons.Outlined.CreditCard, RhythmSection.Debts),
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
        currentRoute == "health" -> "Здоров’я"
        currentRoute == "budget" -> "План бюджету"
        else -> "Life OS"
    }


    var walletOperation by remember { mutableStateOf<String?>(null) }
    var chooseCapture by remember { mutableStateOf(false) }

    val openWalletOperation: (String) -> Unit = { operation ->
        walletOperation = operation
        navController.navigate("finance") { launchSingleTop = true }
    }

    LaunchedEffect(systemRequest) {
        val request = systemRequest ?: return@LaunchedEffect
        when (request.destination) {
            LifeDestination.Finance -> navController.navigate("finance") { launchSingleTop = true }
            LifeDestination.Plans -> navController.navigate("plans") { launchSingleTop = true }
            LifeDestination.Task -> navController.navigate("task/new") { launchSingleTop = true }
            LifeDestination.Expense -> openWalletOperation("expense")
            LifeDestination.Income -> openWalletOperation("income")
            LifeDestination.Capture -> chooseCapture = true
            LifeDestination.Today, LifeDestination.NextAction, LifeDestination.Stuck ->
                navController.navigate("today") { launchSingleTop = true }
        }
        onSystemRequestHandled()
    }

        if (chooseCapture) AlertDialog(
            onDismissRequest = { chooseCapture = false },
            title = { Text("Швидке створення") },
            text = {
                Column {
                    TextButton(onClick = { chooseCapture = false; openWalletOperation("expense") }) { Text("Витрата") }
                    TextButton(onClick = { chooseCapture = false; openWalletOperation("income") }) { Text("Дохід") }
                    TextButton(onClick = { chooseCapture = false; navController.navigate("task/new") }) { Text("Задача") }
                }
            },
            confirmButton = { TextButton(onClick = { chooseCapture = false }) { Text("Закрити") } },
        )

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
                    if (isTaskDetailOrNew || currentRoute in setOf("settings", "health", "budget")) {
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
                      containerColor = RhythmSection.Tasks.accent,
                      contentColor = Rhythm.onAccent,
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
                    val dark = LocalRhythmDarkTheme.current
                    val selectedColor = if (dark) item.section.darkAccent else item.section.accent
                    val indication = if (dark) selectedColor.copy(alpha = 0.16f)
                        .compositeOver(MaterialTheme.colorScheme.surface) else item.section.tint
                    NavigationBarItem(
                        selected = selected,
                        onClick = {
                            navController.navigate(item.route) {
                                popUpTo("today") { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(item.icon, contentDescription = null) },
                        label = { Text(item.label) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = selectedColor,
                            selectedTextColor = selectedColor,
                            indicatorColor = indication,
                        ),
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
                    WalletPanel(
                        state, viewModel, "finance",
                        navigate = { navController.navigate(it) { launchSingleTop = true } },
                        requestedOperation = walletOperation,
                        onRequestedOperationHandled = { walletOperation = null },
                    )
                }
                composable("debts") {
                    WalletPanel(state,viewModel,"debts")
                }
                composable("settings") {
                    SettingsScreen(
                        state = state,
                        onLogout = viewModel::logout,
                        onOpenHealth = { navController.navigate("health") { launchSingleTop = true } },
                        lockState = lockState,
                        onProtectionChanged = onProtectionChanged,
                        onOpenDeviceSecurity = onOpenDeviceSecurity,
                        capturePreferences = capturePreferences,
                        quickActionsEnabled = quickActionsEnabled,
                        onQuickActionsChanged = onQuickActionsChanged,
                    )
                }
                composable("health") {
                    HealthScreen(state, viewModel)
                }
                composable("budget") {
                    BudgetScreen(state, viewModel)
                }
            }
        }
    }
}
