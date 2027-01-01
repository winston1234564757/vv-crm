package com.vvcrm.lifeos.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money

private val freqNames=mapOf("weekly" to "Щотижня","monthly" to "Щомісяця","yearly" to "Щороку")
private val kindNames=mapOf("expense" to "Витрата","income" to "Дохід")

@Composable
internal fun RecurringScreen(state:LifeUiState,vm:LifeViewModel) {
    val w=state.wallet
    val enabled=!state.saving && !state.loading && !state.walletBusy && !state.offline && state.walletError==null
    var form by remember { mutableStateOf<ScheduleForm?>(null) }
    var selected by remember { mutableStateOf<Schedule?>(null) }
    var stop by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("") }
    val request=remember(form!=null) {ScheduleRequest()}
    BackHandler(enabled=form!=null){if(!state.saving)form=null}
    if(w==null || w.recurring==null) {
        Column(Modifier.padding(16.dp)){
            Text("Не вдалося завантажити регулярні платежі.")
            TextButton({vm.refreshWallet()}) {Text("Оновити")}
        }
        return
    }
    val f=form
    if(f!=null){
        val options=if(f.kind=="income") w.incomeOptions.orEmpty() else w.expenseOptions.orEmpty()
        val categories=mapOf("" to "Власна категорія")+options.associate { it.name to it.name }
        Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
            verticalArrangement=Arrangement.spacedBy(10.dp)){
            Text("Новий шаблон",style=MaterialTheme.typography.titleLarge)
            JournalChoice("Операція",kindNames,f.kind){if(it!=f.kind)form=f.copy(kind=it,category="",custom="")}
            OutlinedTextField(f.amount,{form=f.copy(amount=it.take(20))},Modifier.fillMaxWidth(),singleLine=true,
                keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),label={Text("Сума, ₴")})
            JournalChoice("Рахунок",w.accounts.associate { it.id to it.name },f.account){form=f.copy(account=it)}
            JournalChoice("Категорія",categories,f.category){form=f.copy(category=it)}
            if(f.category.isBlank())OutlinedTextField(f.custom,{form=f.copy(custom=it.take(100))},Modifier.fillMaxWidth(),singleLine=true,label={Text("Назва категорії")})
            JournalChoice("Повтор",freqNames,f.frequency){form=f.copy(frequency=it)}
            OutlinedTextField(f.interval,{form=f.copy(interval=it.filter(Char::isDigit).take(2))},Modifier.fillMaxWidth(),
                singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Кількість періодів між платежами")})
            JournalDate("Перший платіж",f.day,w.date){form=f.copy(day=it)}
            JournalDate("Завершення",f.end,w.date){form=f.copy(end=it)}
            if(f.end.isNotEmpty()) TextButton({form=f.copy(end="")}){Text("Без дати завершення")}
            OutlinedTextField(f.note,{form=f.copy(note=it.take(500))},Modifier.fillMaxWidth(),label={Text("Примітка")})
            Text("Шаблон не списує гроші. Підтверджуй кожну операцію після фактичного платежу.")
            if(message.isNotEmpty())Text(message,color=MaterialTheme.colorScheme.error)
            if(!enabled && state.offline)Text("Для збереження потрібне з’єднання.")
            Button({
                val payload=request.prepare(f,options)
                if(payload==null || w.accounts.none { it.id==f.account })message="Перевір суму, рахунок, категорію та дати."
                else vm.schedulePayment(payload){form=null;message="Шаблон додано"}
            },enabled=enabled,modifier=Modifier.fillMaxWidth()){Text("Додати шаблон")}
            TextButton({form=null;message=""},enabled=!state.saving){Text("Скасувати")}
        }
        return
    }
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        item {
            if(message.isNotEmpty())Text(message)
            if(state.offline || state.walletError!=null) Text("Дані можуть бути застарілими. Онови з’єднання.")
            val nearest = w.recurring.minByOrNull { it.date }
            SectionBoard(com.vvcrm.lifeos.ui.theme.RhythmSection.Finance, "Найближчий платіж",
                nearest?.let { it.date.split("-").reversed().joinToString(".") + " · " + Money.formatMinor(it.amount) } ?: "Без платежів",
                SectionStat("Шаблони витрат", w.recurring.count { it.kind == "expense" }.toString()),
                SectionStat("Шаблони доходів", w.recurring.count { it.kind == "income" }.toString()))
            if(w.accounts.isEmpty())Text("Додай рахунок у фінансах.")
            Button({form=ScheduleForm(w.accounts.first().id,w.date);message=""},Modifier.fillMaxWidth(),enabled=enabled && w.accounts.isNotEmpty()){
                Text("+ Новий шаблон")
            }
            if(w.recurring.isEmpty()) Text("Поки немає активних шаблонів.")
        }
        items(w.recurring,key={it.id}){s->
            val name=w.categories.find { it.id==s.category }?.name?:"Категорія недоступна"
            val account=w.accounts.find { it.id==s.account }?.name?:"Рахунок недоступний"
            HorizontalDivider()
            Text(s.note?.ifBlank { null }?:name,style=MaterialTheme.typography.titleLarge)
            Text(kindNames[s.kind]+" · "+Money.formatMinor(s.amount))
            Text(name+" · "+account)
            Text(s.date.split("-").reversed().joinToString(".")+" · "+freqNames[s.freq]+if(s.interval==1)"" else " × "+s.interval)
            Row {
                if(s.date<=w.date)TextButton({selected=s;stop=false},enabled=enabled){Text("Підтвердити")}
                TextButton({selected=s;stop=true},enabled=enabled){Text("Зупинити")}
            }
        }
    }
    selected?.let { s->
        AlertDialog(onDismissRequest={selected=null},title={Text(if(stop)"Зупинити повтори?" else "Операція відбулася?")},
            text={Text(kindNames[s.kind]+" · "+Money.formatMinor(s.amount)+" · "+s.date.split("-").reversed().joinToString(".")+
                if(stop)"\nПопередні операції залишаться в історії." else "\nЦей запис змінить баланс рахунку.")},
            confirmButton={TextButton({
                vm.schedulePayment(s.command(stop)){
                    selected=null
                    message=if(stop)"Повтори зупинено" else "Операцію записано"
                }
            },enabled=enabled && s in w.recurring){Text(if(stop)"Зупинити" else "Записати")}},
            dismissButton={TextButton({selected=null}){Text("Скасувати")}})
    }
}
