package com.vvcrm.lifeos.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.PendingThought
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.util.Money
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

/**
 * Craft Edition Offline Companion: lets the owner record encrypted offline expenses/incomes
 * and inbox thoughts even when there is no mobile internet, syncing automatically on reconnect.
 */
@Composable
internal fun OfflineCraftScreen(
    state: LifeUiState,
    viewModel: LifeViewModel,
    onRetry: () -> Unit,
    onOpenControls: () -> Unit,
) {
    val scope = rememberCoroutineScope()
    val wallet = state.wallet
    val accounts = remember(wallet) { wallet?.accounts.orEmpty() }
    val allCategories = remember(wallet) { wallet?.categories.orEmpty() }
    var txKind by remember { mutableStateOf("expense") }
    val categories = remember(allCategories, txKind) {
        allCategories.filter { it.kind == txKind }
    }
    var selectedAccountId by remember { mutableStateOf("") }
    val effectiveAccountId = selectedAccountId.takeIf { id -> accounts.any { it.id == id } }
        ?: accounts.firstOrNull()?.id.orEmpty()

    var selectedCategoryId by remember { mutableStateOf("") }
    val effectiveCategoryId = selectedCategoryId.takeIf { id -> categories.any { it.id == id } }
        ?: categories.firstOrNull()?.id.orEmpty()

    var amountText by remember { mutableStateOf("") }
    var noteText by remember { mutableStateOf("") }
    var thoughtText by remember { mutableStateOf("") }
    var localStatus by remember { mutableStateOf<String?>(null) }
    var localError by remember { mutableStateOf<String?>(null) }

    val totalBalance = remember(accounts) { accounts.sumOf { it.balance } }
    val profileZone = remember(state.bootstrap?.settings?.timezone) {
        runCatching { ZoneId.of(state.bootstrap?.settings?.timezone ?: "Europe/Kyiv") }
            .getOrElse { ZoneId.of("Europe/Kyiv") }
    }

    Surface(
        modifier = Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing),
        color = MaterialTheme.colorScheme.background,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Obsidian Status Banner
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(
                        Brush.linearGradient(
                            colors = listOf(Color(0xFF141518), Color(0xFF23283D), Color(0xFF313954)),
                        ),
                    )
                    .padding(20.dp),
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Офлайн-режим Life OS",
                        color = Color(0xFFFCFCFA),
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                    )
                    if (wallet != null) {
                        Text(
                            text = "Кешований баланс: ${Money.formatMinor(totalBalance)}",
                            color = Color(0xFFC8DFFE),
                            style = MaterialTheme.typography.titleMedium,
                        )
                    }
                    Text(
                        text = "Записи в зашифрованій черзі: ${state.walletQueue.size} · Автоматично відправляться щойно з’явиться мережа.",
                        color = Color.White.copy(alpha = 0.72f),
                        style = MaterialTheme.typography.bodySmall,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = {
                                localStatus = "Перевіряю підключення…"
                                onRetry()
                            },
                            enabled = !state.loading,
                            shape = RoundedCornerShape(999.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = Color(0xFFFCFCFA),
                                contentColor = Rhythm.obsidian,
                            ),
                        ) {
                            Text("Перевірити мережу")
                        }
                        OutlinedButton(
                            onClick = onOpenControls,
                            shape = RoundedCornerShape(999.dp),
                        ) {
                            Text("Пристрій", color = Color(0xFFFCFCFA))
                        }
                    }
                }
            }

            localStatus?.let { msg ->
                Surface(
                    color = Rhythm.plaqueHealth,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(msg, color = Rhythm.obsidian, modifier = Modifier.padding(14.dp))
                }
            }

            (localError ?: state.walletSaveError)?.let { err ->
                Surface(
                    color = MaterialTheme.colorScheme.errorContainer,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(err, color = MaterialTheme.colorScheme.onErrorContainer, modifier = Modifier.padding(14.dp))
                }
            }

            // Encrypted Offline Expense / Income Capture (remains visible even if one kind has 0 categories)
            if (state.session != null && accounts.isNotEmpty() && allCategories.isNotEmpty()) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(22.dp),
                    color = MaterialTheme.colorScheme.surface,
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Швидкий запис у чергу (офлайн)", style = MaterialTheme.typography.titleMedium)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = txKind == "expense",
                                onClick = { txKind = "expense"; localError = null },
                                label = { Text("Витрата") },
                            )
                            FilterChip(
                                selected = txKind == "income",
                                onClick = { txKind = "income"; localError = null },
                                label = { Text("Дохід") },
                            )
                        }
                        if (categories.isEmpty()) {
                            Text(
                                "У кеші поки немає категорій для цього типу операцій.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        } else {
                            OutlinedTextField(
                                value = amountText,
                                onValueChange = { amountText = it.take(12) },
                                label = { Text("Сума, ₴") },
                                singleLine = true,
                                shape = RoundedCornerShape(14.dp),
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                accounts.forEach { acc ->
                                    FilterChip(
                                        selected = effectiveAccountId == acc.id,
                                        onClick = { selectedAccountId = acc.id },
                                        label = { Text(acc.name) },
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier.horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                            ) {
                                categories.forEach { cat ->
                                    FilterChip(
                                        selected = effectiveCategoryId == cat.id,
                                        onClick = { selectedCategoryId = cat.id },
                                        label = { Text(cat.name) },
                                    )
                                }
                            }
                            OutlinedTextField(
                                value = noteText,
                                onValueChange = { noteText = it.take(140) },
                                label = { Text("Коментар (необов’язково)") },
                                singleLine = true,
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier.fillMaxWidth(),
                            )
                            val validAmount = (Money.parseToMinor(amountText) ?: 0L) > 0L
                            Button(
                                onClick = {
                                    localError = null
                                    viewModel.enqueueOfflineTransaction(
                                        kind = txKind,
                                        amountText = amountText,
                                        accountId = effectiveAccountId,
                                        categoryId = effectiveCategoryId,
                                        note = noteText.trim(),
                                    ) {
                                        amountText = ""
                                        noteText = ""
                                        localStatus = "Додано в шифровану чергу. Відправиться при підключенні."
                                    }
                                },
                                enabled = validAmount && effectiveAccountId.isNotBlank() && effectiveCategoryId.isNotBlank() && !state.saving,
                                shape = RoundedCornerShape(999.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = Rhythm.obsidian,
                                    contentColor = Rhythm.onAccent,
                                ),
                                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                            ) {
                                Text("Зберегти офлайн")
                            }
                        }
                    }
                }
            }

            // Quick Offline Inbox Thought
            if (state.session != null) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(22.dp),
                    color = MaterialTheme.colorScheme.surface,
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Швидка думка у Вхідні", style = MaterialTheme.typography.titleMedium)
                        OutlinedTextField(
                            value = thoughtText,
                            onValueChange = { thoughtText = it.take(300) },
                            label = { Text("Записати думку або задачу") },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedButton(
                            onClick = {
                                val clean = thoughtText.trim()
                                if (clean.isEmpty()) return@OutlinedButton
                                localError = null
                                scope.launch {
                                    runCatching {
                                        viewModel.inboxQueue(
                                            add = PendingThought(
                                                id = UUID.randomUUID().toString(),
                                                title = clean,
                                                day = LocalDate.now(profileZone).toString(),
                                            ),
                                        )
                                    }.onSuccess {
                                        thoughtText = ""
                                        localStatus = "Думку збережено локально — відправиться у Вхідні при підключенні."
                                    }.onFailure {
                                        localError = "Не вдалося зберегти думку (локальна черга заповнена або недоступна)."
                                    }
                                }
                            },
                            enabled = thoughtText.trim().isNotEmpty(),
                            shape = RoundedCornerShape(999.dp),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                        ) {
                            Text("Зберегти думку")
                        }
                    }
                }
            }
            Spacer(Modifier.height(16.dp))
        }
    }
}
