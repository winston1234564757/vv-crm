package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.Board
import com.vvcrm.lifeos.data.Capsule
import java.time.LocalDate

@Composable
internal fun Capsules(b:Board,today:String,enabled:Boolean,apply:(List<Capsule>)->Unit){
    val list=b.capsules
    var expanded by remember {mutableStateOf(false)}
    var add by remember(list.size) {mutableStateOf(false)}
    var read by remember {mutableStateOf("")}
    var remove by remember {mutableStateOf("")}
    fun ready(c:Capsule)=c.opened.isEmpty() && if(c.on.isNotBlank())today>=c.on else b.items.any { it.id==c.goal && it.done }
    TextButton({expanded=!expanded}){Text("Капсули часу · "+list.count(::ready)+" можна відкрити")}
    if(!expanded)return
    Column(verticalArrangement=Arrangement.spacedBy(6.dp)){
        list.forEach { c->
            Text(c.title,style=MaterialTheme.typography.titleMedium)
            Text(c.created+" · "+if(c.on.isNotBlank())"До "+c.on else "Віха · "+c.milestone)
            val gone=c.goal.isNotBlank() && b.items.none { it.id==c.goal }
            if(c.opened.isNotBlank()){
                TextButton({read=if(read==c.id)"" else c.id}){Text("Відкрито "+c.opened)}
                if(read==c.id)Text(c.body)
            }else if(ready(c)||gone)Button({
                read=c.id
                apply(list.map { if(it.id==c.id)c.copy(opened=today) else it })
            },enabled=enabled){Text(if(gone)"Ціль видалено. Підтверджую досягнення віхи" else "Відкрити капсулу")}
            if(remove==c.id)Row{
                TextButton({apply(list-c)},enabled=enabled){Text("Видалити назавжди")}
                TextButton({remove=""}){Text("Скасувати")}
            }else TextButton({remove=c.id}){Text("Видалити")}
            HorizontalDivider()
        }
        if(list.size<60)TextButton({add=!add}){Text(if(add)"Скасувати" else "+ Лист собі")}
        if(add){
            var title by remember {mutableStateOf("")}
            var text by remember {mutableStateOf("")}
            var on by remember {mutableStateOf(LocalDate.parse(today).plusYears(1).toString())}
            var goal by remember {mutableStateOf("")}
            val choices=b.items.filter { !it.archived && !it.done }.associate { it.id to it.title }
            Text("Текст зберігається в особистому плані. До відкриття він прихований в інтерфейсі.")
            OutlinedTextField(title,{title=it.take(150)},Modifier.fillMaxWidth(),label={Text("Назва")})
            OutlinedTextField(text,{text=it.take(3000)},Modifier.fillMaxWidth(),label={Text("Лист")},minLines=4)
            JournalChoice("Відкрити",mapOf("" to "У визначений день")+choices.mapValues { "Після завершення · "+it.value },goal){goal=it}
            if(goal.isBlank())JournalDate("Дата",on,today){on=it}
            Button({
                apply(listOf(Capsule(title.trim(),text.trim(),today,if(goal.isEmpty())on else "",goal,choices[goal].orEmpty()))+list)
            },enabled=enabled && title.isNotBlank() && text.isNotBlank() && (if(goal.isBlank())on>today else goal in choices)){Text("Запечатати")}
        }
    }
}
