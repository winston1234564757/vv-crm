package com.vvcrm.lifeos.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.LifeViewModel

private val actions=mapOf("work" to "Робота","material" to "Матеріал","decision" to "Рішення",
    "block" to "Перешкода","step" to "Наступний крок","pause" to "Призупинити","resume" to "Повернути в роботу","finish" to "Завершити")

@Composable
internal fun ProjectHistoryCard(day:DayPlan,id:String,projects:List<LifeProject>,enabled:Boolean,vm:LifeViewModel,tasks:List<LifeTask>,go:(String)->Unit){
    val h=day.histories[id]?:return
    val log=day.body.projectLog
    val rows=log.filter { it.project==id }
    val uri=LocalUriHandler.current
    var open by remember(id){mutableStateOf(false)}
    var kind by remember(id){mutableStateOf("work")}
    var text by remember(id){mutableStateOf("")}
    var minutes by remember(id){mutableStateOf("")}
    var link by remember(id){mutableStateOf("")}
    var dependency by remember(id){mutableStateOf("")}
    var remove by remember(id){mutableStateOf("")}
    var coaching by remember(id){mutableStateOf(false)}
    var reason by remember(id){mutableStateOf("size")}
    var step by remember(id){mutableStateOf("")}
    val status=when(h.state){"pause"->"На паузі";"finish"->"Завершено";else->"У роботі"}
    Text(status+" · Днів "+h.elapsed+" · "+if(h.minutes>0) "${h.minutes/60} год ${h.minutes%60} хв" else "Час не записано")
    Text("Останній рух · "+h.moved)
    if(h.state!="active")Text(h.reason+" · Залишилося задач "+h.missing.size+", критеріїв "+h.criteria.size)
    else if(h.next.isNotBlank())Text("Далі · "+h.next)
    if(h.stuck)Text("Повторні перенесення або тиждень без руху. Що можна зробити за 10 хвилин?")
    if(h.state=="active"){
        TextButton({coaching=!coaching}){Text(if(coaching)"Згорнути підказку" else "Я застряг")}
        if(coaching){
            JournalChoice("Що заважає?",mapOf("size" to "Надто велика справа","wait" to "Чекаю відповіді",
                "energy" to "Мало сил","unclear" to "Неясно, з чого почати"),reason){reason=it}
            Text(when(reason){
                "size"->"Обери один результат, який побачиш за 10 хвилин."
                "wait"->"Кому й про що можна нагадати одним повідомленням?"
                "energy"->"Підготуй один матеріал і зроби паузу."
                else->"На яке питання потрібна відповідь, щоб рухатися далі?"
            })
            OutlinedTextField(step,{step=it.take(140)},Modifier.fillMaxWidth(),label={Text("Найменший крок")})
            Button({
                val event=ProjectEvent(id,day.date,"step",step.trim())
                vm.savePlan(day.revision,day.body.copy(projectLog=listOf(event)+log)){step="";coaching=false}
            },enabled=enabled&&step.isNotBlank()&&log.size<600){Text("Записати крок")}
        }
        rows.firstOrNull{it.kind=="step"}?.let { event->
            if(tasks.any{it.id==event.id})TextButton({go("task/"+event.id)}){Text("Відкрити задачу цього кроку")}
            else OutlinedButton({
                vm.createTask(TaskFormData(event.text.take(140),notes=event.text.takeIf{it.length>140},projectId=id),event.id){
                    go("task/"+event.id)
                }
            },enabled=enabled){Text("Створити задачу · "+event.text)}
        }
    }
    TextButton({open=!open}){Text(if(open)"Згорнути історію" else "Час, рішення й історія · "+rows.size)}
    if(!open)return
    Column(verticalArrangement=Arrangement.spacedBy(8.dp)){
        JournalChoice("Подія",actions,kind){kind=it}
        OutlinedTextField(text,{text=it.take(600)},Modifier.fillMaxWidth(),label={Text(when(kind){
            "finish"->"Результат і висновки";"pause"->"Причина паузи";"step"->"Крок на 10 хвилин";else->"Що змінилося?"})})
        OutlinedTextField(minutes,{minutes=it.filter(Char::isDigit).take(4)},Modifier.fillMaxWidth(),
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Number),label={Text("Витрачено хвилин")})
        OutlinedTextField(link,{link=it.take(800)},Modifier.fillMaxWidth(),label={Text("Посилання https://")})
        JournalChoice("Залежність",mapOf("" to "Без залежності")+projects.filter { it.id!=id }.associate { it.id to it.name },dependency){dependency=it}
        if(kind=="finish"||kind=="pause")Text("Статус у паспорті зміниться. Задачі та критерії залишаться відкритими.")
        val spent=minutes.toIntOrNull()?:0
        val valid=text.isNotBlank() && (minutes.isBlank()&&kind!="work"||spent in 1..1440) &&
            (link.isBlank()||link.startsWith("https://")&&!android.net.Uri.parse(link).host.isNullOrEmpty())
        Button({
            val event=ProjectEvent(id,day.date,kind,text.trim(),spent,link.trim(),dependency)
            vm.savePlan(day.revision,day.body.copy(projectLog=listOf(event)+log)){
                text="";minutes="";link="";dependency="";kind="work"
            }
        },enabled=enabled&&valid&&log.size<600){Text(if(kind in listOf("pause","resume","finish"))actions.getValue(kind) else "Додати запис")}
        rows.forEach { row ->
            HorizontalDivider()
            Text(row.day+" · "+actions[row.kind]+if(row.minutes>0)" · "+row.minutes+" хв" else "")
            Text(row.text)
            key(row.id){JournalMediaCard(row.id,vm)}
            if(row.dependency.isNotEmpty())Text("Залежність · "+(projects.find { it.id==row.dependency }?.name?:"Недоступна"))
            if(row.link.startsWith("https://"))TextButton({runCatching { uri.openUri(row.link) }}){Text("Відкрити матеріал")}
            TextButton({
                if(remove==row.id)vm.savePlan(day.revision,day.body.copy(projectLog=log-row)){remove=""} else remove=row.id
            },enabled=enabled){Text(if(remove==row.id)"Видалити запис разом із вкладенням?" else "Видалити запис")}
        }
    }
}
