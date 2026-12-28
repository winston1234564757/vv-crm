package com.vvcrm.lifeos.system

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.Wallet

@Composable
internal fun QuickCapturePresetCard(wallet: Wallet?, preferences: QuickCapturePreferences) {
    var preset by remember(preferences) { mutableStateOf(preferences.read()) }
    val change: (QuickCapturePreset) -> Unit = { next ->
        preset = next
        preferences.save(next)
    }
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Фінанси у швидких діях", style = MaterialTheme.typography.titleMedium)
            Text("Швидка форма попросить суму й підтвердження та використає цей рахунок і категорію.")
            if (wallet == null) {
                Text("Відкрий фінанси, щоб завантажити рахунки й категорії.")
            } else {
                PresetChoice("Рахунок", preset.accountId, wallet.accounts.map { it.id to it.name }) {
                    change(preset.copy(accountId = it))
                }
                PresetChoice(
                    "Категорія витрат", preset.expenseCategoryId,
                    wallet.categories.filter { it.kind == "expense" }.map { it.id to it.name },
                ) { change(preset.copy(expenseCategoryId = it)) }
                PresetChoice(
                    "Категорія доходів", preset.incomeCategoryId,
                    wallet.categories.filter { it.kind == "income" }.map { it.id to it.name },
                ) { change(preset.copy(incomeCategoryId = it)) }
            }
        }
    }
}

@Composable
private fun PresetChoice(
    label: String,
    selectedId: String?,
    options: List<Pair<String, String>>,
    onSelect: (String?) -> Unit,
) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        TextButton(onClick = { expanded = true }, modifier = Modifier.heightIn(min = 48.dp)) {
            Text(label + " · " + (options.firstOrNull { it.first == selectedId }?.second ?: "Не вибрано"))
        }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            DropdownMenuItem(text = { Text("Не вибрано") }, onClick = { expanded = false; onSelect(null) })
            options.forEach { (id, name) ->
                DropdownMenuItem(text = { Text(name) }, onClick = { expanded = false; onSelect(id) })
            }
        }
    }
}
