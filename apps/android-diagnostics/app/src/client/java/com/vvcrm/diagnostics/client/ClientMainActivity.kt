package com.vvcrm.diagnostics.client

import android.graphics.Color as AndroidColor
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.FactCheck
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.viewmodel.compose.viewModel
import com.vvcrm.diagnostics.ui.theme.*

private enum class CareTab(val label: String, val icon: ImageVector) {
    PASSPORT("Паспорт", Icons.Rounded.VerifiedUser),
    CERTIFICATE("Сертифікат", Icons.AutoMirrored.Rounded.FactCheck),
    SELF_CHECK("Перевірка", Icons.Rounded.TouchApp),
    SERVICE("Сервіс", Icons.Rounded.SupportAgent),
}

class ClientMainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
        )
        setContent {
            VVDiagnosticsTheme {
                val vm: ClientViewModel = viewModel()
                val uiState by vm.uiState.collectAsState()
                var currentTab by remember { mutableStateOf(CareTab.PASSPORT) }
                var prefilledReport by remember { mutableStateOf<SelfCheckReport?>(null) }

                when (val state = uiState) {
                    is ClientUiState.Loading -> {
                        Box(
                            modifier = Modifier.fillMaxSize().background(BgPrimary),
                            contentAlignment = Alignment.Center,
                        ) {
                            CircularProgressIndicator(color = AccentCobalt)
                        }
                    }

                    is ClientUiState.NeedsActivation -> {
                        ClientActivationScreen(
                            state = state,
                            onActivateQr = { vm.activate(it) },
                            onPickDevice = { devId -> vm.autoDetectDevice(deviceId = devId) },
                            onScanImei = { imei -> vm.autoDetectDevice(imei = imei) },
                            onRefreshStatus = { vm.checkSaleStatusOnce() },
                            onRetryAutoDetect = { vm.autoDetectDevice() },
                        )
                    }

                    is ClientUiState.Active -> {
                        Scaffold(
                            containerColor = BgPrimary,
                            bottomBar = {
                                NavigationBar(
                                    containerColor = BgSurface,
                                    contentColor = TextPrimary,
                                ) {
                                    CareTab.entries.forEach { tab ->
                                        NavigationBarItem(
                                            selected = currentTab == tab,
                                            onClick = { currentTab = tab },
                                            icon = { Icon(tab.icon, contentDescription = tab.label) },
                                            label = {
                                                Text(
                                                    text = tab.label,
                                                    fontWeight = if (currentTab == tab) FontWeight.Bold else FontWeight.Normal,
                                                )
                                            },
                                            colors = NavigationBarItemDefaults.colors(
                                                selectedIconColor = AccentCobalt,
                                                selectedTextColor = AccentCobalt,
                                                indicatorColor = AccentCobaltSubtle,
                                                unselectedIconColor = TextSecondary,
                                                unselectedTextColor = TextSecondary,
                                            ),
                                        )
                                    }
                                }
                            },
                        ) { innerPadding ->
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(innerPadding)
                            ) {
                                when (currentTab) {
                                    CareTab.PASSPORT -> ClientPassportTab(
                                        state = state,
                                        onRefresh = { vm.refreshPassport() },
                                        onGoToSelfCheck = { currentTab = CareTab.SELF_CHECK },
                                        onGoToService = { currentTab = CareTab.SERVICE },
                                        onReset = { vm.resetSession() },
                                    )
                                    CareTab.CERTIFICATE -> ClientCertificateTab(
                                        certificate = state.passport.diagnosticCertificate,
                                    )
                                    CareTab.SELF_CHECK -> ClientSelfCheckTab(
                                        onReportIssue = { report ->
                                            prefilledReport = report
                                            currentTab = CareTab.SERVICE
                                        },
                                    )
                                    CareTab.SERVICE -> ClientServiceTab(
                                        passport = state.passport,
                                        prefilledReport = prefilledReport,
                                        onConsumePrefill = { prefilledReport = null },
                                        onSubmit = { cat, desc, phone, check, cb ->
                                            vm.submitServiceRequest(cat, desc, phone, check, cb)
                                        },
                                        onUpdate = { desc, phone, cb ->
                                            vm.updateServiceRequest(desc, phone, cb)
                                        },
                                        onCancel = { cb -> vm.cancelServiceRequest(cb) },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
