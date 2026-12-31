package com.vvcrm.lifeos.system

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.TaskFormData
import com.vvcrm.lifeos.data.WalletDraft
import com.vvcrm.lifeos.util.Money
import java.util.UUID

@Composable
internal fun RestrictedCaptureScreen(
    destination: LifeDestination,
    preferences: QuickCapturePreferences,
    viewModel: LifeViewModel,
    deviceAllowsCapture: () -> Boolean,
    onDismiss: () -> Unit,
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    val preset = remember(preferences) { preferences.read() }
    var operation by remember(destination) { mutableStateOf(destination) }
    var input by remember(operation) { mutableStateOf("") }
    var confirm by remember(operation, input) { mutableStateOf(false) }
    var submitted by remember(operation) { mutableStateOf(false) }
    val requestId = remember(operation) { UUID.randomUUID().toString() }
    val alreadyQueued = state.walletQueue.any { it.id == requestId }
    val task = operation == LifeDestination.Task
    val financeKind = when (operation) {
        LifeDestination.Expense -> "expense"
        LifeDestination.Income -> "income"
        else -> null
    }
    val selectedAccount = state.wallet?.accounts?.firstOrNull { it.id == preset.accountId }
    val selectedCategory = state.wallet?.categories?.firstOrNull {
        it.kind == financeKind && it.id == preset.category(it.kind)
    }
    val canSubmit = when {
        task -> input.isNotBlank()
        financeKind != null -> selectedAccount != null && selectedCategory != null &&
            Money.parseToMinor(input)?.let { it in 1..9_007_199_254_740_991L } == true
        else -> false
    } && state.session != null && !state.offline && !state.saving && !state.loading &&
        !state.walletBusy && !alreadyQueued
    val save = {
        if (canSubmit && deviceAllowsCapture()) {
            submitted = true
            if (task) viewModel.createTask(TaskFormData(input.trim()), requestId, onDismiss)
            else if (financeKind != null && selectedAccount != null && selectedCategory != null) {
                viewModel.recordMoney(
                    WalletDraft(financeKind, requestId, input, account = selectedAccount.id, category = selectedCategory.id),
                    newCategory = null, debtId = null, done = onDismiss,
                )
            }
        }
    }

    LaunchedEffect(financeKind) {
        if (financeKind != null && state.wallet == null && !state.offline) viewModel.refreshWallet()
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Швидке створення", style = MaterialTheme.typography.headlineSmall)
        Text("Щоб переглянути рахунки, задачі та історію, відкрий Life OS.")
        if (operation == LifeDestination.Capture) {
            listOf(LifeDestination.Expense, LifeDestination.Income, LifeDestination.Task).forEach { next ->
                Button(
                    onClick = { operation = next },
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) { Text(next.title) }
            }
        } else {
            Text(operation.title, style = MaterialTheme.typography.titleLarge)
            if (financeKind != null && (selectedAccount == null || selectedCategory == null)) {
                Text(if (state.walletBusy) "Завантажуємо налаштування…" else
                    "Обери рахунок і категорію для швидких дій у захищених налаштуваннях Life OS.")
            } else {
                OutlinedTextField(
                    value = input,
                    onValueChange = { input = it.take(if (task) 120 else 22); submitted = false },
                    label = { Text(if (task) "Назва задачі" else "Сума, ₴") },
                    keyboardOptions = KeyboardOptions(keyboardType = if (task) KeyboardType.Text else KeyboardType.Decimal),
                    enabled = !state.saving,
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                if (financeKind != null) {
                    com.vvcrm.lifeos.ui.LocalDictation(true,!state.saving&&!submitted){input=it.take(22);confirm=false}
                    Text("Рахунок і категорія задані в налаштуваннях швидкого створення.")
                }
                if (state.offline) Text("Потрібен інтернет для швидкого запису з цієї панелі.")
                if (alreadyQueued) {
                    Text("Цей запис у черзі. Перевір його стан у Life OS.")
                } else if (submitted && !state.saving) {
                    Text("Запис не підтверджено. Перевір з’єднання й спробуй знову.")
                }
                Button(
                    onClick = { if (task || confirm) save() else confirm = true },
                    enabled = canSubmit,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                ) {
                    Text(when {
                        state.saving -> "Зберігаємо…"
                        task -> "Створити задачу"
                        confirm && financeKind == "expense" -> "Підтвердити витрату"
                        confirm -> "Підтвердити дохід"
                        else -> "Перевірити суму"
                    })
                }
            }
        }
        TextButton(onClick = onDismiss, enabled = !state.saving, modifier = Modifier.heightIn(min = 48.dp)) {
            Text("До Life OS")
        }
    }
}
