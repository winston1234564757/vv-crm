package com.vvcrm.lifeos.ui

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.vvcrm.lifeos.LifeUiState
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import com.vvcrm.lifeos.util.Money
import java.time.LocalDate

internal val widgetNames=linkedMapOf("money" to "Фінанси","shop" to "МобіМаркет","goals" to "Цілі й мрії","debts" to "Борги","habits" to "Звички","discipline" to "Дисципліна")

@Composable
private fun Field(label:String,value:String,max:Int=150,change:(String)->Unit) {
    OutlinedTextField(value,{change(it.take(max))},Modifier.fillMaxWidth(),label={Text(label)},singleLine=max<=200)
}

@Composable
internal fun PlansScreen(state:LifeUiState,vm:LifeViewModel,go:(String)->Unit){
    val day=state.plan
    if(state.offline || day==null){
        Column(Modifier.padding(20.dp)){
            Text(if(state.offline) "Для планів потрібне підключення" else if(state.planError) "Плани не завантажились" else "Завантажую плани…")
            TextButton({vm.refreshData()}){Text("Оновити")}
        }
        return
    }
    val body=day.body
    val projects=state.bootstrap?.projects.orEmpty()
    var editing by remember { mutableStateOf<Aim?>(null) }
    var settings by remember { mutableStateOf(false) }
    var archive by rememberSaveable { mutableStateOf(false) }
    var project by remember { mutableStateOf<LifeProject?>(null) }
    var expanded by rememberSaveable { mutableStateOf("") }
    val enabled=!state.saving && !state.loading
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal=16.dp),verticalArrangement=Arrangement.spacedBy(10.dp)) {
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.SpaceBetween){
            TextButton({settings=true}) { Text("Налаштувати день") }
            TextButton({archive=!archive}) { Text(if(archive)"Активні" else "Архів") }
        }
        listOf("dream","goal").forEach { kind->
            val dream=kind=="dream"
            Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically){
                Text(if(dream)"Мрії" else "Цілі",Modifier.weight(1f),fontWeight=FontWeight.Bold,fontSize=22.sp)
                if(!archive) TextButton({editing=Aim(kind)}){Text(if(dream)"+ Мрія" else "+ Ціль")}
            }
            val rows=body.items.filter { it.kind==kind && it.archived==archive }
            if(rows.isEmpty()&&!archive) Text(if(dream)"Чого хочеш досягти? Додай мрію й пов’яжи її з цілями." else "Вкажи числову ціль або обери проєкти для автоматичного прогресу.")
            rows.forEach { a->
                val score=day.progress[a.id]?:0
                Card(onClick={editing=a},modifier=Modifier.fillMaxWidth(),shape=RoundedCornerShape(20.dp),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)){
                    Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                        Text(a.title+"   ·   "+score+"%",fontSize=18.sp,fontWeight=FontWeight.Bold)
                        LinearProgressIndicator({score/100f},Modifier.fillMaxWidth())
                        val links=if(dream)body.items.filter { it.parent==a.id }.map { it.title } else
                            listOfNotNull(body.items.find { it.id==a.parent }?.title)+projects.filter { it.id in a.projects }.map { it.name }
                        if(links.isNotEmpty())Text(links.joinToString("  ·  "))
                        if(a.date.isNotEmpty())Text("До "+a.date)
                        Row(Modifier.horizontalScroll(rememberScrollState())){
                            TextButton({editing=a}){Text("Змінити")}
                            if(dream&&!archive)TextButton({editing=Aim("goal",parent=a.id)}){Text("+ Ціль")}
                            TextButton({vm.savePlan(day.revision,body.upsert(a.copy(done=!a.done)))},enabled=enabled){Text(if(a.done)"Відновити" else "Завершити")}
                        }
                    }
                }
            }
        }
        Row(verticalAlignment=Alignment.CenterVertically){
            Text("Проєкти",Modifier.weight(1f),fontWeight=FontWeight.Bold,fontSize=22.sp)
            if(!archive)TextButton({project=LifeProject("","")}){Text("+ Проєкт")}
        }
        projects.filter { (it.archivedAt!=null)==archive }.forEach { p->
            val tasks=state.tasks.filter { it.projectId==p.id && it.parentTaskId==null && it.status!="cancelled" }
            Card(Modifier.fillMaxWidth(),colors=CardDefaults.cardColors(containerColor=MaterialTheme.colorScheme.surface)){
                Column(Modifier.padding(14.dp)) {
                    Text(p.name,fontWeight=FontWeight.Bold,fontSize=18.sp)
                    Row(Modifier.horizontalScroll(rememberScrollState())){
                        TextButton({expanded=if(expanded==p.id)"" else p.id}){Text("Задачі  "+tasks.count { it.status=="done" }+"/"+tasks.size)}
                        if(!archive) TextButton({go("new/"+p.id)}){Text("+ Задача")}
                        TextButton({project=p}){Text("Змінити")}
                    }
                    if(expanded==p.id)tasks.forEach { t->
                        TextButton({go("task/"+t.id)}){Text((if(t.status=="done")"✓  " else "○  ")+t.title)}
                    }
                }
            }
        }
        TextButton({vm.refreshData()},enabled=enabled){Text("Оновити плани")}
        Spacer(Modifier.height(48.dp))
    }
    editing?.let { AimEditor(it,day,projects,vm,enabled){editing=null} }
    if(settings) BoardEditor(day,vm,enabled){settings=false}
    project?.let { p->
        var name by remember { mutableStateOf(p.name) }
        var confirm by remember { mutableStateOf(false) }
        AlertDialog(onDismissRequest={project=null},title={Text("Проєкт")},text={
            Column{
                Field("Назва",name,200){name=it}
                if(p.id.isNotEmpty()){
                    TextButton({vm.archiveProject(p.id,!archive);project=null},enabled=enabled){Text(if(archive)"Повернути" else "В архів")}
                    if(archive)TextButton({if(confirm){vm.deleteProject(p.id);project=null}else confirm=true},enabled=enabled){Text(if(confirm)"Підтвердити видалення" else "Видалити")}
                }
            }
        },confirmButton={Button({
            if(p.id.isEmpty())vm.createProject(name){project=null} else vm.renameProject(p.id,name){project=null}
        },enabled=enabled&&name.isNotBlank()){Text("Зберегти")}},dismissButton={TextButton({project=null}){Text("Назад")}})
    }
}

