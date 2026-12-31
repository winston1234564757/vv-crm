package com.vvcrm.lifeos.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.vvcrm.lifeos.LifeViewModel
import com.vvcrm.lifeos.data.*
import java.time.LocalDate

private val sources=linkedMapOf(
    "manual" to "Моє значення","habit" to "Звичка","steps" to "Кроки","sleep" to "Хвилини сну","training" to "Хвилини тренувань",
    "energy" to "Енергія","weight" to "Вага, кг","practice" to "Хвилини практики","blocks" to "Стратегічні блоки",
    "wins" to "Досягнення у сфері","tasks" to "Виконані задачі","work" to "Години проєктів","goal" to "Показник цілі","meals" to "Прийоми їжі"
)
private val methods=linkedMapOf("sum" to "Накопичити","latest" to "Досягти значення","lower" to "Знизити до",
    "minimum" to "Днів не менше порога","maximum" to "Днів не більше порога","avoid" to "Днів утримання","count" to "Днів з дією")
private val periods=mapOf("week" to "7 днів","month" to "30 днів","quarter" to "90 днів","year" to "365 днів")
private fun display(n:Double?)=n?.let{java.math.BigDecimal.valueOf(it).stripTrailingZeros().toPlainString().replace('.',',')}?:"—"
private fun String.metricValue()=trim().replace(',','.').toDoubleOrNull()?.takeIf{it in 0.0..1e12}

@Composable
private fun MeasureInput(label:String,value:String,edit:(String)->Unit){
    OutlinedTextField(value,{edit(it.take(18))},Modifier.fillMaxWidth(),singleLine=true,
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal),label={Text(label)})
}

@Composable
internal fun GrowthPanel(day:DayPlan,vm:LifeViewModel,enabled:Boolean,analytics:Boolean,area:String=""){
    val report=day.report?:return
    val b=day.body
    if(analytics){
        AnalyticsPanel(day,report,enabled){vm.savePlan(day.revision,b.copy(review=it))}
        return
    }
    var editing by remember(area){mutableStateOf<Track?>(null)}
    var archive by remember{mutableStateOf(false)}
    val visible=b.tracks.filter{it.archived==archive&&(area.isBlank()||it.area==area)}
    fun save(t:Track){vm.savePlan(day.revision,b.copy(tracks=listOf(t)+b.tracks.filterNot { it.id==t.id })){editing=null}}
    Text(if(archive)"Архів випробувань" else "Випробування й рівні",style=MaterialTheme.typography.titleLarge)
    Row(Modifier.horizontalScroll(rememberScrollState())){
        Button({
            editing=Track("",area.ifBlank{"growth"},"manual","sum",day.date,LocalDate.parse(day.date).plusDays(29).toString(),listOf(3.0,7.0,15.0))
        },enabled=enabled&&b.tracks.size<50){Text("Нове випробування")}
        TextButton({archive=!archive}){Text(if(archive)"Активні" else "Архів")}
    }
    editing?.let { target->
        key(target.id){TrackForm(b,target,day.date,enabled,{editing=null},::save)}
    }
    if(visible.isEmpty()&&editing==null)Text("Обери джерело та віхи. Наприклад, 3, 7 і 15 днів практики.")
    visible.forEach { t->
        val score=report.results.find{it.id==t.id}?:return@forEach
        key(t.id){
            Card(Modifier.fillMaxWidth()){
                Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                    Text(t.title,style=MaterialTheme.typography.titleMedium)
                    Text(areas[t.area]+" · "+score.status)
                    Text(sources[t.source]+" · "+methods[t.method])
                    Text(t.start+" – "+t.end)
                    Text(display(score.actual)+" "+(if(score.daily)"дн." else t.unit),style=MaterialTheme.typography.headlineSmall)
                    if(score.level==null)Text("Рівень невідомий") else {
                        Text("Рівень "+score.level+" з "+t.levels.size+(score.next?.let{" · Далі "+display(it)}?:""))
                        LinearProgressIndicator(progress={score.level.toFloat()/t.levels.size},modifier=Modifier.fillMaxWidth())
                    }
                    Text("На "+report.previous+" · "+display(score.was)+" · Днів з даними "+score.samples)
                    if(score.daily)Text("Поза умовою ${score.failed} із ${t.misses} дозволених · Немає даних ${score.unknown}")
                    if(t.source=="manual"&&!archive&&t.start<=day.date){
                        var date by remember(t.end,day.date){mutableStateOf(minOf(t.end,day.date))}
                        var value by remember(t,date){mutableStateOf(if(date in t.values)display(t.values[date]) else "")}
                        JournalDate("День",date,day.date){date=it}
                        MeasureInput("Значення "+t.unit,value){value=it}
                        val n=value.metricValue()
                        Button({if(n!=null)save(t.copy(values=t.values+(date to n)))},
                            enabled=enabled&&n!=null&&date in t.start..minOf(day.date,t.end)){Text("Записати")}
                        if(date in t.values)TextButton({save(t.copy(values=t.values-date))},enabled=enabled){Text("Прибрати відмітку")}
                    }
                    Row{
                        TextButton({editing=t}){Text("Змінити")}
                        TextButton({save(t.copy(archived=!archive))},enabled=enabled){Text(if(archive)"Відновити" else "В архів")}
                    }
                }
            }
        }
    }
}

