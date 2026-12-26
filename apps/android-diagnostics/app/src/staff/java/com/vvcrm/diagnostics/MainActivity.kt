package com.vvcrm.diagnostics

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Color as AndroidColor
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.viewModels
import androidx.fragment.app.FragmentActivity
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.vvcrm.diagnostics.diagnostics.DiagnosticViewModel
import com.vvcrm.diagnostics.ui.screens.*
import com.vvcrm.diagnostics.ui.theme.BgPrimary
import com.vvcrm.diagnostics.ui.theme.VVDiagnosticsTheme

class MainActivity : FragmentActivity() {

    private val viewModel: DiagnosticViewModel by viewModels()
    private val volUpState = mutableStateOf(false)
    private val volDownState = mutableStateOf(false)
    private var interceptVolumeKeys = false

    override fun onCreate(savedInstanceState: Bundle?) {
        runCatching {
            enableEdgeToEdge(
                statusBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
                navigationBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT)
            )
        }
        super.onCreate(savedInstanceState)

        val crashPrefs = getSharedPreferences("vv_crash_prefs", MODE_PRIVATE)
        val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            runCatching {
                crashPrefs.edit()
                    .putString("last_crash", "${throwable::class.java.name}: ${throwable.message}\n${throwable.stackTraceToString().take(1500)}")
                    .commit()
            }
            previousHandler?.uncaughtException(thread, throwable)
        }

        val lastCrash = crashPrefs.getString("last_crash", null)
        if (lastCrash != null) {
            crashPrefs.edit().remove("last_crash").apply()
        }

        setContent {
            VVDiagnosticsTheme {
                var crashText by remember { mutableStateOf(lastCrash) }
                if (crashText != null) {
                    androidx.compose.material3.AlertDialog(
                        onDismissRequest = { crashText = null },
                        title = { androidx.compose.material3.Text("Діагностика помилки") },
                        text = { androidx.compose.material3.Text(crashText ?: "") },
                        confirmButton = {
                            androidx.compose.material3.TextButton(onClick = { crashText = null }) {
                                androidx.compose.material3.Text("Закрити")
                            }
                        }
                    )
                }
                val context = LocalContext.current
                var isUnlocked by rememberSaveable { mutableStateOf(false) }

                if (!isUnlocked) {
                    StaffPinLockScreen(onUnlocked = { isUnlocked = true })
                    return@VVDiagnosticsTheme
                }

                val signedIn by viewModel.signedIn.collectAsStateWithLifecycle()
                val syncState by viewModel.syncState.collectAsStateWithLifecycle()
                var enteredOffline by rememberSaveable { mutableStateOf(false) }
                var enteredWithSession by remember { mutableStateOf(false) }
                LaunchedEffect(signedIn) {
                    if (signedIn) enteredWithSession = true
                }

                if (!signedIn && !enteredWithSession && !enteredOffline) {
                    StaffCrmEntryScreen(
                        syncState = syncState,
                        onSignIn = viewModel::signIn,
                        onContinueOffline = { enteredOffline = true },
                    )
                    return@VVDiagnosticsTheme
                }

                val permissionLauncher = rememberLauncherForActivityResult(
                    ActivityResultContracts.RequestMultiplePermissions()
                ) {
                    viewModel.refreshSystemInfo()
                }

                LaunchedEffect(isUnlocked) {
                    val required = buildList {
                        add(Manifest.permission.CAMERA)
                        add(Manifest.permission.RECORD_AUDIO)
                        add(Manifest.permission.ACCESS_FINE_LOCATION)
                        add(Manifest.permission.ACCESS_COARSE_LOCATION)
                        add(Manifest.permission.READ_PHONE_STATE)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                            add(Manifest.permission.BLUETOOTH_CONNECT)
                        }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            add(Manifest.permission.POST_NOTIFICATIONS)
                        }
                    }
                    val missing = required.filter {
                        runCatching {
                            ContextCompat.checkSelfPermission(context, it) != PackageManager.PERMISSION_GRANTED
                        }.getOrDefault(false)
                    }
                    if (missing.isNotEmpty()) {
                        runCatching { permissionLauncher.launch(missing.toTypedArray()) }
                    }
                }

                val navController = rememberNavController()
                val systemInfo by viewModel.systemInfo.collectAsStateWithLifecycle()
                val tests by viewModel.tests.collectAsStateWithLifecycle()

                NavHost(
                    navController = navController,
                    startDestination = "dashboard",
                    modifier = Modifier
                        .fillMaxSize()
                        .background(BgPrimary)
                        .safeDrawingPadding()
                ) {
                    composable("dashboard") {
                        interceptVolumeKeys = false
                        DashboardScreen(
                            systemInfo = systemInfo,
                            tests = tests,
                            onRefreshSystemInfo = { viewModel.refreshSystemInfo() },
                            onOpenBatteryDetail = { navController.navigate("battery_detail") },
                            onOpenTest = { item ->
                                if (item.id == "hw_buttons") {
                                    volUpState.value = false
                                    volDownState.value = false
                                }
                                navController.navigate("test/${item.id}")
                            },
                            onResetAll = { viewModel.resetAllTests() },
                            onOpenReport = { navController.navigate("report") }
                        )
                    }

                    composable("test/{testId}") { backStackEntry ->
                        val testId = backStackEntry.arguments?.getString("testId") ?: return@composable
                        interceptVolumeKeys = (testId == "hw_buttons")
                        val finish: (com.vvcrm.diagnostics.model.TestStatus, String?) -> Unit = { status, details ->
                            viewModel.markTest(testId, status, details)
                            navController.popBackStack()
                        }
                        when (testId) {
                            "display_pixels" -> DisplayPixelTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "display_touch" -> TouchGridTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "audio_speaker" -> AudioSpeakerTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "audio_mic" -> MicrophoneTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "camera_back" -> CameraTestScreen(isFront = false, onBack = { navController.popBackStack() }, onResult = finish)
                            "camera_front" -> CameraTestScreen(isFront = true, onBack = { navController.popBackStack() }, onResult = finish)
                            "hw_charging" -> ChargingTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "hw_biometrics" -> BiometricTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "hw_vibration" -> VibrationTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "hw_buttons" -> ButtonsTestScreen(
                                volUpPressed = volUpState.value,
                                volDownPressed = volDownState.value,
                                onBack = { navController.popBackStack() },
                                onResult = finish
                            )
                            "hw_cpu_stress" -> CpuStressTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "sensors_motion" -> SensorsTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                            "conn_network" -> ConnectivityTestScreen(onBack = { navController.popBackStack() }, onResult = finish)
                        }
                    }

                    composable("report") {
                        interceptVolumeKeys = false
                        ReportAndSyncScreen(
                            viewModel = viewModel,
                            onBack = { navController.popBackStack() }
                        )
                    }

                    composable("battery_detail") {
                        interceptVolumeKeys = false
                        BatteryDetailScreen(
                            initialInfo = systemInfo,
                            onApplyHealthPct = { pct ->
                                viewModel.updateBatteryHealthPct(pct.toString())
                                viewModel.refreshSystemInfo()
                            },
                            onBack = {
                                viewModel.refreshSystemInfo()
                                navController.popBackStack()
                            }
                        )
                    }
                }
            }
        }
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (interceptVolumeKeys) {
            if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
                volUpState.value = true
                return true
            }
            if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
                volDownState.value = true
                return true
            }
        }
        return super.onKeyDown(keyCode, event)
    }
}
