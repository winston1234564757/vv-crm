package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.DayPlan

private val modes=mapOf("auto" to "Автоматично","light" to "Легкий день","steady" to "Звичайний день","deep" to "Посилений день")
internal val guideFocuses=mapOf("balance" to "Баланс","income" to "Дохід","strategic" to "Розвиток бізнесу",
    "backlog" to "Закрити накопичене","personal" to "Особистий розвиток","rest" to "Відпочинок","custom" to "Власний сценарій")

@Composable
internal fun DayGuideCard(day:DayPlan,vm:LifeViewModel,enabled:Boolean,go:(String)->Unit){
    val g=day.guide?:return
    val c=g.selection
    val history=day.body.dayChoices
    var open by remember(c){mutableStateOf(false)}
    var details by remember(day.date){mutableStateOf(false)}
    var mode by remember(c){mutableStateOf(c.mode)}
    var focus by remember(c){mutableStateOf(c.focus)}
    var until by remember(c){mutableStateOf(c.endTime)}
    var busy by remember(c){mutableStateOf("")}
    var name by remember(c){mutableStateOf(c.label)}
    var cap by remember(c){mutableStateOf(c.minutes.toString())}
    var threshold by remember(c){mutableStateOf(c.receiptLimit.toString())}
    Card(Modifier.padding(horizontal=12.dp).fillMaxWidth()){
        Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
            Text(modes[g.mode].orEmpty(),style=MaterialTheme.typography.titleMedium)
            val duration=listOfNotNull(if(g.free>=60)"${g.free/60} год" else null,
                if(g.free%60!=0||g.free==0)"${g.free%60} хв" else null).joinToString(" ")
            Text("Вільно "+duration+" до "+c.endTime)
            if(details)Text(g.reason)
            g.payment?.let { p->
                if(p.overdue>0 || p.day!=null || p.free<0)TextButton({go("budget")}){
                    val header=if(p.overdue>0)"Прострочено · "+p.overdue else p.day?.let { "Платіж · "+it }?:"Бюджет"
                    Text(header+(if(p.free<0)" · бракує " else " · вільно ")+com.vvcrm.lifeos.util.Money.formatMinor(kotlin.math.abs(p.free)))
                }
            }
            if(open)g.alternatives.forEach { id->
                OutlinedButton({
                    val next=c.copy(focus=id,mode="auto")
                    vm.savePlan(day.revision,day.body.copy(dayChoices=(listOf(next)+history).take(366))){}
                },enabled=enabled){Text(guideFocuses[id]?:id)}
            }
            if(open && g.manual)TextButton({vm.savePlan(day.revision,day.body.copy(dayChoices=history.filterNot { it.day==day.date })){}},enabled=enabled){Text("Автоматично")}
            g.slots.take(if(details)g.slots.size else 2).forEach { slot->
                val label=slot.start+"–"+slot.end+"   "+slot.label
                if(slot.taskId.isBlank())Text(label)
                else TextButton({go("task/"+slot.taskId)}){Text(label)}
            }
            if(g.slots.isEmpty())Text(if(g.focusId=="rest")"Відпочинок. Залишаємо тільки попередні домовленості." else "Додаткових блоків немає. Вечір залишаємо вільним.")
            if(details)Text(if(g.left==0)"Мінімум тижня виконано" else "До мінімуму тижня · ${g.left} × ${g.minutes} хв")
            if(g.conflict)Text("У ці блоки мінімум не вміщується. Вибери інший день тижня.")
            TextButton({details=!details;if(!details)open=false}){Text(if(details)"Згорнути план" else "План і правила дня")}
            if(details)TextButton({go("tasks")}){Text("Задач із терміном до сьогодні · "+g.upcoming)}
            if(details)TextButton({open=!open}){Text(if(open)"Згорнути" else "Змінити навантаження")}
            if(open){
                JournalChoice("Режим",modes,mode){mode=it}
                JournalChoice("Пріоритет",guideFocuses,focus){focus=it}
                if(focus=="custom")OutlinedTextField(name,{name=it.take(70)},Modifier.fillMaxWidth(),label={Text("Назва блоку")})
                OutlinedTextField(cap,{cap=it.filter(Char::isDigit).take(3)},Modifier.fillMaxWidth(),
                    keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Ліміт додаткових блоків, 5–240 хв")})
                OutlinedTextField(until,{until=it.take(5)},Modifier.fillMaxWidth(),label={Text("Кінець роботи · 19:00")})
                OutlinedTextField(busy,{busy=it.filter(Char::isDigit).take(4)},Modifier.fillMaxWidth(),
                    keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Зайнятий відтепер, хв")})
                val reserve=busy.toIntOrNull()?:0
                OutlinedTextField(threshold,{threshold=it.filter(Char::isDigit).take(3)},Modifier.fillMaxWidth(),
                    keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Легший режим від кількості чеків")})
                Text("0 вимикає сигнал CRM. Кінець роботи та поріг чеків збережуться на завтра. Терміни задач і платежів залишаться без змін.")
                Button({
                    val next=c.copy(appliedAt=System.currentTimeMillis(),busyMinutes=reserve,endTime=until,mode=mode,focus=focus,receiptLimit=threshold.toIntOrNull()?:0,
                        label=name.trim(),minutes=cap.toInt())
                    vm.savePlan(day.revision,day.body.copy(dayChoices=(listOf(next)+history).take(366))){open=false}
                },enabled=enabled&&reserve<=1440&&(cap.toIntOrNull()?:0) in 5..240&&until.matches(Regex("([01][0-9]|2[0-3]):[0-5][0-9]"))){Text("Застосувати")}
                if(g.manual) TextButton({vm.savePlan(day.revision,day.body.copy(dayChoices=history-c)){open=false}},enabled=enabled){
                    Text("Скасувати останню зміну")
                }
            }
            if(details)DayRules(day,enabled){rules->vm.savePlan(day.revision,day.body.copy(rules=rules)){}}
        }
    }
}
