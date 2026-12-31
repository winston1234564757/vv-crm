package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.DayPlan
import com.vvcrm.lifeos.data.Routine
import java.util.UUID

private val triggers=mapOf("payment" to "Платіж за три дні або прострочений, так = 1","shortfall" to "Бракує на найближчі платежі, так = 1",
    "energy" to "Енергія не вище","sleep" to "Сон до хвилин включно","receipts" to "Чеків від",
    "upcoming" to "Справ із терміном до сьогодні від","free" to "Вільних хвилин від","left" to "Блоків до мінімуму від",
    "weekday" to "День тижня, пн = 1","heavy" to "Важка зміна, так = 1","over" to "Перевищено ліміт дня, так = 1")
private val limits=mapOf("energy" to 5,"sleep" to 1440,"receipts" to 10000,"upcoming" to 10000,"free" to 1440,
    "left" to 14,"weekday" to 7,"heavy" to 1,"over" to 1)
private val presets=listOf(
    Routine("Після важкої зміни","heavy",1,"rest","light",10),
    Routine("Завершити важливе","upcoming",3,"backlog","steady",45),
    Routine("Є час на розвиток","free",60,"personal","steady",30),
    Routine("Відновитися","energy",2,"rest","light",10),
    Routine("Переглянути бюджет","over",1,"custom","steady",15)
)

@Composable
internal fun DayRules(day:DayPlan,enabled:Boolean,save:(List<Routine>)->Unit) {
    val g=day.guide?:return
    val rules=day.body.rules
    var expanded by remember { mutableStateOf(false) }
    var draft by remember { mutableStateOf<Routine?>(null) }
    var revision by remember {mutableIntStateOf(day.revision)}
    fun edit(r:Routine){revision=day.revision;draft=r}
    TextButton({expanded=!expanded}){Text("Мої правила · "+rules.count { it.enabled }+" активних")}
    if(!expanded)return
    Text("Перша відповідна умова визначає пропозицію на день. Ручний вибір діє до кінця дня. Задачі та гроші не змінюються.")
    val d=draft
    if(d==null){
        rules.forEachIndexed { i,r->
            HorizontalDivider()
            Text(r.title,style=MaterialTheme.typography.titleMedium)
            Text(triggers[r.trigger]+" "+r.threshold+" · "+guideFocuses[r.focus]+" · до "+r.minutes+" хв")
            Text(g.decisions.find { it.id==r.id }?.text.orEmpty()+" · зараз "+(g.context[r.trigger]?:"—"))
            Row {
                TextButton({save(rules.map { if(it==r)r.copy(enabled=!r.enabled) else it })},enabled=enabled){
                    Text(if(r.enabled)"Вимкнути" else "Увімкнути")
                }
                TextButton({edit(r)}){Text("Змінити")}
                if(rules.size<24)TextButton({edit(r.copy(id=UUID.randomUUID().toString(),title=(r.title+" · копія").take(70)))}){Text("Копія")}
            }
            if(i>0)TextButton({save(listOf(r)+(rules-r))},enabled=enabled){Text("На початок")}
        }
        if(rules.size<24){
            Button({edit(Routine("","heavy",1,"custom","steady",10))}){Text("+ Власне правило")}
            presets.forEach { r->TextButton({edit(r.copy(id=UUID.randomUUID().toString()))}){Text(r.title)} }
        }
        return
    }
    val n=g.context[d.trigger]
    val match=when {
        n==null -> "немає даних"
        when(d.trigger){"energy","sleep"->n<=d.threshold;"weekday"->n==d.threshold;else->n>=d.threshold} -> "умова виконана"
        else -> "умова не виконана"
    }
    val limit=limits[d.trigger]?:1
    OutlinedTextField(d.title,{draft=d.copy(title=it.take(70))},Modifier.fillMaxWidth(),label={Text("Назва або дія")},singleLine=true)
    JournalChoice("Умова",triggers,d.trigger){draft=d.copy(trigger=it,threshold=1)}
    OutlinedTextField(d.threshold.takeIf { it>0 }?.toString().orEmpty(),
        {draft=d.copy(threshold=it.filter(Char::isDigit).take(5).toIntOrNull()?:0)},Modifier.fillMaxWidth(),
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Поріг від 1 до "+limit)})
    JournalChoice("Сценарій",guideFocuses,d.focus){draft=d.copy(focus=it)}
    JournalChoice("Навантаження",mapOf("light" to "Легкий","steady" to "Звичайний","deep" to "Посилений"),d.mode){draft=d.copy(mode=it)}
    OutlinedTextField(d.minutes.takeIf { it>0 }?.toString().orEmpty(),
        {draft=d.copy(minutes=it.filter(Char::isDigit).take(3).toIntOrNull()?:0)},Modifier.fillMaxWidth(),
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Ліміт від 5 до 240 хв")})
    Text(if(revision!=day.revision)"План змінився. Відкрий правило знову." else "Попередній перегляд · "+match+" · зараз "+(n?:"—"))
    val existing=rules.any { it.id==d.id }
    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
        Button({
            save(if(existing)rules.map { if(it.id==d.id)d else it } else rules+d)
            draft=null
        },enabled=enabled && day.revision==revision && d.title.isNotBlank() && d.threshold in 1..limit && d.minutes in 5..240){Text("Зберегти")}
        TextButton({draft=null}){Text("Скасувати")}
    }
    if(existing)TextButton({save(rules.filterNot { it.id==d.id });draft=null},enabled=enabled && day.revision==revision){
        Text("Видалити правило")
    }
}
