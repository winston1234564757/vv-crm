package com.vvcrm.lifeos.ui

import android.app.DatePickerDialog
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate
import java.math.BigDecimal
import androidx.activity.compose.BackHandler
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel

@Composable
internal fun SharedThought(text:String,state:LifeUiState,vm:LifeViewModel,close:()->Unit){
    BackHandler { if(!state.saving)close() }
    Surface(Modifier.fillMaxSize()){
        Column(Modifier.safeDrawingPadding()){
            val day=state.plan
            Text("До вхідних",Modifier.padding(16.dp),style=MaterialTheme.typography.headlineSmall)
            if(day==null){
                TextButton({vm.refreshPlan()}){Text("Завантажити план")}
                TextButton(close){Text("Скасувати")}
            }else{
                val entry=remember(text) {
                    JournalEntry(area="personal",kind="thought",day=day.date,
                        title=text.lineSequence().first().take(140),text=if(text.length>140 || text.contains('\n'))text.take(1000) else "")
                }
                if(text.length>1000) Text("Текст довший за 1000 символів. Перевір скорочений запис.")
                if(day.body.journal.size>=300)Text("Журнал заповнено. Звільни місце в архіві.")
                state.actionMessage?.let { Text(it,color=MaterialTheme.colorScheme.error) }
                JournalForm(entry,day.date,!state.saving && !state.loading && day.body.journal.size<300,close){
                    vm.savePlan(day.revision,day.body.withEntry(it),close)
                }
            }
        }
    }
}

@Composable
internal fun JournalChoice(label:String, choices:Map<String,String>, selected:String, choose:(String)->Unit) {
    var expanded by remember { mutableStateOf(false) }
    Box {
        OutlinedButton({expanded=true},Modifier.fillMaxWidth()) {Text(label+" · "+choices[selected].orEmpty()+"  ▾")}
        DropdownMenu(expanded,{expanded=false}) {
            choices.forEach { (id,name)->DropdownMenuItem({Text(name)}, {expanded=false;choose(id)}) }
        }
    }
}

@Composable
internal fun JournalDate(label:String,day:String,today:String,change:(String)->Unit) {
    val context=LocalContext.current
    TextButton({
        val initial=LocalDate.parse(day.ifBlank { today })
        DatePickerDialog(context,{_,year,month,date->change(LocalDate.of(year,month+1,date).toString())},
            initial.year,initial.monthValue-1,initial.dayOfMonth).show()
    }) {Text(label+" · "+day.ifBlank { "обрати" }.split("-").reversed().joinToString("."))}
}

private data class Part(val name:String="",val qty:String="",val unit:String="г")

@Composable
internal fun JournalForm(initial:JournalEntry,today:String,enabled:Boolean,close:()->Unit,save:(JournalEntry)->Unit) {
    var e by remember(initial.id) { mutableStateOf(initial) }
    var amount by remember { mutableStateOf(initial.estimate?.let { BigDecimal.valueOf(it,2).toPlainString().replace('.',',') }.orEmpty()) }
    var number by remember { mutableStateOf(initial.value?.toString().orEmpty()) }
    var parts by remember { mutableStateOf(initial.ingredients.orEmpty().map { Part(it.name,BigDecimal.valueOf(it.qty).stripTrailingZeros().toPlainString(),it.unit) }) }
    var warn by remember { mutableStateOf(false) }
    fun changeKind(kind:String) {
        if(e.kind!=kind)number=""
        e=e.copy(kind=kind)
    }
    val limit=when(e.kind) {
        "recipe"->"Базові порції, 1–100"
        "service"->"Пробіг, км"
        "energy"->"Енергія від 1 до 5"
        "shift"->"Тривалість, 1–24 год"
        else->"Тривалість, хв"
    }
    Column(Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement=Arrangement.spacedBy(10.dp)) {
        JournalChoice("Сфера",areas,e.area) { a->
            e=e.copy(area=a)
            if(e.kind !in kindsFor(a)) changeKind(kindsFor(a).first())
        }
        JournalChoice("Тип",kindsFor(e.area).associateWith { journalKinds.getValue(it) },e.kind,::changeKind)
        OutlinedTextField(e.title,{e=e.copy(title=it.take(140))},Modifier.fillMaxWidth(),singleLine=true,
            label={Text(if(e.kind=="thought") "Що хочеш запам’ятати?" else "Назва")})
        JournalDate("Дата запису",e.day,today){e=e.copy(day=it)}
        Row {
            JournalDate("Термін",e.due,today){e=e.copy(due=it)}
            if(e.due.isNotEmpty()) TextButton({e=e.copy(due="")}) {Text("Прибрати")}
        }
        if(e.kind in journalUnits) OutlinedTextField(number,{number=it.filter(Char::isDigit).take(7)},Modifier.fillMaxWidth(),
            label={Text(limit)},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number))
        if(e.kind in estimateKinds) OutlinedTextField(amount,{amount=it.take(18)},Modifier.fillMaxWidth(),
            label={Text("Оцінка вартості, ₴")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
        if(e.kind=="recipe") {
            Text("Інгредієнти",style=MaterialTheme.typography.titleMedium)
            parts.forEachIndexed { i,part->
                fun set(value:Part){parts=parts.toMutableList().also { it[i]=value }}
                OutlinedTextField(part.name,{set(part.copy(name=it.take(80)))},Modifier.fillMaxWidth(),label={Text("Продукт")},singleLine=true)
                Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    OutlinedTextField(part.qty,{set(part.copy(qty=it.take(12)))},Modifier.weight(1.5f),label={Text("Кількість")},
                        singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
                    OutlinedTextField(part.unit,{set(part.copy(unit=it.take(12)))},Modifier.weight(1f),label={Text("Од.")},singleLine=true)
                }
                TextButton({parts=parts.filterIndexed { j,_->j!=i }}) {Text("Прибрати продукт")}
            }
            if(parts.size<24) OutlinedButton({parts=parts+Part()}) {Text("+ Інгредієнт")}
        }
        OutlinedTextField(e.text,{e=e.copy(text=it.take(1000))},Modifier.fillMaxWidth(),minLines=3,
            label={Text(if(e.kind=="recipe") "Як готувати" else "Подробиці")})
        if(warn) Text("Перевір назву, дату, кількість і суму. Дата запису не може бути в майбутньому.",color=MaterialTheme.colorScheme.error)
        Row {
            Button({
                val row=e.copy(title=e.title.trim(),text=e.text.trim(),
                    estimate=if(e.kind in estimateKinds && amount.isNotBlank()) Money.parseToMinor(amount)?:0L else null,
                    value=if(e.kind in journalUnits)number.toIntOrNull() else null,
                    ingredients=if(e.kind!="recipe")null else parts.map {
                        Ingredient(it.name.trim(),it.qty.replace(',','.').toDoubleOrNull()?:0.0,it.unit.trim())
                    })
                warn=!row.valid(today)
                if(!warn)save(row)
            },enabled=enabled){Text("Зберегти")}
            TextButton(close,enabled=enabled){Text("Скасувати")}
        }
    }
}
