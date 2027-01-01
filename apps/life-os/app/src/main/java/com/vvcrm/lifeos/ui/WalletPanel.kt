package com.vvcrm.lifeos.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.AccountBalanceWallet
import androidx.compose.material.icons.outlined.CreditCard
import androidx.compose.material.icons.outlined.ChevronRight
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.network.ApiResult
import com.vvcrm.lifeos.ui.theme.LocalRhythmDarkTheme
import com.vvcrm.lifeos.ui.theme.Rhythm
import com.vvcrm.lifeos.ui.theme.RhythmSection
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.UUID
import kotlinx.coroutines.launch

private fun money(amount: Long) = Money.formatMinor(amount).replace(",00 ₴", " ₴")

@Composable
private fun Stripe(label:String, value:String, tint:Color = MaterialTheme.colorScheme.onSurface) {
    Row(Modifier.fillMaxWidth().padding(vertical=5.dp), verticalAlignment=Alignment.CenterVertically) {
        Text(label, Modifier.weight(1f), style=MaterialTheme.typography.bodyMedium)
        Text(value, color=tint, fontWeight=FontWeight.Bold, modifier=Modifier.widthIn(max=182.dp))
    }
}

@Composable
private fun MoneyHero(w: Wallet, canEdit: Boolean, canRecord: Boolean, pick: (String) -> Unit) {
    val section = RhythmSection.Finance
    RhythmSummary(section) {
        if (w.accounts.isEmpty()) {
            Text("Особисті фінанси", style = MaterialTheme.typography.labelLarge)
            Text("З чого починаємо?", style = MaterialTheme.typography.headlineMedium)
            Text("Додай картку або готівку з фактичним залишком. Його не зарахуємо до доходу.", style = MaterialTheme.typography.bodyMedium)
        } else {
            Text("Вільні гроші до найближчих платежів", style = MaterialTheme.typography.labelLarge)
            val balance = w.freeUntilNextMinor?.let(Money::formatMinor)
                ?: if (w.freeMoneyStatus == "unconfigured") "Не налаштовано" else "Невідомо"
            val metricStyle = if (balance.length > 14) MaterialTheme.typography.headlineMedium.copy(fontFeatureSettings = "'tnum' 1")
                else MaterialTheme.typography.displaySmall
            Text(balance, style = metricStyle)
            w.nextPaymentDate?.let { Text("Найближчий платіж · $it", style = MaterialTheme.typography.bodyMedium) }
            Stripe("На рахунках", money(w.balance), Rhythm.onAccent)
            Text("Витрати за 7 днів", style = MaterialTheme.typography.labelLarge)
            val high = w.week.maxOrNull()?.coerceAtLeast(1L) ?: 1L
            val day = LocalDate.parse(w.date)
            val labels = w.week.indices.map { day.minusDays((w.week.lastIndex - it).toLong()) }
            val shortDate = DateTimeFormatter.ofPattern("EE", Locale.forLanguageTag("uk-UA"))
            val details = labels.zip(w.week).joinToString("; ") { (date, sum) ->
                "${date.format(shortDate)}: ${Money.formatMinor(sum)}"
            }
            Row(
                Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = details },
                horizontalArrangement = Arrangement.spacedBy(Rhythm.spaceSm),
            ) {
                w.week.forEachIndexed { index, sum ->
                    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                        Box(Modifier.fillMaxWidth().height(Rhythm.minimumTarget), contentAlignment = Alignment.BottomCenter) {
                            Box(
                                Modifier.fillMaxWidth().height((3 + 45f * sum / high).dp)
                                    .clip(MaterialTheme.shapes.extraSmall)
                                    .background(Rhythm.onAccent.copy(alpha = when {
                                        sum == 0L -> 0.3f
                                        index == w.week.lastIndex -> 1f
                                        else -> 0.64f
                                    })),
                            )
                        }
                        Text(labels[index].format(shortDate), style = MaterialTheme.typography.labelMedium)
                    }
                }
            }
            Text("Сьогодні  ${money(w.week.lastOrNull() ?: 0)}", style = MaterialTheme.typography.labelLarge)

        }
    }
    if (w.accounts.isEmpty()) {
        RhythmAction("Додати перший рахунок", { pick("account") }, section = section, enabled = canEdit)
    } else {
        SectionStats(SectionStat("Доходи місяця", money(w.income)), SectionStat("Витрати місяця", money(w.expense)))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
            RhythmAction("− Витрата", { pick("expense") }, Modifier.weight(1f), section, canRecord)
            RhythmAction("+ Дохід", { pick("income") }, Modifier.weight(1f), section, canRecord, secondary = true)
        }
    }
}