@Composable
private fun AimEditor(initial:Aim,day:DayPlan,projects:List<LifeProject>,vm:LifeViewModel,enabled:Boolean,close:()->Unit){
    val base=remember { day }
    var a by remember { mutableStateOf(initial) }
    var target by remember { mutableStateOf(if(a.target>0)a.target.toString() else "") }
    var current by remember { mutableStateOf(if(a.current>0)a.current.toString() else "") }
    var confirm by remember { mutableStateOf(false) }
    fun number(s:String)=s.ifBlank { "0" }.replace(',','.').toDoubleOrNull()?.takeIf { it in 0.0..1e12 }
    val valid=a.title.isNotBlank()&&(a.date.isBlank()||runCatching { LocalDate.parse(a.date) }.isSuccess)&&number(target)!=null&&number(current)!=null
    val body=base.body
    AlertDialog(onDismissRequest=close,title={Text(if(a.kind=="dream")"Мрія" else "Ціль")},text={
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(6.dp)){
            Field("Назва",a.title){a=a.copy(title=it)}
            Field("Навіщо й що зміниться",a.description,1500){a=a.copy(description=it)}
            Field("До · РРРР-ММ-ДД",a.date,10){a=a.copy(date=it)}
            if(a.kind=="goal"){
                Text("Мрія",fontWeight=FontWeight.Bold)
                body.items.filter { it.kind=="dream" && (!it.archived||it.id==a.parent) }.forEach { d->
                    FilterChip(selected=a.parent==d.id,onClick={a=a.copy(parent=if(a.parent==d.id)"" else d.id)},label={Text(d.title)})
                }
                Text("Проєкти",fontWeight=FontWeight.Bold)
                projects.filter { it.archivedAt==null||it.id in a.projects }.forEach { p->
                    FilterChip(selected=p.id in a.projects,onClick={a=a.copy(projects=if(p.id in a.projects)a.projects-p.id else a.projects+p.id)},label={Text(p.name)})
                }
            }
            Text("Без числової мети прогрес рахується з "+if(a.kind=="goal")"задач проєктів." else "пов’язаних цілей.")
            Field("Мета",target,20){target=it}
            Field("Уже є",current,20){current=it}
            Field("Одиниця виміру",a.unit,20){a=a.copy(unit=it)}
            if(body.items.any { it.id==a.id }){
                FilterChip(selected=a.archived,onClick={a=a.copy(archived=!a.archived)},label={Text("В архіві")})
                TextButton({if(confirm)vm.savePlan(base.revision,body.without(a.id),close) else confirm=true},enabled=enabled){
                    Text(if(confirm)"Видалити? Пов’язані записи лишаться" else "Видалити")
                }
            }
            if(!valid)Text("Вкажи назву, перевір дату й числа.")
        }
    },confirmButton={Button({vm.savePlan(base.revision,body.upsert(a.copy(target=number(target)!!,current=number(current)!!)),close)},enabled=enabled&&valid){Text("Зберегти")}},dismissButton={TextButton(close){Text("Назад")}})
}

