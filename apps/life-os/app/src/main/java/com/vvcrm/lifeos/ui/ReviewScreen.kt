package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.util.Money
import java.time.Instant

@Composable
internal fun ReviewScreen(state: LifeUiState, analytics: Boolean, vm:com.vvcrm.lifeos.LifeViewModel, navigate: (String) -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement=Arrangement.spacedBy(12.dp)) {
        val day = state.plan
        if (day != null && !state.planError && !state.offline) {
            val rhythm = day.body.rhythm
            SectionBoard(com.vvcrm.lifeos.ui.theme.RhythmSection.Plans, if (analytics) "Порівняти періоди" else "Мій шлях",
                "Блоки тижня · " + rhythm.completed(day.date) + " із " + rhythm.blocks,
                SectionStat("Важкі зміни", rhythm.copy(sessions = rhythm.shifts).completed(day.date).toString()),
                SectionStat("Завершено сьогодні", day.completed.toString()) { navigate("tasks") }
            ) { navigate(if (analytics) "compare" else "history") }
        } else TextButton({ navigate(if (analytics) "compare" else "history") }) {
            Text(if (analytics) "Порівняти періоди" else "Мій шлях")
        }
        if(!analytics && !state.offline) day?.body?.journal?.filter { !it.archived && it.kind=="win" }
            ?.sortedByDescending { it.day }?.take(3)?.forEach { e->
                TextButton({navigate("area/"+e.area)}) {Text("✓ "+e.title)}
            }
        val w = state.wallet
        if (analytics) {
            Text("Гроші", style=MaterialTheme.typography.titleLarge)
            if (w == null || state.walletError != null || state.offline) Text("Дані тимчасово недоступні.")
            else {
                SectionStats(
                    SectionStat("Вільно до платежу", w.freeUntilNextMinor?.let(Money::formatMinor) ?: "Немає розрахунку") { navigate("finance") },
                    SectionStat("Я винен", Money.formatMinor(w.owed)) { navigate("debts") })
                SectionStats(SectionStat("Доходи місяця", Money.formatMinor(w.income)),
                    SectionStat("Витрати місяця", Money.formatMinor(w.expense)))
            }
        }
        if (day != null) {
            if(!state.offline&&!state.planError)GrowthPanel(day,vm,!state.saving&&!state.loading,analytics)
            Text("Тривалість блоку · " + day.body.rhythm.minutes + " хв")
            if (!analytics) day.body.items.filter { !it.archived && it.done }.take(5).forEach { Text("✓ " + it.title) }
        } else Text("Огляд дня тимчасово недоступний.")
        HorizontalDivider()
        Text("Рух проєктів", style=MaterialTheme.typography.titleLarge)
        val projects = state.bootstrap?.projects?.filter { it.archivedAt == null }
        if (projects == null) Text("Проєкти недоступні.")
        else {
            val active=projects.count{(day?.histories?.get(it.id)?.state?:"active")=="active"}
            Text("Активні · $active. Орієнтир · "+(day?.body?.incubator?.limit?:3))
            val cutoff = Instant.now().minusSeconds(7L*86400)
            projects.forEach { project ->
                val tasks = state.tasks.filter { it.projectId == project.id && it.status != "cancelled" }
                val moved = tasks.any { runCatching { Instant.parse(it.updatedAt) >= cutoff }.getOrDefault(false) }
                val next = tasks.firstOrNull { it.status == "todo" }
                Text(project.name, style=MaterialTheme.typography.titleMedium)
                Text("Готово · ${tasks.count { it.status == "done" }} з ${tasks.size}")
                if (!moved) Text("За останні 7 днів немає видимих змін у задачах.")
                if (next != null) TextButton({ navigate("task/"+next.id) }) { Text("Наступна дія · " + next.title) }
            }
        }
        TextButton({ navigate("plans") }) { Text("До цілей і проєктів") }
        if (!analytics) TextButton({ navigate("insights") }) { Text("Відкрити аналітику") }
    }
}
