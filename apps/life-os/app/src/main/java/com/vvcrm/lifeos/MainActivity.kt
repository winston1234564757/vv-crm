package com.vvcrm.lifeos

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.vvcrm.lifeos.health.HealthSyncWorker
import com.vvcrm.lifeos.reminders.ReminderScheduler
import com.vvcrm.lifeos.security.AppLockScreen
import com.vvcrm.lifeos.security.DeviceAppLock
import com.vvcrm.lifeos.system.LifeShortcutIntents
import com.vvcrm.lifeos.system.QuickAccessNotification
import com.vvcrm.lifeos.system.QuickCapturePreferences
import com.vvcrm.lifeos.system.RestrictedCaptureScreen
import com.vvcrm.lifeos.system.SystemNavigationRequest
import com.vvcrm.lifeos.system.WidgetSyncWorker
import com.vvcrm.lifeos.system.isRestrictedCapture
import com.vvcrm.lifeos.ui.LifeOsApp
import com.vvcrm.lifeos.ui.NativeControlsSheet
import com.vvcrm.lifeos.ui.OfflineCraftScreen
import com.vvcrm.lifeos.ui.SharedThought
import com.vvcrm.lifeos.ui.theme.LifeOsTheme
import java.util.UUID

class MainActivity : FragmentActivity() {
    private val viewModel: LifeViewModel by viewModels()
    private lateinit var lock: DeviceAppLock
    private lateinit var capturePreferences: QuickCapturePreferences
    private var openTaskId by mutableStateOf<String?>(null)
    private var pendingText by mutableStateOf<String?>(null)
    private var requestedDestination by mutableStateOf<SystemNavigationRequest?>(null)
    private var showQuickActions by mutableStateOf(false)
    private var requestNumber = 0L
    private var wasSignedIn = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        lock = DeviceAppLock(this) {
            if (requestedDestination?.destination?.isRestrictedCapture() == true) requestedDestination = null
        }
        capturePreferences = QuickCapturePreferences(this)
        showQuickActions = QuickAccessNotification.isEnabled(this)
        receiveDestination(intent)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(0xFFF5F5F3.toInt(), 0xFF111215.toInt()),
            navigationBarStyle = SystemBarStyle.auto(0xFFF5F5F3.toInt(), 0xFF111215.toInt()),
        )
        setContent {
            LifeOsTheme {
                val state by viewModel.state.collectAsState()
                val hasInternet by viewModel.hasInternet.collectAsState()
                val lockState by lock.state.collectAsState()
                val signedIn = state.session != null
                var offlineControlsOpen by remember { mutableStateOf(false) }

                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission(),
                ) { QuickAccessNotification.update(this@MainActivity, viewModel.state.value.session != null) }

                LaunchedEffect(state.bootstrapping, signedIn) {
                    if (state.bootstrapping) return@LaunchedEffect
                    if (signedIn) {
                        LifeShortcutIntents.installLauncherShortcuts(this@MainActivity)
                        HealthSyncWorker.scheduleIfPermitted(this@MainActivity)
                        WidgetSyncWorker.schedule(this@MainActivity)
                        WidgetSyncWorker.enqueueImmediate(this@MainActivity)
                        if (!wasSignedIn && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                            ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) !=
                            PackageManager.PERMISSION_GRANTED
                        ) {
                            permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    } else {
                        offlineControlsOpen = false
                        LifeShortcutIntents.removeLauncherShortcuts(this@MainActivity)
                        HealthSyncWorker.cancel(this@MainActivity)
                        WidgetSyncWorker.cancel(this@MainActivity)
                        if (wasSignedIn) {
                            lock.closeAccess()
                            capturePreferences.clear()
                            pendingText = null
                            openTaskId = null
                            requestedDestination = null
                        }
                        ReminderScheduler.clearVisible(this@MainActivity)
                    }
                    wasSignedIn = signedIn
                    QuickAccessNotification.update(this@MainActivity, signedIn)
                }

                LaunchedEffect(lockState.enabled) {
                    if (lockState.enabled) ReminderScheduler.clearVisible(this@MainActivity)
                }

                val capture = requestedDestination?.destination?.takeIf { it.isRestrictedCapture() }
                if (signedIn && lockState.locked) {
                    if (capture != null && lock.allowsRestrictedCapture()) {
                        RestrictedCaptureScreen(capture, capturePreferences, viewModel, lock::allowsRestrictedCapture) {
                            requestedDestination = null
                        }
                    } else {
                        AppLockScreen(lockState, lock, viewModel::logout)
                    }
                } else if (!hasInternet) {
                    if (signedIn && offlineControlsOpen) {
                        BackHandler { offlineControlsOpen = false }
                        NativeControlsSheet(
                            state = state,
                            onBack = { offlineControlsOpen = false },
                            onSyncHealthNow = { viewModel.syncHealthConnect(days = 7, silent = false) },
                            onRequestBackgroundHealth = null,
                            onLogout = {
                                offlineControlsOpen = false
                                viewModel.logout()
                            },
                            lockState = lockState,
                            onProtectionChanged = lock::changeEnabled,
                            onOpenDeviceSecurity = lock::openDeviceSecuritySettings,
                            capturePreferences = capturePreferences,
                            quickActionsEnabled = showQuickActions,
                            onQuickActionsChanged = { enabled ->
                                showQuickActions = enabled
                                QuickAccessNotification.setEnabled(this@MainActivity, enabled, signedIn)
                            },
                        )
                    } else if (signedIn) {
                        OfflineCraftScreen(
                            state = state,
                            viewModel = viewModel,
                            onRetry = {
                                viewModel.refreshData()
                                viewModel.prepareWebSession(force = false)
                            },
                            onOpenControls = { offlineControlsOpen = true },
                        )
                    } else {
                        Surface(modifier = Modifier.fillMaxSize()) {
                            Column(
                                modifier = Modifier.padding(24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
                            ) {
                                Text("Немає інтернету", style = MaterialTheme.typography.headlineSmall)
                                Text(
                                    "Підключи Wi-Fi або мобільний інтернет — вхід відкриється автоматично.",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                } else if (signedIn && pendingText != null) {
                    SharedThought(pendingText.orEmpty(), state, viewModel) { pendingText = null }
                } else {
                    LifeOsApp(
                        state = state,
                        viewModel = viewModel,
                        openTaskId = openTaskId,
                        onOpenTaskHandled = { openTaskId = null },
                        systemRequest = requestedDestination,
                        onSystemRequestHandled = { requestedDestination = null },
                        lockState = lockState,
                        onProtectionChanged = lock::changeEnabled,
                        onOpenDeviceSecurity = lock::openDeviceSecuritySettings,
                        capturePreferences = capturePreferences,
                        quickActionsEnabled = showQuickActions,
                        onQuickActionsChanged = { enabled ->
                            showQuickActions = enabled
                            QuickAccessNotification.setEnabled(this@MainActivity, enabled, signedIn)
                        },
                    )
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        lock.onResume()
        if (!lock.state.value.locked) {
            viewModel.autoSyncHealthIfDue()
            if (viewModel.state.value.session != null) {
                WidgetSyncWorker.enqueueImmediate(this)
            }
        }
    }

    override fun onDestroy() {
        lock.dispose()
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        receiveDestination(intent)
    }

    private fun receiveDestination(intent: Intent?) {
        if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain") {
            val text = runCatching { intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim() }.getOrNull()
            intent.removeExtra(Intent.EXTRA_TEXT)
            intent.clipData = null
            pendingText = text?.takeIf { it.isNotEmpty() }?.take(1001)
            requestedDestination = null
            openTaskId = null
            return
        }
        val taskId = intent?.getStringExtra(ReminderScheduler.EXTRA_OPEN_TASK_ID)
        val validTask = taskId?.takeIf { runCatching { UUID.fromString(it).toString() == it }.getOrDefault(false) }
        val destination = LifeShortcutIntents.destination(intent)
        if (validTask != null) {
            openTaskId = validTask
            requestedDestination = null
        } else if (destination != null) {
            requestedDestination = SystemNavigationRequest(destination, ++requestNumber)
            openTaskId = null
        }
    }
}