@Composable
private fun DebtHero(w: Wallet, canEdit: Boolean, open: () -> Unit) {
    RhythmSummary(RhythmSection.Debts) {
        val next = w.debts.nextObligation()
        val deadline = next?.deadline
        if (next != null && deadline != null) {
            Text(when {
                deadline.date < w.date -> "Строк погашення минув"
                deadline.isFinal -> "Строк погашення"
                else -> "Найближчий платіж за графіком"
            }, style = MaterialTheme.typography.labelLarge)
            Text(deadline.formattedDate(), style = MaterialTheme.typography.headlineMedium)
            Text(next.name + when {
                deadline.isFinal -> " · залишок тіла " + money(next.remaining)
                next.minimum != null -> " · мінімум " + money(next.minimum)
                else -> " · мінімум не вказано"
            })
            deadline.paidToday?.let {
                Text("Сьогодні внесено " + money(it) + " без комісій. " +
                    if (deadline.coveredDate != null) "Мінімум покрито." else "Перевір зарахування перед повторною сплатою.")
            }
        } else if (next != null && next.paymentDay == null && next.due == null) {
            Text(next.name + " · уточни дату платежу в умовах боргу.")
        }
        Text("Я винен · залишок тіла", style = MaterialTheme.typography.labelLarge)
        if (w.principal > 0) {
            Text(Money.formatMinor(w.owed), style = MaterialTheme.typography.headlineMedium)
            val progress = (1.0 - w.owed.toDouble()/w.principal).toFloat().coerceIn(0f,1f)
            LinearProgressIndicator(progress={progress},modifier=Modifier.fillMaxWidth().height(Rhythm.spaceSm),
                color=Rhythm.onAccent,trackColor=Rhythm.onAccent.copy(alpha = 0.25f))
            Text("Погашено ${(100*progress).toInt()}%  ·  з ${money(w.principal)}",style=MaterialTheme.typography.bodyMedium)
        } else Text("Додай борг, щоб бачити залишок і прогрес погашення.")
    }
    SectionStats(SectionStat("Мені винні", money(w.debts.filter { it.direction == "owed_to_me" }.sumOf { it.remaining })),
        SectionStat("На рахунках", money(w.balance)))
    RhythmAction("Додати нову позику", open, section = RhythmSection.Debts, enabled = canEdit, secondary = w.debts.isNotEmpty())
}

@Composable
private fun DayMoney(w:Wallet, navigate:(String)->Unit, pick:(String)->Unit) {
    val palette=MaterialTheme.colorScheme
    Surface(shape=RoundedCornerShape(22.dp),color=palette.surface) {
        Column(Modifier.fillMaxWidth().padding(horizontal=16.dp,vertical=8.dp)) {
            @Composable fun Line(icon:androidx.compose.ui.graphics.vector.ImageVector,label:String,detail:String,
                                 tint:Color,action:()->Unit) {
                Row(Modifier.fillMaxWidth().clickable(onClick=action).heightIn(min=64.dp).padding(vertical=8.dp),
                    verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)) {
                    Box(Modifier.size(40.dp).clip(RoundedCornerShape(14.dp)).background(tint.copy(alpha=.11f)),contentAlignment=Alignment.Center) {
                        Icon(icon,null,tint=tint,modifier=Modifier.size(21.dp))
                    }
                    Column(Modifier.weight(1f)) {
                        Text(label,style=MaterialTheme.typography.labelLarge,color=palette.onSurfaceVariant)
                        Text(detail,fontWeight=FontWeight.SemiBold,style=MaterialTheme.typography.titleMedium,
                            color=palette.onSurface)
                    }
                    Icon(Icons.Outlined.ChevronRight,null,tint=palette.outline)
                }
            }
            Line(Icons.Outlined.AccountBalanceWallet,"Особисті фінанси",
                if(w.accounts.isEmpty()) "Додати рахунок" else money(w.balance),palette.primary) {
                if(w.accounts.isEmpty()) pick("account") else navigate("finance")
            }
            if(w.accounts.isNotEmpty()) {
                Row(Modifier.fillMaxWidth().padding(bottom=8.dp),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    FilledTonalButton({pick("expense")},Modifier.weight(1f).heightIn(min=48.dp),contentPadding=PaddingValues(6.dp)){Text("− Витрата")}
                    FilledTonalButton({pick("income")},Modifier.weight(1f).heightIn(min=48.dp),contentPadding=PaddingValues(6.dp)){Text("+ Дохід")}
                }
            }
            HorizontalDivider(color=palette.outlineVariant)
            Line(Icons.Outlined.CreditCard,"Мої борги",when {
                w.debts.isEmpty() -> "Додати борг"
                w.principal==0L -> "Переглянути позики"
                w.owed==0L -> "Погашено"
                else -> money(w.owed)
            },if(LocalRhythmDarkTheme.current) Color(0xFFBBABFF) else Color(0xFF6446DB)) {
                if(w.debts.isEmpty()) pick("debt") else navigate("debts")
            }
            if (w.principal>0 && w.owed>0) {
                LinearProgressIndicator(progress={1f-w.owed.toFloat()/w.principal},
                    modifier=Modifier.fillMaxWidth().padding(bottom=10.dp).height(6.dp).clip(MaterialTheme.shapes.small),
                    color=RhythmSection.Debts.accent,trackColor=palette.primaryContainer)
            }
        }
    }
}

