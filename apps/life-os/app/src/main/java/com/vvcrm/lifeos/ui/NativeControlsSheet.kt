package com.vvcrm.lifeos.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.health.connect.client.HealthConnectClient
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.HealthNoticeActivity
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.health.HealthConnectSyncManager
import com.vvcrm.lifeos.security.AppLockUiState
import com.vvcrm.lifeos.system.DeviceActionsCard
import com.vvcrm.lifeos.system.FinancialWidgetMetric
import com.vvcrm.lifeos.system.FinancialWidgetPreferences
import com.vvcrm.lifeos.system.QuickCapturePreferences
import com.vvcrm.lifeos.system.QuickCapturePresetCard
import com.vvcrm.lifeos.ui.theme.Rhythm
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter

private val syncDateFmt = DateTimeFormatter.ofPattern("dd.MM HH:mm")

private fun formatSyncTimestamp(ms: Long?): String {
    if (ms == null || ms <= 0L) return "Ще не синхронізовано"
    return runCatching {
        Instant.ofEpochMilli(ms).atZone(ZoneId.systemDefault()).format(syncDateFmt)
    }.getOrDefault("Нещодавно")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun NativeControlsSheet(
    state: LifeUiState,
    onBack: () -> Unit,
    onSyncHealthNow: () -> Unit,
    onRequestBackgroundHealth: (() -> Unit)?,
    onLogout: () -> Unit,
    lockState: AppLockUiState,
    onProtectionChanged: (Boolean) -> Unit,
    onOpenDeviceSecurity: () -> Unit,
    capturePreferences: QuickCapturePreferences,
    quickActionsEnabled: Boolean,
    onQuickActionsChanged: (Boolean) -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var resumeTick by remember { mutableIntStateOf(0) }
    var hcStatus by remember { mutableIntStateOf(HealthConnectSyncManager.sdkStatus(context)) }
    var hasBgPermission by remember { mutableStateOf(false) }

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                hcStatus = HealthConnectSyncManager.sdkStatus(context)
                resumeTick += 1
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(resumeTick, state.healthSyncBusy, state.healthSyncMeta?.lastSyncMillis) {
        hcStatus = HealthConnectSyncManager.sdkStatus(context)
        hasBgPermission = HealthConnectSyncManager.hasBackgroundPermission(context)
    }

    Scaffold(
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing),
        containerColor = MaterialTheme.colorScheme.background,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                    titleContentColor = MaterialTheme.colorScheme.onBackground,
                ),
                title = { Text("Пристрій і Mi Fitness", fontWeight = FontWeight.Bold) },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Outlined.ArrowBack, contentDescription = "Назад")
                    }
                },
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // 1. Borderless Vibrant Health Plaque: Mi Fitness -> Health Connect Auto-Sync
            val synced = state.healthSyncMeta?.lastSyncMillis != null
            val plaqueInk = if (synced) Rhythm.obsidian else MaterialTheme.colorScheme.onSurface
            val plaqueMuted = if (synced) Color(0xFF2B4A2D) else MaterialTheme.colorScheme.onSurfaceVariant

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(24.dp),
                color = if (synced) Rhythm.plaqueHealth else MaterialTheme.colorScheme.surface,
            ) {
                Column(
                    modifier = Modifier.padding(18.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Text(
                        "Mi Fitness · Health Connect",
                        style = MaterialTheme.typography.titleMedium,
                        color = plaqueInk,
                    )
                    Text(
                        text = if (synced) {
                            "Останній синк: ${formatSyncTimestamp(state.healthSyncMeta?.lastSyncMillis)} · ${state.healthSyncMeta?.lastMessage.orEmpty()}"
                        } else {
                            "Автоматично підтягує кроки, нічний сон, вагу та тренування з Mi Fitness через Health Connect прямо у твій Life OS."
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = plaqueMuted,
                    )

                    when (hcStatus) {
                        HealthConnectClient.SDK_AVAILABLE -> {
                            Button(
                                onClick = onSyncHealthNow,
                                enabled = !state.healthSyncBusy,
                                shape = RoundedCornerShape(999.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Rhythm.obsidian,
                                    contentColor = Rhythm.onAccent,
                                ),
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                            ) {
                                Text(
                                    if (state.healthSyncBusy) "Синхронізую 7 днів…" else "Синхронізувати Mi Fitness зараз (7 дн.)",
                                )
                            }

                            if (!hasBgPermission && onRequestBackgroundHealth != null) {
                                OutlinedButton(
                                    onClick = onRequestBackgroundHealth,
                                    shape = RoundedCornerShape(999.dp),
                                    border = BorderStroke(1.dp, plaqueInk.copy(alpha = 0.28f)),
                                    colors = ButtonDefaults.outlinedButtonColors(contentColor = plaqueInk),
                                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                ) {
                                    Text("Дозволити фоновий синк (кожні 6 год)")
                                }
                            } else if (hasBgPermission) {
                                Text(
                                    "Фонова синхронізація увімкнена (кожні 6 год + при відкритті).",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (synced) Color(0xFF0A5C3E) else Rhythm.positive,
                                )
                            }

                            TextButton(
                                onClick = {
                                    context.startActivity(Intent(context, HealthNoticeActivity::class.java))
                                },
                                colors = ButtonDefaults.textButtonColors(contentColor = plaqueInk),
                            ) {
                                Text("Як використовуються дані здоров’я")
                            }
                        }

                        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> {
                            OutlinedButton(
                                onClick = {
                                    runCatching {
                                        context.startActivity(
                                            Intent(
                                                Intent.ACTION_VIEW,
                                                Uri.parse("https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata"),
                                            ),
                                        )
                                    }
                                },
                                shape = RoundedCornerShape(999.dp),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = plaqueInk),
                            ) {
                                Text("Встановити / оновити Health Connect")
                            }
                        }

                        else -> {
                            Text(
                                "Health Connect недоступний на цьому пристрої.",
                                style = MaterialTheme.typography.bodySmall,
                                color = plaqueMuted,
                            )
                        }
                    }
                }
            }

            // 2. Biometric / PIN AppLock
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface,
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text("Захист входу", style = MaterialTheme.typography.titleMedium)
                    Text(
                        "Підтверджуй доступ біометрією або PIN після блокування телефона.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("PIN або біометрія", modifier = Modifier.weight(1f))
                        Switch(
                            checked = lockState.enabled,
                            onCheckedChange = onProtectionChanged,
                            enabled = lockState.credentialAvailable && !lockState.checking,
                        )
                    }
                    if (!lockState.credentialAvailable) {
                        TextButton(onClick = onOpenDeviceSecurity) { Text("Налаштувати блокування Android") }
                    }
                    lockState.message?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
            }

            // 3. Notifications & Widgets
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface,
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(18.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("Швидкі дії в сповіщеннях", modifier = Modifier.weight(1f))
                    Switch(checked = quickActionsEnabled, onCheckedChange = onQuickActionsChanged)
                }
            }

            if (state.email.isNotBlank()) {
                CraftFinancialWidgetCard(state.email)
            }

            QuickCapturePresetCard(state.wallet, capturePreferences)
            DeviceActionsCard()

            // 4. App Info & Logout
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface,
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("Акаунт і версія", style = MaterialTheme.typography.titleMedium)
                    Text(state.email.ifBlank { "—" }, style = MaterialTheme.typography.bodyMedium)
                    Text(
                        "Life OS Android ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        "Офлайн-черга фінансів: ${state.walletQueue.size}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(6.dp))
                    OutlinedButton(
                        onClick = onLogout,
                        shape = RoundedCornerShape(999.dp),
                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                    ) {
                        Text("Вийти з акаунту")
                    }
                }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
