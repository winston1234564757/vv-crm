package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.BudgetCommitment
import com.vvcrm.lifeos.data.nextActions
import com.vvcrm.lifeos.data.returnChoices
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.util.Money
import java.time.Instant
import java.time.ZoneId

@Composable
internal fun ReturnOverview(
    vm: LifeViewModel,
    state: LifeUiState,
    archived: Set<String>,
    now: Instant,
    zone: ZoneId,
    openTask: (String) -> Unit,
    expanded: Boolean,
    onToggle: () -> Unit,
) {
    val date = now.atZone(zone).toLocalDate().toString()
    var payments by remember(state.email, date, expanded) { mutableStateOf<List<BudgetCommitment>?>(null) }
    var loading by remember(state.email, date, expanded) { mutableStateOf(false) }
    LaunchedEffect(state.email, date, expanded, state.offline) {
        if (!expanded || state.offline) {
            loading = false
            return@LaunchedEffect
        }
        loading = true
            payments = (vm.budget() as? ApiResult.Success)?.value?.let { it.items+it.journalItems+it.calendar?.commitments.orEmpty() }?.filter { it.date == date }
        loading = false
    }

    Column(Modifier.padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedButton(
            onClick = onToggle,
            modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        ) { Text(if (expanded) "Закрити огляд" else "Огляд справ і платежів") }
        if (expanded) {
            val (previous, alternatives, primary) = returnChoices(
                nextActions(state.tasks, archived, now, zone), state.previousTaskId,
            )

            Text("Короткий огляд дня", style = MaterialTheme.typography.titleMedium)
            val current=state.plan
            val guide=current?.guide
            if(current!=null&&guide!=null&&current.date==date&&!state.offline){
                Text("Можна повернутися з однієї дії. Терміни й платежі залишаться без змін.")
                if(guide.selection.mode!="light")OutlinedButton({
                    val choice=guide.selection.copy(mode="light",appliedAt=System.currentTimeMillis(),busyMinutes=0)
                    vm.savePlan(current.revision,current.body.copy(dayChoices=(listOf(choice)+current.body.dayChoices).take(366)))
                },enabled=!state.saving&&!state.loading){Text("Легший план на сьогодні")}
            }
            if (primary != null) {
                val label = if (previous != null) "Попередня справа" else "Наступна справа"
                OutlinedButton({ openTask(primary.id) }, Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                    Text("$label · ${primary.title}")
                }
            }
            alternatives.forEach { task ->
                OutlinedButton({ openTask(task.id) }, Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
                    Text(task.title)
                }
            }
            if (primary == null) Text("На зараз немає доступних справ.")
            val entries = payments
            when {
                loading -> Text("Завантажуємо платежі за планом…")
                entries == null -> Text("Дані про платежі за планом недоступні.")
                entries.isNotEmpty() -> {
                    Text("Платежі сьогодні за планом", style = MaterialTheme.typography.titleSmall)
                    entries.forEach { Text("${it.title} · ${Money.formatMinor(it.due)}") }
                }
            }
        }
    }
}
