package com.vvcrm.diagnostics.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.vvcrm.diagnostics.diagnostics.SyncState
import com.vvcrm.diagnostics.ui.theme.*

@Composable
internal fun StaffCrmEntryScreen(
    syncState: SyncState,
    onSignIn: (String, String) -> Unit,
    onContinueOffline: () -> Unit,
) {
    val isLoading = syncState is SyncState.Loading
    Box(
        modifier = Modifier.fillMaxSize().background(BgPrimary).safeDrawingPadding().imePadding(),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier.widthIn(max = 480.dp).fillMaxWidth()
                .verticalScroll(rememberScrollState()).padding(20.dp),
        ) {
            Surface(shape = RoundedCornerShape(24.dp), color = BgSurface) {
                Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                    Text("MobiMarket Diag", style = MaterialTheme.typography.labelLarge, color = AccentCobalt)
                    Text("Вхід у CRM", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = TextPrimary)
                    Text(
                        "Увійдіть під робочим обліковим записом, щоб надсилати звіти та працювати зі складом.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = TextSecondary,
                    )
                    StaffCrmLoginForm(isLoading = isLoading, onSignIn = onSignIn)
                    if (syncState is SyncState.Error) {
                        Text(syncState.message, style = MaterialTheme.typography.bodyMedium, color = StatusFail)
                    }
                    TextButton(
                        onClick = onContinueOffline,
                        enabled = !isLoading,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Продовжити без синхронізації")
                    }
                }
            }
        }
    }
}

@Composable
internal fun StaffCrmLoginForm(isLoading: Boolean, onSignIn: (String, String) -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Робоча пошта CRM") },
            singleLine = true,
            enabled = !isLoading,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Пароль CRM") },
            singleLine = true,
            enabled = !isLoading,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
        )
        Button(
            onClick = {
                onSignIn(email, password)
                password = ""
            },
            enabled = email.isNotBlank() && password.isNotEmpty() && !isLoading,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) {
            if (isLoading) {
                CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = LocalContentColor.current)
                Spacer(Modifier.width(8.dp))
            }
            Text(if (isLoading) "Входимо…" else "Увійти в CRM")
        }
    }
}