private fun CraftFinancialWidgetCard(account: String) {
    val context = LocalContext.current
    val preferences = remember(context) { FinancialWidgetPreferences(context) }
    var settings by remember(account, preferences) { mutableStateOf(preferences.read(account)) }

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(22.dp),
        color = MaterialTheme.colorScheme.surface,
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Фінансовий віджет", style = MaterialTheme.typography.titleMedium)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (metric in FinancialWidgetMetric.entries) {
                    FilterChip(
                        selected = settings.metric == metric,
                        onClick = {
                            settings = settings.copy(metric = metric)
                            preferences.save(account, settings)
                            com.vvcrm.lifeos.system.WidgetUpdater.refreshAll(context)
                        },
                        label = { Text(if (metric == FinancialWidgetMetric.Balance) "Баланс" else "Прогноз") },
                    )
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Показ на робочому столі", modifier = Modifier.weight(1f))
                Switch(
                    checked = settings.allowHome,
                    onCheckedChange = {
                        settings = settings.copy(allowHome = it)
                        preferences.save(account, settings)
                    },
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Показ на екрані блокування", modifier = Modifier.weight(1f))
                Switch(
                    checked = settings.allowLockScreen,
                    onCheckedChange = {
                        settings = settings.copy(allowLockScreen = it)
                        preferences.save(account, settings)
                    },
                )
            }
        }
    }
}
