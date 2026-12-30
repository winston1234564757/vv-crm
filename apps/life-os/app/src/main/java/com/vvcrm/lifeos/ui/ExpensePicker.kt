package com.vvcrm.lifeos.ui

import android.content.Context
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.ExpenseOption
import com.vvcrm.lifeos.data.rankedExpenses

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun ExpensePicker(
    options: List<ExpenseOption>, owner: String, selected: String, enabled: Boolean, choose: (String) -> Unit,
) {
    val context = LocalContext.current
    val prefs = remember(context) { context.getSharedPreferences("life_expense_picker", Context.MODE_PRIVATE) }
    // Persist only opaque keys for display preferences, never purchase details.
    val key = remember(owner) { java.util.UUID.nameUUIDFromBytes(owner.lowercase().toByteArray()).toString() }
    fun token(name: String) = java.util.UUID.nameUUIDFromBytes("$key:$name".toByteArray()).toString()
    var pins by remember(key) { mutableStateOf(prefs.getStringSet("$key/pins", emptySet()).orEmpty().toSet()) }
    var hidden by remember(key) { mutableStateOf(prefs.getStringSet("$key/hidden", emptySet()).orEmpty().toSet()) }
    var query by remember { mutableStateOf("") }
    var manage by remember { mutableStateOf(false) }
    val pinned = options.map { it.name }.filter { token(it) in pins }.toSet()
    val ranked = options.rankedExpenses(pinned, query)
    OutlinedTextField(query, { query = it }, Modifier.fillMaxWidth(), singleLine = true, enabled = enabled,
        placeholder = { Text("Пошук серед категорій") })
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        ranked.filter { token(it.name) !in hidden || query.isNotBlank() || selected == it.name }.forEach { item ->
            FilterChip(selected == item.name, { choose(item.name); query = "" },
                label = { Text((if (item.name in pinned) "★ " else "") + item.name) },
                enabled = enabled, modifier = Modifier.heightIn(min = 48.dp))
        }
        FilterChip(selected == "Своя…", { choose("Своя…") }, label = { Text("Своя…") }, enabled = enabled)
    }
    TextButton({ manage = !manage }, enabled = enabled) { Text(if (manage) "Готово" else "Закріпити або приховати") }
    if (manage) ranked.forEach { item ->
        val id = token(item.name)
        Row(Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            Checkbox(id !in hidden, { visible ->
                hidden = if (visible) hidden - id else hidden + id
                prefs.edit().putStringSet("$key/hidden", hidden).apply()
            }, enabled = enabled)
            Text(item.name, Modifier.weight(1f))
            TextButton({
                pins = if (id in pins) pins - id else pins + id
                prefs.edit().putStringSet("$key/pins", pins).apply()
            }, enabled = enabled && id !in hidden) { Text(if (id in pins) "Відкріпити" else "Закріпити") }
        }
    }
}