@Composable
internal fun WalletPanel(
    state: LifeUiState, vm: LifeViewModel, mode: String,
    requestedOperation: String? = null, onRequestedOperationHandled: () -> Unit = {},
    navigate: (String) -> Unit = {},
) {
    var sheet by rememberSaveable { mutableStateOf("") }
    var debtId by rememberSaveable { mutableStateOf("") }
    var undo by rememberSaveable { mutableStateOf<String?>(null) }
    var historyId by rememberSaveable { mutableStateOf<String?>(null) }
    var clearQueuedId by rememberSaveable { mutableStateOf<String?>(null) }
    val w = state.wallet
    val home = mode=="today"
    var preset by remember { mutableStateOf<Purchase?>(null) }
    var sourceId by rememberSaveable { mutableStateOf("") }
    val idle = !state.loading && !state.walletBusy && !state.saving
    val canEdit = idle && !state.offline && state.walletError == null
    val canRecord = idle && (canEdit || state.offline && w?.accounts?.isNotEmpty() == true)
    val openEditor: (String) -> Unit = {
        if (canEdit || canRecord && it in setOf("expense", "income")) {
            vm.clearWalletSaveError()
            sheet = it
        }
    }
    LaunchedEffect(requestedOperation, canRecord, w) {
        val operation = requestedOperation
        if (mode == "finance" && canRecord && w?.accounts?.isNotEmpty() == true && operation != null) {
            preset = state.plan?.body?.purchases?.find { operation == it.routeKey() }
            sourceId = if (operation.startsWith("entry-")) operation.removePrefix("entry-") else ""
            openEditor(if (operation == "income") "income" else "expense")
            onRequestedOperationHandled()
        }
    }
    val base = if (home) Modifier.fillMaxWidth() else Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)
    Column(base,verticalArrangement=Arrangement.spacedBy(Rhythm.spaceMd)) {
        if (state.walletBusy || (state.loading && w == null)) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (state.offline) {
            RhythmNotice(if (w == null) "Для офлайн-запису спочатку завантаж рахунки з мережі." else
                "Офлайн. Фінанси станом на ${formatCacheTime(state.walletCacheAt)}. Нові записи потраплять у чергу.", error = false)
        } else if (state.walletError != null) {
            RhythmNotice(state.walletError, error = true)
        }
        if (w == null || state.offline || state.walletError != null) {
            RhythmAction(
                "Оновити фінанси",
                { if (state.offline) vm.refreshData() else vm.refreshWallet() },
                enabled = !state.loading && !state.walletBusy && !state.saving,
                secondary = true,
            )
        }
        if (home) {
            QuickDashboardActions(navigate,openEditor,canRecord,w?.accounts?.isNotEmpty()==true,canEdit)
            DayTiles(state,vm,navigate,featured=true)
            return@Column
        }
        if (w == null) {
            if (mode == "finance") WalletQueue(state, { vm.refreshWallet() }, { clearQueuedId = it })
            return@Column
        }
        if (mode == "finance") {
            state.walletSaveError?.takeIf { sheet.isEmpty() }?.let { RhythmNotice(it, error = true) }
            WalletQueue(state, { vm.refreshWallet() }, { clearQueuedId = it })
        }
        if (mode=="finance") {
            MoneyHero(w, canEdit, canRecord, openEditor)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                RhythmAction("Бюджет", { navigate("budget") }, Modifier.weight(1f), secondary = true)
                RhythmAction("Борги", { navigate("debts") }, Modifier.weight(1f), secondary = true)
            }
            RhythmAction("Регулярні платежі"+(w.recurring?.let { " · "+it.size }?:""),
                {navigate("recurring")},Modifier.fillMaxWidth(),secondary=true)
            PayoutsPanel(w,state.email,canEdit,vm)
            if (w.accounts.isNotEmpty()) {
                Text("Рахунки",style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                w.accounts.forEach { account ->
                    Stripe(account.name,money(account.balance))
                    if(account.cash) CashReconciliation(account,canEdit,vm)
                }
                RhythmAction("+ Рахунок", { openEditor("account") }, enabled = canEdit, secondary = true)
                Text("Останні операції",style=MaterialTheme.typography.titleLarge,fontWeight=FontWeight.Bold)
                if (w.recent.isEmpty()) Text("Тут з’являться твої надходження й витрати.")
                w.recent.forEach {
                    val sign = when(it.kind) { "income" -> "+"; "expense" -> "−"; else -> "↔ " }
                    Stripe(it.label,sign+Money.formatMinor(it.amount),when(it.kind) {
                        "income" -> if (LocalRhythmDarkTheme.current) Rhythm.positiveDark else Rhythm.positive
                        "expense" -> MaterialTheme.colorScheme.onSurface
                        else -> MaterialTheme.colorScheme.primary
                    })
                    Text(it.day.takeLast(5).split("-").reversed().joinToString(".")+"  ·  "+it.account,style=MaterialTheme.typography.bodySmall)
                    HorizontalDivider()
                }
            }
        } else {
            DebtHero(w,canEdit) { openEditor("debt") }
            if (w.debts.any { it.direction == "owe" && it.remaining > 0 }) {
                var showForecast by rememberSaveable { mutableStateOf(false) }
                TextButton({ showForecast = !showForecast }) {
                    Text(if (showForecast) "Сховати прогноз" else "Порівняти стратегії погашення")
                }
                if (showForecast) DebtForecastPanel(w, vm, !state.offline && !state.saving && !state.walletBusy && !state.loading)
            }
            if (w.accounts.isEmpty() && w.debts.isNotEmpty()) {
                RhythmAction("+ Рахунок для платежів", { openEditor("account") }, section = RhythmSection.Debts,
                    enabled = canEdit, secondary = true)
            }
            w.debts.forEach { d ->
                Card(shape=MaterialTheme.shapes.medium) {
                    Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(5.dp)) {
                        Text(if(d.direction=="owe") "Я винен" else "Мені винні",style=MaterialTheme.typography.labelMedium)
                        Stripe(d.name,money(d.remaining))
                        d.deadline?.let { date ->
                            if (!date.isFinal) Text("За графіком · " + date.formattedDate())
                            if (date.coveredDate != null) Text("Мінімум за сьогодні покрито.")
                        }
                        LinearProgressIndicator(progress={1f-d.remaining.toFloat()/d.principal.coerceAtLeast(1)}, modifier=Modifier.fillMaxWidth())
                        Text("Початкова сума  "+money(d.principal))
                        d.minimum?.let { Text("Мінімальний платіж  "+money(it)) }
                        d.due?.let { Text("Погасити до  "+it.split("-").reversed().joinToString(".")) }
                        d.rate?.let { Text("Річна ставка  "+(it/100.0)+"%") }
                        if (d.remaining>0) {
                            d.monthly?.takeIf { it>0 }?.let { charge ->
                                Text("Орієнтовно за місяць  "+money(charge))
                                if ((d.minimum?:0)<=charge) Text("За такого внеску тіло не зменшується. Перевір річну ставку й суму платежу.",color=MaterialTheme.colorScheme.error)
                            }
                            TextButton({debtId=d.id;openEditor("terms")}, enabled = canEdit) {Text("Змінити умови")}
                            d.interest?.let { Text("Нараховано до сьогодні  "+money(it),fontWeight=FontWeight.SemiBold) }
                            if(d.interest==null) Text("Онови дані або перевір дату початку боргу.")
                            Button({debtId=d.id;openEditor("payment")},enabled=canEdit && w.accounts.isNotEmpty() && d.interest!=null) {
                                Text(if(d.direction=="owe") "Погасити з рахунку" else "Отримати повернення")
                            }
                        }
                        else Text("Погашено",fontWeight=FontWeight.Bold)
                        TextButton({historyId=d.id}, enabled = !state.offline) { Text("Платежі й умови") }
                        d.lastPayment?.let { last ->
                            TextButton({undo=last},enabled=canEdit) {
                                Text("Скасувати останній платіж")
                            }
                        }
                    }
                }
            }
        }
        if (!home && !state.offline && state.walletError == null) {
            TextButton({vm.refreshWallet()},enabled=!state.walletBusy && !state.saving){Text("Оновити дані")}
            Spacer(Modifier.height(72.dp))
        }
    }
    w?.debts?.firstOrNull { it.id == historyId }?.let { debt ->
        DebtHistoryDialog(debt, vm, state.bootstrap?.settings?.timezone ?: "Europe/Kyiv") { historyId = null }
    }
    clearQueuedId?.let { id ->
        AlertDialog(
            onDismissRequest = { clearQueuedId = null },
            title = { Text("Прибрати запис із черги?") },
            text = { Text("Це прибере місцеву копію. Якщо операція вже є в історії, перевір її там.") },
            confirmButton = { TextButton({ vm.removeBlockedWalletRecord(id); clearQueuedId = null }) { Text("Прибрати") } },
            dismissButton = { TextButton({ clearQueuedId = null }) { Text("Залишити") } },
        )
    }
    w?.debts?.firstOrNull { undo!=null && it.lastPayment==undo }?.let { debt ->
        AlertDialog(onDismissRequest={undo=null},title={Text("Скасувати платіж?")},
            text={Text("Борг «"+debt.name+"» і пов’язаний рахунок повернуться до стану перед останнім платежем.")},
            dismissButton={TextButton({undo=null}){Text("Залишити")}},
            confirmButton={TextButton({undo?.let(vm::undoPayment);undo=null}, enabled = canEdit){Text("Скасувати платіж")}})
    }
    if (sheet.isNotEmpty() && w!=null) key(sheet,debtId,sourceId) {
        if(sheet=="terms") w.debts.find { it.id==debtId }?.let { TermsEditor(it,w,state,vm){sheet=""} }
        else {
            val source = state.plan?.body?.journal?.find { it.id==sourceId && !it.archived && sheet=="expense" }
            val dismiss = { sheet="";preset=null;sourceId="" }
            if (sourceId.isNotEmpty() && source==null) {
                AlertDialog(onDismissRequest=dismiss, text={Text("Запис недоступний. Онови журнал і спробуй ще раз.")},
                    confirmButton={TextButton(dismiss){Text("Закрити")}})
            } else WalletEditor(w,sheet,w.debts.find { it.id==debtId },state,vm,preset,source,dismiss)
        }
    }
}

