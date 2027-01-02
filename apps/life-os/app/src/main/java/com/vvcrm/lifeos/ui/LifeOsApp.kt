package com.vvcrm.lifeos.ui

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.health.connect.client.PermissionController
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.health.HealthConnectSyncManager
import com.vvcrm.lifeos.health.HealthSyncWorker
import com.vvcrm.lifeos.security.AppLockUiState
import com.vvcrm.lifeos.system.QuickCapturePreferences
import com.vvcrm.lifeos.system.SystemNavigationRequest
import com.vvcrm.lifeos.ui.theme.Rhythm
import kotlinx.coroutines.launch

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
            CircularProgressIndicator(color = Rhythm.obsidian)
        }
        return
    }
    if (state.session == null) {
        LoginScreen(state = state, onLogin = viewModel::login)
        return
    }

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    var showNativeControls by remember { mutableStateOf(false) }
    var pendingPath by remember { mutableStateOf<String?>(null) }
    var healthEventSeq by remember { mutableLongStateOf(0L) }
    var lastHealthEvent by remember { mutableStateOf<HealthSyncEvent?>(null) }

    var syncTriggeredFromNativeSheet by remember { mutableStateOf(false) }

    fun emitHealthEvent(ok: Boolean, synced: Int, message: String) {
        healthEventSeq += 1L
        lastHealthEvent = HealthSyncEvent(healthEventSeq, ok, synced, message)
    }

    fun runHealthSync(fromNativeSheet: Boolean) {
        viewModel.syncHealthConnect(days = 7, silent = !fromNativeSheet) { outcome ->
            emitHealthEvent(outcome.ok, outcome.syncedDays, outcome.message)
        }
    }

    val healthPermissionLauncher = rememberLauncherForActivityResult(
        PermissionController.createRequestPermissionResultContract(),
    ) { granted ->
        if (granted.intersect(HealthConnectSyncManager.READ_PERMISSIONS).isNotEmpty()) {
            runHealthSync(fromNativeSheet = syncTriggeredFromNativeSheet)
        } else {
            val msg = "Доступ до Health Connect не надано. Дозволь читання кроків і сну для синку Mi Fitness."
            emitHealthEvent(ok = false, synced = 0, message = msg)
            if (syncTriggeredFromNativeSheet) {
                scope.launch { snackbarHostState.showSnackbar(msg) }
            }
        }
    }

    val backgroundHealthLauncher = rememberLauncherForActivityResult(
        PermissionController.createRequestPermissionResultContract(),
    ) { granted ->
        if (HealthConnectSyncManager.BACKGROUND_PERMISSION in granted) {
            HealthSyncWorker.schedule(context)
            scope.launch {
                snackbarHostState.showSnackbar("Фонову синхронізацію Mi Fitness увімкнено (кожні 6 год).")
            }
        }
    }

    fun triggerHealthSyncWithPermissions(fromNativeSheet: Boolean) {
        syncTriggeredFromNativeSheet = fromNativeSheet
        scope.launch {
            if (!HealthConnectSyncManager.isAvailable(context)) {
                val msg = "Health Connect недоступний або потребує оновлення в Google Play."
                emitHealthEvent(ok = false, synced = 0, message = msg)
                if (fromNativeSheet) snackbarHostState.showSnackbar(msg)
                return@launch
            }
            val granted = HealthConnectSyncManager.grantedPermissions(context)
            if (granted.intersect(HealthConnectSyncManager.READ_PERMISSIONS).isEmpty()) {
                healthPermissionLauncher.launch(HealthConnectSyncManager.READ_PERMISSIONS)
            } else {
                runHealthSync(fromNativeSheet = fromNativeSheet)
            }
        }
    }

    fun requestBackgroundHealthSync() {
        scope.launch {
            if (!HealthConnectSyncManager.isAvailable(context)) return@launch
            val needed = (HealthConnectSyncManager.READ_PERMISSIONS + HealthConnectSyncManager.BACKGROUND_PERMISSION) -
                HealthConnectSyncManager.grantedPermissions(context)
            if (needed.isNotEmpty()) {
                backgroundHealthLauncher.launch(needed)
            } else {
                HealthSyncWorker.schedule(context)
                snackbarHostState.showSnackbar("Фоновий синк уже активний.")
            }
        }
    }

    LaunchedEffect(openTaskId) {
        if (!openTaskId.isNullOrBlank()) {
            showNativeControls = false
            pendingPath = WebRouteMapper.mapDestinationToPath(null, openTaskId)
            onOpenTaskHandled()
        }
    }

    LaunchedEffect(systemRequest) {
        val req = systemRequest ?: return@LaunchedEffect
        showNativeControls = false
        pendingPath = WebRouteMapper.mapDestinationToPath(req.destination, null)
        onSystemRequestHandled()
    }

    LaunchedEffect(state.actionMessage) {
        val msg = state.actionMessage ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(msg)
        viewModel.clearActionMessage()
    }

    BackHandler(enabled = showNativeControls) {
        showNativeControls = false
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbarHostState) },
    ) { _ ->
        Box(modifier = Modifier.fillMaxSize()) {
            CraftWebAppScreen(
                state = state,
                pendingPath = pendingPath,
                onPendingPathHandled = { pendingPath = null },
                healthSyncEvent = lastHealthEvent,
                onRequestWebSession = { force -> viewModel.prepareWebSession(force = force) },
                onSyncHealthNow = { triggerHealthSyncWithPermissions(fromNativeSheet = false) },
                onOpenNativeControls = { showNativeControls = true },
                onLogout = viewModel::logout,
            )

            if (showNativeControls) {
                NativeControlsSheet(
                    state = state,
                    onBack = { showNativeControls = false },
                    onSyncHealthNow = { triggerHealthSyncWithPermissions(fromNativeSheet = true) },
                    onRequestBackgroundHealth = { requestBackgroundHealthSync() },
                    onLogout = {
                        showNativeControls = false
                        viewModel.logout()
                    },
                    lockState = lockState,
                    onProtectionChanged = onProtectionChanged,
                    onOpenDeviceSecurity = onOpenDeviceSecurity,
                    capturePreferences = capturePreferences,
                    quickActionsEnabled = quickActionsEnabled,
                    onQuickActionsChanged = onQuickActionsChanged,
                )
            }
        }
    }
}
