package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.BuildConfig
import com.vvcrm.lifeos.LifeUiState
import java.util.TimeZone

@Composable
fun SettingsScreen(state: LifeUiState, onLogout: () -> Unit) {
    val deviceZone = TimeZone.getDefault().id
    val profileZone = state.bootstrap?.settings?.timezone
    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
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
        Button(onClick = onLogout, modifier = Modifier.fillMaxWidth()) {
            Text("Вийти")
        }
    }
}