@Composable
private fun DebtForecastPanel(wallet: Wallet, vm: LifeViewModel, enabled: Boolean) {
    var strategy by rememberSaveable { mutableStateOf("snowball") }
    var extra by rememberSaveable { mutableStateOf("") }
    var result by remember(wallet) { mutableStateOf<ApiResult<DebtForecast>?>(null) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val extraMinor = Money.parseToMinor(extra.ifBlank { "0" })?.takeIf { it <= 9_007_199_254_740_991L }
    Card(shape = MaterialTheme.shapes.medium) {
        Column(Modifier.fillMaxWidth().padding(Rhythm.spaceLg), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
            Text("Прогноз погашення", style = MaterialTheme.typography.titleMedium)
            val methods = linkedMapOf("snowball" to "Найменший борг", "avalanche" to "Найвища ставка")
            ChoiceRow(methods.values.toList(), methods.getValue(strategy), enabled && !busy) { label ->
                strategy = methods.entries.first { it.value == label }.key
                result = null
            }
            OutlinedTextField(
                extra, { extra = it.take(17); result = null }, Modifier.fillMaxWidth(),
                label = { Text("Додатковий внесок на місяць, ₴") }, singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), shape = MaterialTheme.shapes.small,
                enabled = enabled && !busy, isError = extraMinor == null,
            )
            RhythmAction(
                if (busy) "Розраховую…" else "Розрахувати прогноз",
                {
                    val value = extraMinor ?: return@RhythmAction
                    busy = true
                    result = null
                    scope.launch {
                        try {
                            result = vm.debtForecast(strategy, value)
                                ?: ApiResult.Error("UNAVAILABLE", "Прогноз недоступний. Спробуй ще раз.")
                        } finally { busy = false }
                    }
                }, section = RhythmSection.Debts, enabled = enabled && !busy && extraMinor != null, secondary = true,
            )
            when (val current = result) {
                is ApiResult.Success -> {
                    val forecast = current.value
                    Stripe("Бюджет на місяць", money(forecast.budgetMinor))
                    if (forecast.feasible && forecast.months != null) {
                        Stripe("Кількість місяців", forecast.months.toString())
                        forecast.interestMinor?.let { Stripe("Відсотки за прогнозом", money(it)) }
                        forecast.totalMinor?.let { Stripe("Усього за прогнозом", money(it)) }
                    } else {
                        val reason = when (forecast.reason) {
                            "shortfall" -> "Бракує ${money(forecast.shortfallMinor)} для першого місяця."
                            "no_progress" -> "За такого внеску залишок боргу не зменшується."
                            else -> "Погашення не вміщується в розрахунковий період."
                        }
                        RhythmNotice(reason, error = false)
                    }
                }
                is ApiResult.Error -> RhythmNotice(current.message, error = true)
                null -> Unit
            }
        }
    }
}