@Composable
private fun TrackForm(b:Board,o:Track,today:String,enabled:Boolean,close:()->Unit,save:(Track)->Unit){
    var t by remember { mutableStateOf(o) }
    var limit by remember {mutableStateOf(display(o.threshold))}
    var misses by remember {mutableStateOf(o.misses.toString())}
    var levels by remember {mutableStateOf(o.levels.joinToString(" "){display(it)})}
    val references=if(t.source=="goal")b.items.filter{it.kind=="goal"}.associate{it.id to it.title} else b.habits.associate{it.id to it.title}
    val requiresRef=t.source in setOf("goal","habit")
    val points=levels.trim().split(Regex("[;\\s]+")).map{it.metricValue()?:-1.0}
    val valid=t.title.isNotBlank()&&t.start<=t.end&&(!requiresRef||t.ref in references)&&points.size in 1..15&&
        points.all{it>=0}&&points.zipWithNext().all{(x,y)->if(t.method=="lower")x>y else x<y}&&
        limit.metricValue()!=null&&(misses.toIntOrNull()?:-1) in 0..3650
    OutlinedTextField(t.title,{t=t.copy(title=it.take(100))},Modifier.fillMaxWidth(),label={Text("Назва")})
    JournalChoice("Сфера",areas,t.area){t=t.copy(area=it)}
    JournalChoice("Джерело",sources,t.source){t=t.copy(source=it,ref="",method=if(it=="goal")"latest" else t.method)}
    if(requiresRef)JournalChoice("Зв’язок",references,t.ref){t=t.copy(ref=it)}
    JournalChoice("Умова",methods.filterKeys{t.source!="goal"||it=="lower"||it=="latest"},t.method){t=t.copy(method=it)}
    OutlinedTextField(t.unit,{t=t.copy(unit=it.take(20))},Modifier.fillMaxWidth(),label={Text("Одиниця")})
    JournalDate("Старт",t.start,today){t=t.copy(start=it)}
    JournalDate("Фініш",t.end,today){t=t.copy(end=it)}
    if(t.method=="minimum"||t.method=="maximum")MeasureInput("Поріг за день",limit){limit=it}
    if(t.method in setOf("minimum","maximum","count","avoid"))MeasureInput("Дозволено днів поза умовою",misses){misses=it.filter(Char::isDigit)}
    OutlinedTextField(levels,{levels=it.take(160)},Modifier.fillMaxWidth(),label={Text("Віхи через пробіл")})
    Text("Для зниження віхи йдуть за спаданням. Утримання зараховує лише записаний нуль.")
    Row{
        Button({save(t.copy(threshold=limit.metricValue()?:0.0,misses=misses.toIntOrNull()?:0,levels=points))},enabled=valid&&enabled){Text("Зберегти")}
        TextButton(close){Text("Скасувати")}
    }
}

@Composable
private fun AnalyticsPanel(day:DayPlan,report:ActivityReport,enabled:Boolean,save:(ReviewPrefs)->Unit){
    val prefs=day.body.review
    var edit by remember{mutableStateOf(false)}
    var draft by remember(prefs){mutableStateOf(prefs)}
    Text("Мої показники · "+periods[prefs.period],style=MaterialTheme.typography.titleLarge)
    Text(report.from+" – "+report.until+" порівняно з "+report.before+" – "+report.previous)
    prefs.order.forEach{key->
        val metric=report.metrics.find{it.key==key}?:return@forEach
        Row(Modifier.fillMaxWidth()){
            Text(metric.label,Modifier.weight(1f))
            Text(display(metric.was)+" → "+display(metric.now),style=MaterialTheme.typography.titleMedium)
        }
    }
    TextButton({edit=!edit}){Text("Період і каталог показників")}
    if(edit){
        JournalChoice("Період",periods,draft.period){draft=draft.copy(period=it)}
        JournalDate("До дати",draft.until,day.date){draft=draft.copy(until=it)}
        JournalDate("Порівняти з",draft.compare,day.date){draft=draft.copy(compare=it)}
        TextButton({draft=draft.copy(until="",compare="")}){Text("Сьогодні й попередній період")}
        val order=draft.order
        report.metrics.sortedBy{order.indexOf(it.key).let{pos->if(pos<0)99 else pos}}.forEach{m->
            val i=order.indexOf(m.key)
            Row(verticalAlignment=Alignment.CenterVertically){
                Checkbox(i>=0,{draft=draft.copy(order=if(i<0)order+m.key else order-m.key)},enabled=i<0||order.size>1)
                Text(m.label,Modifier.weight(1f))
                if(i>=0)listOf(-1,1).forEach{delta->
                    TextButton({draft=draft.copy(order=order.toMutableList().apply{removeAt(i);add(i+delta,m.key)})},
                        enabled=i+delta in order.indices){Text(if(delta<0)"↑" else "↓")}
                }
            }
        }
        val valid=draft.until<=day.date && draft.compare<draft.until.ifEmpty{day.date}
        if(!valid)Text("Дата порівняння має бути ранішою за кінець періоду.")
        Button({save(draft);edit=false},enabled=enabled&&valid){Text("Застосувати")}
        TextButton({draft=ReviewPrefs();save(draft);edit=false},enabled=enabled){Text("Початковий вигляд")}
    }
    Text("Дні з подіями за сферами",style=MaterialTheme.typography.titleMedium)
    report.areas.forEach { a->
        Text((if(a.priority)"★ " else "")+areas[a.area]+" · "+(a.was.takeIf{it>0}?:"—")+" → "+(a.now.takeIf{it>0}?:"—"))
        if(a.priority&&a.now==0)Text("Пріоритет без зафіксованих дій у цьому періоді.")
    }
    Text(if(report.shortSleep==null||report.longSleep==null)"Сон та енергія · ${report.pairs} спільних днів. Для порівняння потрібно три записи в кожній групі."
        else "Енергія за сну до 7 год · ${display(report.shortSleep)}, від 7 год · ${display(report.longSleep)}. Причина зв’язку невідома.")
    Text("Риска означає відсутність записів. Вимірювання тренувань замінює суму записів за ту саму дату.")
}
