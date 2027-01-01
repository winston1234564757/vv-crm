package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.BudgetCommitment
import com.vvcrm.lifeos.data.BudgetDraft
import com.vvcrm.lifeos.data.BudgetPlan
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.system.FinancialWidgetMetric
import com.vvcrm.lifeos.system.FinancialWidgetPreferences
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate
import java.util.UUID
import kotlinx.coroutines.launch

@Composable
internal fun BudgetScreen(state: LifeUiState, vm: LifeViewModel) {
    val context = LocalContext.current
    val metric = remember(context, state.email) { FinancialWidgetPreferences(context).read(state.email).metric }
    var plan by remember(state.email) { mutableStateOf<BudgetPlan?>(null) }
    var items by remember { mutableStateOf<List<BudgetCommitment>>(emptyList()) }
    var days by rememberSaveable { mutableStateOf("") }
    var editor by remember { mutableStateOf<BudgetCommitment?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var request by rememberSaveable { mutableIntStateOf(0) }
    var loading by remember { mutableStateOf(true) }
    var saving by remember { mutableStateOf(false) }
    var waitingForLatest by remember { mutableStateOf(false) }
    var occurrences by remember { mutableStateOf<List<String>>(emptyList()) }
    val scope = rememberCoroutineScope()
    val enabled = !state.offline && !loading && !saving && !waitingForLatest
    fun applyPlan(value: BudgetPlan) {
        plan = value
        items = value.items
        occurrences = value.occurrences
        days = value.days.toString()
        waitingForLatest = false
    }
    LaunchedEffect(request, state.offline, state.email) {
        if (state.offline) {
            loading = false
            return@LaunchedEffect
        }
        loading = true
        error = null
        when (val result = vm.budget()) {
            is ApiResult.Success -> applyPlan(result.value)
            is ApiResult.Error -> error = result.message
            null -> error = "План бюджету недоступний."
        }
        loading = false
    }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Rhythm.spaceLg),
        verticalArrangement = Arrangement.spacedBy(Rhythm.spaceMd)) {
        if (loading || saving) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (state.offline) RhythmNotice("План бюджету доступний для запису після підключення.", error = false)
        error?.let { RhythmNotice(it, error = true) }
        if (error != null || waitingForLatest || plan == null) RhythmAction(
            "Завантажити актуальний план", { request++ }, section = RhythmSection.Finance,
            enabled = !state.offline && !loading && !saving, secondary = true,
        )
        val saved = plan ?: return@Column
        RhythmSummary(RhythmSection.Finance) {
            Text(metric.label, style = MaterialTheme.typography.labelLarge)
            Text(metric.amountMinor(saved)?.let(Money::formatMinor) ?: "Невідомо", style = MaterialTheme.typography.headlineMedium)
            if (saved.status != null) {
                Text("Вільні гроші до найближчих платежів", style = MaterialTheme.typography.labelLarge)
                val freeMoney = saved.freeUntilNextMinor?.let(Money::formatMinor)
                    ?: if (saved.status == "unconfigured") "Не налаштовано" else "Невідомо"
                Text(freeMoney, style = MaterialTheme.typography.titleMedium)
            }
            val forecast = if (saved.hasAccounts && saved.status != "unconfigured") Money.formatMinor(saved.free) else "Невідомо"
            if (metric != FinancialWidgetMetric.Forecast) Text("Залишиться за планом: $forecast")
            Text("До ${saved.through}")
        }
        SectionStats(SectionStat("Зарезервовано", Money.formatMinor(saved.planned)),
            SectionStat("На рахунках", if (saved.hasAccounts) Money.formatMinor(saved.liquid) else "Немає рахунків"))
        saved.deficitDate?.let { RhythmNotice("За цим планом грошей може не вистачити з $it.", error = true) }
        val horizon = days.toIntOrNull()?.takeIf { it in 1..365 }
        OutlinedTextField(days, { days = it.filter(Char::isDigit).take(3) }, Modifier.fillMaxWidth(),
            label = { Text("Період плану, 1–365 днів") }, singleLine = true, isError = horizon == null,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), enabled = enabled,
            shape = MaterialTheme.shapes.small)
        saved.calendar?.let { calendar->
            var expanded by remember {mutableStateOf(false)}
            var selected by remember(calendar){mutableStateOf("")}
            var limit by remember(selected){mutableIntStateOf(15)}
            TextButton({expanded=!expanded}){Text("Календар плану · до "+saved.through)}
            if(expanded){
                Text("Познач дати й збережи план. Після підтвердження операції резерв зніметься. Якщо вже додав платіж вручну, залиш дату без позначки.")
                if(!calendar.complete)Text("Деякі події недоступні або не вмістились у календар.")
                JournalChoice("Дата",mapOf("" to "Весь період")+calendar.events.associate {
                    it.date to it.date.split("-").reversed().joinToString(".")
                },selected){selected=it}
                val visible=calendar.events.filter { selected.isEmpty() || it.date==selected }
                if(visible.isEmpty())Text("У цьому періоді немає подій.")
                visible.take(limit).forEach { e->
                    val source=when(e.source){"journal"->"Журнал";"recurring"->"Регулярна";else->"План"}
                    Text(e.date+" · "+source+if(state.plan?.date?.let { e.date<it }==true)" · минув термін" else "")
                    Text(e.title+" · "+(if(e.income)"+" else "−")+Money.formatMinor(e.amount),style=MaterialTheme.typography.titleMedium)
                    if(e.source=="recurring" && !e.income){
                        val key=e.id+"/"+e.date
                        Row(verticalAlignment=Alignment.CenterVertically){
                            androidx.compose.material3.Checkbox(key in occurrences,{
                                occurrences=if(it)occurrences+key else occurrences-key
                            },enabled=enabled)
                            Text(if(items.any { it.date==e.date && it.due==e.amount })"Врахувати · є схожий ручний запис" else "Врахувати в бюджеті")
                        }
                    }
                    HorizontalDivider()
                }
                if(visible.size>limit)TextButton({limit+=15}){Text("Ще події")}
            }
        }
        if (items.isEmpty() && saved.journalItems.isEmpty()) Text("Ручних платежів ще немає.", style = MaterialTheme.typography.bodyMedium)
        if(saved.journalItems.isNotEmpty()){
            Text("Із журналу · редагуй у джерелі")
            saved.journalItems.forEach { item->Text(item.title+" · "+item.date+" · "+Money.formatMinor(item.due)) }
        }
        items.forEach { entry ->
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(entry.title, style = MaterialTheme.typography.titleSmall)
                    Text("${entry.date} · ${Money.formatMinor(entry.due)}", style = MaterialTheme.typography.bodySmall)
                }
                TextButton({ editor = entry }, enabled = enabled) { Text("Змінити") }
            }
            HorizontalDivider()
        }
        RhythmAction("Додати платіж", {
            editor = BudgetCommitment(UUID.randomUUID().toString(), "", 0, state.wallet?.date ?: saved.through)
        }, section = RhythmSection.Finance, enabled = enabled && items.size < 100, secondary = true)
        RhythmAction("Зберегти план", {
            val draft = BudgetDraft(saved.revision, horizon ?: return@RhythmAction, items,occurrences)
            saving = true
            error = null
            scope.launch {
                try {
                    when (val result = vm.saveBudget(draft)) {
                        is ApiResult.Success -> {
                            when (val latest = vm.budget()) {
                                is ApiResult.Success -> applyPlan(latest.value)
                                else -> {
                                    waitingForLatest = true
                                    error = "План збережено. Онови розрахунок перед наступною зміною."
                                }
                            }
                        }
                        is ApiResult.Error -> {
                            if (result.httpStatus == 409 || result.isNetwork || result.httpStatus >= 500 || result.code == "BAD_RESPONSE") {
                                val latest = (vm.budget() as? ApiResult.Success)?.value
                                if (latest != null && latest.days == draft.days && latest.items == draft.items) {
                                    applyPlan(latest)
                                } else {
                                    waitingForLatest = true
                                    error = "Результат збереження потребує звірки. Завантаж актуальний план."
                                }
                            } else error = result.message
                        }
                        null -> error = "Не вдалося підтвердити збереження."
                    }
                } finally { saving = false }
            }
        }, section = RhythmSection.Finance, enabled = enabled && horizon != null && (items != saved.items || horizon != saved.days || occurrences!=saved.occurrences))
    }
    editor?.let { entry ->
        BudgetCommitmentDialog(entry, { editor = null }, {
            items = if (items.any { item -> item.id == it.id }) items.map { item -> if (item.id == it.id) it else item } else items + it
            editor = null
        }, if (items.any { it.id == entry.id }) ({ items = items.filterNot { it.id == entry.id }; editor = null }) else null)
    }
}