@Composable
private fun DebtHistoryDialog(debt: Obligation, vm: LifeViewModel, timezone: String, close: () -> Unit) {
    var request by rememberSaveable(debt.id) { mutableIntStateOf(0) }
    var result by remember(debt.id, request) { mutableStateOf<ApiResult<DebtPaymentHistory>?>(null) }
    LaunchedEffect(debt.id, request) {
        result = vm.debtPaymentHistory(debt.id) ?: ApiResult.Error("UNAVAILABLE", "Історія недоступна.")
    }
    AlertDialog(
        onDismissRequest = close,
        title = { Text("Історія · ${debt.name}") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Rhythm.spaceSm)) {
                when (val current = result) {
                    is ApiResult.Success -> {
                        val revisions = current.value.terms.orEmpty()
                        var showTerms by rememberSaveable(debt.id) { mutableStateOf(false) }
                        if (revisions.isNotEmpty()) {
                            TextButton({ showTerms = !showTerms }) {
                                Text(if (showTerms) "Сховати історію умов" else "Історія умов · " + revisions.size)
                            }
                            if (showTerms) {
                                if (revisions.any { it.partialStart }) Text("Попередні зміни до підключення невідомі.")
                                revisions.forEachIndexed { index, row ->
                                    val label = if (index == 0) "Поточні умови" else "Попередні умови"
                                    Text("$label · №" + row.revision, fontWeight = FontWeight.SemiBold)
                                    Text(row.localTime(timezone), style = MaterialTheme.typography.bodySmall)
                                    Text(row.rateBps?.let { String.format(Locale.forLanguageTag("uk-UA"), "%.2f%% річних", it / 100.0) }
                                        ?: "Ставку не вказано")
                                    Text(row.minimumMinor?.let { "Мінімум " + Money.formatMinor(it) } ?: "Мінімум не вказано")
                                    Text(row.paymentDay?.let { "День платежу $it" } ?: "День не вказано")
                                    Text(row.dueDate?.let { "До " + it.split("-").reversed().joinToString(".") } ?: "Без строку")
                                    HorizontalDivider()
                                }
                            }
                        } else Text("Історія умов поки недоступна.", style = MaterialTheme.typography.bodySmall)
                        if (current.value.payments.isEmpty()) Text("Платежів ще немає.")
                        current.value.payments.forEach { payment ->
                            Stripe(payment.paidOn, Money.formatMinor(payment.amountMinor))
                            if (payment.incomplete) Text("Неповна історія платежу", style = MaterialTheme.typography.bodySmall)
                            payment.principalMinor?.let { Stripe("Тіло боргу", Money.formatMinor(it)) }
                            payment.interestMinor?.let { Stripe("Відсотки", Money.formatMinor(it)) }
                            payment.feeMinor?.takeIf { it > 0 }?.let { Stripe("Комісія", Money.formatMinor(it)) }
                            payment.note?.takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                            HorizontalDivider()
                        }
                    }
                    is ApiResult.Error -> {
                        RhythmNotice(current.message, error = true)
                        TextButton({request++}) { Text("Повторити") }
                    }
                    null -> LinearProgressIndicator(Modifier.fillMaxWidth())
                }
            }
        },
        confirmButton = { TextButton(close) { Text("Закрити") } },
    )
}

