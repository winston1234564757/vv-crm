package com.vvcrm.diagnostics.client

import android.content.Intent
import android.graphics.Color as AndroidColor
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.animation.Crossfade
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.FactCheck
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import com.vvcrm.diagnostics.ui.theme.*

private enum class CareTab(val label: String, val icon: ImageVector) {
    PASSPORT("Паспорт", Icons.Rounded.VerifiedUser),
    CERTIFICATE("Сертифікат", Icons.AutoMirrored.Rounded.FactCheck),
    SELF_CHECK("Перевірка", Icons.Rounded.TouchApp),
    SERVICE("Сервіс", Icons.Rounded.SupportAgent),
}

class ClientMainActivity : ComponentActivity() {
    private val vm: ClientViewModel by viewModels()

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        vm.handleIncomingUrl(intent.dataString)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        vm.handleIncomingUrl(intent?.dataString)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(AndroidColor.TRANSPARENT, AndroidColor.TRANSPARENT),
        )
        setContent {
            VVDiagnosticsTheme {
                val uiState by vm.uiState.collectAsState()
                var currentTabName by rememberSaveable { mutableStateOf(CareTab.PASSPORT.name) }
                val currentTab = runCatching { CareTab.valueOf(currentTabName) }.getOrDefault(CareTab.PASSPORT)
                var prefilledReport by remember { mutableStateOf<SelfCheckReport?>(null) }

                when (val state = uiState) {
                    is ClientUiState.Loading -> {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(BgPrimary),
                            contentAlignment = Alignment.Center,
                        ) {
                            Column(
                                horizontalAlignment = Alignment.CenterHorizontally,
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                CircularProgressIndicator(color = AccentCobalt, strokeWidth = 3.dp)
                                Text(
                                    text = "Завантаження паспорта...",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TextSecondary,
                                )
                            }
                        }
                    }

                    is ClientUiState.NeedsActivation -> {
                        ClientActivationScreen(
                            state = state,
                            onScannedCode = { vm.submitScannedCode(it) },
                            onLookupRepair = { num, last4 -> vm.lookupRepair(num, last4) },
                            onLookupImei = { imei -> vm.lookupStockImei(imei) },
                            onRefreshStatus = { vm.checkSaleStatusOnce() },
                            onClearPending = { vm.clearPendingBinding() },
                        )
                    }

                    is ClientUiState.Active -> {
                        val hasOpenRequest = state.passport.openServiceRequest != null
                        BackHandler(enabled = currentTab != CareTab.PASSPORT) {
                            currentTabName = CareTab.PASSPORT.name
                        }

                        Scaffold(
                            containerColor = BgPrimary,
                            bottomBar = {
                                CareBottomDock(
                                    currentTab = currentTab,
                                    hasOpenRequest = hasOpenRequest,
                                    onSelectTab = { currentTabName = it.name },
                                )
                            },
                        ) { innerPadding ->
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(innerPadding),
                            ) {
                                Crossfade(
                                    targetState = currentTab,
                                    animationSpec = tween(durationMillis = 180),
                                    label = "care_tab_crossfade",
                                ) { tab ->
                                    when (tab) {
                                        CareTab.PASSPORT -> ClientPassportTab(
                                            state = state,
                                            onRefresh = { vm.refreshPassport() },
                                            onDismissBanner = { vm.dismissBanner() },
                                            onGoToCertificate = { currentTabName = CareTab.CERTIFICATE.name },
                                            onGoToSelfCheck = { currentTabName = CareTab.SELF_CHECK.name },
                                            onGoToService = { currentTabName = CareTab.SERVICE.name },
                                            onAttachRepair = { repNum, last4, cb ->
                                                vm.attachRepair(repNum, last4, cb)
                                            },
                                            onReset = { vm.resetSession() },
                                        )
                                        CareTab.CERTIFICATE -> ClientCertificateTab(
                                            passport = state.passport,
                                        )
                                        CareTab.SELF_CHECK -> ClientSelfCheckTab(
                                            onReportIssue = { report ->
                                                prefilledReport = report
                                                currentTabName = CareTab.SERVICE.name
                                            },
                                        )
                                        CareTab.SERVICE -> ClientServiceTab(
                                            passport = state.passport,
                                            prefilledReport = prefilledReport,
                                            onConsumePrefill = { prefilledReport = null },
                                            onSubmit = { cat, desc, phone, check, name, cb ->
                                                vm.submitServiceRequest(cat, desc, phone, check, name, cb)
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
}

@Composable
private fun CareBottomDock(
    currentTab: CareTab,
    hasOpenRequest: Boolean,
    onSelectTab: (CareTab) -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(BgSurface),
    ) {
        HorizontalDivider(color = BorderSubtle, thickness = 1.dp)
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = 10.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CareTab.entries.forEach { tab ->
                val selected = currentTab == tab
                val pillBg by animateColorAsState(
                    targetValue = if (selected) AccentCobaltSubtle else Color.Transparent,
                    animationSpec = tween(160),
                    label = "pill_bg",
                )
                val contentTint by animateColorAsState(
                    targetValue = if (selected) AccentCobalt else TextSecondary,
                    animationSpec = tween(160),
                    label = "content_tint",
                )

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .heightIn(min = 52.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(pillBg)
                        .then(
                            if (selected) {
                                Modifier.border(1.dp, AccentCobalt.copy(alpha = 0.22f), RoundedCornerShape(14.dp))
                            } else {
                                Modifier
                            }
                        )
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                        ) { onSelectTab(tab) }
                        .padding(vertical = 6.dp, horizontal = 4.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(3.dp),
                    ) {
                        Box {
                            Icon(
                                imageVector = tab.icon,
                                contentDescription = tab.label,
                                tint = contentTint,
                                modifier = Modifier.size(21.dp),
                            )
                            if (tab == CareTab.SERVICE && hasOpenRequest) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .align(Alignment.TopEnd)
                                        .offset(x = 3.dp, y = (-2).dp)
                                        .clip(CircleShape)
                                        .background(AccentLime)
                                        .border(1.5.dp, BgSurface, CircleShape),
                                )
                            }
                        }
                        Text(
                            text = tab.label,
                            color = contentTint,
                            fontSize = 11.sp,
                            fontWeight = if (selected) FontWeight.ExtraBold else FontWeight.Medium,
                            maxLines = 1,
                            softWrap = false,
                        )
                    }
                }
            }
        }
    }
}