@Composable
private fun BudgetCommitmentDialog(
    entry: BudgetCommitment, close: () -> Unit, save: (BudgetCommitment) -> Unit, remove: (() -> Unit)?,
) {
    var title by rememberSaveable(entry.id) { mutableStateOf(entry.title) }
    var amount by rememberSaveable(entry.id) { mutableStateOf(if (entry.due > 0) Money.formatMinor(entry.due).substringBefore("₴").trim() else "") }
    var date by rememberSaveable(entry.id) { mutableStateOf(entry.date) }
    val due = Money.parseToMinor(amount)?.takeIf { it in 1L..9_007_199_254_740_991L }
    val validDate = date.length == 10 && runCatching { LocalDate.parse(date) }.isSuccess
    AlertDialog(
        onDismissRequest = close,
        title = { Text("Майбутній платіж") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
                OutlinedTextField(title, { title = it.take(120) }, label = { Text("Назва") }, singleLine = true)
                OutlinedTextField(amount, { amount = it.take(17) }, label = { Text("Сума, ₴") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), isError = amount.isNotEmpty() && due == null)
                OutlinedTextField(date, { date = it.take(10) }, label = { Text("Дата · РРРР-ММ-ДД") }, singleLine = true,
                    isError = date.isNotEmpty() && !validDate)
                remove?.let { TextButton(it) { Text("Прибрати з плану") } }
            }
        },
        confirmButton = { RhythmAction("Зберегти", {
            save(entry.copy(title = title.trim(), due = due ?: return@RhythmAction, date = date))
        }, enabled = title.isNotBlank() && due != null && validDate) },
        dismissButton = { TextButton(close) { Text("Скасувати") } },
    )
}
