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
                JournalForm(entry,day.date,!state.saving && !state.loading && day.body.journal.size<300,close,
                    entries=day.body.journal,goals=day.body.items){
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
    OutlinedButton({
        val initial=LocalDate.parse(day.ifBlank { today })
        DatePickerDialog(context,{_,year,month,date->change(LocalDate.of(year,month+1,date).toString())},
            initial.year,initial.monthValue-1,initial.dayOfMonth).show()
    }) {Text(label+" · "+day.ifBlank { "обрати" }.split("-").reversed().joinToString("."))}
}

private data class Part(val name:String="",val qty:String="",val unit:String="г")

@Composable
internal fun JournalForm(initial:JournalEntry,today:String,enabled:Boolean,close:()->Unit,
                         projects:Map<String,String> = emptyMap(),entries:List<JournalEntry> = emptyList(),
                         goals:List<Aim> = emptyList(),save:(JournalEntry)->Unit) {
    var e by remember(initial.id) { mutableStateOf(initial) }
    var extra by remember(initial.id) { mutableStateOf(initial.detail?:EntryDetail()) }
    val fixed=entries.any { it.detail?.card==initial.id }
    var amount by remember { mutableStateOf(initial.estimate?.let { BigDecimal.valueOf(it,2).toPlainString().replace('.',',') }.orEmpty()) }
    var number by remember { mutableStateOf(initial.value?.toString().orEmpty()) }
    var equipment by remember { mutableStateOf(initial.cook?.equipment.orEmpty()) }
    var minutes by remember { mutableStateOf(initial.cook?.minutes?.takeIf { it>0 }?.toString().orEmpty()) }
    var priced by remember { mutableStateOf(initial.cook?.priced?:if(initial.estimate==null)today else "") }
    var parts by remember { mutableStateOf(initial.ingredients.orEmpty().map { Part(it.name,BigDecimal.valueOf(it.qty).stripTrailingZeros().toPlainString(),it.unit) }) }
    var warn by remember { mutableStateOf(false) }
    fun changeKind(kind:String) {
        if(e.kind!=kind){number="";amount=""}
        if(e.kind!=kind)extra=extra.copy(reserve=false,card=if(kind in cardKinds)"" else extra.card)
        e=e.copy(kind=kind,facts=if(kind==initial.kind)initial.facts else null)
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
        val form=entryForms().getValue(e.kind)
        SectionLead(com.vvcrm.lifeos.ui.theme.RhythmSection.Settings,areas[e.area].orEmpty(),form.action)
        var changeType by remember { mutableStateOf(false) }
        if(!fixed && entries.none { it.id==initial.id } && initial.detail?.card.isNullOrEmpty()){
            OutlinedButton({changeType=!changeType}){Text(if(changeType)"Готово" else "Інша дія")}
            if(changeType){
                JournalChoice("Сфера",areas,e.area) { a->
                    if(a!=e.area)extra=extra.copy(card="")
                    e=e.copy(area=a)
                    if(e.kind !in kindsFor(a)) changeKind(kindsFor(a).first())
                }
                ActionTiles(kindsFor(e.area)){changeKind(it);changeType=false}
            }
        }
        if(e.kind!="energy" || initial.title.isNotEmpty())OutlinedTextField(e.title,{e=e.copy(title=it.take(140))},Modifier.fillMaxWidth(),
            singleLine=true,label={Text(form.title)})
        FactFields(e,form,today){e=it}
        if(e.kind !in cardKinds || e.day!=today)JournalDate("Дата запису",e.day,today){e=e.copy(day=it)}
        LocalDictation(false,enabled){spoken->
            e=if(e.title.isBlank())e.copy(title=spoken.take(140)) else e.copy(text=(e.text+" "+spoken).trim().take(1000))
        }
        if(form.due.isNotEmpty() || e.due.isNotEmpty())Row {
            JournalDate(form.due.ifBlank { "Термін" },e.due,today){e=e.copy(due=it)}
            if(e.due.isNotEmpty()) TextButton({e=e.copy(due="")}) {Text("Прибрати")}
        }
        val quick=when(e.kind){
            "energy"->listOf(1,2,3,4,5)
            "shift"->listOf(4,6,8,10,12)
            "training","practice"->listOf(10,15,30,45,60)
            else->emptyList()
        }
        if(quick.isNotEmpty()){
            Text(limit)
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(4.dp)){
                quick.forEach { n-> FilterChip(number==n.toString(),{number=n.toString()},{Text(n.toString())},Modifier.weight(1f)) }
            }
        }
        if(e.kind in journalUnits && e.kind!="energy") OutlinedTextField(number,{number=it.filter(Char::isDigit).take(7)},Modifier.fillMaxWidth(),
            label={Text(limit)},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number))
        if(e.expenseId()!=null && (projects.isNotEmpty() || !initial.expenseProject.isNullOrEmpty())) {
            val choices=mapOf("" to "Без проєкту")+projects
            val old=initial.expenseProject
            JournalChoice("Проєкт витрати",
                if(old!=null && old !in choices) choices+(old to "Попередній проєкт") else choices,
                e.expenseProject.orEmpty()){e=e.copy(expenseProject=it)}
        } else if(e.expenseId()==null && !initial.expenseProject.isNullOrEmpty()) {
            Text("Зміна типу прибере витрату з підсумку проєкту. Операція у фінансах залишиться.")
        }
        if(e.kind in estimateKinds) OutlinedTextField(amount,{amount=it.take(18)},Modifier.fillMaxWidth(),
            label={Text("Оцінка вартості, ₴")},singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
        if(e.expenseId()!=null && (form.due.isNotBlank() || extra.reserve))Row(verticalAlignment=androidx.compose.ui.Alignment.CenterVertically) {
            Checkbox(extra.reserve,{extra=extra.copy(reserve=it)})
            Text("Врахувати оцінку в бюджеті до оплати")
        }
        if(e.kind !in cardKinds && e.area in setOf("people","car","home")){
            val cards=entries.filter { it.area==e.area && it.kind in cardKinds && (!it.archived || it.id==extra.card) && it.id!=e.id }
            if(cards.isNotEmpty())JournalChoice(when(e.area){"people"->"Для кого";"car"->"Автомобіль";else->"Зона"},mapOf("" to "Без прив’язки")+cards.associate { it.id to it.title },extra.card){extra=extra.copy(card=it)}
        }
        var expanded by remember(e.kind){mutableStateOf(false)}
        if(e.kind !in cardKinds || initial.detail!=null)OutlinedButton({expanded=!expanded}){Text(if(expanded)"Згорнути" else "Додаткові зв’язки")}
        if(expanded) {
            JournalChoice("Етап",phases,extra.phase){extra=extra.copy(phase=it)}
            val aims=goals.filter { it.kind=="goal" && (!it.archived || it.id==extra.goal) }
            JournalChoice("Ціль",mapOf("" to "Без цілі")+aims.associate { it.id to it.title },extra.goal){extra=extra.copy(goal=it)}
            JournalChoice("Пов’язаний проєкт",mapOf("" to "Без проєкту")+projects,extra.project){extra=extra.copy(project=it)}
            val hint=when(e.kind){"vehicle"->"Рік, модель, комплектація";"person"->"Вподобання";"household"->"Що тут зберігається";else->"Контекст"}
            OutlinedTextField(extra.details,{extra=extra.copy(details=it.take(180))},Modifier.fillMaxWidth(),label={Text(hint)})
            OutlinedTextField(extra.link,{extra=extra.copy(link=it.trim().take(800))},Modifier.fillMaxWidth(),singleLine=true,label={Text("Посилання https://")})
            OutlinedTextField(extra.outcome,{extra=extra.copy(outcome=it.take(400))},Modifier.fillMaxWidth(),label={Text("Очікуваний результат")})
            OutlinedTextField(extra.result,{extra=extra.copy(result=it.take(400))},Modifier.fillMaxWidth(),label={Text("Що вийшло")})
        }
        if(e.kind=="recipe") {
            OutlinedTextField(equipment,{equipment=it.take(120)},Modifier.fillMaxWidth(),label={Text("Обладнання")})
            OutlinedTextField(minutes,{minutes=it.filter(Char::isDigit).take(4)},Modifier.fillMaxWidth(),singleLine=true,
                keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Час, хв")})
            if(amount.isNotBlank()) JournalDate("Дата оцінки ціни",priced,today){priced=it}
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
            label={Text(form.note)})
        if(warn) Text(when {
            extra.reserve && (e.due.isBlank() || Money.parseToMinor(amount)==null)->"Для бюджету вкажи суму й термін."
            extra.link.isNotEmpty() && !extra.link.startsWith("https://",true)->"Вкажи повне посилання з https://"
            else->"Перевір назву, дату, кількість і суму. Дата запису не може бути в майбутньому."
        },color=MaterialTheme.colorScheme.error)
        Row {
            Button({
                val row=e.copy(title=e.title.trim().ifEmpty { if(e.kind=="energy") "Енергія" else "" },text=e.text.trim(),
                    cook=if(e.kind=="recipe")Cooking(equipment.trim(),minutes.toIntOrNull()?:0,if(amount.isBlank())"" else priced) else null,
                    detail=extra.takeIf { initial.detail!=null || it!=EntryDetail() },
                    expenseProject=if(e.expenseId()!=null) e.expenseProject else null,
                    estimate=if(e.kind in estimateKinds && amount.isNotBlank()) Money.parseToMinor(amount)?:0L else null,
                    value=if(e.kind in journalUnits)number.toIntOrNull() else null,
                    ingredients=if(e.kind!="recipe")null else parts.map {
                        Ingredient(it.name.trim(),it.qty.replace(',','.').toDoubleOrNull()?:0.0,it.unit.trim())
                    })
                warn=!row.valid(today) || (row.cook?.minutes?:0)>1440 || (row.cook?.priced?:"")>today
                if(!warn)save(row)
            },enabled=enabled){Text("Зберегти")}
            TextButton(close,enabled=enabled){Text("Скасувати")}
        }
    }
}