@Composable
internal fun BoardEditor(day:DayPlan,vm:LifeViewModel,enabled:Boolean,close:()->Unit){
    val base=remember { day }
    var b by remember { mutableStateOf(day.body) }
    var limit by remember { mutableStateOf(if(b.limit>0)Money.formatMinor(b.limit).substringBefore("₴").trim() else "") }
    var sleep by remember { mutableStateOf(if(b.night==day.date&&b.sleep>0)"%d:%02d".format(b.sleep/60,b.sleep%60) else "") }
    var habit by remember { mutableStateOf("") }
    val minutes=if(sleep.isBlank())0 else if(Regex("([01]?[0-9]|2[0-3]):[0-5][0-9]").matches(sleep))sleep.substringBefore(":").toInt()*60+sleep.substringAfter(":").toInt() else -1
    val cents=Money.parseToMinor(limit.ifBlank { "0" })?.takeIf { it in 0..1000000000000L }
    AlertDialog(onDismissRequest=close,title={Text("Мій день")},text={
        Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(8.dp)){
            Field("Звертання, наприклад Вікторе",b.name,45){b=b.copy(name=it)}
            Field("Місто в Україні",b.city,80){b=b.copy(city=it)}
            Text("Для погоди назва міста передається Open-Meteo. Залиш порожнім, щоб вимкнути.")
            Field("Сон цієї ночі · 7:30",sleep,5){sleep=it}
            Field("Ліміт витрат на день, ₴",limit,17){limit=it}
            FilterChip(selected=b.auto,onClick={b=b.copy(auto=!b.auto)},label={Text("Брифінг при першому вході за день")})
            Text("Порядок віджетів",fontWeight=FontWeight.Bold)
            (b.widgets+widgetNames.keys.filter { it !in b.widgets }).forEachIndexed { index,key->
                Row(verticalAlignment=Alignment.CenterVertically){
                    Checkbox(key in b.widgets,{b=b.copy(widgets=if(it)b.widgets+key else b.widgets-key)})
                    Text(widgetNames[key].orEmpty(),Modifier.weight(1f))
                    if(index>0&&key in b.widgets) TextButton({b=b.copy(widgets=b.widgets.toMutableList().apply { add(index-1,removeAt(index)) })}){Text("Вище")}
                }
            }
            Text("Щоденні звички",fontWeight=FontWeight.Bold)
            b.habits.forEach { h->
                Row(verticalAlignment=Alignment.CenterVertically){
                    Text(h.title,Modifier.weight(1f))
                    TextButton({b=b.copy(habits=b.habits-h)}){Text("Прибрати")}
                }
            }
            Field("Нова звичка",habit){habit=it}
            TextButton({b=b.copy(habits=b.habits+Habit(habit));habit=""},enabled=habit.isNotBlank()&&b.habits.size<20){Text("+ Додати")}
            if(minutes<0||cents==null)Text("Перевір ліміт і тривалість сну")
        }
    },confirmButton={Button({
        vm.savePlan(base.revision,b.copy(sleep=minutes,night=base.date,limit=cents!!),close)
    },enabled=enabled&&minutes>=0&&cents!=null&&habit.isBlank()){Text("Зберегти")}},dismissButton={TextButton(close){Text("Назад")}})
}
