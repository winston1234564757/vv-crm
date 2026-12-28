package com.vvcrm.lifeos

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.vvcrm.lifeos.reminders.ReminderScheduler
import com.vvcrm.lifeos.security.AppLockScreen
import com.vvcrm.lifeos.security.DeviceAppLock
import com.vvcrm.lifeos.system.LifeShortcutIntents
import com.vvcrm.lifeos.system.QuickCapturePreferences
import com.vvcrm.lifeos.system.RestrictedCaptureScreen
import com.vvcrm.lifeos.system.isRestrictedCapture
import com.vvcrm.lifeos.system.QuickAccessNotification
import com.vvcrm.lifeos.system.SystemNavigationRequest
import com.vvcrm.lifeos.ui.LifeOsApp
import com.vvcrm.lifeos.ui.theme.LifeOsTheme
import java.util.UUID

class MainActivity : FragmentActivity() {
    private val viewModel: LifeViewModel by viewModels()
    private lateinit var lock: DeviceAppLock
    private lateinit var capturePreferences: QuickCapturePreferences
    private var openTaskId by mutableStateOf<String?>(null)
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
        enableEdgeToEdge()
        setContent {
            LifeOsTheme {
                val state by viewModel.state.collectAsState()
                val lockState by lock.state.collectAsState()
                val signedIn = state.session != null
                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission()
                ) { QuickAccessNotification.update(this@MainActivity, viewModel.state.value.session != null) }
                LaunchedEffect(state.bootstrapping, signedIn) {
                    if (state.bootstrapping) return@LaunchedEffect
                    if (signedIn) {
                        LifeShortcutIntents.installLauncherShortcuts(this@MainActivity)
                        if (!wasSignedIn && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                            ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) !=
                            PackageManager.PERMISSION_GRANTED
                        ) {
                            permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    } else {
                        LifeShortcutIntents.removeLauncherShortcuts(this@MainActivity)
                        if (wasSignedIn) {
                            lock.closeAccess()
                            capturePreferences.clear()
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
