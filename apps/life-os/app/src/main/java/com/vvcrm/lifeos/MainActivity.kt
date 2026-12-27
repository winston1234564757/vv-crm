package com.vvcrm.lifeos

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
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
import com.vvcrm.lifeos.reminders.ReminderScheduler
import com.vvcrm.lifeos.ui.LifeOsApp
import com.vvcrm.lifeos.ui.theme.LifeOsTheme

class MainActivity : ComponentActivity() {
    private val viewModel: LifeViewModel by viewModels()
    private var openTaskId by mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        openTaskId = intent?.getStringExtra(ReminderScheduler.EXTRA_OPEN_TASK_ID)
        enableEdgeToEdge()
        setContent {
            LifeOsTheme {
                val state by viewModel.state.collectAsState()
                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestPermission()
                ) { }
                LaunchedEffect(state.session?.email) {
                    if (state.session != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                        ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.POST_NOTIFICATIONS) !=
                        PackageManager.PERMISSION_GRANTED
                    ) {
                        permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                    }
                }
                LifeOsApp(
                    state = state,
                    viewModel = viewModel,
                    openTaskId = openTaskId,
                    onOpenTaskHandled = { openTaskId = null },
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.getStringExtra(ReminderScheduler.EXTRA_OPEN_TASK_ID)?.let { taskId ->
            openTaskId = taskId
        }
    }
}
