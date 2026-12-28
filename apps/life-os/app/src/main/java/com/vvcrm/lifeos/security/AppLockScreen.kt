package com.vvcrm.lifeos.security

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

@Composable
internal fun AppLockScreen(state: AppLockUiState, lock: DeviceAppLock, onLogout: () -> Unit) {
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("Life OS заблоковано", style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
        Text(
            if (state.credentialAvailable) "Підтвердь доступ через блокування екрана Android."
            else "Поверни блокування екрана Android або вийди з акаунта.",
            textAlign = TextAlign.Center,
        )
        state.message?.let { message ->
            Text(message, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
        }
        Button(
            onClick = if (state.credentialAvailable) lock::unlock else lock::openDeviceSecuritySettings,
            enabled = !state.checking,
            modifier = Modifier.heightIn(min = 48.dp),
        ) {
            Text(if (state.credentialAvailable) "Розблокувати" else "Налаштування Android")
        }
        TextButton(
            onClick = onLogout, enabled = !state.checking, modifier = Modifier.heightIn(min = 48.dp),
        ) { Text("Вийти з акаунта") }
    }
}
