package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Repeat
import androidx.compose.material.icons.outlined.Inbox
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.GridView
import androidx.compose.material.icons.outlined.Description
import androidx.compose.ui.platform.LocalContext
import androidx.compose.foundation.layout.fillMaxWidth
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
    val context = LocalContext.current
    val prefs = remember(context) { context.getSharedPreferences("life_navigation", android.content.Context.MODE_PRIVATE) }
    var more by remember { mutableStateOf(false) }
    var editSlot by remember { mutableStateOf(-1) }
    val choices = listOf(
        BottomItem("today", "Сьогодні", Icons.Outlined.Today, RhythmSection.Settings),
        BottomItem("tasks", "Задачі", Icons.Outlined.CheckCircle, RhythmSection.Tasks),
        BottomItem("debts", "Борги", Icons.Outlined.CreditCard, RhythmSection.Debts),
        BottomItem("plans", "Проєкти", Icons.Outlined.Flag, RhythmSection.Plans),
        BottomItem("progress","Прогрес",Icons.Outlined.EmojiEvents,RhythmSection.Plans),
        BottomItem("insights","Аналітика",Icons.Outlined.BarChart,RhythmSection.Finance),
        BottomItem("me","Я",Icons.Outlined.Person,RhythmSection.Settings),
        BottomItem("habits","Звички",Icons.Outlined.Repeat,RhythmSection.Tasks),
        BottomItem("areas","Сфери",Icons.Outlined.GridView,RhythmSection.Plans),
        BottomItem("inbox","Вхідні",Icons.Outlined.Inbox,RhythmSection.Tasks),
        BottomItem("notes","Нотатки",Icons.Outlined.Description,RhythmSection.Plans),
        BottomItem("search","Пошук",Icons.Outlined.Search,RhythmSection.Settings),
        BottomItem("add", "Додати", Icons.Outlined.Add, RhythmSection.Finance),
        BottomItem("finance", "Фінанси", Icons.Outlined.AccountBalanceWallet, RhythmSection.Finance),
        BottomItem("more", "Більше", Icons.Outlined.MoreHoriz, RhythmSection.Settings),
    )
    val defaults=listOf("today","tasks","add","finance","more")
    var slots by remember {
        val old=prefs.getString("shortcut","tasks")
        val stored=prefs.getString("slots",null)?.split(",")
        mutableStateOf(stored?.takeIf { keys -> keys.size==5 && keys.distinct().size==5 &&
            keys.all { key->choices.any { it.route==key } } } ?: defaults.map { if(it=="tasks" && (old=="plans"||old=="debts")) old!! else it })
    }
    val items=slots.map { key -> choices.first { it.route==key } }
    fun saveSlots(next:List<String>) {
        slots=next
        prefs.edit().putString("slots",next.joinToString(",")).apply()
        editSlot=-1
    }
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: "today"
    val isTaskDetailOrNew = currentRoute.startsWith("new/") || currentRoute == "task/new" || currentRoute.startsWith("task/")
    val title = when {
        currentRoute == "today" -> "Сьогодні"
        currentRoute == "tasks" -> "Задачі"
        currentRoute == "plans" -> "Цілі й проєкти"
        currentRoute.startsWith("new/") -> "Нова задача"
        currentRoute == "task/new" -> "Нова задача"
        currentRoute.startsWith("task/") -> "Задача"
        currentRoute == "finance" -> "Фінанси"
        currentRoute == "debts" -> "Борги"
        currentRoute == "settings" -> "Налаштування"
        currentRoute == "health" -> "Здоров’я"
        currentRoute == "budget" -> "План бюджету"
        currentRoute == "recurring" -> "Регулярні платежі"
        currentRoute == "progress" -> "Мій прогрес"
        currentRoute == "me" -> "Я"
        currentRoute == "habits" -> "Звички"
        currentRoute == "insights" -> "Аналітика"
        currentRoute in journalRoutes -> journalRoutes.getValue(currentRoute)
        currentRoute.startsWith("area/") -> "Сфери"
        currentRoute.startsWith("focusHabits/") -> "Звички"
        currentRoute.startsWith("vision/") -> "Я"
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
            LifeDestination.Budget -> {
                if (navController.currentDestination?.route == "budget") navController.popBackStack()
                navController.navigate("budget") { launchSingleTop = true }
            }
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

    if (more) AlertDialog(
        onDismissRequest = { more = false },
        title = { Text("Більше") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                TextButton({more=false;chooseCapture=true},modifier=Modifier.fillMaxWidth()) { Text("Додати") }
                listOf("today" to "Сьогодні","finance" to "Фінанси","tasks" to "Задачі", "plans" to "Цілі й проєкти", "debts" to "Борги",
                    "areas" to "Сфери","inbox" to "Вхідні","notes" to "Нотатки","search" to "Пошук",
                    "me" to "Я","habits" to "Звички",
                    "budget" to "Бюджет", "progress" to "Мій прогрес", "insights" to "Аналітика",
                    "settings" to "Налаштування").filter { it.first !in slots }.forEach { (key, name) ->
                    TextButton(onClick = {
                        more = false
                        navController.navigate(key) { launchSingleTop = true }
                    }, modifier = Modifier.fillMaxWidth()) { Text(name) }
                }
                Text("Нижня панель",style=MaterialTheme.typography.titleSmall)
                items.forEachIndexed { index,item ->
                    TextButton({editSlot=if(editSlot==index)-1 else index}) { Text("${index+1} · ${item.label}") }
                    if(editSlot==index) choices.forEach { option ->
                        TextButton({
                            val next=slots.toMutableList()
                            val existing=slots.indexOf(option.route)
                            if(existing>=0)next[existing]=slots[index]
                            next[index]=option.route
                            saveSlots(next)
                        },enabled=option.route!=item.route,modifier=Modifier.fillMaxWidth()){Text(option.label)}
                    }
                }
                TextButton({saveSlots(defaults)}) { Text("Початковий порядок") }
            }
        },
        confirmButton = { TextButton(onClick = { more = false }) { Text("Готово") } },
    )

    if (chooseCapture) AlertDialog(
            onDismissRequest = { chooseCapture = false },
            title = { Text("Швидке створення") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState())) {
                    TextButton(onClick = { chooseCapture = false; openWalletOperation("expense") }) { Text("Витрата") }
                    TextButton(onClick = { chooseCapture = false; openWalletOperation("income") }) { Text("Дохід") }
                    TextButton(onClick = { chooseCapture = false; navController.navigate("task/new") }) { Text("Задача") }
                    TextButton({chooseCapture=false;navController.navigate("thought")}) { Text("Думка") }
                    TextButton({chooseCapture=false;navController.navigate("diary")}) { Text("Запис у щоденнику") }
                    state.wallet?.let { wallet ->
                        state.plan?.body?.purchases?.filter { it.quick && it.available(wallet) }?.take(3)?.forEach { entry ->
                            TextButton({ chooseCapture = false; openWalletOperation(entry.routeKey()) }) {
                                Text(entry.label(wallet))
                            }
                        }
                    }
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
            if(currentRoute!="today" || "more" !in slots) TopAppBar(
                title = { Text(title, fontWeight = androidx.compose.ui.text.font.FontWeight.Bold) },
                navigationIcon = {
                    if (isTaskDetailOrNew || currentRoute in journalRoutes || currentRoute.contains("/") || currentRoute in setOf("settings", "health", "budget", "recurring")) {
                        IconButton(onClick = { navController.popBackStack() }) {
                            Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Назад")
                        }
                    }
                },
                actions = {
                    if ("more" !in slots) IconButton({more=true}) {Icon(Icons.Outlined.MoreHoriz,"Більше")}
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
                    val selected = if (item.route == "more") {
                        items.none { it.route == currentRoute } && !isTaskDetailOrNew
                    } else if (item.route == "tasks") {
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
                            if (item.route == "add") chooseCapture = true
                            else if (item.route == "more") more = true
                            else navController.navigate(item.route) {
                                popUpTo("today") { saveState = true }
                                launchSingleTop = true
                                restoreState = true
                            }
                        },
                        icon = { Icon(item.icon, contentDescription = null) },
                        label = { Text(item.label, maxLines = 1, style = MaterialTheme.typography.labelSmall) },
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
                (journalRoutes.keys+"area/{scope}"+"area/{scope}/{entryId}").forEach { path ->
                    composable(path) { entry ->
                        JournalScreen(state,viewModel,if(path.startsWith("area/")) "areas" else path,
                            entry.arguments?.getString("scope").orEmpty(),openWalletOperation,
                            {navController.popBackStack()},initialEntry=entry.arguments?.getString("entryId").orEmpty()) { navController.navigate(it){launchSingleTop=true} }
                    }
                }
                composable("focusHabits/{scope}") { entry ->
                    PersonalScreen(state,viewModel,true,entry.arguments?.getString("scope")){navController.navigate(it)}
                }
                composable("vision/{scope}") { entry ->
                    PersonalScreen(state,viewModel,false,entry.arguments?.getString("scope")){navController.navigate(it)}
                }
                composable("me") { PersonalScreen(state,viewModel,false){navController.navigate(it)} }
                composable("habits") { PersonalScreen(state,viewModel,true){navController.navigate(it)} }
                composable("progress") { ReviewScreen(state, false, viewModel) { navController.navigate(it) } }
                composable("insights") { ReviewScreen(state, true, viewModel) { navController.navigate(it) } }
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
                        vm = viewModel,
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
                composable("recurring") { RecurringScreen(state, viewModel) }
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
