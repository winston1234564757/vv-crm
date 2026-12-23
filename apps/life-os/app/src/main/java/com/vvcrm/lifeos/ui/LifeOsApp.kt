package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.Today
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel

private data class BottomItem(val route: String, val label: String, val icon: ImageVector)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LifeOsApp(state: LifeUiState, viewModel: LifeViewModel) {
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
    val items = listOf(
        BottomItem("today", "Сьогодні", Icons.Outlined.Today),
        BottomItem("tasks", "Задачі", Icons.Outlined.CheckCircle),
        BottomItem("finance", "Фінанси", Icons.Outlined.AccountBalanceWallet),
        BottomItem("debts", "Борги", Icons.Outlined.CreditCard),
    )
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route ?: "today"
    val titles = mapOf(
        "today" to "Сьогодні",
        "tasks" to "Задачі",
        "finance" to "Фінанси",
        "debts" to "Борги",
        "settings" to "Налаштування",
    )

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text(titles[currentRoute] ?: "Life OS") },
                actions = {
                    IconButton(onClick = { navController.navigate("settings") { launchSingleTop = true } }) {
                        Icon(Icons.Outlined.Settings, contentDescription = "Налаштування")
                    }
                },
            )
        },
        bottomBar = {
            NavigationBar {
                items.forEach { item ->
                    NavigationBarItem(
                        selected = currentRoute == item.route,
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
                composable("today") { TodayScreen(state = state, onRetry = viewModel::refreshData) }
                composable("tasks") {
                    PlaceholderScreen("Задачі", "Проєкти, задачі, підзадачі й тайм-блоки зʼявляться у віхі M1.")
                }
                composable("finance") {
                    PlaceholderScreen("Фінанси", "Рахунки, транзакції, план/факт і аналітика зʼявляться у віхах M2–M3.")
                }
                composable("debts") {
                    PlaceholderScreen("Борги", "Платіжні плани, графіки й стратегії зʼявляться у віхі M4.")
                }
                composable("settings") { SettingsScreen(state = state, onLogout = viewModel::logout) }
            }
        }
    }
}

@Composable
private fun PlaceholderScreen(title: String, description: String) {
    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, style = MaterialTheme.typography.headlineSmall)
        Text(
            description,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 8.dp),
        )
    }
}
