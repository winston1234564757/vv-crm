package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Card
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.Switch
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.Modifier
import androidx.compose.ui.Alignment
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.security.AppLockUiState
import com.vvcrm.lifeos.system.FinancialWidgetMetric
import com.vvcrm.lifeos.system.FinancialWidgetPreferences
import com.vvcrm.lifeos.system.QuickCapturePreferences
import com.vvcrm.lifeos.system.QuickCapturePresetCard
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import java.util.TimeZone

@Composable
internal fun SettingsScreen(
    state: LifeUiState,
    onLogout: () -> Unit,
    onOpenHealth: () -> Unit,
    lockState: AppLockUiState,
    onProtectionChanged: (Boolean) -> Unit,
    onOpenDeviceSecurity: () -> Unit,
    capturePreferences: QuickCapturePreferences,
    quickActionsEnabled: Boolean,
    onQuickActionsChanged: (Boolean) -> Unit,
) {
    val deviceZone = TimeZone.getDefault().id
    val profileZone = state.bootstrap?.settings?.timezone
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(Rhythm.spaceLg),
        verticalArrangement = Arrangement.spacedBy(Rhythm.spaceMd),
    ) {
        RhythmSummary(RhythmSection.Settings) {
            Text("Особистий простір", style = MaterialTheme.typography.labelLarge)
            Text("Налаштування", style = MaterialTheme.typography.headlineMedium)
        }
        RhythmAction("Здоров’я та звички", onOpenHealth, Modifier.fillMaxWidth(), RhythmSection.Health, secondary = true)
        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Акаунт", style = MaterialTheme.typography.titleMedium)
                Text(state.email.ifBlank { "—" }, style = MaterialTheme.typography.bodyMedium)
                Text(
                    "Сервер: ${BuildConfig.DEFAULT_LIFE_URL}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "Версія: ${BuildConfig.VERSION_NAME} (${BuildConfig.VERSION_CODE})",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "Кеш оновлено: ${formatCacheTime(state.cachedAtMillis)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "Часовий пояс профілю: ${profileZone ?: "—"}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(
                    "Локальні нагадування оновлюються після кожного завантаження задач і після перезавантаження пристрою.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (profileZone != null && profileZone != deviceZone) {
                    Text(
                        "Часовий пояс пристрою ($deviceZone) відрізняється від профілю ($profileZone). Нагадування плануватимуться за часом пристрою.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Доступ до Life OS", style = MaterialTheme.typography.titleMedium)
                Text("Підтверджуй доступ після блокування пристрою й під час нового запуску.")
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
        Card(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Швидкі дії в сповіщеннях", modifier = Modifier.weight(1f))
                Switch(checked = quickActionsEnabled, onCheckedChange = onQuickActionsChanged)
            }
        }

        if (state.email.isNotBlank()) {
            EveningReviewSettingsCard(state.email)
            FinancialWidgetSettingsCard(state.email)
        }
        QuickCapturePresetCard(state.wallet, capturePreferences)
        com.vvcrm.lifeos.system.DeviceActionsCard()
        RhythmAction("Вийти", onLogout, Modifier.fillMaxWidth(), RhythmSection.Settings, enabled = !state.saving, secondary = true)
    }
}

@Composable
private fun FinancialWidgetSettingsCard(account: String) {
    val context = LocalContext.current
    val preferences = remember(context) { FinancialWidgetPreferences(context) }
    var settings by remember(account, preferences) { mutableStateOf(preferences.read(account)) }

    Card(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Фінансовий віджет", style = MaterialTheme.typography.titleMedium)
            Text(
                "Показ сум стане доступним після перевірки екранів Android.",
                style = MaterialTheme.typography.bodySmall,
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (metric in FinancialWidgetMetric.entries) {
                    FilterChip(
                        selected = settings.metric == metric,
                        onClick = {
                            settings = settings.copy(metric = metric)
                            preferences.save(account, settings)
                        },
                        label = { Text(if (metric == FinancialWidgetMetric.Balance) "Баланс" else "Прогноз") },
                    )
                }
            }
            FinancialWidgetSwitch("Показ на робочому столі", settings.allowHome) {
                settings = settings.copy(allowHome = it)
                preferences.save(account, settings)
            }
            FinancialWidgetSwitch("Показ на екрані блокування", settings.allowLockScreen) {
                settings = settings.copy(allowLockScreen = it)
                preferences.save(account, settings)
            }
        }
    }
}

@Composable
private fun FinancialWidgetSwitch(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