@Composable
private fun WalletQueue(state: LifeUiState, sync: () -> Unit, remove: (String) -> Unit) {
    if (state.walletQueue.isEmpty()) return
    Text("Черга записів (${state.walletQueue.size})", style = MaterialTheme.typography.titleMedium)
    RhythmNotice("До підтвердження сервером ці записи не впливають на баланс.", error = false)
    state.walletQueue.forEach { item ->
        Text(item.label, style = MaterialTheme.typography.bodyMedium)
        if (item.blocked != null) {
            RhythmNotice(item.blocked, error = true)
            TextButton({ remove(item.id) }, enabled = !state.walletBusy && !state.saving) { Text("Прибрати з черги") }
        }
    }
    if (state.walletQueue.any { it.blocked == null }) RhythmAction(
        if (state.walletBusy) "Синхронізую…" else "Синхронізувати записи", sync,
        enabled = !state.offline && !state.saving && !state.loading && !state.walletBusy, secondary = true,
    )
}

@Composable
private fun ChoiceRow(items:List<String>, selected:String, enabled: Boolean = true, change:(String)->Unit) {
    Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(7.dp)) {
        items.forEach { label ->
            FilterChip(selected==label,{change(label)},label={Text(label)},
                modifier=Modifier.heightIn(min = Rhythm.minimumTarget),enabled=enabled)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WalletEditor(w:Wallet, kind:String, debt:Obligation?, state:LifeUiState, vm:LifeViewModel, preset:Purchase?, source:JournalEntry?, close:()->Unit) {
    val id = rememberSaveable { source?.expenseId() ?: UUID.randomUUID().toString() }
    val catId = rememberSaveable { UUID.randomUUID().toString() }
    var amount by rememberSaveable { mutableStateOf(source?.estimate?.let { java.math.BigDecimal.valueOf(it,2).toPlainString().replace('.',',') }.orEmpty()) }
    var cash by rememberSaveable { mutableStateOf(w.accounts.any { it.name=="Моно" }) }
    var name by rememberSaveable { mutableStateOf(if(kind=="account") (if(cash) "Готівка" else "Моно") else "") }
    var acc by rememberSaveable { mutableStateOf(if (kind=="payment" && w.accounts.size>1) "" else w.accounts.firstOrNull()?.id.orEmpty()) }
    val existing = w.categories.filter { it.kind==kind }
    val defaults = if (kind == "income") listOf("Виплата з магазину", "Інші доходи") else emptyList()
    val expenseOptions = w.expenseOptions ?: existing.map { ExpenseOption(it.id, it.name) }
    var category by rememberSaveable { mutableStateOf("") }
    fun applyPurchase(item: Purchase) {
        acc = w.accounts.find { it.id == item.accountId }?.id.orEmpty()
        category = existing.find { it.id == item.categoryId }?.name.orEmpty()
        amount = java.math.BigDecimal.valueOf(item.amount, 2).toPlainString().replace('.', ',')
    }
    LaunchedEffect(preset) { if (preset != null && kind == "expense") applyPurchase(preset) }
    var custom by rememberSaveable { mutableStateOf("") }
    var note by rememberSaveable { mutableStateOf(source?.title.orEmpty()) }
    var rate by rememberSaveable { mutableStateOf("") }
    var minimum by rememberSaveable { mutableStateOf("") }
    var due by rememberSaveable { mutableStateOf("") }
    var start by rememberSaveable { mutableStateOf(w.date) }
    var direction by rememberSaveable { mutableStateOf("Я винен") }
    var manual by rememberSaveable { mutableStateOf("") }
    var fee by rememberSaveable { mutableStateOf("") }
    val transaction = kind=="expense" || kind=="income"
    val cat = (if(category=="Своя…") custom else category).trim()
    val known = existing.find { it.name == cat } ?: existing.find { expenseKey(it.name) == expenseKey(cat) }
    val draft = WalletDraft(kind,id,amount,name,acc,if(cat.isBlank()) "" else known?.id ?: catId,cash,rate,
        debt?.remaining ?: 0,due,minimum,note,if(direction=="Я винен") "owe" else "owed_to_me",fee,manual,debt?.interest,start)
    val locked = state.saving
    val enabled = draft.payload(w.date)!=null && !(transaction && state.offline && known == null) && !locked && !state.walletBusy && !state.loading &&
        (transaction && state.offline || !state.offline && state.walletError == null) &&
        ((!transaction && kind!="payment") || w.accounts.any { it.id==acc })
    val invalidAmount = transaction && amount.isNotBlank() &&
        Money.parseToMinor(amount)?.takeIf { it in 1L..9_007_199_254_740_991L } == null
    val amountFocus = remember { FocusRequester() }
    val decimal = KeyboardOptions(keyboardType=KeyboardType.Decimal)
    val modal = rememberModalBottomSheetState(skipPartiallyExpanded=true)
    LaunchedEffect(modal.isVisible) {
        if (modal.isVisible && transaction && !locked) amountFocus.requestFocus()
    }
    ModalBottomSheet(onDismissRequest={ if(!state.saving) close() },sheetState=modal) {
        Column(Modifier.fillMaxWidth().imePadding().verticalScroll(rememberScrollState()).padding(horizontal=20.dp),
            verticalArrangement=Arrangement.spacedBy(10.dp)) {
            Text(when(kind) {
                "account" -> "Новий рахунок"
                "debt" -> "Записати борг"
                "payment" -> "Погашення · "+debt?.name.orEmpty()
                "expense" -> "Витрата"
                else -> "Надходження"
            }, style=MaterialTheme.typography.headlineSmall,fontWeight=FontWeight.Bold)
            if (source?.expenseId()!=null) Text("Одна витрата для «${source.title}». Вкажи фактичну суму.")
            if(kind=="account") {
                ChoiceRow(listOf("Картка","Готівка"),if(cash) "Готівка" else "Картка") {
                    cash=it=="Готівка"
                    if (name in listOf("Моно","Готівка")) name=if(cash) "Готівка" else "Моно"
                }
            }
            if(kind=="debt") ChoiceRow(listOf("Я винен","Мені винні"),direction){direction=it}
            if(kind=="account" || kind=="debt") OutlinedTextField(name,{name=it.take(120)},Modifier.fillMaxWidth(),
                label={Text(if(kind=="debt") "Людина або організація" else "Назва рахунку")},singleLine=true)
            if(kind=="payment" && debt!=null) {
                Text(if(debt.direction=="owe") "Списати з рахунку" else "Зарахувати на рахунок",fontWeight=FontWeight.SemiBold)
                w.accounts.forEach { a ->
                    Row(Modifier.fillMaxWidth().clickable { acc=a.id }.heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically) {
                        RadioButton(acc==a.id,{acc=a.id})
                        Box(Modifier.weight(1f)) { Stripe(a.name,money(a.balance)) }
                    }
                }
                Text("Тіло боргу  ·  "+money(debt.remaining),fontWeight=FontWeight.Bold)
                Text("Відсотки за ${debt.days ?: 0} дн. з урахуванням несплачених  ·  "+money(debt.interest ?: 0),
                     style=MaterialTheme.typography.bodyMedium)
                Text("Річна ставка × дні / 365. Якщо кредитор нарахував іншу суму, вкажи її нижче.",style=MaterialTheme.typography.bodySmall)
            }
            if(kind=="expense"||kind=="income")LocalDictation(true,!locked){amount=it.take(17)}
            OutlinedTextField(amount,{amount=it.take(17)},Modifier.fillMaxWidth().focusRequester(amountFocus),label={Text(
                when(kind) {"account" -> "Початковий залишок, ₴"; "debt" -> "Початкове тіло, ₴"; "payment" -> "Увесь платіж із комісією, ₴";else -> "Сума, ₴"})},
                textStyle=MaterialTheme.typography.headlineSmall,keyboardOptions=decimal,singleLine=true,
                enabled=!locked,isError=invalidAmount,shape=MaterialTheme.shapes.small,
                supportingText=if (invalidAmount) {{ Text("Вкажи додатну суму з точністю до копійок.") }} else null)
            if(kind=="payment" && debt!=null) {
                OutlinedTextField(manual,{manual=it.take(17)},Modifier.fillMaxWidth(),label={Text("Нараховано фактично, ₴")},
                    placeholder={Text("Автоматично")},singleLine=true,keyboardOptions=decimal)
                OutlinedTextField(fee,{fee=it.take(17)},Modifier.fillMaxWidth(),label={Text("Комісія в сумі платежу, ₴")},
                    placeholder={Text("0")},singleLine=true,keyboardOptions=decimal)
                val pieces=draft.split()
                if (pieces!=null) {
                    Surface(shape=RoundedCornerShape(18.dp),color=MaterialTheme.colorScheme.primaryContainer) {
                        Column(Modifier.padding(14.dp)) {
                            Stripe("У тіло боргу",money(pieces.principal))
                            Stripe("Відсотки",money(pieces.interest))
                            Stripe("Комісія",money(pieces.fee))
                            HorizontalDivider()
                            Stripe("Залишок тіла",money(debt.remaining-pieces.principal))
                            if(pieces.carry>0) Stripe("Несплачені відсотки",money(pieces.carry))
                            w.accounts.find { it.id==acc }?.let { a ->
                                val value=pieces.principal+pieces.interest+pieces.fee
                                val next=a.balance+if(debt.direction=="owe") -value else value
                                Stripe(a.name+" після платежу",money(next))
                                if(next<0) Text("Увага, залишок стане від’ємним.",color=MaterialTheme.colorScheme.error)
                            }
                        }
                    }
                } else if(amount.isNotBlank()) Text("Перевір суму. Комісія має бути меншою за платіж, а погашення тіла — не більшим за борг.",color=MaterialTheme.colorScheme.error)
            }
            if(transaction) {
                Text("Рахунок",fontWeight=FontWeight.Bold)
                Row(Modifier.horizontalScroll(rememberScrollState()),horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    w.accounts.forEach { a -> FilterChip(acc==a.id,{acc=a.id},label={Text(a.name+" · "+money(a.balance))},
                        modifier=Modifier.heightIn(min = Rhythm.minimumTarget),enabled=!locked) }
                }
                Text("Категорія",fontWeight=FontWeight.Bold)
                if (kind == "expense") {
                    state.plan?.let { plan ->
                        val cents = Money.parseToMinor(amount)
                        val candidate = if (known != null && cents != null && cents in 1L..9_007_199_254_740_991L &&
                            w.accounts.any { it.id == acc }) Purchase(acc, known.id, cents) else null
                        PurchasePicker(w, plan, candidate, !locked && !state.offline, ::applyPurchase) { items ->
                            vm.savePlan(plan.revision, plan.body.copy(purchases=items))
                        }
                    }
                    ExpensePicker(expenseOptions, state.email, category, !locked) { category = it }
                } else {
                    ChoiceRow((existing.map {it.name}+defaults+"Своя…").distinct(),category,enabled=!locked){category=it}
                }
                if (state.offline && known == null) Text("Без мережі доступні лише наявні категорії.")
                if (category=="Своя…") OutlinedTextField(custom,{custom=it.take(120)},Modifier.fillMaxWidth(),
                    label={Text("Назва категорії")},singleLine=true,enabled=!locked,shape=MaterialTheme.shapes.small)
                if (cat.isNotBlank() && known==null && !state.offline) Text("Разом із записом створиться категорія «$cat».",style=MaterialTheme.typography.bodySmall)
                OutlinedTextField(note,{note=it.take(500)},Modifier.fillMaxWidth(),label={Text("Нотатка · необов’язково")},
                    singleLine=true,enabled=!locked,shape=MaterialTheme.shapes.small)
            }
            if(kind=="debt") {
                OutlinedTextField(start,{start=it.take(10)},Modifier.fillMaxWidth(),label={Text("Початок нарахування · РРРР-ММ-ДД")},singleLine=true)
                Text("Для наявного боргу вкажи дату, на яку відомий залишок тіла. Додаткові поля нижче необов’язкові.",style=MaterialTheme.typography.bodySmall)
                OutlinedTextField(rate,{rate=it.take(7)},Modifier.fillMaxWidth(),label={Text("Річна ставка, %")},keyboardOptions=decimal,singleLine=true)
                OutlinedTextField(minimum,{minimum=it.take(17)},Modifier.fillMaxWidth(),label={Text("Мінімальний платіж, ₴")},keyboardOptions=decimal,singleLine=true)
                OutlinedTextField(due,{due=it.take(10)},Modifier.fillMaxWidth(),label={Text("Погасити до · РРРР-ММ-ДД")},singleLine=true)
            }
            if(kind!="payment" && !transaction && amount.isNotBlank() && !enabled && !state.saving) Text(
                "Перевір суму, назву й додаткові поля.",color=MaterialTheme.colorScheme.error)
            state.walletSaveError?.let { RhythmNotice(it, error = true) }
            state.walletError?.let { RhythmNotice(it, error = true) }
            if (state.offline) RhythmNotice(if (transaction) "Запис буде збережено на пристрої й підтверджено після підключення."
                else "Для цього запису потрібне підключення.", error = false)
            RhythmAction(
                if (state.saving) "Зберігаю…" else if (state.offline && transaction) "Додати до черги" else when (kind) {
                    "expense" -> "Записати витрату"
                    "income" -> "Записати надходження"
                    "payment" -> if(debt?.direction=="owe") "Списати платіж" else "Зарахувати платіж"
                    else -> "Зберегти"
                },
                { vm.recordMoney(draft, if(transaction && known==null) cat else null, debt?.id, close) },
                Modifier.fillMaxWidth(),
                section = if (kind == "payment" || kind == "debt") RhythmSection.Debts else RhythmSection.Finance,
                enabled = enabled,
            )
            if (transaction && state.walletError != null) {
                TextButton({ vm.refreshWallet() }, enabled = !state.saving && !state.walletBusy && !state.offline) {
                    Text("Оновити фінанси")
                }
            }
            Spacer(Modifier.height(24.dp))
        }
    }
}

@Composable
private fun TermsEditor(d:Obligation,w:Wallet,state:LifeUiState,vm:LifeViewModel,close:()->Unit) {
    var rate by rememberSaveable { mutableStateOf(d.rate?.let { (it/100.0).toString() }.orEmpty()) }
    var minimum by rememberSaveable { mutableStateOf(d.minimum?.let { Money.formatMinor(it).substringBefore("₴").trim() }.orEmpty()) }
    var day by rememberSaveable { mutableStateOf(d.paymentDay?.toString().orEmpty()) }
    var due by rememberSaveable { mutableStateOf(d.due.orEmpty()) }
    val version = rememberSaveable(d.id) { d.updatedAt.orEmpty() }
    val draft=WalletDraft("terms",d.id,"",rate=rate,minimum=minimum,due=due,payDay=day,expectedUpdatedAt=version.ifBlank { null })
    val keyboard=KeyboardOptions(keyboardType=KeyboardType.Decimal)
    AlertDialog(onDismissRequest=close,title={Text(d.name)},text={
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(10.dp)) {
            Text("Нова ставка діятиме з останнього платежу або від початку боргу. Записані платежі збережуться.")
            OutlinedTextField(rate,{rate=it},label={Text("Річна ставка, %")},keyboardOptions=keyboard,singleLine=true)
            OutlinedTextField(minimum,{minimum=it},label={Text("Мінімум, ₴")},keyboardOptions=keyboard,singleLine=true)
            OutlinedTextField(day,{day=it},label={Text("День платежу (1–31)")},keyboardOptions=keyboard,singleLine=true)
            OutlinedTextField(due,{due=it},label={Text("Погасити до · РРРР-ММ-ДД")},singleLine=true)
            if(draft.payload(w.date)==null) Text("Перевір суму, ставку, день та дату",color=MaterialTheme.colorScheme.error)
            state.walletSaveError?.let { RhythmNotice(it, error = true) }
        }
    },confirmButton={Button({vm.recordMoney(draft,null,d.id,close)},enabled=!state.saving && draft.payload(w.date)!=null){Text("Зберегти")}},
      dismissButton={TextButton(close){Text("Скасувати")}})
}
