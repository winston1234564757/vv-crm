package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money

internal fun Purchase.routeKey() = "purchase/$accountId/$categoryId/$amount"
internal fun Purchase.available(w: Wallet) = w.categories.any { it.id == categoryId && it.kind == "expense" } &&
    w.accounts.any { it.id == accountId }
internal fun Purchase.label(w: Wallet): String {
    val cat = w.categories.find { it.id == categoryId }?.name ?: "Обери категорію"
    val acc = w.accounts.find { it.id == accountId }?.name ?: "Обери рахунок"
    return "$cat · ${Money.formatMinor(amount)} · $acc"
}

@Composable
internal fun PurchasePicker(
    w: Wallet, plan: DayPlan, candidate: Purchase?, enabled: Boolean,
    choose: (Purchase) -> Unit, save: (List<Purchase>) -> Unit,
) {
    val items = plan.body.purchases
    var manage by remember { mutableStateOf(false) }
    val suggestions = w.repeatPurchases.filter { it.available(w) && items.none { p -> p.routeKey() == it.routeKey() } }
    val proposed = candidate ?: suggestions.firstOrNull()
    if (items.isNotEmpty()) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("Шаблони покупок", style = MaterialTheme.typography.titleSmall)
            TextButton({ manage = !manage }) { Text(if (manage) "Готово" else "Змінити") }
        }
        items.forEach { item ->
            TextButton({ choose(item) }, enabled=enabled) { Text(item.label(w)) }
            if (manage) Row {
                TextButton({ save(items.map { if (it == item) it.copy(quick=!it.quick) else it }) },
                    enabled=enabled && (item.quick || items.count { it.quick } < 3)) {
                    Text(if (item.quick) "Прибрати з «+»" else "Додати в «+»")
                }
                TextButton({ save(items-item) }, enabled=enabled) { Text("Прибрати шаблон") }
            }
        }
    }
    if (proposed != null && items.size < 20 && items.none { it.routeKey() == proposed.routeKey() }) {
        TextButton({ save(items+proposed) }, enabled=enabled) {
            Text(if (candidate != null) "Зберегти як шаблон" else "Часта покупка · зберегти шаблон «${proposed.label(w)}»")
        }
    }
}
